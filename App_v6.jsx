import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './App.css';

const API_URL = 'https://music-discovery-9dgp.onrender.com/api';

const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);
  return <div className={`toast toast-${type}`}><span>{message}</span></div>;
};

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
  const [currentView, setCurrentView] = useState('home');
  const [tracks, setTracks] = useState([]);
  const [recents, setRecents] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  
  const [toast, setToast] = useState(null);
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [youtubeVideoId, setYoutubeVideoId] = useState(null);
  const [selectedTrackForDetails, setSelectedTrackForDetails] = useState(null);
  
  const audioRef = useRef(null);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setIsLoading(true);
    try {
      await Promise.all([
        loadTracks(),
        loadRecents(),
        loadSuggestions(),
        loadFavorites(),
        loadStats()
      ]);
    } catch (err) {
      showToast('Error loading data', 'error');
    }
    setIsLoading(false);
  };

  const loadTracks = async () => {
    const res = await axios.get(`${API_URL}/tracks`);
    setTracks(res.data);
  };

  const loadRecents = async () => {
    try {
      const res = await axios.get(`${API_URL}/recents`);
      setRecents(res.data);
    } catch (err) {
      setRecents([]);
    }
  };

  const loadSuggestions = async () => {
    try {
      const res = await axios.get(`${API_URL}/suggestions`);
      setSuggestions(res.data);
    } catch (err) {
      setSuggestions([]);
    }
  };

  const loadFavorites = async () => {
    try {
      const res = await axios.get(`${API_URL}/favorites`);
      setFavorites(res.data);
    } catch (err) {
      setFavorites([]);
    }
  };

  const loadStats = async () => {
    const res = await axios.get(`${API_URL}/stats`);
    setStats(res.data);
  };

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  const playTrack = (track) => {
    // Add playUrl if not present (convert filePath to API endpoint)
    const trackWithUrl = {
      ...track,
      playUrl: track.playUrl || `${API_URL}/play/${track.id}`
    };
    setCurrentTrack(trackWithUrl);
    setSelectedTrackForDetails(trackWithUrl);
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

  const downloadTrack = async (track) => {
    try {
      window.location.href = `${API_URL}/download/${track.id}`;
      showToast(`⬇️ Downloading ${track.title}...`);
    } catch (err) {
      showToast('Download failed', 'error');
    }
  };

  const toggleFavorite = async (trackId, isFav) => {
    try {
      await axios.post(`${API_URL}/tracks/${trackId}/favorite`, { isFavorite: !isFav });
      await loadFavorites();
      await loadTracks();
      showToast(isFav ? '💔 Removed from favorites' : '❤️ Added to favorites');
    } catch (err) {
      showToast('Error updating favorite', 'error');
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }

    setIsLoading(true);
    try {
      const res = await axios.get(`${API_URL}/search-everywhere`, { params: { query: searchQuery } });
      setSearchResults(res.data);
      setCurrentView('search');
    } catch (err) {
      showToast('Search error', 'error');
    }
    setIsLoading(false);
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
      await loadSuggestions();
      showToast(`✅ "${file.name}" uploaded`);
      e.target.value = '';
    } catch (err) {
      showToast('Upload failed', 'error');
    }
    setIsLoading(false);
  };

  const extractYouTubeId = (url) => {
    const regex = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/;
    const match = url.match(regex);
    return match ? match[1] : null;
  };

  const playYouTube = (track) => {
    const videoId = extractYouTubeId(track.externalUrl);
    if (videoId) {
      setCurrentTrack(track);
      setSelectedTrackForDetails(track);
      setIsPlaying(true);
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

  if (youtubeVideoId) {
    return <YouTubePlayer videoId={youtubeVideoId} onClose={() => setYoutubeVideoId(null)} />;
  }

  return (
    <div className="App">
      <div className="spotify-layout">
        {/* LEFT SIDEBAR */}
        <aside className="spotify-left">
          <div className="left-header">
            <h2>🎵 MusicBox</h2>
          </div>

          <nav className="left-nav">
            <button className={`nav-btn ${currentView === 'home' ? 'active' : ''}`} onClick={() => { setCurrentView('home'); setSearchResults(null); }}>
              🏠 Home
            </button>
            <button className={`nav-btn ${currentView === 'search' ? 'active' : ''}`} onClick={() => setCurrentView('search')}>
              🔍 Search
            </button>
            <button className={`nav-btn ${currentView === 'library' ? 'active' : ''}`} onClick={() => setCurrentView('library')}>
              📚 Your Library
            </button>
            <button className={`nav-btn ${currentView === 'liked' ? 'active' : ''}`} onClick={() => setCurrentView('liked')}>
              ❤️ Liked Songs
            </button>
          </nav>

          <div className="left-section">
            <h4>Recently Played</h4>
            <div className="recent-artists">
              {recents.slice(0, 5).map((track) => (
                <div key={track.id} className="recent-item" onClick={() => playTrack(track)}>
                  {track.coverArt ? (
                    <img src={track.coverArt} alt={track.artist} />
                  ) : (
                    <div className="recent-placeholder">🎵</div>
                  )}
                  <small>{track.artist}</small>
                </div>
              ))}
            </div>
          </div>

          <div className="left-section">
            <h4>Upload Music</h4>
            <input type="file" accept="audio/*" onChange={handleUpload} className="file-input-left" />
            <small>Add your tracks</small>
          </div>

          {stats && (
            <div className="left-stats">
              <p>📂 {stats.totalTracks} tracks</p>
              <p>⏱️ {formatTime(stats.totalDuration)}</p>
            </div>
          )}
        </aside>

        {/* CENTER MAIN CONTENT */}
        <main className="spotify-center">
          {/* Top Bar */}
          <div className="top-bar">
            <div className="search-box">
              <input 
                type="text" 
                value={searchQuery} 
                onChange={(e) => setSearchQuery(e.target.value)} 
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()} 
                placeholder="What do you want to play?"
                className="search-input-top"
              />
              <button onClick={handleSearch} className="btn-search-top">🔍</button>
            </div>
          </div>

          {/* Content */}
          <div className="center-content">
            {currentView === 'home' && !searchResults && (
              <>
                <section className="recommendation-section">
                  <div className="section-header">
                    <h3>More Like Your Recently Played</h3>
                    <a href="#" className="show-all">Show all</a>
                  </div>
                  <div className="recommendation-grid">
                    {recents.slice(0, 1).map((track) => (
                      <div key={track.id} className="recommendation-item">
                        <div className="rec-artist-name">{track.artist}</div>
                        {track.coverArt ? (
                          <img src={track.coverArt} alt={track.artist} />
                        ) : (
                          <div className="rec-placeholder">🎵</div>
                        )}
                        <div className="rec-overlay">
                          <button onClick={() => playTrack(track)} className="play-btn-rec">▶</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="recommendation-section">
                  <div className="section-header">
                    <h3>Suggested For You</h3>
                    <a href="#" className="show-all">Show all</a>
                  </div>
                  <div className="recommendation-grid">
                    {suggestions.slice(0, 6).map((track) => (
                      <div key={track.id} className="track-rec-card">
                        {track.coverArt ? (
                          <img src={track.coverArt} alt={track.title} />
                        ) : (
                          <div className="rec-placeholder">🎵</div>
                        )}
                        <div className="rec-overlay">
                          <button onClick={() => playTrack(track)} className="play-btn-rec">▶</button>
                        </div>
                        <h4>{track.title}</h4>
                        <p>{track.artist}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="recommendation-section">
                  <div className="section-header">
                    <h3>Your Uploads</h3>
                    <a href="#" className="show-all">Show all</a>
                  </div>
                  <div className="recommendation-grid">
                    {tracks.slice(0, 6).map((track) => (
                      <div key={track.id} className="track-rec-card">
                        {track.coverArt ? (
                          <img src={track.coverArt} alt={track.title} />
                        ) : (
                          <div className="rec-placeholder">🎵</div>
                        )}
                        <div className="rec-overlay">
                          <button onClick={() => playTrack(track)} className="play-btn-rec">▶</button>
                        </div>
                        <h4>{track.title}</h4>
                        <p>{track.artist}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            {currentView === 'search' && searchResults && (
              <section className="search-results-section">
                <div className="search-results-header">
                  <h2>Results for "{searchQuery}"</h2>
                </div>
                
                {[...searchResults.local, ...searchResults.spotify, ...searchResults.youtube].length === 0 ? (
                  <p className="empty">No results found</p>
                ) : (
                  <>
                    <div className="results-tabs">
                      <button className="result-tab active">All</button>
                      <button className="result-tab">Songs</button>
                      <button className="result-tab">Artists</button>
                      <button className="result-tab">Albums</button>
                    </div>

                    <div className="recommendation-grid">
                      {[...searchResults.local, ...searchResults.spotify, ...searchResults.youtube].map((track, idx) => (
                        <div key={`${track.source}-${idx}`} className="track-rec-card">
                          {track.coverArt ? (
                            <img src={track.coverArt} alt={track.title} />
                          ) : (
                            <div className="rec-placeholder">🎵</div>
                          )}
                          <div className="rec-overlay">
                            {track.source === 'youtube' ? (
                              <button onClick={() => playYouTube(track)} className="play-btn-rec">▶</button>
                            ) : (
                              <button onClick={() => playTrack(track)} className="play-btn-rec">▶</button>
                            )}
                          </div>
                          <h4>{track.title}</h4>
                          <p>{track.artist}</p>
                          <span className="source-badge">{track.source}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}

            {currentView === 'library' && (
              <section className="recommendation-section">
                <h3>Your Library ({tracks.length})</h3>
                {tracks.length === 0 ? (
                  <p className="empty">Upload your first song to get started!</p>
                ) : (
                  <div className="recommendation-grid">
                    {tracks.map((track) => (
                      <div key={track.id} className="track-rec-card">
                        {track.coverArt ? (
                          <img src={track.coverArt} alt={track.title} />
                        ) : (
                          <div className="rec-placeholder">🎵</div>
                        )}
                        <div className="rec-overlay">
                          <button onClick={() => playTrack(track)} className="play-btn-rec">▶</button>
                          <button onClick={() => downloadTrack(track)} className="action-btn">⬇</button>
                        </div>
                        <h4>{track.title}</h4>
                        <p>{track.artist}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {currentView === 'liked' && (
              <section className="recommendation-section">
                <h3>Your Favorite Tracks ({favorites.length})</h3>
                {favorites.length === 0 ? (
                  <p className="empty">No favorite tracks yet!</p>
                ) : (
                  <div className="recommendation-grid">
                    {favorites.map((track) => (
                      <div key={track.id} className="track-rec-card">
                        {track.coverArt ? (
                          <img src={track.coverArt} alt={track.title} />
                        ) : (
                          <div className="rec-placeholder">🎵</div>
                        )}
                        <div className="rec-overlay">
                          <button onClick={() => playTrack(track)} className="play-btn-rec">▶</button>
                          <button onClick={() => downloadTrack(track)} className="action-btn">⬇</button>
                        </div>
                        <h4>{track.title}</h4>
                        <p>{track.artist}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </main>

        {/* RIGHT SIDEBAR - Now Playing */}
        <aside className="spotify-right">
          {selectedTrackForDetails ? (
            <>
              <div className="right-header">
                <h4>Now Playing</h4>
                <button onClick={() => setSelectedTrackForDetails(null)} className="btn-close">✕</button>
              </div>

              {selectedTrackForDetails.source === 'youtube' ? (
                <div className="youtube-embed-right">
                  <iframe
                    width="100%"
                    height="300"
                    src={`https://www.youtube.com/embed/${extractYouTubeId(selectedTrackForDetails.externalUrl)}?autoplay=1`}
                    title="YouTube Music Player"
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  ></iframe>
                  
                  <div className="now-playing-info">
                    <h3>{selectedTrackForDetails.title}</h3>
                    <p className="artist">{selectedTrackForDetails.artist}</p>
                    <p className="source-info">From YouTube</p>
                  </div>

                  <div className="now-playing-actions">
                    <a href={selectedTrackForDetails.externalUrl} target="_blank" rel="noopener noreferrer" className="btn-action-now">
                      🔗 Open on YouTube
                    </a>
                  </div>
                </div>
              ) : (
                <>
                  <div className="now-playing-card">
                    {selectedTrackForDetails.coverArt ? (
                      <img src={selectedTrackForDetails.coverArt} alt={selectedTrackForDetails.title} className="now-playing-art" />
                    ) : (
                      <div className="art-placeholder-large">🎵</div>
                    )}
                    
                    <div className="now-playing-info">
                      <h3>{selectedTrackForDetails.title}</h3>
                      <p className="artist">{selectedTrackForDetails.artist}</p>
                      <p className="album">{selectedTrackForDetails.album}</p>
                      <small className="genre">{selectedTrackForDetails.genre}</small>
                    </div>

                    <div className="now-playing-actions">
                      <button onClick={togglePlay} className="btn-play-now">
                        {isPlaying ? '⏸ Pause' : '▶ Play'}
                      </button>
                      <button onClick={() => downloadTrack(selectedTrackForDetails)} className="btn-action-now">
                        ⬇ Download
                      </button>
                      <button onClick={() => toggleFavorite(selectedTrackForDetails.id, favorites.find(f => f.id === selectedTrackForDetails.id))} className="btn-action-now">
                        ❤️ Favorite
                      </button>
                    </div>
                  </div>

                  <div className="right-section">
                    <h4>Track Details</h4>
                    <div className="detail-item">
                      <span>Duration</span>
                      <strong>{formatTime(selectedTrackForDetails.duration)}</strong>
                    </div>
                    <div className="detail-item">
                      <span>Play Count</span>
                      <strong>{selectedTrackForDetails.playCount}</strong>
                    </div>
                    <div className="detail-item">
                      <span>Uploaded</span>
                      <strong>{new Date(selectedTrackForDetails.uploadedAt).toLocaleDateString()}</strong>
                    </div>
                    {selectedTrackForDetails.releaseDate && (
                      <div className="detail-item">
                        <span>Release Date</span>
                        <strong>{selectedTrackForDetails.releaseDate}</strong>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="right-empty">
              <p>Select a track to see details</p>
            </div>
          )}
        </aside>
      </div>

      {/* BOTTOM PLAYBACK BAR */}
      {currentTrack && (
        <div className="playback-bar">
          <div className="playback-track-info">
            {currentTrack.coverArt ? (
              <img src={currentTrack.coverArt} alt={currentTrack.title} className="playback-art" />
            ) : (
              <div className="playback-art-placeholder">🎵</div>
            )}
            <div className="playback-text">
              <strong>{currentTrack.title}</strong>
              <small>{currentTrack.artist}</small>
            </div>
          </div>

          <div className="playback-controls">
            <span className="time">{formatTime(currentTime)}</span>
            <input 
              type="range" 
              min="0" 
              max={duration || 0} 
              value={currentTime} 
              onChange={(e) => { 
                if (audioRef.current) {
                  audioRef.current.currentTime = parseFloat(e.target.value);
                  setCurrentTime(parseFloat(e.target.value));
                }
              }} 
              className="progress-bar" 
            />
            <span className="time">{formatTime(duration)}</span>
          </div>

          <div className="playback-buttons">
            <button onClick={togglePlay} className="btn-play-bar">
              {isPlaying ? '⏸' : '▶'}
            </button>
            <span className="volume-label">🔊</span>
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.1" 
              value={volume} 
              onChange={(e) => { 
                const vol = parseFloat(e.target.value);
                setVolume(vol); 
                if (audioRef.current) audioRef.current.volume = vol; 
              }} 
              className="volume-slider" 
            />
          </div>

          <audio 
            ref={audioRef} 
            src={currentTrack.playUrl} 
            onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)} 
            onLoadedMetadata={(e) => setDuration(e.target.duration)} 
            onEnded={() => setIsPlaying(false)}
            onCanPlay={() => {
              if (isPlaying) audioRef.current.play();
            }}
          />
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}

export default App;
