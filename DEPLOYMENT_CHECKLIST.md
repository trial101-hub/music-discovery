# 🚀 Music Library App - Deployment Checklist

## Pre-Deployment

### System Requirements
- [ ] Node.js v14+ installed (`node --version`)
- [ ] npm v6+ installed (`npm --version`)
- [ ] Git installed (optional, for version control)
- [ ] At least 1GB free disk space
- [ ] Modern browser (Chrome, Firefox, Safari, Edge)

### Verify Installation
```bash
node --version    # Should show v14.0.0 or higher
npm --version     # Should show 6.0.0 or higher
```

---

## Step 1: Backend Setup

### 1.1 Create Project Structure
```bash
# Create main folder
mkdir music-library-app
cd music-library-app

# Create backend subfolder
mkdir backend
cd backend

# Create uploads folder
mkdir uploads
```

### 1.2 Create package.json
Create file: `backend/package.json`
```json
{
  "name": "music-library-backend",
  "version": "2.0.0",
  "description": "Personal music library server",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "express-fileupload": "^1.4.0",
    "sqlite3": "^5.1.6",
    "music-metadata": "^8.1.0",
    "cors": "^2.8.5",
    "dotenv": "^16.0.3",
    "uuid": "^9.0.0"
  },
  "devDependencies": {
    "nodemon": "^2.0.22"
  }
}
```

- [ ] File created

### 1.3 Copy Server Code
- [ ] Copy `server_v2.js` content
- [ ] Save as `backend/server.js` in your project

### 1.4 Install Dependencies
```bash
cd backend
npm install
```

- [ ] Installation successful (no errors)
- [ ] `node_modules` folder created
- [ ] `package-lock.json` created

### 1.5 Verify Backend
```bash
npm start
```

Expected output:
```
✅ Connected to SQLite
🎵 Music Library API running on http://localhost:5000
```

- [ ] Backend running without errors
- [ ] No "port already in use" errors
- [ ] Can see the two lines above

---

## Step 2: Frontend Setup

### 2.1 Create React App
Open **NEW TERMINAL** window:
```bash
cd music-library-app
npx create-react-app frontend
```

- [ ] React app created successfully
- [ ] `frontend` folder created
- [ ] No errors during creation

### 2.2 Install Additional Dependencies
```bash
cd frontend
npm install axios
```

- [ ] axios installed
- [ ] No dependency conflicts

### 2.3 Replace Files
- [ ] Copy `App_v2.jsx` → `frontend/src/App.jsx` (replace existing)
- [ ] Copy `App_v2.css` → `frontend/src/App.css` (replace existing)

### 2.4 Start Frontend
```bash
npm start
```

Expected output:
```
Compiled successfully!
You can now view music-library-frontend in the browser.
Local: http://localhost:3000
```

- [ ] Frontend compiles without errors
- [ ] Browser opens automatically
- [ ] App visible at http://localhost:3000
- [ ] Sidebar visible on left
- [ ] Search bar visible
- [ ] No red errors in console

---

## Step 3: Verify Both Services

### 3.1 Check Backend is Running
- [ ] Terminal 1: Backend still running (no errors)
- [ ] Can see "🎵 Music Library API running on http://localhost:5000"

### 3.2 Check Frontend is Running
- [ ] Terminal 2: Frontend still running
- [ ] Browser shows app at http://localhost:3000
- [ ] No red errors in browser console (F12)

### 3.3 Test Connection
In browser console (F12):
```javascript
fetch('http://localhost:5000/api/tracks').then(r => r.json()).then(d => console.log(d))
```

- [ ] Response shows `[]` (empty array) - Connection working!

---

## Step 4: First Test Run

### 4.1 Upload a Song
- [ ] Find an MP3/FLAC file on your computer
- [ ] Click "Upload" button in sidebar
- [ ] Select the file
- [ ] Wait for "✅ Track uploaded" notification
- [ ] Track appears in grid

### 4.2 Search
- [ ] Enter song title in search box
- [ ] Click "Search"
- [ ] Result appears

### 4.3 Create Playlist
- [ ] Enter name: "Test Playlist"
- [ ] Click "Create"
- [ ] Appears in Playlists section

### 4.4 Add to Playlist
- [ ] Select "Test Playlist" from sidebar
- [ ] Click "+ Add" on track
- [ ] Notification shows "Track added to playlist"

