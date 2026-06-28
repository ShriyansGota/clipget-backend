// ClipGet Backend — video info + download API
// Deploy this folder to Render.com / Railway.app (free tier works for low traffic)

const express = require('express');
const cors = require('cors');
const ytdl = require('@distube/ytdl-core');

const app = express();
app.use(cors()); // allow your frontend domain to call this API

const PORT = process.env.PORT || 3000;

// Helper: format seconds -> mm:ss
function formatDuration(seconds) {
  const s = parseInt(seconds, 10) || 0;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

// GET /api/info?url=...
// Returns title, thumbnail, duration, and a clean list of downloadable formats
app.get('/api/info', async (req, res) => {
  const { url } = req.query;

  if (!url || !ytdl.validateURL(url)) {
    return res.status(400).json({ error: 'Invalid or unsupported YouTube link.' });
  }

  try {
    const info = await ytdl.getInfo(url);
    const details = info.videoDetails;

    // Pick a few sensible formats: best audio-only + a handful of video qualities
    const audioFormats = ytdl
      .filterFormats(info.formats, 'audioonly')
      .slice(0, 2)
      .map(f => ({
        itag: f.itag,
        label: `MP3 / Audio — ${f.audioBitrate || '~128'}kbps`
      }));

    const videoFormats = ytdl
      .filterFormats(info.formats, 'videoandaudio')
      .sort((a, b) => (b.height || 0) - (a.height || 0))
      .filter((f, idx, arr) => arr.findIndex(x => x.height === f.height) === idx) // unique heights
      .slice(0, 4)
      .map(f => ({
        itag: f.itag,
        label: `MP4 — ${f.qualityLabel || f.height + 'p'}`
      }));

    res.json({
      title: details.title,
      thumbnail: details.thumbnails?.[details.thumbnails.length - 1]?.url,
      duration: formatDuration(details.lengthSeconds),
      formats: [...videoFormats, ...audioFormats]
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Video info nahi mil paya. Link check karein ya kuch der baad try karein.' });
  }
});

// GET /api/download?url=...&itag=...
// Streams the chosen format directly to the user's browser as a download
app.get('/api/download', async (req, res) => {
  const { url, itag } = req.query;

  if (!url || !ytdl.validateURL(url) || !itag) {
    return res.status(400).send('Invalid request.');
  }

  try {
    const info = await ytdl.getInfo(url);
    const format = info.formats.find(f => f.itag.toString() === itag.toString());
    if (!format) return res.status(404).send('Format not found.');

    const safeTitle = info.videoDetails.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 60);
    const ext = format.container || (format.hasVideo ? 'mp4' : 'm4a');

    res.header('Content-Disposition', `attachment; filename="${safeTitle}.${ext}"`);
    ytdl(url, { format }).pipe(res);
  } catch (err) {
    console.error(err);
    res.status(500).send('Download failed. Please try again.');
  }
});

app.get('/', (req, res) => {
  res.send('ClipGet backend is running.');
});

app.listen(PORT, () => {
  console.log(`ClipGet backend running on port ${PORT}`);
});
