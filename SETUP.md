# 🎵 Music Library App - Setup & Installation Guide

## Overview
Personal, ad-free music streaming app. Upload your own music, create playlists, and stream locally.

**Features:**
- ✅ Upload MP3, FLAC, WAV, and other audio formats
- ✅ Auto-extract metadata (title, artist, album, duration)
- ✅ Create unlimited playlists
- ✅ Search by title, artist, or album
- ✅ Ad-free playback
- ✅ No licensing issues (your music, your library)

---

## Prerequisites

You need:
1. **Node.js** (v14+) - Download: https://nodejs.org
2. **npm** (comes with Node.js)
3. **Git** (optional, for version control)

**Check if installed:**
```bash
node --version
npm --version
```

---

## Installation

### Step 1: Set Up Backend

```bash
# Navigate to backend directory
cd music-library-app/backend

# Install dependencies
npm install

# Start the server
npm start
```

Expected output:
```
🎵 Music Library API running on http://localhost:5000
Connected to SQLite
```

✅ Backend is running. Leave this terminal open.

---

### Step 2: Set Up Frontend (New Terminal)

```bash
# Open a NEW terminal window
# Navigate to frontend directory
cd music-library-app/frontend

# Install dependencies
npm install

# Start the React app
npm start
```

Expected output:
```
Compiled successfully!
You can now view music-library-frontend in the browser.
Local: http://localhost:3000
```

The app should automatically open in your browser at `http://localhost:3000`

---

## Usage

### Upload Music
1. Click the file input under "Upload Music" in the left sidebar
2. Select an MP3, FLAC, WAV, or other audio file
3. File uploads and metadata is auto-extracted
4. Track appears in "All Tracks" section

### Create Playlist
1. Enter a playlist name in the "Create Playlist" section
2. Click "Create"
3. Playlist appears in the left sidebar

### Add Tracks to Playlist
1. Select a playlist from the sidebar
2. Find a track in the grid
3. Click "+ Add to Playlist"
4. Track is added (view by clicking the playlist name)

### Search Music
1. Enter search query (title, artist, or album)
2. Click "Search" or press Enter
3. Results filter in real-time

### Play Music
1. Click the ▶ button on any track card
2. Player appears at the top showing current track
3. Click ▶ Play or ⏸ Pause to control playback

---

## File Structure

```
music-library-app/
├── backend/
│   ├── server.js           # Express API server
│   ├── package.json        # Node dependencies
│   ├── music_library.db    # SQLite database (auto-created)
│   └── uploads/            # Uploaded music files
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx         # Main React component
│   │   ├── App.css         # Styling
│   │   └── index.js        # React entry point
│   ├── public/
│   │   └── index.html      # HTML template
│   └── package.json        # React dependencies
│
└── uploads/                # Music storage directory
```

---

## API Endpoints

### Tracks
- `POST /api/upload` - Upload a track
- `GET /api/tracks` - Get all tracks
- `GET /api/search?q=query` - Search tracks
- `GET /api/stream/:trackId` - Stream audio

### Playlists
- `POST /api/playlists` - Create playlist
- `GET /api/playlists` - Get all playlists
- `POST /api/playlists/:playlistId/add` - Add track to playlist
- `GET /api/playlists/:playlistId/tracks` - Get playlist tracks
- `DELETE /api/playlists/:playlistId/remove/:trackId` - Remove track
- `DELETE /api/playlists/:playlistId` - Delete playlist

---

## Troubleshooting

### "Cannot find module" errors
```bash
# Make sure you ran npm install in both directories
cd backend
npm install
cd ../frontend
npm install
```

### Port 5000 or 3000 already in use
```bash
# Change port in server.js (line 5)
const PORT = 5001;  // Try 5001, 5002, etc.

# Or stop the conflicting process
# Windows: netstat -ano | findstr :5000
# Mac/Linux: lsof -i :5000
```

### Audio won't play
- Ensure the backend is running (`http://localhost:5000` accessible)
- Check browser console (F12) for errors
- Try a different audio format (MP3 usually works best)

### Database errors
```bash
# Delete the database and restart
rm backend/music_library.db
npm start
```

---

## Next Steps / Future Features

### Phase 2 (Coming Soon)
- [ ] Mobile app (React Native)
- [ ] Offline sync to mobile
- [ ] Cloud storage (AWS S3)
- [ ] User authentication
- [ ] Family sharing
- [ ] Advanced search filters (by date, duration, etc.)
- [ ] Shuffle/repeat controls
- [ ] Queue management
- [ ] Keyboard shortcuts
- [ ] Dark mode

### Phase 3 (Monetization)
- [ ] Storage tiers (Free 5GB, Pro 100GB, Max 1TB)
- [ ] Premium features ($5-15/mo)
- [ ] Desktop app (Electron)
- [ ] Self-hosted option

---

## Development

### Add a new feature
1. Modify `backend/server.js` for new API endpoint
2. Update `frontend/src/App.jsx` to call new endpoint
3. Test in browser

### Database schema
Check `server.js` for table definitions (tracks, playlists, playlistTracks)

---

## Support

For issues or questions:
1. Check browser console (F12) for errors
2. Check backend terminal for logs
3. Verify both servers are running
4. Try restarting both services

---

## License

Personal use. Build on it, modify it, make it yours.

**Happy listening! 🎵**
