// Xsky web server: the game files, a small relay for weather and traffic (those services do not
// allow browsers to call them directly) and the multiplayer rooms. Settings (environment):
//   PORT                      default 8080
//   SITE_URL                  the public address, e.g. https://xsky.example (enables redirect and sitemap)
//   GOOGLE_SITE_VERIFICATION  the code from Search Console's "HTML tag" method
//   TRUST_PROXY=1             when a hosting proxy sets X-Forwarded-For
import http from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT || 8080);
// Render sets RENDER_EXTERNAL_URL itself, so the free address works before a domain is connected.
const ADDRESS = process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL;
const SITE = ADDRESS ? new URL(ADDRESS) : null;
if (SITE && SITE.protocol !== 'https:' && SITE.hostname !== 'localhost') throw new Error('SITE_URL must start with https://');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm',
  '.pck': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8' };

// ---------- weather and traffic
const cache = new Map();      // url -> { until, body: Promise<string> }
async function upstream(url, ttl) {
  const hit = cache.get(url);
  if (hit && hit.until > Date.now()) return hit.body;
  if (cache.size > 500) for (const [k, v] of cache) if (v.until <= Date.now()) cache.delete(k);
  if (cache.size > 2000) throw new Error('busy');
  if (++fetches > 120) throw new Error('busy');
  const get = async () => {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'xsky-web/1.0', Accept: '*/*' } });
    if (!r.ok) throw Object.assign(new Error('upstream ' + r.status), { refused: r.status < 500 });
    return r.text();
  };
  // one more try after a network or server error; never after a refusal such as 403 or 429
  const body = get().catch(async (e) => {
    if (e.refused) throw e;
    await new Promise((done) => setTimeout(done, 700));
    return get();
  });
  const entry = { until: Date.now() + ttl, body };
  cache.set(url, entry);
  body.catch(() => { entry.until = Date.now() + 5000; });   // leave the service alone for a moment
  return body;
}

const hits = new Map();       // address -> requests this minute
let fetches = 0;              // requests sent to the data services this minute, all players together
setInterval(() => { hits.clear(); fetches = 0; }, 60000).unref();
function limited(req) {
  const ip = process.env.TRUST_PROXY ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : req.socket.remoteAddress;
  const n = (hits.get(ip) || 0) + 1;
  hits.set(ip, n);
  return n > 60;
}

async function api(url, req, res) {
  let target, ttl;
  if (url.pathname === '/api/metar' && /^[A-Z]{4}$/.test(url.searchParams.get('ids') || '')) {
    target = `https://aviationweather.gov/api/data/metar?ids=${url.searchParams.get('ids')}&format=raw`;
    ttl = 300000;
  } else if (url.pathname === '/api/traffic') {
    // rounded so that nearby pilots share one request
    const lat = Math.round(parseFloat(url.searchParams.get('lat')) * 5) / 5;
    const lon = Math.round(parseFloat(url.searchParams.get('lon')) * 5) / 5;
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      target = `https://api.adsb.lol/v2/point/${lat}/${lon}/60`;
      ttl = 10000;
    }
  }
  if (!target) return res.writeHead(400).end();
  if (limited(req)) return res.writeHead(429).end();
  try {
    const body = await upstream(target, ttl);
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(body);
  } catch (e) {
    const why = String(e.cause?.code || e.name + ' ' + e.message).replace(/[^\w .:-]/g, '').slice(0, 80);
    console.error(target, why);
    res.writeHead(502, { 'X-Upstream-Error': why }).end();
  }
}

// ---------- pages search engines read
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const PAGES_URL = 'https://iclu0619.github.io/xsky-game/';
let page = null;
function index() {
  if (page) return page;
  let html = readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
  let head = '';
  if (SITE) html = html.replaceAll(PAGES_URL, SITE.origin + '/');
  if (process.env.GOOGLE_SITE_VERIFICATION) {
    head += `<meta name="google-site-verification" content="${esc(process.env.GOOGLE_SITE_VERIFICATION)}">`;
  }
  return (page = html.replace('</head>', head + '</head>'));
}

function text(res, type, body) {
  res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-cache' }).end(body);
}

