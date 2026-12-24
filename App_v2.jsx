import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './App.css';

const API_URL = 'http://localhost:5000/api';

// Toast Notification Component
const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`toast toast-${type}`}>
      <span>{message}</span>
    </div>
  );
};

function App() {
  const [tracks, setTracks] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPlaylist, setCurrentPlaylist] = useState(null);
  const [playlistName, setPlaylistName] = useState('');
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [toast, setToast] = useState(null);
  const [view, setView] = useState('all'); // 'all', 'favorites', 'recently-played'
  const [stats, setStats] = useState(null);
  const [editingTrack, setEditingTrack] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const audioRef = useRef(null);

  // Load data on mount
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      await Promise.all([loadTracks(), loadPlaylists(), loadStats()]);
    } catch (err) {
      showToast('Error loading data', 'error');
    }
    setIsLoading(false);
  };

  const loadTracks = async () => {
    const res = await axios.get(`${API_URL}/tracks`);
    setTracks(res.data);
  };

  const loadPlaylists = async () => {
    const res = await axios.get(`${API_URL}/playlists`);
    setPlaylists(res.data);
  };

  const loadStats = async () => {
    const res = await axios.get(`${API_URL}/stats`);
    setStats(res.data);
  };

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      await axios.post(`${API_URL}/upload`, formData);
      await loadTracks();
      showToast(`✅ "${file.name}" uploaded successfully`);
      e.target.value = '';
    } catch (err) {
      showToast('Upload failed: ' + err.message, 'error');
    }
    setIsLoading(false);
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setView('all');
      await loadTracks();
      return;
    }

    setIsLoading(true);
    try {
      const res = await axios.get(`${API_URL}/search`, { params: { q: searchQuery } });
      setTracks(res.data);
    } catch (err) {
      showToast('Search error', 'error');
    }
    setIsLoading(false);
  };

  const createPlaylist = async () => {
    if (!playlistName.trim()) {
      showToast('Enter a playlist name', 'error');
      return;
    }

    try {
      await axios.post(`${API_URL}/playlists`, { name: playlistName });
      await loadPlaylists();
      setPlaylistName('');
      showToast('📁 Playlist created!');
    } catch (err) {
      showToast('Failed to create playlist', 'error');
    }
  };

  const addToPlaylist = async (trackId) => {
    if (!currentPlaylist) {
      showToast('Select a playlist first', 'error');
      return;
    }

    try {
      await axios.post(`${API_URL}/playlists/${currentPlaylist.id}/add`, { trackId });
      showToast('✅ Track added to playlist!');
    } catch (err) {
      showToast('Failed to add track', 'error');
    }
  };

  const removeFromPlaylist = async (trackId) => {
    if (!currentPlaylist) return;

    try {
      await axios.delete(`${API_URL}/playlists/${currentPlaylist.id}/remove/${trackId}`);
      await loadPlaylistTracks();
      showToast('Track removed');
    } catch (err) {
      showToast('Error removing track', 'error');
    }
  };

  const loadPlaylistTracks = async () => {
    if (!currentPlaylist) return;
    const res = await axios.get(`${API_URL}/playlists/${currentPlaylist.id}/tracks`);
    setTracks(res.data);
  };

  const deletePlaylist = async (playlistId) => {
    if (!window.confirm('Delete this playlist?')) return;

    try {
      await axios.delete(`${API_URL}/playlists/${playlistId}`);
      await loadPlaylists();
      setCurrentPlaylist(null);
      showToast('Playlist deleted');
    } catch (err) {
      showToast('Failed to delete playlist', 'error');
    }
  };

  const deleteTrack = async (trackId) => {
    if (!window.confirm('Delete this track? (Cannot be undone)')) return;

    try {
      await axios.delete(`${API_URL}/tracks/${trackId}`);
      await loadTracks();
      setCurrentTrack(null);
      await loadStats();
      showToast('Track deleted');
    } catch (err) {
      showToast('Failed to delete track', 'error');
    }
  };

  const toggleFavorite = async (trackId, isFav) => {
    try {
      await axios.post(`${API_URL}/tracks/${trackId}/favorite`, { isFavorite: !isFav });
      setTracks(tracks.map(t => t.id === trackId ? { ...t, isFavorite: !isFav } : t));
      showToast(!isFav ? '❤️ Added to favorites' : 'Removed from favorites');
    } catch (err) {
      showToast('Error updating favorite', 'error');
    }
  };

  const loadFavorites = async () => {
    setView('favorites');
    setIsLoading(true);
    try {
      const res = await axios.get(`${API_URL}/favorites`);
      setTracks(res.data);
    } catch (err) {
      showToast('Error loading favorites', 'error');
    }
    setIsLoading(false);
  };

  const loadRecentlyPlayed = async () => {
    setView('recently-played');
    setIsLoading(true);
    try {
      const res = await axios.get(`${API_URL}/recently-played`);
      setTracks(res.data);
    } catch (err) {
      showToast('Error loading recently played', 'error');
    }
    setIsLoading(false);
  };

  const playTrack = (track) => {
    setCurrentTrack(track);
    setIsPlaying(true);
  };

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const formatTime = (seconds) => {
    if (!seconds || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getDisplayTracks = () => {
    if (currentPlaylist && view === 'all') {
      return tracks.filter(t => t.id); // Show playlist tracks
    }
    return tracks;
  };

  return (
    <div className="App">
      <header className="header">
        <h1>🎵 My Music Library</h1>
        <p>Your personal, ad-free music collection</p>
      </header>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="container">
        {/* Sidebar */}
        <aside className="sidebar">
          <div className="section">
            <h3>Upload</h3>
            <input type="file" accept="audio/*" onChange={handleUpload} className="file-input" />
          </div>

          <div className="section">
            <h3>Quick View</h3>
            <button className={`view-btn ${view === 'all' ? 'active' : ''}`} onClick={() => { setView('all'); setCurrentPlaylist(null); loadTracks(); }}>📚 All Music</button>
            <button className="view-btn" onClick={loadFavorites}>❤️ Favorites</button>
            <button className="view-btn" onClick={loadRecentlyPlayed}>⏱️ Recently Played</button>
          </div>

          <div className="section">
            <h3>New Playlist</h3>
            <input type="text" value={playlistName} onChange={(e) => setPlaylistName(e.target.value)} placeholder="Name..." className="input" />
            <button onClick={createPlaylist} className="btn btn-primary">Create</button>
          </div>

          <div className="section">
            <h3>Playlists ({playlists.length})</h3>
            <div className="playlist-list">
              {playlists.map((p) => (
                <div key={p.id} className="playlist-item">
                  <button className={`playlist-btn ${currentPlaylist?.id === p.id ? 'active' : ''}`} onClick={() => { setCurrentPlaylist(p); setView('all'); loadPlaylistTracks(); }}>
                    {p.name}
                  </button>
                  <button className="btn-delete" onClick={() => deletePlaylist(p.id)}>✕</button>
                </div>
              ))}
            </div>
          </div>

          {stats && (
            <div className="section stats">
              <h3>Library Stats</h3>
              <p>📂 {stats.totalTracks} tracks</p>
              <p>⏱️ {formatTime(stats.totalDuration)}</p>
              <p>📁 {stats.totalPlaylists} playlists</p>
            </div>
          )}
        </aside>

        {/* Main Content */}
        <main className="main-content">
          {/* Search */}
          <div className="search-bar">
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && handleSearch()} placeholder="Search..." className="search-input" />
            <button onClick={handleSearch} className="btn btn-primary">Search</button>
          </div>

          {/* Now Playing */}
          {currentTrack && (
            <div className="now-playing">
              <div className="track-info">
                <h4>{currentTrack.title}</h4>
                <p>{currentTrack.artist}</p>
              </div>
              <div className="player">
                <input type="range" min="0" max={duration} value={currentTime} onChange={(e) => { audioRef.current.currentTime = e.target.value; }} className="progress-bar" />
                <div className="time-display">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(currentTrack.duration)}</span>
                </div>
                <div className="controls">
                  <button onClick={togglePlay} className="btn-play">{isPlaying ? '⏸' : '▶'}</button>
                  <input type="range" min="0" max="1" step="0.1" value={volume} onChange={(e) => { setVolume(e.target.value); audioRef.current.volume = e.target.value; }} className="volume-slider" />
                </div>
              </div>
              <audio ref={audioRef} src={`${API_URL}/stream/${currentTrack.id}`} onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)} onLoadedMetadata={(e) => setDuration(e.target.duration)} onEnded={() => setIsPlaying(false)} />
            </div>
          )}

          {/* Tracks Grid */}
          <div className="tracks-section">
            <h3>{currentPlaylist ? currentPlaylist.name : view === 'favorites' ? '❤️ Favorites' : view === 'recently-played' ? '⏱️ Recently Played' : 'All Tracks'} ({getDisplayTracks().length})</h3>
            {isLoading ? <p className="loading">Loading...</p> : getDisplayTracks().length === 0 ? <p className="empty">No tracks found</p> : (
              <div className="tracks-grid">
                {getDisplayTracks().map((track) => (
                  <div key={track.id} className="track-card">
                    <div className="track-header">
                      <button onClick={() => playTrack(track)} className="btn-play-small">▶</button>
                      <div className="track-title">
                        <h4>{track.title}</h4>
                        <p>{track.artist}</p>
                      </div>
                      <button onClick={() => toggleFavorite(track.id, track.isFavorite)} className="btn-fav">{track.isFavorite ? '❤️' : '🤍'}</button>
                    </div>
                    <p className="track-album">{track.album}</p>
                    <p className="track-meta">{formatTime(track.duration)} • {track.playCount} plays</p>
                    <div className="track-actions">
                      {currentPlaylist ? (
                        <button onClick={() => removeFromPlaylist(track.id)} className="btn btn-danger">Remove</button>
                      ) : (
                        <button onClick={() => addToPlaylist(track.id)} className="btn btn-secondary">Add</button>
                      )}
                      <button onClick={() => deleteTrack(track.id)} className="btn btn-danger">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
