const express = require('express');
const cors = require('cors');
const { fetchInfo, downloadMedia, subscribeToProgress, unsubscribeFromProgress } = require('./downloader');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { exec } = require('child_process');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;
const DOWNLOADS_DIR = path.join(__dirname, 'downloads');

// Ensure downloads directory exists
if (!fs.existsSync(DOWNLOADS_DIR)) {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
}

// ─── API Routes ────────────────────────────────────────────────────────────────

// Fetch video info (title, resolutions, thumbnail)
app.post('/api/info', async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  try {
    const info = await fetchInfo(url);
    res.json(info);
  } catch (error) {
    console.error('Error fetching info:', error.message);
    res.status(500).json({ error: error.message || 'Failed to fetch video information.' });
  }
});

// Initiate download — returns a taskId for SSE tracking
app.post('/api/download', (req, res) => {
  const { url, format, qualityId, qualityLevel } = req.body;
  if (!url || !format) return res.status(400).json({ error: 'URL and format are required' });

  const taskId = uuidv4();
  downloadMedia(taskId, url, format, qualityId, qualityLevel, DOWNLOADS_DIR);
  res.json({ taskId });
});

// SSE endpoint for real-time progress tracking
app.get('/api/progress/:taskId', (req, res) => {
  const { taskId } = req.params;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

  const onProgress = (data) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
    if (data.status === 'completed' || data.status === 'error') {
      res.end();
      unsubscribeFromProgress(taskId, onProgress);
    }
  };

  subscribeToProgress(taskId, onProgress);

  req.on('close', () => {
    unsubscribeFromProgress(taskId, onProgress);
  });
});

// Open downloads folder (local use only)
app.get('/api/open-folder', (req, res) => {
  let command = '';
  switch (process.platform) {
    case 'win32': command = `explorer.exe "${DOWNLOADS_DIR}"`; break;
    case 'darwin': command = `open "${DOWNLOADS_DIR}"`; break;
    default: command = `xdg-open "${DOWNLOADS_DIR}"`; break;
  }

  exec(command, (err) => {
    if (err) return res.status(500).json({ error: 'Failed to open folder' });
    res.json({ success: true });
  });
});

// ─── Serve React Frontend (Production) ────────────────────────────────────────
const publicDir = path.join(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  // Serve index.html for all non-API routes (SPA support)
  app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Downloads directory: ${DOWNLOADS_DIR}`);
});
