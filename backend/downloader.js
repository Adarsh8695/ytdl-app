const { spawn } = require('child_process');
const EventEmitter = require('events');
const path = require('path');

const progressEmitter = new EventEmitter();
// Increase limit for many concurrent downloads
progressEmitter.setMaxListeners(50);

// Cross-platform yt-dlp binary resolution:
// On Windows (local dev), use the local yt-dlp.exe
// On Linux (production/Docker), use the system yt-dlp in PATH
function getYtDlpPath() {
  if (process.platform === 'win32') {
    const localExe = path.join(__dirname, 'yt-dlp.exe');
    const fs = require('fs');
    if (fs.existsSync(localExe)) return localExe;
  }
  return 'yt-dlp'; // system PATH (installed in Docker)
}

function subscribeToProgress(taskId, callback) {
  progressEmitter.on(`progress-${taskId}`, callback);
}

function unsubscribeFromProgress(taskId, callback) {
  progressEmitter.off(`progress-${taskId}`, callback);
}

function fetchInfo(url) {
  return new Promise((resolve, reject) => {
    const ytDlpPath = getYtDlpPath();
    const ytDlp = spawn(ytDlpPath, ['-J', '--no-playlist', url]);
    let output = '';
    let errorOutput = '';

    ytDlp.stdout.on('data', (data) => {
      output += data.toString();
    });

    ytDlp.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    ytDlp.on('close', (code) => {
      if (code === 0) {
        try {
          const info = JSON.parse(output);

          // Parse formats for video resolutions
          const videoFormats = info.formats
            .filter(f => f.vcodec !== 'none')
            .map(f => ({
              format_id: f.format_id,
              ext: f.ext,
              resolution: f.resolution,
              height: f.height,
              filesize: f.filesize,
              fps: f.fps,
              vcodec: f.vcodec
            }))
            .filter(f => f.resolution && f.resolution !== 'audio only');

          const resolutions = [...new Set(videoFormats.map(f => f.resolution))].filter(Boolean);

          resolve({
            title: info.title,
            thumbnail: info.thumbnail,
            duration: info.duration,
            resolutions: resolutions
          });
        } catch (e) {
          reject(new Error('Failed to parse yt-dlp JSON output'));
        }
      } else {
        // Provide user-friendly error messages
        if (errorOutput.includes('Private video')) {
          reject(new Error('This video is private.'));
        } else if (errorOutput.includes('age-restricted')) {
          reject(new Error('This video is age-restricted.'));
        } else if (errorOutput.includes('not available')) {
          reject(new Error('This video is not available in your region.'));
        } else {
          reject(new Error(`Could not fetch video info. Please check the URL.`));
        }
      }
    });

    ytDlp.on('error', (err) => {
      reject(new Error(`yt-dlp not found. Make sure it is installed. (${err.message})`));
    });
  });
}

function downloadMedia(taskId, url, format, qualityId, qualityLevel, outputDir) {
  const ytDlpPath = getYtDlpPath();
  let args = [];

  if (format === 'mp3') {
    // Map quality level to bitrate
    let bitrate = '320';
    if (qualityLevel === 'High') bitrate = '192';
    if (qualityLevel === 'Ultra-High') bitrate = '256';

    args = [
      '--extract-audio',
      '--audio-format', 'mp3',
      '--audio-quality', `${bitrate}K`,
      '--embed-metadata',
      '--embed-thumbnail',
      '--no-playlist',
      '-o', path.join(outputDir, '%(title)s.%(ext)s'),
      url
    ];
  } else if (format === 'mp4') {
    const formatSelector = `bestvideo[height<=${qualityLevel}]+bestaudio/bestvideo+bestaudio/best`;
    args = [
      '-f', formatSelector,
      '--merge-output-format', 'mp4',
      '--embed-metadata',
      '--embed-thumbnail',
      '--no-playlist',
      '-o', path.join(outputDir, '%(title)s.%(ext)s'),
      url
    ];
  }

  const ytDlp = spawn(ytDlpPath, args);
  let lastPercent = 0;

  ytDlp.stdout.on('data', (data) => {
    const text = data.toString();
    // Parse yt-dlp progress: [download]  25.0% of 50.00MiB at 1.50MiB/s ETA 00:30
    const progressMatch = text.match(/\[download\]\s+([\d.]+)%\s+of\s+([~\d.\w]+)\s+at\s+([\d.\w\/]+)\s+ETA\s+([\d:]+)/);

    if (progressMatch) {
      const percentage = parseFloat(progressMatch[1]);
      // Avoid sending duplicate progress events
      if (percentage !== lastPercent) {
        lastPercent = percentage;
        progressEmitter.emit(`progress-${taskId}`, {
          status: 'downloading',
          percentage: percentage,
          size: progressMatch[2],
          speed: progressMatch[3],
          eta: progressMatch[4]
        });
      }
    }
  });

  ytDlp.stderr.on('data', (data) => {
    console.error(`[yt-dlp stderr] ${data.toString()}`);
  });

  ytDlp.on('close', (code) => {
    if (code === 0) {
      progressEmitter.emit(`progress-${taskId}`, { status: 'completed', percentage: 100 });
    } else {
      progressEmitter.emit(`progress-${taskId}`, {
        status: 'error',
        message: 'Download failed. The video may be unavailable or restricted.'
      });
    }
  });

  ytDlp.on('error', (err) => {
    progressEmitter.emit(`progress-${taskId}`, {
      status: 'error',
      message: `yt-dlp execution error: ${err.message}`
    });
  });
}

module.exports = {
  fetchInfo,
  downloadMedia,
  subscribeToProgress,
  unsubscribeFromProgress
};