### 4.5 Play Music
- [ ] Click ▶️ on any track
- [ ] Player appears at top
- [ ] Click Play button
- [ ] Should hear audio (check volume)

### 4.6 Test Favorites
- [ ] Click ❤️ on a track
- [ ] Should turn red
- [ ] Click "❤️ Favorites" in sidebar
- [ ] Only favorited tracks show

---

## Troubleshooting During Setup

### Backend Won't Start
```
Error: Port 5000 already in use
```
**Solution:** 
```bash
# Change port in server.js line 5
const PORT = 5001;
```

### npm install Fails
```
npm ERR! code ERESOLVE
```
**Solution:**
```bash
npm install --legacy-peer-deps
```

### React App Won't Compile
```
Module not found: Can't resolve 'axios'
```
**Solution:**
```bash
cd frontend
npm install axios
npm start
```

### Audio Won't Play
1. Check browser volume (not muted)
2. Check system volume
3. Try different audio format (MP3 safest)
4. Open browser console (F12) for errors

### "Cannot find module" Error
**Solution:**
```bash
# In that folder (backend or frontend)
rm -rf node_modules
npm install
```

---

## Post-Deployment

### 4.7 Load Your Music
- [ ] Upload 5-10 songs to test
- [ ] Verify metadata extraction
- [ ] Create a "Favorites" playlist
- [ ] Add songs to it
- [ ] Test search functionality

### 4.8 Access Notes
- **Local only**: Can access from this computer only
- **Same network**: Access from other devices:
  - Replace `localhost` with your machine IP
  - Find IP: `ipconfig` (Windows) or `ifconfig` (Mac/Linux)
  - Access at: `http://YOUR_IP:3000`

---

## Daily Usage

### Start the App
1. Terminal 1: `cd music-library-app/backend && npm start`
2. Terminal 2: `cd music-library-app/frontend && npm start`
3. Wait for "🎵 Music Library API..." and app to open in browser

### Stop the App
1. Terminal 1: Press `Ctrl+C`
2. Terminal 2: Press `Ctrl+C`

### Keep Backend Running
If you want frontend-only development:
1. Keep backend running
2. Frontend can restart without stopping backend

---

## File Structure (After Setup)

```
music-library-app/
├── backend/
│   ├── server.js              ✅ Copied
│   ├── package.json           ✅ Created
│   ├── package-lock.json      ✅ Auto-created
│   ├── node_modules/          ✅ Auto-created
│   ├── music_library.db       ✅ Auto-created on first run
│   └── uploads/               ✅ Auto-created
│       └── [your music files]
│
└── frontend/
    ├── public/
    │   └── index.html
    ├── src/
    │   ├── App.jsx            ✅ Replaced with App_v2.jsx
    │   ├── App.css            ✅ Replaced with App_v2.css
    │   ├── index.js
    │   └── index.css
    ├── package.json           ✅ Modified (axios added)
    ├── package-lock.json      ✅ Auto-created
    └── node_modules/          ✅ Auto-created
```

---

## Success Checklist ✅

- [ ] Backend running at `http://localhost:5000`
- [ ] Frontend running at `http://localhost:3000`
- [ ] Can upload music files
- [ ] Metadata displays correctly
- [ ] Can search tracks
- [ ] Can create playlists
- [ ] Can add/remove tracks from playlists
- [ ] Can play audio
- [ ] Volume control works
- [ ] Progress bar works
- [ ] Favorites work
- [ ] No console errors (F12)

---

## Next Steps

1. **Upload your music collection** (50+ songs recommended)
2. **Organize into playlists**
3. **Test all features thoroughly**
4. **Plan Phase 3 upgrades:**
   - Cloud storage (AWS S3)
   - Mobile app (React Native)
   - Desktop app (Electron)

---

## Need Help?

1. **Check this checklist** — Did you complete all steps?
2. **Check terminal output** — Any error messages?
3. **Check browser console** (F12) — Any red errors?
4. **Restart services** — Stop both and start again
5. **Reset database** — `rm backend/music_library.db` and restart

---

**You're deployed!** 🎉

Your music library is ready. Start uploading and enjoying ad-free streaming.

---

**Last Updated:** Dec 23, 2026
**Version:** 2.0.0
