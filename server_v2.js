const express = require('express');
const fileUpload = require('express-fileupload');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { parseFile } = require('music-metadata');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(fileUpload({ limits: { fileSize: 500 * 1024 * 1024 } })); // 500MB max

// Database setup
const db = new sqlite3.Database('./music_library.db', (err) => {
  if (err) console.error('DB Error:', err);
  else console.log('✅ Connected to SQLite');
});

// Initialize database tables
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
      CREATE TABLE IF NOT EXISTS stats (
        totalTracks INTEGER DEFAULT 0,
        totalPlaylists INTEGER DEFAULT 0,
        totalPlaytime INTEGER DEFAULT 0,
        lastUpdated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
  });
};

initDB();

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Utility: Format file size
const formatFileSize = (bytes) => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
};

// Routes

// 1. Upload track
app.post('/api/upload', async (req, res) => {
  try {
    if (!req.files || !req.files.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const file = req.files.file;
    const fileId = uuidv4();
    const filename = `${fileId}-${file.name}`;
    const filePath = path.join(uploadsDir, filename);

    // Save file
    await file.mv(filePath);
    const fileSize = fs.statSync(filePath).size;

    // Extract metadata
    let metadata = { title: file.name, artist: 'Unknown', album: 'Unknown', duration: 0 };
    try {
      const meta = await parseFile(filePath);
      metadata = {
        title: meta.common.title || file.name.replace(/\.[^/.]+$/, ''),
        artist: meta.common.artist || 'Unknown',
        album: meta.common.album || 'Unknown',
        duration: Math.round(meta.format.duration || 0)
      };
    } catch (metaErr) {
      console.log('⚠️ Metadata extraction skipped');
    }

    // Store in database
    db.run(
      `INSERT INTO tracks (id, filename, title, artist, album, duration, filePath, fileSize)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [fileId, filename, metadata.title, metadata.artist, metadata.album, metadata.duration, filePath, fileSize],
      (err) => {
        if (err) {
          fs.unlinkSync(filePath);
          return res.status(500).json({ error: 'Database error', details: err.message });
        }
        res.json({
          id: fileId,
          ...metadata,
          fileSize,
          filename
        });
      }
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get all tracks
app.get('/api/tracks', (req, res) => {
  db.all(`SELECT * FROM tracks ORDER BY uploadedAt DESC`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

// 3. Get track by ID
app.get('/api/tracks/:trackId', (req, res) => {
  db.get(`SELECT * FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });
    res.json(row);
  });
});

// 4. Search tracks
app.get('/api/search', (req, res) => {
  const query = `%${req.query.q}%`;
  db.all(
    `SELECT * FROM tracks WHERE title LIKE ? OR artist LIKE ? OR album LIKE ? ORDER BY title`,
    [query, query, query],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

// 5. Stream track
app.get('/api/stream/:trackId', (req, res) => {
  db.get(`SELECT * FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });

    // Update play count and recently played
    db.run(`UPDATE tracks SET playCount = playCount + 1, lastPlayed = CURRENT_TIMESTAMP WHERE id = ?`, [req.params.trackId]);
    db.run(`INSERT INTO recentlyPlayed (trackId) VALUES (?)`, [req.params.trackId]);

    const filePath = row.filePath;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.sendFile(filePath);
  });
});

// 6. Toggle favorite
app.post('/api/tracks/:trackId/favorite', (req, res) => {
  const { isFavorite } = req.body;
  db.run(
    `UPDATE tracks SET isFavorite = ? WHERE id = ?`,
    [isFavorite ? 1 : 0, req.params.trackId],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

// 7. Get favorites
app.get('/api/favorites', (req, res) => {
  db.all(`SELECT * FROM tracks WHERE isFavorite = 1 ORDER BY title`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

// 8. Get recently played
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

// 9. Delete track
app.delete('/api/tracks/:trackId', (req, res) => {
  db.get(`SELECT filePath FROM tracks WHERE id = ?`, [req.params.trackId], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'Track not found' });

    // Delete from playlists
    db.run(`DELETE FROM playlistTracks WHERE trackId = ?`, [req.params.trackId]);

    // Delete from database
    db.run(`DELETE FROM tracks WHERE id = ?`, [req.params.trackId], (err) => {
      if (err) return res.status(500).json({ error: err.message });

      // Delete file
      try {
        if (fs.existsSync(row.filePath)) {
          fs.unlinkSync(row.filePath);
        }
      } catch (e) {
        console.error('File deletion error:', e);
      }

      res.json({ success: true });
    });
  });
});

// 10. Update track metadata
app.put('/api/tracks/:trackId', (req, res) => {
  const { title, artist, album } = req.body;
  db.run(
    `UPDATE tracks SET title = ?, artist = ?, album = ? WHERE id = ?`,
    [title, artist, album, req.params.trackId],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
});

// 11. Create playlist
app.post('/api/playlists', (req, res) => {
  const { name, description } = req.body;
  if (!name || name.trim().length === 0) {
    return res.status(400).json({ error: 'Playlist name required' });
  }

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

// 12. Get all playlists
app.get('/api/playlists', (req, res) => {
  db.all(`SELECT * FROM playlists ORDER BY createdAt DESC`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

// 13. Get playlist with track count
app.get('/api/playlists/:playlistId', (req, res) => {
  db.get(
    `SELECT p.*, COUNT(pt.trackId) as trackCount FROM playlists p
     LEFT JOIN playlistTracks pt ON p.id = pt.playlistId
     WHERE p.id = ? GROUP BY p.id`,
    [req.params.playlistId],
    (err, row) => {
      if (err || !row) return res.status(404).json({ error: 'Playlist not found' });
      res.json(row);
    }
  );
});

// 14. Add track to playlist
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

// 15. Get playlist tracks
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

// 16. Remove track from playlist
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

// 17. Delete playlist
app.delete('/api/playlists/:playlistId', (req, res) => {
  db.run(
    `DELETE FROM playlistTracks WHERE playlistId = ?`,
    [req.params.playlistId],
    (err1) => {
      if (err1) return res.status(500).json({ error: err1.message });

      db.run(
        `DELETE FROM playlists WHERE id = ?`,
        [req.params.playlistId],
        (err2) => {
          if (err2) return res.status(500).json({ error: err2.message });
          res.json({ success: true });
        }
      );
    }
  );
});

// 18. Get library stats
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
          totalDuration: row3.totalDuration || 0,
          totalSize: 0 // Can calculate from fileSize
        });
      });
    });
  });
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\n🎵 Music Library API running on http://localhost:${PORT}\n`);
});
