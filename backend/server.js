require('dotenv').config();

const express = require('express');
const fileUpload = require('express-fileupload');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const { parseFile } = require('music-metadata');
const sqlite3 = require('sqlite3').verbose();
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 5002;

const corsOptions = {
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
app.use(cors(corsOptions));
app.use(express.json({ limit: '50mb' }));
app.use(fileUpload({ limits: { fileSize: 500 * 1024 * 1024 } }));

// COOP/COEP headers for Google Sign-In popup compatibility
app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
  next();
});

const dbPath = path.join(__dirname, 'music_library.db');
const db = new sqlite3.Database(dbPath, (err) => {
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
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        expiresAt TIMESTAMP NOT NULL,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(userId) REFERENCES users(id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS user_youtube_favorites (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        youtubeVideoId TEXT NOT NULL,
        title TEXT,
        artist TEXT,
        thumbnail TEXT,
        addedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(userId) REFERENCES users(id),
        UNIQUE(userId, youtubeVideoId)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS user_favorites (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        trackId TEXT NOT NULL,
        addedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(userId) REFERENCES users(id),
        FOREIGN KEY(trackId) REFERENCES tracks(id),
        UNIQUE(userId, trackId)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS playback_events (
        id TEXT PRIMARY KEY,
        trackId TEXT,
        userId TEXT,
        event TEXT NOT NULL,
        ts TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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

// Migration: add userId column to existing playback_events table
const addUserIdToPlaybackEvents = () => {
  return new Promise((resolve) => {
    db.run(`ALTER TABLE playback_events ADD COLUMN userId TEXT`, (err) => {
      if (err && !err.message.includes('duplicate column')) {
        console.error('❌ Migration failed (playback_events userId):', err.message);
      } else {
        console.log('✅ playback_events userId column ready');
      }
      resolve();
    });
  });
};

// Migration: add googleId column to existing users table
const addGoogleIdColumn = () => {
  return new Promise((resolve) => {
    // Step 1: Add column without UNIQUE (allows existing rows)
    db.run(`ALTER TABLE users ADD COLUMN googleId TEXT`, (err) => {
      if (err) {
        if (err.message.includes('duplicate column')) {
          console.log('✅ googleId column already exists');
          resolve();
          return;
        } else {
          console.error('❌ Migration failed (add column):', err.message);
          resolve();
          return;
        }
      }
      console.log('✅ Added googleId column to users table');
      
      // Step 2: Create unique index (allows NULLs, enforces uniqueness for non-NULL)
      db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_googleId ON users(googleId) WHERE googleId IS NOT NULL`, (err2) => {
        if (err2) {
          console.error('❌ Migration failed (unique index):', err2.message);
        } else {
          console.log('✅ Unique index on googleId created');
        }
        resolve();
      });
    });
  });
};

// Start server after migrations complete
const startServer = async () => {
  await addUserIdToPlaybackEvents();
  await addGoogleIdColumn();

  app.listen(PORT, () => {
    console.log(`\n🎵 Music Library API v5 (Multi-Source Discovery) running on http://localhost:${PORT}\n`);
    console.log('Required API Keys:');
    console.log('- SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET');
    console.log('- YOUTUBE_API_KEY (optional)');
    console.log('- LASTFM_API_KEY (optional)\n');
  });
};

startServer();

// Record a playback event (play, skip, etc.)
const recordPlayback = (trackId, event, userId = null) => {
  db.run(
    `INSERT INTO playback_events (id, trackId, userId, event) VALUES (?, ?, ?, ?)`,
    [uuidv4(), trackId, userId, event]
  );
};

const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Password hashing helpers
const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
};

const comparePassword = (password, stored) => {
  const [salt, hash] = stored.split(':');
  const verifyHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return verifyHash === hash;
};

// Auth middleware: attaches req.userId and req.user from session token
const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = authHeader.substring(7);
  db.get(
    `SELECT s.userId, u.username, u.email FROM sessions s JOIN users u ON u.id = s.userId WHERE s.id = ? AND s.expiresAt > CURRENT_TIMESTAMP`,
    [token],
    (err, row) => {
      if (err || !row) return res.status(401).json({ error: 'Invalid or expired session' });
      req.userId = row.userId;
      req.user = { id: row.userId, username: row.username, email: row.email };
      next();
    }
  );
};

// Optional auth: attaches user if available, doesn't require it
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    db.get(
      `SELECT s.userId, u.username, u.email FROM sessions s JOIN users u ON u.id = s.userId WHERE s.id = ? AND s.expiresAt > CURRENT_TIMESTAMP`,
      [token],
      (err, row) => {
        if (!err && row) {
          req.userId = row.userId;
          req.user = { id: row.userId, username: row.username, email: row.email };
        }
        next();
      }
    );
  } else {
    next();
  }
};

// AUTH ENDPOINTS
app.post('/api/auth/register', (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Username, email, and password required' });
  }
  const id = uuidv4();
  const passwordHash = hashPassword(password);
  db.run(
    `INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)`,
    [id, username, email, passwordHash],
    function (err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(400).json({ error: 'Username or email already exists' });
        }
        return res.status(500).json({ error: err.message });
      }
      const token = uuidv4();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      db.run(
        `INSERT INTO sessions (id, userId, expiresAt) VALUES (?, ?, ?)`,
        [token, id, expiresAt],
        (err2) => {
          if (err2) return res.status(500).json({ error: err2.message });
          res.json({ token, user: { id, username, email } });
        }
      );
    }
  );
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  db.get(`SELECT * FROM users WHERE username = ? OR email = ?`, [username, username], (err, user) => {
    if (err || !user) return res.status(401).json({ error: 'Invalid credentials' });
    if (!comparePassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.run(
      `INSERT INTO sessions (id, userId, expiresAt) VALUES (?, ?, ?)`,
      [token, user.id, expiresAt],
      (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
      }
    );
  });
});

// Helper: create session and respond with token + user
const createSessionAndRespond = (res, userId, userData) => {
  const token = uuidv4();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.run(
    `INSERT INTO sessions (id, userId, expiresAt) VALUES (?, ?, ?)`,
    [token, userId, expiresAt],
    (err2) => {
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ token, user: userData });
    }
  );
};

