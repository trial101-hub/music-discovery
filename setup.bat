@echo off
REM Music Library App - Setup Script (Windows)

echo.
echo ====================================
echo   Music Library App - Setup
echo ====================================
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found!
    echo Please install Node.js from https://nodejs.org
    echo.
    pause
    exit /b 1
)

echo OK: Node.js installed
node --version
echo.

REM Create project directory
if not exist "music-library-app" mkdir music-library-app
cd music-library-app

REM Backend setup
echo.
echo ========================================
echo   Step 1: Setting up Backend
echo ========================================
echo.

if not exist "backend" mkdir backend
if not exist "backend\uploads" mkdir backend\uploads
cd backend

REM Create package.json
echo Creating package.json...
(
echo {
echo   "name": "music-library-backend",
echo   "version": "2.0.0",
echo   "description": "Personal music library server",
echo   "main": "server.js",
echo   "scripts": {
echo     "start": "node server.js",
echo     "dev": "nodemon server.js"
echo   },
echo   "dependencies": {
echo     "express": "^4.18.2",
echo     "express-fileupload": "^1.4.0",
echo     "sqlite3": "^5.1.6",
echo     "music-metadata": "^8.1.0",
echo     "cors": "^2.8.5",
echo     "dotenv": "^16.0.3",
echo     "uuid": "^9.0.0"
echo   },
echo   "devDependencies": {
echo     "nodemon": "^2.0.22"
echo   }
echo }
) > package.json

echo OK: package.json created
echo.
echo Installing dependencies (this may take 2-3 minutes)...
call npm install

if errorlevel 1 (
    echo ERROR: npm install failed!
    pause
    exit /b 1
)

echo.
echo ========================================
echo   Backend Setup Complete!
echo ========================================
echo.
echo Next steps:
echo.
echo 1. Copy these files to backend folder:
echo    - server_v2.js (rename to server.js)
echo.
echo 2. Start backend:
echo    npm start
echo.
echo 3. In a NEW terminal window, run:
echo    cd music-library-app
echo    npx create-react-app frontend
echo    cd frontend
echo    npm install axios
echo    npm start
echo.
echo.
pause
