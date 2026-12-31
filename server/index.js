import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomInt, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { createGzip } from 'node:zlib';
import { Game, GameError } from '../shared/engine.js';
import { actions } from '../shared/actions.js';
import { openStore } from './store.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const kdf = promisify(scrypt);
const DIRS = { '/shared/': 'shared', '/vendor/three/': 'node_modules/three/build', '/vendor/mediapipe/': 'node_modules/@mediapipe/tasks-vision',
  '/vendor/fell/': 'node_modules/@fontsource/im-fell-english-sc/files', '/vendor/alegreya/': 'node_modules/@fontsource/alegreya-sans/files' };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const SESSION_MS = 365 * 24 * 3600 * 1000;
const sha = s => createHash('sha256').update(s).digest('hex');
const nameKey = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export async function createServer(opts = {}) {
  const store = await openStore(opts), data = await store.readAll();
  const accounts = {}, tokens = {}, streams = new Map();
  for (const [k, v] of Object.entries(data)) { if (k.startsWith('a:')) accounts[k.slice(2)] = v; if (k.startsWith('s:')) tokens[k.slice(2)] = v; }
  // Chaque page ouverte reçoit les nouvelles par un « canal » : le direct (SSE), ou la relève quand le réseau bloque le direct.
  const entre = (id, c) => { const neuf = !game.online(id); if (!streams.has(id)) streams.set(id, new Set()); streams.get(id).add(c); if (neuf) for (const k of streams.keys()) if (k !== id) emit(k, { t: 'carte' }); };
  const quit = (id, c) => { const s = streams.get(id); s?.delete(c); if (s && !s.size) { streams.delete(id); seen.set(id, Date.now()); setTimeout(() => { if (!game.online(id)) emit(null, { t: 'carte' }); }, 8500).unref(); } };
  const releves = new Map();
  const releve = (id, b, res) => new Promise(ok => {
    let c = releves.get(String(b.f));
    if (!c || c.id !== id) {
      const mine = [...releves.values()].filter(x => x.id === id); if (mine.length >= 6) mine[0].fin();
      c = { id, f: randomBytes(12).toString('base64url'), q: [], n: 0, attend: null, mort: null, send(m) { this.q.push([++this.n, m]); if (this.q.length > 400) this.q.shift(); this.rend(); }, beat() {},
        rend() { const a = this.attend; if (!a) return; this.attend = null; clearTimeout(a.t); this.veille(); a.ok({ f: this.f, m: this.q.slice() }); },
        veille() { clearTimeout(this.mort); this.mort = setTimeout(() => this.fin(), 12e3); this.mort.unref(); }, fin() { clearTimeout(this.mort); this.rend(); clearTimeout(this.mort); releves.delete(this.f); quit(id, this); }, end() { this.fin(); } };
      releves.set(c.f, c); entre(id, c); c.veille(); return ok({ f: c.f, m: [] });
    }
    c.rend(); const vu = +b.n || 0; c.q = c.q.filter(x => x[0] > vu); clearTimeout(c.mort); c.attend = { ok, t: setTimeout(() => c.rend(), 20e3) }; if (c.q.length) return c.rend();
    const a = c.attend; res.on('close', () => { if (c.attend === a) { c.attend = null; clearTimeout(a.t); c.veille(); } });
  });
  const emit = (who, m) => { for (const [id, set] of streams) if (who === null || who === id) for (const r of set) r.send(m); };
  const game = new Game({ data, save: store.save, emit, now: opts.now, bots: opts.bots ?? (process.env.BOTS === '0' ? null : process.env.NODE_TEST_CONTEXT ? null : {}) });
  // Un joueur est « là » si sa page est ouverte ; on patiente 8 secondes en cas de petite coupure.
  const seen = new Map(); game.present = id => streams.has(id); game.online = id => streams.has(id) || Date.now() - (seen.get(id) || 0) < 8000;

  // ---------- Comptes ----------
  const tries = new Map();   // freine les essais de mots de passe
  const limit = (key, max, ms) => { const now = Date.now(), t = (tries.get(key) || []).filter(x => now - x < ms); if (t.length >= max) throw new GameError('Trop d’essais. Attends une minute.'); t.push(now); tries.set(key, t); };
  const login = (res, id) => {
    const tok = randomBytes(32).toString('base64url'), h = sha(tok); tokens[h] = { id, until: Date.now() + SESSION_MS }; store.save('s:' + h, tokens[h]);
    res.setHeader('Set-Cookie', `sid=${tok}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${opts.secure ?? process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  };
  const who = req => { const m = /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie || ''); if (!m) return null; const h = sha(m[1]), t = tokens[h]; if (!t) return null; if (t.until < Date.now() || !game.p[t.id]) { delete tokens[h]; store.save('s:' + h, null); return null; } return { id: t.id, h }; };
  const check = n => {
    if (typeof n !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} _.'-]{1,17}$/u.test(n.trim())) throw new GameError('Le pseudo doit faire 2 à 18 lettres ou chiffres.');
    return n.trim();
  };
  // Pas de mot de passe à inventer : le navigateur se souvient du joueur, et un code secret permet de revenir depuis un autre appareil.
  const SIGNES = 'abcdefghjkmnpqrstuvwxyz23456789', nouveauCode = () => Array.from({ length: 10 }, () => SIGNES[randomInt(SIGNES.length)]).join('');
  const scelle = async code => { const salt = randomBytes(16).toString('hex'); return { salt, hash: (await kdf(code, salt, 32)).toString('hex') }; };
  const open = {
    async inscription({ name }, req, res) {
      const n = check(name), k = nameKey(n); limit('new:' + ip(req), 60, 3600e3);
      if (Object.hasOwn(accounts, k)) throw new GameError('Ce pseudo est déjà pris. Choisis-en un autre.');
      accounts[k] = { pending: true };   // réserve le pseudo pendant le calcul
      try { const code = nouveauCode(), { salt, hash } = await scelle(code), p = game.addPlayer(n); accounts[k] = { id: p.id, salt, hash }; store.save('a:' + k, accounts[k]); login(res, p.id); return { me: game.viewMe(p.id), secret: code, ...(opts.partage && { note: 1 }) }; }
      catch (e) { delete accounts[k]; throw e; }
    },
    async connexion({ name, pass }, req, res) {
      if (typeof name !== 'string' || typeof pass !== 'string' || pass.length > 100) throw new GameError('Pseudo ou code incorrect.');
      const k = nameKey(name.trim()); limit('ip:' + ip(req), 30, 60e3); limit('nom:' + k, 8, 60e3);
      const a = Object.hasOwn(accounts, k) && accounts[k].hash ? accounts[k] : null, essai = async t => { const h = await kdf(t, a?.salt || 'x', 32); return !!a && timingSafeEqual(h, Buffer.from(a.hash, 'hex')); };
      if (!await essai(pass) && !await essai(pass.toLowerCase().replace(/[^a-z0-9]/g, ''))) throw new GameError('Pseudo ou code incorrect.');
      login(res, a.id); game.voir(a.id); return { me: game.viewMe(a.id) };
    }
  };
  const ip = req => (process.env.TRUST_PROXY && req.headers['x-nf-client-connection-ip']) || (process.env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress;

  // ---------- Actions du jeu (il faut être connecté) ----------
  const api = actions(game);
  const body = req => new Promise((ok, ko) => { let s = '', n = 0; req.on('data', c => { n += c.length; if (n > 300e3) { ko(new GameError('Message trop long.')); req.destroy(); } else s += c; }); req.on('end', () => { try { const j = s ? JSON.parse(s) : {}; ok(j && typeof j === 'object' ? j : {}); } catch { ko(new GameError('Message illisible.')); } }); req.on('error', ko); });

  const server = http.createServer(async (req, res) => {
    const path = decodeURIComponentSafe(req.url.split('?')[0]);
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin');
    const json = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
    if (ferme) { res.setHeader('Retry-After', '2'); res.setHeader('Connection', 'close'); return json(503, { error: 'Le jeu redémarre, une seconde…' }); }
    try {
      if (path === '/sante') return json(200, { ok: true, jeu: 'remparts-1684' });
      // La page « lien pour tes amis » du jeu lancé à la maison : visible seulement sur l'ordinateur qui l'héberge.
      if (opts.partage && /^\/partage(\.json)?$/.test(path) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) {
        if (path.endsWith('.json')) return json(200, opts.partage.etat()); res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' }); return res.end(opts.partage.page);
      }
      if (path === '/api/direct' && req.method === 'GET') {
        const u = who(req); if (!u) return json(401, { error: 'Connecte-toi.' });
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); const c = { send: m => res.write(`data: ${JSON.stringify(m)}\n\n`), beat: () => res.write(': .\n\n'), end: () => res.end() };
        c.send({ t: 'bonjour' }); entre(u.id, c); req.on('close', () => quit(u.id, c)); return;
      }
      if (path.startsWith('/api/')) {
        const name = path.slice(5); if (req.method !== 'POST') return json(405, { error: 'POST attendu.' });
        // Le type JSON empêche un autre site d'envoyer un formulaire à la place du joueur.
        if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(415, { error: 'JSON attendu.' });
        const b = await body(req);
        if (Object.hasOwn(open, name)) return json(200, await open[name](b, req, res));
        const u = who(req); if (!u) return json(401, { error: 'Connecte-toi.' });
        if (name === 'sortie') { delete tokens[u.h]; store.save('s:' + u.h, null); res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0'); return json(200, { ok: true }); }
        game.voir(u.id);
        if (name === 'code') { limit('code:' + u.id, 10, 3600e3); const k = Object.keys(accounts).find(k => accounts[k].id === u.id), code = nouveauCode(); accounts[k] = { id: u.id, ...await scelle(code) }; store.save('a:' + k, accounts[k]); return json(200, { secret: code }); }
        if (name === 'suite') return json(200, await releve(u.id, b, res));
        if (!Object.hasOwn(api, name)) return json(404, { error: 'Action inconnue.' });
        return json(200, api[name](u.id, b));
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'Non.' });
      serveFile(req, res, path);
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof GameError) return json(400, { error: e.message });
      console.error(e); json(500, { error: 'Oups, erreur du serveur.' });
    }
  });
  const beat = setInterval(() => { game.sweep(); for (const s of streams.values()) for (const r of s) r.beat(); if (tries.size > 5000) tries.clear(); }, 25e3); beat.unref();
  // Le cœur des batailles en direct : dix battements par seconde.
  const pulse = setInterval(() => { try { game.tick(); } catch (e) { console.error(e); } }, 100); pulse.unref();
  let ferme = false; const coupe = () => { ferme = true; clearInterval(beat); clearInterval(pulse); for (const s of [...streams.values()]) for (const r of [...s]) r.end(); };
  store.surRelais(coupe);
  return { server, game, store, async stop() { coupe(); server.closeAllConnections(); await new Promise(r => server.close(r)); await store.close(); } };
}
const decodeURIComponentSafe = s => { try { return decodeURIComponent(s); } catch { return '/'; } };

function serveFile(req, res, path) {
  let base = 'public', rel = path === '/' ? '/index.html' : path;
  for (const [pre, dir] of Object.entries(DIRS)) if (path.startsWith(pre)) { base = dir; rel = path.slice(pre.length - 1); }
  const root = join(ROOT, base), file = normalize(join(root, rel));
  let st; try { st = file.startsWith(root + '/') && !path.includes('\0') && statSync(file); } catch {}
  if (!st || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Introuvable'); }
  const ext = extname(file), tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', ETag: tag, 'Cache-Control': path.startsWith('/vendor/') || ext === '.task' ? 'public, max-age=604800' : 'no-cache', 'Permissions-Policy': 'camera=(self)' };
  if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
  const zip = /\.(html|js|mjs|css|json|wasm|bin)$/.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '');
  if (zip) { h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; } else h['Content-Length'] = st.size;
  res.writeHead(200, h); if (req.method === 'HEAD') return res.end();
  const s = createReadStream(file); s.on('error', () => res.destroy()); zip ? s.pipe(createGzip({ level: 5 })).pipe(res) : s.pipe(res);
}

if (process.argv[1] === fileURLToPath(import.meta.url) && import.meta.url.endsWith('/server/index.js')) {
  const s = await createServer(), port = +process.env.PORT || 3000;
  s.server.listen(port, () => console.log(`Remparts 1684 : http://localhost:${port}`));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => { await s.stop(); process.exit(0); });
}
