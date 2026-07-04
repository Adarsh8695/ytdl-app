import React, { useState, useEffect } from 'react';
import DownloaderForm from './components/DownloaderForm';
import ProgressBar from './components/ProgressBar';
import './index.css';

// In production (Railway), frontend is served by the same Express server,
// so API calls are relative (no host needed). In dev, point to localhost:3001.
const API_BASE = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3001' : '');

function App() {
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [eventSource, setEventSource] = useState(null);

  const startDownload = async (url, format, qualityLevel) => {
    setIsDownloading(true);
    setProgress(null);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, format, qualityLevel })
      });

      if (res.ok) {
        const { taskId } = await res.json();

        // Open SSE stream for real-time progress
        const sse = new EventSource(`${API_BASE}/api/progress/${taskId}`);
        setEventSource(sse);

        sse.onmessage = (event) => {
          const data = JSON.parse(event.data);
          setProgress(data);

          if (data.status === 'completed') {
            sse.close();
            setEventSource(null);
            setTimeout(() => setIsDownloading(false), 2500);
          }

          if (data.status === 'error') {
            sse.close();
            setEventSource(null);
            setError(data.message || 'Download failed. Please try again.');
            setIsDownloading(false);
          }
        };

        sse.onerror = () => {
          sse.close();
          setEventSource(null);
          setIsDownloading(false);
          setError('Connection lost. Please try again.');
        };

      } else {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'Failed to start download.');
        setIsDownloading(false);
      }
    } catch (err) {
      console.error(err);
      setError('Could not connect to the server.');
      setIsDownloading(false);
    }
  };

  // Cleanup SSE on unmount
  useEffect(() => {
    return () => { if (eventSource) eventSource.close(); };
  }, [eventSource]);

  return (
    <>
      <DownloaderForm
        onStartDownload={startDownload}
        isDownloading={isDownloading}
        apiBase={API_BASE}
      />
      {error && (
        <div className="error-banner">
          ⚠️ {error}
        </div>
      )}
      {progress && !error && (
        <ProgressBar progress={progress} />
      )}
    </>
  );
}

export default App;