// ---------- files
function file(url, req, res) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return res.writeHead(400).end(); }
  if (rel === '/play') return res.writeHead(301, { Location: 'play/' }).end();
  if (rel.endsWith('/')) rel += 'index.html';
  const full = path.join(PUBLIC, rel);
  if (!full.startsWith(PUBLIC + path.sep) || !existsSync(full) || !statSync(full).isFile()) return res.writeHead(404).end('Not found');
  const st = statSync(full);
  const tag = `"${st.size}-${Math.floor(st.mtimeMs)}"`;
  const head = { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache',
    ETag: tag, Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' };
  if (req.headers['if-none-match'] === tag) return res.writeHead(304, head).end();
  let send = full;
  if (/\bgzip\b/.test(req.headers['accept-encoding'] || '') && existsSync(full + '.gz')) {
    send = full + '.gz';
    head['Content-Encoding'] = 'gzip';
  }
  head['Content-Length'] = statSync(send).size;
  res.writeHead(200, head);
  if (req.method === 'HEAD') return res.end();
  createReadStream(send).on('error', () => res.destroy()).pipe(res);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return res.writeHead(400).end(); }
  if (url.pathname === '/healthz') return res.writeHead(200).end('ok');
  // one address for everyone: www and the host's own name move to SITE_URL
  if (SITE && req.headers.host !== SITE.host) {
    return res.writeHead(301, { Location: SITE.origin + url.pathname + url.search }).end();
  }
  if (url.pathname.startsWith('/api/')) return api(url, req, res);
  if (url.pathname === '/' || url.pathname === '/index.html') return text(res, 'text/html', index());
  if (url.pathname === '/robots.txt') {
    return text(res, 'text/plain', 'User-agent: *\nDisallow: /api/\n' + (SITE ? `Sitemap: ${SITE.origin}/sitemap.xml\n` : ''));
  }
  if (url.pathname === '/sitemap.xml' && SITE) {
    return text(res, 'application/xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE.origin}/</loc></url></urlset>\n`);
  }
  file(url, req, res);
});

// ---------- multiplayer: same messages as scripts/net.gd
const MAX_PLAYERS = 12, MAX_ROOMS = 200;
const RANGES = { lat: 90, lon: 180, alt: 30000, gs: 1200, trk: 360, hdg: 360, pitch: 180, roll: 180, vs: 400 };
const rooms = new Map();      // name -> Map(id -> socket)
let nextId = 2;

function clean(text) {
  let m;
  try { m = JSON.parse(text); } catch { return null; }
  if (!m || typeof m.name !== 'string' || typeof m.code !== 'string' || !/^[A-Z0-9]{4}$/.test(m.code)) return null;
  const out = { name: m.name.slice(0, 16), code: m.code, gear: m.gear === true };
  for (const k in RANGES) {
    if (typeof m[k] !== 'number' || !Number.isFinite(m[k]) || Math.abs(m[k]) > RANGES[k]) return null;
    out[k] = m[k];
  }
  return out;
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
server.on('upgrade', (req, sock, head) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return sock.destroy(); }
  const name = (url.searchParams.get('room') || 'public').slice(0, 24);
  const room = rooms.get(name);
  if (url.pathname !== '/ws' || (room ? room.size >= MAX_PLAYERS : rooms.size >= MAX_ROOMS)) return sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => join(ws, name));
});

function join(ws, name) {
  const id = String(nextId++);
  if (!rooms.has(name)) rooms.set(name, new Map());
  const room = rooms.get(name);
  room.set(id, ws);
  let last = 0;
  ws.alive = true;
  const send = (text) => {
    for (const [other, s] of room) if (other !== id && s.readyState === 1 && s.bufferedAmount < 32768) s.send(text);
  };
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => ws.terminate());
  ws.on('message', (data) => {
    if (Date.now() - last < 50) return;       // clients report ten times a second
    last = Date.now();
    const d = clean(data);
    if (d) send(JSON.stringify({ ...d, id }));
  });
  ws.on('close', () => {
    room.delete(id);
    if (room.size === 0) rooms.delete(name);
    else send(JSON.stringify({ id, bye: true }));
  });
}
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 20000).unref();

server.listen(PORT, () => console.log(`Xsky: http://localhost:${PORT}`));
