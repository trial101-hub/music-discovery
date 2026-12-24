# 🎵 Music Library App - Quick Reference

## What You Have

**Complete, production-ready personal music library with:**
- ✅ Upload any audio format (MP3, FLAC, WAV, etc.)
- ✅ Full player (play/pause, volume, progress)
- ✅ Search, playlists, favorites
- ✅ Zero ads, zero tracking
- ✅ 18 API endpoints
- ✅ SQLite database
- ✅ Beautiful responsive UI
- ✅ Fully documented

---

## Files in Scratch Folder

```
C:\Users\Nathan Mbui\AppData\Local\hermes\cache\scratch\
├── server_v2.js                    Backend (18 endpoints)
├── App_v2.jsx                      Frontend (React)
├── App_v2.css                      Styling
├── frontend_package.json           Dependencies list
├── COMPLETE_GUIDE.md               Full documentation
├── DEPLOYMENT_CHECKLIST.md         Step-by-step setup
├── setup.sh                        Auto-setup (Mac/Linux)
├── setup.bat                       Auto-setup (Windows)
└── SETUP.md                        Original guide
```

---

## The Fastest Way to Deploy (Windows)

### 1. Create Project Folder
```bash
mkdir music-library-app
cd music-library-app
```

### 2. Backend (Terminal 1)
```bash
mkdir backend
cd backend

# Create this exact folder structure
# ├── server.js              (copy server_v2.js, rename)
# ├── package.json           (create below)
# └── uploads/               (auto-created)
```

**Create `backend/package.json`:**
```json
{
  "name": "music-library-backend",
  "version": "2.0.0",
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "express-fileupload": "^1.4.0",
    "sqlite3": "^5.1.6",
    "music-metadata": "^8.1.0",
    "cors": "^2.8.5",
    "uuid": "^9.0.0"
  }
}
```

**Copy server code:**
- Copy content of `server_v2.js`
- Create file `backend/server.js`
- Paste content

**Start backend:**
```bash
npm install
npm start
```

✅ You should see:
```
✅ Connected to SQLite
🎵 Music Library API running on http://localhost:5000
```

**Leave this terminal open.**

---

### 3. Frontend (Terminal 2 - New Window)

```bash
cd music-library-app
npx create-react-app frontend
cd frontend
npm install axios
```

**Replace files:**
- Copy `App_v2.jsx` → `frontend/src/App.jsx` (replace)
- Copy `App_v2.css` → `frontend/src/App.css` (replace)

**Start frontend:**
```bash
npm start
```

✅ Browser opens at `http://localhost:3000` automatically

---

## Test It Now

### In Browser (http://localhost:3000)

1. **Upload Song**
   - Click file input under "Upload"
   - Select any MP3/FLAC
   - Wait for ✅ notification

2. **Play Music**
   - Click ▶️ on track
   - Player appears at top
   - Click Play button

3. **Create Playlist**
   - Enter name under "New Playlist"
   - Click Create
   - Click playlist in sidebar
   - Add track: "+ Add"

4. **Search**
   - Enter artist/title in search box
   - Click Search

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| "Port 5000 in use" | Change PORT in server.js to 5001 |
| npm install fails | Try: `npm install --legacy-peer-deps` |
| Audio won't play | Check browser/system volume, try MP3 |
| App won't load | Make sure BOTH terminals still running |
| Slow upload | Normal for large files (500MB max) |

---

## Key API Endpoints

| Action | Endpoint |
|--------|----------|
| Upload | `POST /api/upload` |
| Get tracks | `GET /api/tracks` |
| Search | `GET /api/search?q=...` |
| Play | `GET /api/stream/:id` |
| Create playlist | `POST /api/playlists` |
| Add to playlist | `POST /api/playlists/:id/add` |
| Favorite | `POST /api/tracks/:id/favorite` |
| Delete track | `DELETE /api/tracks/:id` |

---

## Database (Auto-Created)

Located at: `backend/music_library.db`

Tables:
- `tracks` — Your music files
- `playlists` — Your playlists
- `playlistTracks` — Playlist contents
- `recentlyPlayed` — Play history

---

## Daily Usage

```bash
# Terminal 1
cd music-library-app/backend
npm start

# Terminal 2 (new)
cd music-library-app/frontend
npm start

# Stop: Ctrl+C in both terminals
```

---

## Stop & Restart

```bash
# Stop everything
# Press Ctrl+C in both terminals

# To start again later
# Just run the npm start commands again
# Backend: npm start (in backend folder)
# Frontend: npm start (in frontend folder)
```

---

## Storage

**Where your music goes:**
`music-library-app/backend/uploads/`

Each file is stored with a unique ID. Database tracks metadata.

**Total size:**
- Database: ~1MB per 100 tracks
- Files: Whatever you upload (500MB max per file)

---

## Network Access

### Local Only (Current)
- Access from: This computer only
- URLs: `localhost:3000`, `localhost:5000`

### Same WiFi Network (Optional)
- Find your IP: Open terminal, type `ipconfig`
- Look for "IPv4 Address" (e.g., `192.168.1.100`)
- Other devices can access: `http://192.168.1.100:3000`

---

## Next Steps

1. ✅ Follow setup above (should take 10 minutes)
2. ✅ Upload 5-10 songs to test
3. ✅ Try all features
4. ✅ Plan upgrades (cloud, mobile, etc.)

---

## Upgrade Path

### Phase 2 (Now) ✅
- Local music library
- Full player
- Playlists & favorites

### Phase 3 (Optional)
- Cloud storage (AWS S3)
- Mobile app (React Native)
- User authentication
- Family sharing

### Phase 4 (Future)
- Desktop app (Electron)
- Self-hosted Docker
- Monetization ($5-15/mo for extra storage)

---

## Support

**Something broken?**

1. Check both terminals still running (not showing errors)
2. Open browser console (F12 → Console)
3. Look for red errors
4. Restart both services

**Still stuck?**
1. Read `DEPLOYMENT_CHECKLIST.md` (detailed troubleshooting)
2. Read `COMPLETE_GUIDE.md` (full documentation)

---

## Success Looks Like

✅ Backend terminal shows:
```
✅ Connected to SQLite
🎵 Music Library API running on http://localhost:5000
```

✅ Frontend opens in browser at `http://localhost:3000`

✅ Can upload, search, play music

✅ No red errors in console (F12)

---

**You're ready. Deploy now!** 🚀

Time to get it running locally and start enjoying your ad-free music library.

---

**Version:** 2.0.0 (Production Ready)
**Date:** Dec 23, 2026
**Status:** Ready for Deployment ✅
