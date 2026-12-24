require('dotenv').config();

const express = require('express');
const fileUpload = require('express-fileupload');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { parseFile } = require('music-metadata');
const sqlite3 = require('sqlite3').verbose();
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(fileUpload({ limits: { fileSize: 500 * 1024 * 1024 } }));

const db = new sqlite3.Database('./music_library.db', (err) => {
  if (err) console.error('DB Error:', err);
  else console.log('✅ Connected to SQLite');
});

// API Keys
const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || 'YOUR_CLIENT_ID';
const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET || 'YOUR_CLIENT_SECRET';
const LASTFM_API_KEY = process.env.LASTFM_API_KEY || 'YOUR_LASTFM_KEY';
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY || 'YOUR_YOUTUBE_KEY';

let spotifyAccessToken = null;
let spotifyTokenExpiry = null;

const getSpotifyToken = async () => {
  if (spotifyAccessToken && spotifyTokenExpiry > Date.now()) {
    return spotifyAccessToken;
  }

  try {
    const response = await axios.post('https://accounts.spotify.com/api/token', 
      'grant_type=client_credentials',
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': 'Basic ' + Buffer.from(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`).toString('base64')
        }
      }
    );
    
    spotifyAccessToken = response.data.access_token;
    spotifyTokenExpiry = Date.now() + (response.data.expires_in * 1000);
    return spotifyAccessToken;
  } catch (err) {
    console.error('Spotify auth error:', err.message);
    return null;
  }
};

