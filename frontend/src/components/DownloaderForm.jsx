import React, { useState, useCallback } from 'react';

const DownloaderForm = ({ onStartDownload, isDownloading, apiBase = '' }) => {
  const [url, setUrl] = useState('');
  const [format, setFormat] = useState('mp4'); // mp3 or mp4
  const [videoInfo, setVideoInfo] = useState(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  
  // Selection state
  const [qualityLevel, setQualityLevel] = useState('1080'); // e.g. 1080 for MP4, '320' for MP3

  const fetchVideoInfo = async (videoUrl) => {
    if (!videoUrl) return;
    setLoadingInfo(true);
    try {
      const res = await fetch(`${apiBase}/api/info`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: videoUrl })
      });
      if (res.ok) {
        const data = await res.json();
        setVideoInfo(data);
        
        // Auto-select best available quality
        if (format === 'mp4' && data.resolutions && data.resolutions.length > 0) {
          // parse resolutions to find max
          const heights = data.resolutions.map(r => {
             const m = r.match(/(\d+)x(\d+)/);
             return m ? parseInt(m[2], 10) : 0;
          }).filter(h => h > 0).sort((a,b) => b-a);
          
          if (heights.length > 0) {
            setQualityLevel(heights[0].toString());
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch video info', err);
    } finally {
      setLoadingInfo(false);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.includes('http')) {
        setUrl(text);
        fetchVideoInfo(text);
      }
    } catch (err) {
      console.error('Failed to read clipboard', err);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!url) return;
    onStartDownload(url, format, qualityLevel);
  };

  const handleFormatChange = (newFormat) => {
    setFormat(newFormat);
    if (newFormat === 'mp3') {
      setQualityLevel('Audiophile'); // default for MP3
    } else {
      setQualityLevel('1080'); // default for MP4
      if (videoInfo) {
        // try to pick best resolution again
        fetchVideoInfo(url);
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="glass-panel">
      <h1>Antigravity Downloader</h1>
      <p className="subtitle">Premium YouTube Extractor</p>
      
      <div className="form-group">
        <label>YouTube URL</label>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input 
            type="text" 
            placeholder="Paste link here..." 
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={(e) => fetchVideoInfo(e.target.value)}
            disabled={isDownloading}
          />
          <button type="button" onClick={handlePaste} className="action-btn" style={{ width: 'auto', marginTop: 0 }}>
            Paste
          </button>
        </div>
      </div>

      <div className="form-group">
        <label>Format</label>
        <div className="format-toggle">
          <button 
            type="button" 
            className={`format-btn ${format === 'mp4' ? 'active' : ''}`}
            onClick={() => handleFormatChange('mp4')}
            disabled={isDownloading}
          >
            Video (MP4)
          </button>
          <button 
            type="button" 
            className={`format-btn ${format === 'mp3' ? 'active' : ''}`}
            onClick={() => handleFormatChange('mp3')}
            disabled={isDownloading}
          >
            Audio (MP3)
          </button>
        </div>
      </div>

      <div className="form-group">
        <label>Quality</label>
        <select 
          value={qualityLevel} 
          onChange={(e) => setQualityLevel(e.target.value)}
          disabled={isDownloading || loadingInfo}
        >
          {format === 'mp3' ? (
            <>
              <option value="Audiophile">Audiophile/Studio (320 kbps CBR)</option>
              <option value="Ultra-High">Ultra-High (256 kbps CBR)</option>
              <option value="High">High (192 kbps CBR)</option>
            </>
          ) : (
            <>
              {videoInfo && videoInfo.resolutions && videoInfo.resolutions.length > 0 ? (
                // Extract heights and show unique options
                Array.from(new Set(videoInfo.resolutions.map(r => {
                  const m = r.match(/(\d+)x(\d+)/);
                  return m ? m[2] : null;
                }).filter(Boolean))).sort((a,b) => b-a).map(res => (
                  <option key={res} value={res}>{res}p</option>
                ))
              ) : (
                <>
                  <option value="2160">4K (2160p)</option>
                  <option value="1440">2K (1440p)</option>
                  <option value="1080">Full HD (1080p)</option>
                  <option value="720">HD (720p)</option>
                </>
              )}
            </>
          )}
        </select>
      </div>

      <button type="submit" className="action-btn" disabled={!url || isDownloading || loadingInfo}>
        {loadingInfo ? 'Fetching Info...' : isDownloading ? 'Processing...' : 'Download Now'}
      </button>

      {videoInfo && !isDownloading && (
        <div style={{ marginTop: '16px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          <p style={{ fontSize: '0.85rem' }}>Ready to download: <strong>{videoInfo.title}</strong></p>
        </div>
      )}
    </form>
  );
};

export default DownloaderForm;
