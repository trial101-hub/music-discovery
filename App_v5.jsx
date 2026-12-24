import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './App.css';

const API_URL = 'http://localhost:5001/api';

const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);
  return <div className={`toast toast-${type}`}><span>{message}</span></div>;
};

// YouTube Player Component
function YouTubePlayer({ videoId, onClose }) {
  return (
    <div className="youtube-player-modal">
      <div className="youtube-player-container">
        <button className="youtube-close" onClick={onClose}>✕</button>
        <iframe
          width="100%"
          height="600"
          src={`https://www.youtube.com/embed/${videoId}?autoplay=1`}
          title="YouTube Music Player"
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        ></iframe>
      </div>
    </div>
  );
}

function App() {
  const [tracks, setTracks] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [selectedTab, setSelectedTab] = useState('all');
  const [playlists, setPlaylists] = useState([]);
  const [currentPlaylist, setCurrentPlaylist] = useState(null);
  const [playlistName, setPlaylistName] = useState('');
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [toast, setToast] = useState(null);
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
  const [searching, setSearching] = useState(false);
  const [youtubeVideoId, setYoutubeVideoId] = useState(null);
  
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

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      setSelectedTab('all');
      await loadTracks();
      return;
    }

    setSearching(true);
    try {
      const res = await axios.get(`${API_URL}/search-everywhere`, { params: { query: searchQuery } });
      setSearchResults(res.data);
      setSelectedTab('all');
      showToast(`Found results across multiple sources!`);
    } catch (err) {
      showToast('Search error', 'error');
    }
    setSearching(false);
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
      showToast(`✅ "${file.name}" uploaded with Spotify enrichment`);
      e.target.value = '';
    } catch (err) {
      showToast('Upload failed', 'error');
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

  const extractYouTubeId = (url) => {
    const regex = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/;
    const match = url.match(regex);
    return match ? match[1] : null;
  };

  const playYouTube = (track) => {
    const videoId = extractYouTubeId(track.externalUrl);
    if (videoId) {
      setYoutubeVideoId(videoId);
      showToast('▶️ Now playing from YouTube');
    } else {
      window.open(track.externalUrl, '_blank');
    }
  };

  const formatTime = (seconds) => {
    if (!seconds || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getTabCount = (source) => {
    if (!searchResults) return 0;
    if (source === 'all') return Object.values(searchResults).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
    return searchResults[source]?.length || 0;
  };

  const getResultsForTab = () => {
    if (!searchResults) return [];
    if (selectedTab === 'all') {
      return [
        ...searchResults.local,
        ...searchResults.spotify,
        ...searchResults.youtube,
        ...searchResults.apple_music,
        ...searchResults.lastfm
      ];
    }
    return searchResults[selectedTab] || [];
  };

  if (youtubeVideoId) {
    return <YouTubePlayer videoId={youtubeVideoId} onClose={() => setYoutubeVideoId(null)} />;
  }

  return (
    <div className="App">
      <header className="header">
        <h1>🎵 Universal Music Discovery</h1>
        <p>Search Everywhere • Play Anywhere • Your Music, All Platforms</p>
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
            <button className={`tool-btn ${showQueue ? 'active' : ''}`} onClick={() => setShowQueue(!showQueue)}>
              📋 Queue ({queue.length})
            </button>
            <button className={`tool-btn ${showEqualizer ? 'active' : ''}`} onClick={() => setShowEqualizer(!showEqualizer)}>
              🔊 Equalizer
            </button>
            <button className={`tool-btn ${showExtensions ? 'active' : ''}`} onClick={() => setShowExtensions(!showExtensions)}>
              🔌 Extensions
            </button>
          </div>

          <div className="section">
            <h3>Playlists ({playlists.length})</h3>
            <input type="text" value={playlistName} onChange={(e) => setPlaylistName(e.target.value)} placeholder="Name..." className="input" />
            <button onClick={createPlaylist} className="btn btn-primary" style={{marginBottom: '0.75rem'}}>Create</button>
            <div className="playlist-list">
              <button className="playlist-btn" onClick={() => { setCurrentPlaylist(null); setSearchResults(null); loadTracks(); }}>
                📚 My Music
              </button>
              {playlists.map((p) => (
                <button key={p.id} className={`playlist-btn ${currentPlaylist?.id === p.id ? 'active' : ''}`} onClick={() => setCurrentPlaylist(p)}>
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {stats && (
            <div className="section stats">
              <h3>Stats</h3>
              <p>📂 {stats.totalTracks} local tracks</p>
              <p>⏱️ {formatTime(stats.totalDuration)}</p>
            </div>
          )}
        </aside>

        {/* Main Content */}
        <main className="main-content">
          <div className="search-bar">
            <input 
              type="text" 
              value={searchQuery} 
              onChange={(e) => setSearchQuery(e.target.value)} 
              onKeyPress={(e) => e.key === 'Enter' && handleSearch()} 
              placeholder="Search across Spotify, YouTube, Apple Music, Last.fm & your library..." 
              className="search-input" 
            />
            <button onClick={handleSearch} className="btn btn-primary" disabled={searching}>
              {searching ? '🔄' : '🔍'} Search
            </button>
          </div>

          {currentTrack && (
            <div className="now-playing">
              <div className="track-info">
                <h4>{currentTrack.title}</h4>
                <p>{currentTrack.artist}</p>
              </div>
              <div className="player">
                <input type="range" min="0" max={duration} value={currentTime} onChange={(e) => { if (audioRef.current) audioRef.current.currentTime = e.target.value; }} className="progress-bar" />
                <div className="time-display">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(currentTrack.duration)}</span>
                </div>
                <div className="controls">
                  <button onClick={togglePlay} className="btn-play">{isPlaying ? '⏸' : '▶'}</button>
                  <input type="range" min="0" max="1" step="0.1" value={volume} onChange={(e) => { setVolume(e.target.value); if (audioRef.current) audioRef.current.volume = e.target.value; }} className="volume-slider" />
                </div>
              </div>
              <audio ref={audioRef} src={currentTrack.playUrl} onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)} onLoadedMetadata={(e) => setDuration(e.target.duration)} onEnded={() => setIsPlaying(false)} />
            </div>
          )}

          {searchResults && (
            <div className="search-results-tabs">
              <div className="tabs-nav">
                <button className={`tab ${selectedTab === 'all' ? 'active' : ''}`} onClick={() => setSelectedTab('all')}>
                  All ({getTabCount('all')})
                </button>
                <button className={`tab ${selectedTab === 'local' ? 'active' : ''}`} onClick={() => setSelectedTab('local')}>
                  📂 Local ({getTabCount('local')})
                </button>
                <button className={`tab ${selectedTab === 'spotify' ? 'active' : ''}`} onClick={() => setSelectedTab('spotify')}>
                  🎵 Spotify ({getTabCount('spotify')})
                </button>
                <button className={`tab ${selectedTab === 'youtube' ? 'active' : ''}`} onClick={() => setSelectedTab('youtube')}>
                  ▶️ YouTube ({getTabCount('youtube')})
                </button>
                <button className={`tab ${selectedTab === 'apple_music' ? 'active' : ''}`} onClick={() => setSelectedTab('apple_music')}>
                  🍎 Apple ({getTabCount('apple_music')})
                </button>
                <button className={`tab ${selectedTab === 'lastfm' ? 'active' : ''}`} onClick={() => setSelectedTab('lastfm')}>
                  📻 Last.fm ({getTabCount('lastfm')})
                </button>
              </div>

              <div className="results-grid">
                {getResultsForTab().length === 0 ? (
                  <p className="empty">No results for this source</p>
                ) : (
                  getResultsForTab().map((track, idx) => (
                    <div key={`${track.source}-${idx}`} className="result-card">
                      {track.coverArt && <img src={track.coverArt} alt={track.title} className="result-cover" />}
                      {!track.coverArt && <div className="result-cover-placeholder">🎵</div>}
                      
                      <div className="result-info">
                        <h4>{track.title}</h4>
                        <p>{track.artist}</p>
                        <small>{track.album}</small>
                        <span className="source-badge">{track.source === 'local' ? '📂 Local' : track.source === 'spotify' ? '🎵 Spotify' : track.source === 'youtube' ? '▶️ YT' : track.source === 'apple_music' ? '🍎 Apple' : '📻 Last.fm'}</span>
                      </div>

                      <div className="result-actions">
                        {track.source === 'local' ? (
                          <>
                            <button onClick={() => playTrack(track)} className="btn btn-primary" style={{fontSize: '0.8rem'}}>▶ Play</button>
                            <button onClick={() => addToQueue(track.id)} className="btn btn-secondary">+ Queue</button>
                          </>
                        ) : track.source === 'youtube' ? (
                          <>
                            <button onClick={() => playYouTube(track)} className="btn btn-primary" style={{fontSize: '0.8rem'}}>▶ Play</button>
                            <a href={track.externalUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">Open</a>
                          </>
                        ) : track.previewUrl ? (
                          <>
                            <audio style={{width: '100%', marginBottom: '0.5rem'}} controls src={track.previewUrl}></audio>
                            <a href={track.externalUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Open</a>
                          </>
                        ) : (
                          <a href={track.externalUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">🔗 Open</a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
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

          {!searchResults && (
            <div className="tracks-section">
              <h3>Your Music ({tracks.length})</h3>
              {isLoading ? (
                <p className="loading">Loading...</p>
              ) : tracks.length === 0 ? (
                <p className="empty">No tracks yet. Upload or search to get started!</p>
              ) : (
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
                        <button onClick={() => addToQueue(track.id)} className="btn btn-secondary">+ Queue</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
