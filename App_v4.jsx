import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './App.css';

const API_URL = 'http://localhost:5000/api';

const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);
  return <div className={`toast toast-${type}`}><span>{message}</span></div>;
};

// Detail Page Component
function DetailPage({ trackId, onClose, API_URL }) {
  const [track, setTrack] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTrackDetails();
  }, [trackId]);

  const loadTrackDetails = async () => {
    try {
      const res = await axios.get(`${API_URL}/tracks/${trackId}/details`);
      setTrack(res.data);
      setRecommendations(res.data.recommendations || []);
    } catch (err) {
      console.error('Error loading track details:', err);
    }
    setLoading(false);
  };

  if (loading) return <div className="detail-page"><p>Loading...</p></div>;
  if (!track) return <div className="detail-page"><p>Track not found</p></div>;

  return (
    <div className="detail-page">
      <button className="detail-close" onClick={onClose}>✕ Close</button>
      
      <div className="detail-header">
        {track.coverArt && <img src={track.coverArt} alt={track.title} className="detail-cover" />}
        {!track.coverArt && <div className="detail-cover-placeholder">🎵</div>}
        
        <div className="detail-info">
          <h1>{track.title}</h1>
          <p className="detail-artist">{track.artist}</p>
          <p className="detail-album">Album: {track.album}</p>
          <div className="detail-meta">
            <span>⏱️ {Math.floor(track.duration / 60)}:{String(track.duration % 60).padStart(2, '0')}</span>
            <span>🎼 {track.genre}</span>
            {track.releaseDate && <span>📅 {track.releaseDate}</span>}
            <span>▶️ {track.playCount} plays</span>
          </div>
        </div>
      </div>

      {recommendations.length > 0 && (
        <div className="recommendations-section">
          <h2>🎧 Similar Tracks (from Spotify)</h2>
          <div className="recommendations-grid">
            {recommendations.map((rec, idx) => (
              <div key={idx} className="rec-card">
                {rec.album.images[0] && <img src={rec.album.images[0].url} alt={rec.name} />}
                <h4>{rec.name}</h4>
                <p>{rec.artists[0]?.name || 'Unknown'}</p>
                <small>⭐ {(rec.popularity / 20).toFixed(1)}/5</small>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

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
  const [view, setView] = useState('all');
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [queue, setQueue] = useState([]);
  const [showQueue, setShowQueue] = useState(false);
  const [showEqualizer, setShowEqualizer] = useState(false);
  const [equalizer, setEqualizer] = useState({ bass: 0, mid: 0, treble: 0, volume: 1, preset: 'flat' });
  const [showExtensions, setShowExtensions] = useState(false);
  const [extensions, setExtensions] = useState([]);
  const [extensionCode, setExtensionCode] = useState('');
  const [extensionName, setExtensionName] = useState('');
  const [selectedTrackId, setSelectedTrackId] = useState(null);
  
  const audioRef = useRef(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      await Promise.all([loadTracks(), loadPlaylists(), loadStats(), loadQueue(), loadEqualizer(), loadExtensions()]);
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

  const loadQueue = async () => {
    try {
      const res = await axios.get(`${API_URL}/queue`);
      setQueue(res.data);
    } catch (err) {
      setQueue([]);
    }
  };

  const loadEqualizer = async () => {
    try {
      const res = await axios.get(`${API_URL}/equalizer`);
      setEqualizer(res.data);
    } catch (err) {}
  };

  const loadExtensions = async () => {
    try {
      const res = await axios.get(`${API_URL}/extensions`);
      setExtensions(res.data);
    } catch (err) {
      setExtensions([]);
    }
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
      showToast(`✅ "${file.name}" uploaded with Spotify metadata`);
      e.target.value = '';
    } catch (err) {
      showToast('Upload failed', 'error');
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

  const addToQueue = async (trackId) => {
    try {
      await axios.post(`${API_URL}/queue/add`, { trackId });
      await loadQueue();
      showToast('Added to queue');
    } catch (err) {
      showToast('Error adding to queue', 'error');
    }
  };

  const removeFromQueue = async (queueId) => {
    try {
      await axios.delete(`${API_URL}/queue/${queueId}`);
      await loadQueue();
    } catch (err) {
      showToast('Error removing from queue', 'error');
    }
  };

  const clearQueue = async () => {
    if (!window.confirm('Clear entire queue?')) return;
    try {
      await axios.post(`${API_URL}/queue/clear`);
      await loadQueue();
      showToast('Queue cleared');
    } catch (err) {
      showToast('Error clearing queue', 'error');
    }
  };

  const updateEqualizer = async (key, value) => {
    const updated = { ...equalizer, [key]: parseFloat(value) };
    setEqualizer(updated);
    try {
      await axios.post(`${API_URL}/equalizer`, updated);
    } catch (err) {
      showToast('Error saving equalizer', 'error');
    }
  };

  const setEQPreset = (preset) => {
    const presets = {
      flat: { bass: 0, mid: 0, treble: 0 },
      bass: { bass: 5, mid: 0, treble: -2 },
      treble: { bass: -2, mid: 0, treble: 5 },
      bright: { bass: 2, mid: 2, treble: 3 },
      warm: { bass: 3, mid: 1, treble: -1 }
    };
    const p = presets[preset] || presets.flat;
    updateEqualizer('bass', p.bass);
    updateEqualizer('mid', p.mid);
    updateEqualizer('treble', p.treble);
    updateEqualizer('preset', preset);
  };

  const uploadExtension = async () => {
    if (!extensionName.trim() || !extensionCode.trim()) {
      showToast('Enter name and code', 'error');
      return;
    }
    try {
      await axios.post(`${API_URL}/extensions/upload`, { name: extensionName, code: extensionCode });
      await loadExtensions();
      setExtensionName('');
      setExtensionCode('');
      showToast('✅ Extension uploaded');
    } catch (err) {
      showToast('Error uploading extension', 'error');
    }
  };

  const deleteExtension = async (extId) => {
    try {
      await axios.delete(`${API_URL}/extensions/${extId}`);
      await loadExtensions();
      showToast('Extension deleted');
    } catch (err) {
      showToast('Error deleting extension', 'error');
    }
  };

  const toggleExtension = async (extId) => {
    try {
      await axios.post(`${API_URL}/extensions/${extId}/toggle`);
      await loadExtensions();
    } catch (err) {
      showToast('Error toggling extension', 'error');
    }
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

  if (selectedTrackId) {
    return <DetailPage trackId={selectedTrackId} onClose={() => setSelectedTrackId(null)} API_URL={API_URL} />;
  }

  return (
    <div className="App">
      <header className="header">
        <h1>🎵 My Music Library v4</h1>
        <p>Upload • Play • Customize • Discover • Extend</p>
      </header>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="container">
        {/* Sidebar */}
        <aside className="sidebar">
          <div className="section">
            <h3>Upload</h3>
            <input type="file" accept="audio/*" onChange={handleUpload} className="file-input" />
            <small>Auto-enriched with Spotify data</small>
          </div>

          <div className="section">
            <h3>Tools</h3>
            <button className={`tool-btn ${showQueue ? 'active' : ''}`} onClick={() => setShowQueue(!showQueue)}>📋 Queue ({queue.length})</button>
            <button className={`tool-btn ${showEqualizer ? 'active' : ''}`} onClick={() => setShowEqualizer(!showEqualizer)}>🔊 Equalizer</button>
            <button className={`tool-btn ${showExtensions ? 'active' : ''}`} onClick={() => setShowExtensions(!showExtensions)}>🔌 Extensions</button>
          </div>

          <div className="section">
            <h3>Playlists ({playlists.length})</h3>
            <input type="text" value={playlistName} onChange={(e) => setPlaylistName(e.target.value)} placeholder="Name..." className="input" />
            <button onClick={createPlaylist} className="btn btn-primary" style={{marginBottom: '0.75rem'}}>Create</button>
            <div className="playlist-list">
              <button className="playlist-btn" onClick={() => { setCurrentPlaylist(null); setView('all'); loadTracks(); }}>📚 All Music</button>
              {playlists.map((p) => (
                <button key={p.id} className={`playlist-btn ${currentPlaylist?.id === p.id ? 'active' : ''}`} onClick={() => { setCurrentPlaylist(p); setView('all'); }}>
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {stats && (
            <div className="section stats">
              <h3>Stats</h3>
              <p>📂 {stats.totalTracks} tracks</p>
              <p>⏱️ {formatTime(stats.totalDuration)}</p>
            </div>
          )}
        </aside>

        {/* Main Content */}
        <main className="main-content">
          <div className="search-bar">
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && handleSearch()} placeholder="Search by title, artist, genre..." className="search-input" />
            <button onClick={handleSearch} className="btn btn-primary">Search</button>
          </div>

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

          {showQueue && (
            <div className="panel queue-panel">
              <div className="panel-header">
                <h3>📋 Queue ({queue.length})</h3>
                {queue.length > 0 && <button onClick={clearQueue} className="btn btn-danger">Clear</button>}
              </div>
              {queue.length === 0 ? (
                <p className="empty">Queue is empty</p>
              ) : (
                <div className="queue-list">
                  {queue.map((item, idx) => (
                    <div key={item.id} className="queue-item">
                      <span className="queue-pos">{idx + 1}</span>
                      <div className="queue-track">
                        <p>{item.title}</p>
                        <small>{item.artist}</small>
                      </div>
                      <button onClick={() => removeFromQueue(item.id)} className="btn-remove">✕</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {showEqualizer && (
            <div className="panel equalizer-panel">
              <div className="panel-header"><h3>🔊 Equalizer</h3></div>
              <div className="eq-presets">
                {['flat', 'bass', 'treble', 'bright', 'warm'].map(preset => (
                  <button key={preset} className={`preset-btn ${equalizer.preset === preset ? 'active' : ''}`} onClick={() => setEQPreset(preset)}>
                    {preset.charAt(0).toUpperCase() + preset.slice(1)}
                  </button>
                ))}
              </div>
              <div className="eq-sliders">
                {['bass', 'mid', 'treble'].map(key => (
                  <div key={key} className="eq-slider">
                    <label>{key.charAt(0).toUpperCase() + key.slice(1)}</label>
                    <input type="range" min="-10" max="10" value={equalizer[key]} onChange={(e) => updateEqualizer(key, e.target.value)} />
                    <span>{equalizer[key].toFixed(1)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showExtensions && (
            <div className="panel extensions-panel">
              <div className="panel-header"><h3>🔌 Extensions ({extensions.length})</h3></div>
              <div className="ext-upload">
                <input type="text" value={extensionName} onChange={(e) => setExtensionName(e.target.value)} placeholder="Name..." className="input" />
                <textarea value={extensionCode} onChange={(e) => setExtensionCode(e.target.value)} placeholder="Code..." className="input" rows="4"></textarea>
                <button onClick={uploadExtension} className="btn btn-primary">Upload</button>
              </div>
              {extensions.map(ext => (
                <div key={ext.id} className="ext-item">
                  <div><h4>{ext.name}</h4><small>{ext.enabled ? '✅' : '❌'}</small></div>
                  <div><button onClick={() => toggleExtension(ext.id)} className="btn btn-secondary">Toggle</button><button onClick={() => deleteExtension(ext.id)} className="btn btn-danger">Delete</button></div>
                </div>
              ))}
            </div>
          )}

          <div className="tracks-section">
            <h3>Tracks ({tracks.length})</h3>
            {isLoading ? <p className="loading">Loading...</p> : tracks.length === 0 ? <p className="empty">No tracks</p> : (
              <div className="tracks-grid">
                {tracks.map((track) => (
                  <div key={track.id} className="track-card">
                    {track.coverArt && <img src={track.coverArt} alt={track.title} className="track-cover" />}
                    {!track.coverArt && <div className="track-cover-placeholder">🎵</div>}
                    <div className="track-header">
                      <button onClick={() => playTrack(track)} className="btn-play-small">▶</button>
                      <div className="track-title">
                        <h4>{track.title}</h4>
                        <p>{track.artist}</p>
                      </div>
                    </div>
                    <p className="track-album">{track.album}</p>
                    <p className="track-genre">🎼 {track.genre}</p>
                    <p className="track-meta">{formatTime(track.duration)} • {track.playCount} plays</p>
                    <div className="track-actions">
                      <button onClick={() => setSelectedTrackId(track.id)} className="btn btn-primary" style={{fontSize: '0.8rem'}}>View Details</button>
                      <button onClick={() => addToQueue(track.id)} className="btn btn-secondary">+ Queue</button>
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
