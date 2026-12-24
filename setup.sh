#!/bin/bash
# Music Library App - Setup Script (macOS/Linux)

echo "🎵 Music Library App - Setup"
echo "=============================="

# Create project directory
mkdir -p music-library-app
cd music-library-app

# Backend setup
echo ""
echo "📦 Setting up Backend..."
mkdir -p backend/uploads
cd backend

# Create package.json
cat > package.json << 'EOF'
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
EOF

echo "✅ Backend package.json created"
echo ""
echo "📥 Installing backend dependencies..."
npm install

echo ""
echo "✅ Backend ready!"
echo ""
echo "To start backend, run:"
echo "  cd backend"
echo "  npm start"
echo ""
echo "Frontend setup:"
echo "  In a new terminal:"
echo "  cd music-library-app"
echo "  npx create-react-app frontend"
echo "  cd frontend"
echo "  npm install axios"
echo "  npm start"