// Initialize database
const initDB = () => {
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS tracks (
        id TEXT PRIMARY KEY,
        filename TEXT UNIQUE,
        title TEXT,
        artist TEXT,
        album TEXT,
        duration INTEGER,
        filePath TEXT,
        fileSize INTEGER,
        isFavorite BOOLEAN DEFAULT 0,
        playCount INTEGER DEFAULT 0,
        lastPlayed TIMESTAMP,
        spotifyId TEXT,
        spotifyUrl TEXT,
        genre TEXT,
        releaseDate TEXT,
        coverArt TEXT,
        uploadedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS playlists (
        id TEXT PRIMARY KEY,
        name TEXT,
        description TEXT,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS playlistTracks (
        playlistId TEXT,
        trackId TEXT,
        addedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(playlistId) REFERENCES playlists(id),
        FOREIGN KEY(trackId) REFERENCES tracks(id),
        PRIMARY KEY(playlistId, trackId)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS recentlyPlayed (
        trackId TEXT,
        playedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(trackId) REFERENCES tracks(id),
        PRIMARY KEY(trackId, playedAt)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS equalizer (
        id TEXT PRIMARY KEY,
        bass REAL DEFAULT 0,
        mid REAL DEFAULT 0,
        treble REAL DEFAULT 0,
        volume REAL DEFAULT 1,
        preset TEXT DEFAULT 'flat'
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS queue (
        id TEXT PRIMARY KEY,
        trackId TEXT,
        position INTEGER,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(trackId) REFERENCES tracks(id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS extensions (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE,
        code TEXT,
        enabled BOOLEAN DEFAULT 1,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
  });
};

initDB();

const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// MULTI-SOURCE SEARCH ENDPOINT
app.get('/api/search-everywhere', async (req, res) => {
  const { query } = req.query;
  if (!query) return res.status(400).json({ error: 'Query required' });

  try {
    const results = {
      local: [],
      spotify: [],
      youtube: [],
      apple_music: [],
      lastfm: []
    };

    // 1. Search local library
    db.all(
      `SELECT * FROM tracks WHERE title LIKE ? OR artist LIKE ? LIMIT 10`,
      [`%${query}%`, `%${query}%`],
      (err, rows) => {
        if (!err && rows) {
          results.local = rows.map(t => ({
            id: t.id,
            title: t.title,
            artist: t.artist,
            album: t.album,
            duration: t.duration,
            coverArt: t.coverArt,
            source: 'local',
            playUrl: `/api/stream/${t.id}`
          }));
        }
      }
    );

    // 2. Search Spotify
    try {
      const token = await getSpotifyToken();
      if (token) {
        const spotifyRes = await axios.get('https://api.spotify.com/v1/search', {
          headers: { 'Authorization': `Bearer ${token}` },
          params: { q: query, type: 'track', limit: 5 }
        });
        
        results.spotify = spotifyRes.data.tracks.items.map(t => ({
          id: t.id,
          title: t.name,
          artist: t.artists[0]?.name || 'Unknown',
          album: t.album.name,
          duration: Math.floor(t.duration_ms / 1000),
          coverArt: t.album.images[0]?.url,
          source: 'spotify',
          externalUrl: t.external_urls.spotify,
          previewUrl: t.preview_url
        }));
      }
    } catch (e) {
      console.log('Spotify search error:', e.message);
    }

    // 3. Search YouTube Music (via YouTube API)
    try {
      if (YOUTUBE_API_KEY !== 'YOUR_YOUTUBE_KEY') {
        const youtubeRes = await axios.get('https://www.googleapis.com/youtube/v3/search', {
          params: {
            q: `${query} music`,
            type: 'video',
            part: 'snippet',
            maxResults: 5,
            key: YOUTUBE_API_KEY
          }
        });
        
        results.youtube = youtubeRes.data.items.map(item => ({
          id: item.id.videoId,
          title: item.snippet.title,
          artist: item.snippet.channelTitle,
          album: 'YouTube Music',
          duration: 0,
          coverArt: item.snippet.thumbnails.medium?.url,
          source: 'youtube',
          externalUrl: `https://www.youtube.com/watch?v=${item.id.videoId}`
        }));
      }
    } catch (e) {
      console.log('YouTube search error:', e.message);
    }

    // 4. Search Last.fm for enriched metadata
    try {
      if (LASTFM_API_KEY !== 'YOUR_LASTFM_KEY') {
        const lastfmRes = await axios.get('http://ws.audioscrobbler.com/2.0/', {
          params: {
            method: 'track.search',
            track: query,
            api_key: LASTFM_API_KEY,
            format: 'json',
            limit: 5
          }
        });
        
        if (lastfmRes.data.results && lastfmRes.data.results.trackmatches) {
          results.lastfm = lastfmRes.data.results.trackmatches.track.map(t => ({
            id: t.url,
            title: t.name,
            artist: t.artist,
            album: 'Last.fm',
            duration: 0,
            coverArt: t.image && t.image.length > 0 ? t.image[t.image.length - 1]['#text'] : null,
            source: 'lastfm',
            externalUrl: t.url
          }));
        }
      }
    } catch (e) {
      console.log('Last.fm search error:', e.message);
    }

    // Apple Music (manual construction - would need iTunes API)
    // Shows placeholder for Apple Music links
    results.apple_music = [{
      title: `Search "${query}" on Apple Music`,
      artist: 'Visit apple.com/music',
      source: 'apple_music',
      externalUrl: `https://music.apple.com/search?term=${encodeURIComponent(query)}`
    }];

    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// TRACK ENDPOINTS
app.post('/api/upload', async (req, res) => {
  try {
    if (!req.files || !req.files.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const file = req.files.file;
    const fileId = uuidv4();
    const filename = `${fileId}-${file.name}`;
    const filePath = path.join(uploadsDir, filename);

    await file.mv(filePath);
    const fileSize = fs.statSync(filePath).size;

    let metadata = { title: file.name, artist: 'Unknown', album: 'Unknown', duration: 0, genre: 'Unknown' };
    try {
      const meta = await parseFile(filePath);
      metadata = {
        title: meta.common.title || file.name.replace(/\.[^/.]+$/, ''),
        artist: meta.common.artist || 'Unknown',
        album: meta.common.album || 'Unknown',
        duration: Math.round(meta.format.duration || 0),
        genre: (meta.common.genre && meta.common.genre[0]) || 'Unknown'
      };
    } catch (e) {
      console.log('⚠️ Metadata extraction skipped');
    }

    // Try Spotify enrichment
    let spotifyData = null;
    try {
      const token = await getSpotifyToken();
      if (token) {
        const searchQuery = `${metadata.title} ${metadata.artist}`;
        const response = await axios.get('https://api.spotify.com/v1/search', {
          headers: { 'Authorization': `Bearer ${token}` },
          params: { q: searchQuery, type: 'track', limit: 1 }
        });
        
        if (response.data.tracks.items.length > 0) {
          const track = response.data.tracks.items[0];
          spotifyData = {
            spotifyId: track.id,
            spotifyUrl: track.external_urls.spotify,
            coverArt: track.album.images[0]?.url || null,
            releaseDate: track.album.release_date
          };
        }
      }
    } catch (e) {
      console.log('Spotify lookup skipped');
    }

    db.run(
      `INSERT INTO tracks (id, filename, title, artist, album, duration, filePath, fileSize, genre, spotifyId, spotifyUrl, coverArt, releaseDate)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [fileId, filename, metadata.title, metadata.artist, metadata.album, metadata.duration, filePath, fileSize, metadata.genre, spotifyData?.spotifyId || null, spotifyData?.spotifyUrl || null, spotifyData?.coverArt || null, spotifyData?.releaseDate || null],
      (err) => {
        if (err) {
          fs.unlinkSync(filePath);
          return res.status(500).json({ error: 'Database error' });
        }
        res.json({
          id: fileId,
          ...metadata,
          fileSize,
          filename,
          ...spotifyData
        });
      }
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tracks', (req, res) => {
  db.all(`SELECT * FROM tracks ORDER BY uploadedAt DESC`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.get('/api/stream/:trackId', (req, res) => {
  db.get(`SELECT * FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });

    db.run(`UPDATE tracks SET playCount = playCount + 1, lastPlayed = CURRENT_TIMESTAMP WHERE id = ?`, [req.params.trackId]);
    db.run(`INSERT INTO recentlyPlayed (trackId) VALUES (?)`, [req.params.trackId]);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.sendFile(row.filePath);
  });
});

app.delete('/api/tracks/:trackId', (req, res) => {
  db.get(`SELECT filePath FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });

    db.run(`DELETE FROM playlistTracks WHERE trackId = ?`, [req.params.trackId]);
    db.run(`DELETE FROM queue WHERE trackId = ?`, [req.params.trackId]);
    db.run(`DELETE FROM tracks WHERE id = ?`, [req.params.trackId], (err) => {
      if (err) return res.status(500).json({ error: err.message });
      try {
        if (fs.existsSync(row.filePath)) fs.unlinkSync(row.filePath);
      } catch (e) {}
      res.json({ success: true });
    });
  });
});

app.post('/api/tracks/:trackId/favorite', (req, res) => {
  const { isFavorite } = req.body;
  db.run(`UPDATE tracks SET isFavorite = ? WHERE id = ?`, [isFavorite ? 1 : 0, req.params.trackId], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

app.get('/api/favorites', (req, res) => {
  db.all(`SELECT * FROM tracks WHERE isFavorite = 1 ORDER BY title`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.get('/api/recently-played', (req, res) => {
  db.all(
    `SELECT DISTINCT t.* FROM tracks t
     JOIN recentlyPlayed rp ON t.id = rp.trackId
     ORDER BY rp.playedAt DESC LIMIT 50`,
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

// QUEUE ENDPOINTS
app.post('/api/queue/add', (req, res) => {
  const { trackId } = req.body;
  db.get(`SELECT MAX(position) as maxPos FROM queue`, (err, row) => {
    const position = (row?.maxPos || 0) + 1;
    db.run(
      `INSERT INTO queue (id, trackId, position) VALUES (?, ?, ?)`,
      [uuidv4(), trackId, position],
      (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, position });
      }
    );
  });
});

app.get('/api/queue', (req, res) => {
  db.all(
    `SELECT q.id, q.trackId, q.position, t.* FROM queue q
     JOIN tracks t ON q.trackId = t.id
     ORDER BY q.position`,
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

app.delete('/api/queue/:queueId', (req, res) => {
  db.run(`DELETE FROM queue WHERE id = ?`, [req.params.queueId], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

app.post('/api/queue/clear', (req, res) => {
  db.run(`DELETE FROM queue`, (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// EQUALIZER ENDPOINTS
app.post('/api/equalizer', (req, res) => {
  const { bass, mid, treble, volume, preset } = req.body;
  db.run(
    `INSERT OR REPLACE INTO equalizer (id, bass, mid, treble, volume, preset)
     VALUES (?, ?, ?, ?, ?, ?)`,
    ['default', bass || 0, mid || 0, treble || 0, volume || 1, preset || 'flat'],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

app.get('/api/equalizer', (req, res) => {
  db.get(`SELECT * FROM equalizer WHERE id = 'default'`, (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(row || { bass: 0, mid: 0, treble: 0, volume: 1, preset: 'flat' });
  });
});

// EXTENSIONS ENDPOINTS
app.post('/api/extensions/upload', (req, res) => {
  const { name, code } = req.body;
  if (!name || !code) return res.status(400).json({ error: 'Name and code required' });

  db.run(
    `INSERT OR REPLACE INTO extensions (id, name, code, enabled) VALUES (?, ?, ?, 1)`,
    [uuidv4(), name, code],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, name });
    }
  );
});

app.get('/api/extensions', (req, res) => {
  db.all(`SELECT * FROM extensions ORDER BY createdAt DESC`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.post('/api/extensions/:extensionId/toggle', (req, res) => {
  db.run(`UPDATE extensions SET enabled = NOT enabled WHERE id = ?`, [req.params.extensionId], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

app.delete('/api/extensions/:extensionId', (req, res) => {
  db.run(`DELETE FROM extensions WHERE id = ?`, [req.params.extensionId], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// PLAYLISTS
app.post('/api/playlists', (req, res) => {
  const { name, description } = req.body;
  if (!name || name.trim().length === 0) return res.status(400).json({ error: 'Playlist name required' });

  const playlistId = uuidv4();
  db.run(
    `INSERT INTO playlists (id, name, description) VALUES (?, ?, ?)`,
    [playlistId, name, description || ''],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: playlistId, name, description });
    }
  );
});

app.get('/api/playlists', (req, res) => {
  db.all(`SELECT * FROM playlists ORDER BY createdAt DESC`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

app.post('/api/playlists/:playlistId/add', (req, res) => {
  const { trackId } = req.body;
  db.run(
    `INSERT OR IGNORE INTO playlistTracks (playlistId, trackId) VALUES (?, ?)`,
    [req.params.playlistId, trackId],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

app.get('/api/playlists/:playlistId/tracks', (req, res) => {
  db.all(
    `SELECT t.* FROM tracks t
     JOIN playlistTracks pt ON t.id = pt.trackId
     WHERE pt.playlistId = ? ORDER BY pt.addedAt DESC`,
    [req.params.playlistId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

app.delete('/api/playlists/:playlistId/remove/:trackId', (req, res) => {
  const { playlistId, trackId } = req.params;
  db.run(
    `DELETE FROM playlistTracks WHERE playlistId = ? AND trackId = ?`,
    [playlistId, trackId],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

app.delete('/api/playlists/:playlistId', (req, res) => {
  db.run(`DELETE FROM playlistTracks WHERE playlistId = ?`, [req.params.playlistId], (err1) => {
    if (err1) return res.status(500).json({ error: err1.message });
    db.run(`DELETE FROM playlists WHERE id = ?`, [req.params.playlistId], (err2) => {
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ success: true });
    });
  });
});

app.get('/api/stats', (req, res) => {
  db.get(`SELECT COUNT(*) as totalTracks FROM tracks`, (err, row1) => {
    if (err) return res.status(500).json({ error: err.message });
    db.get(`SELECT COUNT(*) as totalPlaylists FROM playlists`, (err, row2) => {
      if (err) return res.status(500).json({ error: err.message });
      db.get(`SELECT SUM(duration) as totalDuration FROM tracks`, (err, row3) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({
          totalTracks: row1.totalTracks,
          totalPlaylists: row2.totalPlaylists,
          totalDuration: row3.totalDuration || 0
        });
      });
    });
  });
});

// PLAY ENDPOINT (Stream audio)
app.get('/api/play/:trackId', (req, res) => {
  db.get(`SELECT * FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });

    res.sendFile(row.filePath, (err) => {
      if (err) console.log('Play error:', err);
    });
  });
});

// DOWNLOAD ENDPOINT
app.get('/api/download/:trackId', (req, res) => {
  db.get(`SELECT * FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });

    res.download(row.filePath, `${row.title}-${row.artist}.mp3`, (err) => {
      if (err) console.log('Download error:', err);
    });
  });
});

// RECENTS ENDPOINT
app.get('/api/recents', (req, res) => {
  db.all(
    `SELECT DISTINCT t.* FROM tracks t
     JOIN recentlyPlayed rp ON t.id = rp.trackId
     ORDER BY rp.playedAt DESC LIMIT 10`,
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

// SUGGESTIONS ENDPOINT (Based on genre and play history)
app.get('/api/suggestions', (req, res) => {
  db.all(
    `SELECT DISTINCT t.* FROM tracks t
     WHERE t.id NOT IN (
       SELECT trackId FROM recentlyPlayed
     )
     ORDER BY RANDOM() LIMIT 15`,
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

app.listen(PORT, () => {
  console.log(`\n🎵 Music Library API v5 (Multi-Source Discovery) running on http://localhost:${PORT}\n`);
  console.log('Required API Keys:');
  console.log('- SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET');
  console.log('- YOUTUBE_API_KEY (optional)');
  console.log('- LASTFM_API_KEY (optional)\n');
});