app.post('/api/auth/logout', authenticate, (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader.substring(7);
  db.run(`DELETE FROM sessions WHERE id = ?`, [token], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// GOOGLE OAUTH ENDPOINT
app.post('/api/auth/google', async (req, res) => {
  const { credential } = req.body;
  if (!credential) return res.status(400).json({ error: 'Google credential required' });

  try {
    // Verify the Google ID token
    const tokenRes = await axios.get(`https://oauth2.googleapis.com/tokeninfo?id_token=${credential}`);
    const payload = tokenRes.data;

    const googleId = payload.sub;
    const email = payload.email;
    const name = payload.name || email.split('@')[0];
    const picture = payload.picture;

    if (!googleId || !email) {
      return res.status(400).json({ error: 'Invalid Google token' });
    }

    // Find existing user by googleId or email
    db.get(`SELECT * FROM users WHERE googleId = ? OR email = ?`, [googleId, email], (err, user) => {
      if (err) return res.status(500).json({ error: err.message });

      const userId = user ? user.id : uuidv4();
      const isNewUser = !user;

      if (isNewUser) {
        // Create new user from Google profile
        const username = name.replace(/\s+/g, '').toLowerCase() || email.split('@')[0];
        db.run(
          `INSERT INTO users (id, username, email, password_hash, googleId) VALUES (?, ?, ?, ?, ?)`,
          [userId, username, email, '', googleId],
          (insertErr) => {
            if (insertErr) return res.status(500).json({ error: insertErr.message });
            createSessionAndRespond(res, userId, { id: userId, username, email, googleId, picture });
          }
        );
      } else {
        // Update googleId if not set
        if (!user.googleId) {
          db.run(`UPDATE users SET googleId = ? WHERE id = ?`, [googleId, user.id], (updateErr) => {
            if (updateErr) return res.status(500).json({ error: updateErr.message });
            createSessionAndRespond(res, userId, { id: user.id, username: user.username, email: user.email, googleId, picture });
          });
        } else {
          createSessionAndRespond(res, userId, { id: user.id, username: user.username, email: user.email, googleId: user.googleId, picture });
        }
      }
    });
  } catch (err) {
    console.error('Google auth error:', err.message);
    if (err.response) {
      console.error('Google tokeninfo response:', err.response.status, err.response.data);
    }
    res.status(401).json({ error: 'Invalid Google token', detail: err.message });
  }
});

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

app.get('/api/stream/:trackId', authenticate, (req, res) => {
  db.get(`SELECT * FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });

    db.run(`UPDATE tracks SET playCount = playCount + 1, lastPlayed = CURRENT_TIMESTAMP WHERE id = ?`, [req.params.trackId]);
    db.run(`INSERT INTO recentlyPlayed (trackId) VALUES (?)`, [req.params.trackId]);
    recordPlayback(req.params.trackId, 'play', req.userId);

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

app.post('/api/tracks/:trackId/favorite', authenticate, (req, res) => {
  const { isFavorite } = req.body;
  if (isFavorite) {
    db.run(
      `INSERT OR IGNORE INTO user_favorites (id, userId, trackId) VALUES (?, ?, ?)`,
      [uuidv4(), req.userId, req.params.trackId],
      (err) => {
        if (err) return res.status(500).json({ error: err.message });
        recordPlayback(req.params.trackId, 'like', req.userId);
        res.json({ success: true, isFavorite: true });
      }
    );
  } else {
    db.run(
      `DELETE FROM user_favorites WHERE userId = ? AND trackId = ?`,
      [req.userId, req.params.trackId],
      (err) => {
        if (err) return res.status(500).json({ error: err.message });
        recordPlayback(req.params.trackId, 'dislike', req.userId);
        res.json({ success: true, isFavorite: false });
      }
    );
  }
});

app.get('/api/favorites', authenticate, (req, res) => {
  db.all(
    `SELECT t.* FROM tracks t JOIN user_favorites uf ON t.id = uf.trackId WHERE uf.userId = ? ORDER BY t.title`,
    [req.userId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

app.get('/api/recently-played', authenticate, (req, res) => {
  db.all(
    `SELECT DISTINCT t.* FROM tracks t
     JOIN playback_events pe ON t.id = pe.trackId
     WHERE pe.event = 'play' AND pe.userId = ?
     GROUP BY t.id
     ORDER BY MAX(pe.ts) DESC
     LIMIT 50`,
    [req.userId],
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
app.get('/api/play/:trackId', authenticate, (req, res) => {
  db.get(`SELECT * FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });

    db.run(`UPDATE tracks SET playCount = playCount + 1, lastPlayed = CURRENT_TIMESTAMP WHERE id = ?`, [req.params.trackId]);
    db.run(`INSERT INTO recentlyPlayed (trackId) VALUES (?)`, [req.params.trackId]);
    recordPlayback(req.params.trackId, 'play', req.userId);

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

// SKIP ENDPOINT
app.get('/api/skip/:trackId', authenticate, (req, res) => {
  recordPlayback(req.params.trackId, 'skip', req.userId);
  res.json({ success: true });
});

// RECENTS ENDPOINT
app.get('/api/recents', authenticate, (req, res) => {
  db.all(
    `SELECT DISTINCT t.* FROM tracks t
     JOIN playback_events pe ON t.id = pe.trackId
     WHERE pe.event = 'play' AND pe.userId = ?
     GROUP BY t.id
     ORDER BY MAX(pe.ts) DESC
     LIMIT 10`,
    [req.userId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

// SUGGESTIONS ENDPOINT (Taste-based: similar to recently played)
app.get('/api/suggestions', authenticate, (req, res) => {
  // 1. Get the user's recent tracks
  db.all(
    `SELECT DISTINCT t.* FROM tracks t
     JOIN playback_events pe ON t.id = pe.trackId
     WHERE pe.event = 'play' AND pe.userId = ?
     GROUP BY t.id
     ORDER BY MAX(pe.ts) DESC
     LIMIT 20`,
    [req.userId],
    (err, recentTracks) => {
      if (err) return res.status(500).json({ error: err.message });

      // 2. Build sets of genres/artists/albums from the recent tracks
      const recentIds = new Set();
      const genres = new Set();
      const artists = new Set();
      const albums = new Set();
      recentTracks.forEach(t => {
        recentIds.add(t.id);
        if (t.genre) genres.add(t.genre);
        if (t.artist) artists.add(t.artist);
        if (t.album) albums.add(t.album);
      });

      // 3. Get all tracks and pick those that match the taste sets,
      //    excluding the recent ones.
      db.all(`SELECT * FROM tracks`, (err, allTracks) => {
        if (err) return res.status(500).json({ error: err.message });

        const suggestions = allTracks.filter(t => !recentIds.has(t.id) &&
          (genres.has(t.genre) || artists.has(t.artist) || albums.has(t.album)));

        // If we don't have enough, fill with random tracks not in recents
        if (suggestions.length < 15) {
          const remaining = allTracks.filter(t => !recentIds.has(t.id) && !suggestions.includes(t));
          for (let i = 0; suggestions.length + remaining.length < 15 && i < remaining.length; i++) {
            suggestions.push(remaining[i]);
          }
        }

        res.json(suggestions.slice(0, 15));
      });
    }
  );
});

// YOUTUBE FAVORITES ENDPOINTS
app.get('/api/youtube-favorites', authenticate, (req, res) => {
  db.all(
    `SELECT * FROM user_youtube_favorites WHERE userId = ? ORDER BY addedAt DESC`,
    [req.userId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

app.post('/api/youtube-favorites', authenticate, (req, res) => {
  const { youtubeVideoId, title, artist, thumbnail } = req.body;
  if (!youtubeVideoId) return res.status(400).json({ error: 'youtubeVideoId required' });
  db.run(
    `INSERT OR IGNORE INTO user_youtube_favorites (id, userId, youtubeVideoId, title, artist, thumbnail) VALUES (?, ?, ?, ?, ?, ?)`,
    [uuidv4(), req.userId, youtubeVideoId, title || null, artist || null, thumbnail || null],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

app.delete('/api/youtube-favorites/:youtubeVideoId', authenticate, (req, res) => {
  db.run(
    `DELETE FROM user_youtube_favorites WHERE userId = ? AND youtubeVideoId = ?`,
    [req.userId, req.params.youtubeVideoId],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

// MOST PLAYED ENDPOINT
app.get('/api/user/most-played', authenticate, (req, res) => {
  db.all(
    `SELECT t.*, COUNT(pe.id) as playCount, MAX(pe.ts) as lastPlayedAt
     FROM tracks t
     JOIN playback_events pe ON t.id = pe.trackId
     WHERE pe.event = 'play' AND pe.userId = ?
     GROUP BY t.id
     ORDER BY playCount DESC, lastPlayedAt DESC
     LIMIT 20`,
    [req.userId],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

app.get('/api/health', (req, res) => { res.json({ status: 'ok' }); });
