const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3456;
const HOST = '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const DATA_FILE = path.join(DATA_DIR, 'app-data.json');
const TEMP_FILE = path.join(DATA_DIR, 'app-data.tmp.json');

// Ensure data & backup directories exist
fs.mkdirSync(BACKUP_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

let lastBackupDay = null;

function maybeCreateDailyBackup(rawJson) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const backupFile = path.join(BACKUP_DIR, `backup-${today}.json`);
    if (lastBackupDay !== today || !fs.existsSync(backupFile)) {
      fs.writeFileSync(backupFile, rawJson, 'utf8');
      lastBackupDay = today;
      // Keep only the 14 most recent daily backups
      const files = fs.readdirSync(BACKUP_DIR)
        .filter(f => f.startsWith('backup-') && f.endsWith('.json'))
        .sort();
      while (files.length > 14) {
        const oldest = files.shift();
        fs.unlinkSync(path.join(BACKUP_DIR, oldest));
      }
    }
  } catch (err) {
    console.error('[Backup warning]', err.message);
  }
}

function readDataFile() {
  try {
    if (!fs.existsSync(DATA_FILE)) return null;
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.error('[Read error]', err.message);
    return null;
  }
}

function writeDataFileAtomic(data) {
  const raw = JSON.stringify(data, null, 2);
  fs.writeFileSync(TEMP_FILE, raw, 'utf8');
  fs.renameSync(TEMP_FILE, DATA_FILE);
  maybeCreateDailyBackup(raw);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 25 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function serveStatic(req, res, urlPath) {
  let cleanPath = urlPath.split('?')[0];
  if (cleanPath === '/' || cleanPath === '') {
    cleanPath = '/index.html';
  }
  const safePath = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        // SPA fallback
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (err2, html) => {
          if (err2) {
            res.writeHead(404);
            res.end('Not found');
          } else {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(html);
          }
        });
      } else {
        res.writeHead(500);
        res.end('Internal server error');
      }
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = req.url || '/';

  // API endpoints
  if (urlPath === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
  }

  if (urlPath === '/api/data' && req.method === 'GET') {
    const data = readDataFile();
    return sendJson(res, 200, { exists: data !== null, data });
  }

  if (urlPath === '/api/data' && (req.method === 'PUT' || req.method === 'POST')) {
    try {
      const rawBody = await readBody(req);
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== 'object') {
        return sendJson(res, 400, { ok: false, error: 'Invalid JSON payload' });
      }
      parsed.lastSavedAt = new Date().toISOString();
      writeDataFileAtomic(parsed);
      return sendJson(res, 200, { ok: true, lastSavedAt: parsed.lastSavedAt });
    } catch (err) {
      console.error('[Save error]', err.message);
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (urlPath === '/api/backups' && req.method === 'GET') {
    try {
      const files = fs.readdirSync(BACKUP_DIR)
        .filter(f => f.endsWith('.json'))
        .sort()
        .reverse();
      return sendJson(res, 200, { backups: files });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  // Static files
  serveStatic(req, res, urlPath);
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  =====================================================');
  console.log('   PinkBloom Planner & Habit Studio is running!');
  console.log(`   URL:  http://localhost:${PORT}`);
  console.log(`   Data: ${DATA_FILE}`);
  console.log('  -----------------------------------------------------');
  console.log('   All your changes are saved automatically to disk.');
  console.log('   Keep this window open while using the app.');
  console.log('   Press Ctrl+C or close this window to stop.');
  console.log('  =====================================================');
  console.log('');
});
