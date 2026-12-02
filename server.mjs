import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const DATA_DIR = path.join(__dirname, 'data', 'booths');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.argv.includes('--localhost-only') ? '127.0.0.1' : '0.0.0.0';
const AUTO_OPEN = process.argv.includes('--open');

fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
};

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

function isValidId(id) {
  return typeof id === 'string' && /^[a-z0-9_-]{4,40}$/i.test(id);
}

function generateId() {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(10);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

async function handleApi(req, res, url) {
  if (req.method === 'GET') {
    if (url.searchParams.get('ping') === '1') {
      const ip = getLanIp();
      return sendJson(res, 200, {
        ok: true,
        blob: true,
        localServer: true,
        lanUrl: ip ? `http://${ip}:${PORT}` : undefined,
      });
    }

    const id = url.searchParams.get('id');
    if (!isValidId(id)) {
      return sendJson(res, 400, { error: 'Invalid booth id' });
    }
    const filePath = path.join(DATA_DIR, `${id}.json`);
    if (!fs.existsSync(filePath)) {
      return sendJson(res, 404, { error: 'not found' });
    }
    const record = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (url.searchParams.get('status') === '1') {
      return sendJson(res, 200, {
        host: Boolean(record.host && record.host.length),
        guest: Boolean(record.guest && record.guest.length),
      });
    }
    return sendJson(res, 200, record);
  }

  if (req.method === 'POST') {
    try {
      const body = await readBody(req);
      if (body.role === 'host') {
        if (!Array.isArray(body.frames) || body.frames.length !== 4) {
          return sendJson(res, 400, { error: 'Expected 4 frames' });
        }
        const id = generateId();
        const now = Date.now();
        const record = {
          id,
          host: body.frames,
          guest: null,
          heart: null,
          captions: Array.isArray(body.captions) ? body.captions : undefined,
          createdAt: now,
          updatedAt: now,
        };
        fs.writeFileSync(path.join(DATA_DIR, `${id}.json`), JSON.stringify(record));
        return sendJson(res, 200, { id });
      }

      if (body.role === 'guest') {
        if (!isValidId(body.id) || !Array.isArray(body.frames) || body.frames.length !== 4) {
          return sendJson(res, 400, { error: 'Invalid booth payload' });
        }
        const filePath = path.join(DATA_DIR, `${body.id}.json`);
        if (!fs.existsSync(filePath)) {
          return sendJson(res, 404, { error: 'not found' });
        }
        const existing = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (existing.guest && existing.guest.length === 4) {
          return sendJson(res, 409, { error: 'Someone already finished this booth.' });
        }
        existing.guest = body.frames;
        existing.heart = body.heart || null;
        existing.updatedAt = Date.now();
        fs.writeFileSync(filePath, JSON.stringify(existing));
        return sendJson(res, 200, { ok: true });
      }

      return sendJson(res, 400, { error: 'Unknown role' });
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || 'Server error' });
    }
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}

function openBrowser(url) {
  const cmd =
    process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/api/booth') {
    handleApi(req, res, url);
    return;
  }

  let relPath = decodeURIComponent(url.pathname);
  if (relPath === '/') relPath = '/index.html';

  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let target = path.join(DIST_DIR, safePath);

  if (!target.startsWith(DIST_DIR) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    target = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(target)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Build not found. Run "npm run build" first.');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';

  if (ext === '.html') {
    let html = fs.readFileSync(target, 'utf8');
    if (!html.includes('<meta name="otherhalf-api" content="1"')) {
      const marker = '<meta charset="utf-8" />';
      if (html.includes(marker)) {
        html = html.replace(marker, `${marker}\n    <meta name="otherhalf-api" content="1" />`);
      } else {
        const idx = html.lastIndexOf('</head>');
        if (idx !== -1) {
          html = `${html.slice(0, idx)}  <meta name="otherhalf-api" content="1" />\n  ${html.slice(idx)}`;
        }
      }
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    res.end(html);
    return;
  }

  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(target).pipe(res);
});

server.listen(PORT, HOST, () => {
  const localUrl = `http://localhost:${PORT}`;
  const lanIp = HOST === '0.0.0.0' ? getLanIp() : null;
  console.log(`\n  other half (offline local booth server)`);
  console.log(`  Local:   ${localUrl}`);
  if (lanIp) {
    console.log(`  LAN:     http://${lanIp}:${PORT}  (for another device on same Wi-Fi)`);
  }
  console.log(`  Data:    ${DATA_DIR}`);
  console.log(`  Press Ctrl+C to stop.\n`);
  if (AUTO_OPEN) openBrowser(localUrl);
});
