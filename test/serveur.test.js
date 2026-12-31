import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../server/index.js';
import { adresse } from '../server/store.js';

const boot = async o => { const s = await createServer(o); await new Promise(r => s.server.listen(0, r)); s.url = `http://localhost:${s.server.address().port}`; return s; };
const client = s => { let cookie = ''; const f = async (name, body, h = {}) => { const r = await fetch(s.url + '/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie, ...h }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { code: r.status, set: c, ...await r.json() }; }; f.cookie = () => cookie; return f; };

test('l’adresse de la base est comprise même mal copiée', () => {
  const u = 'postgresql://jeu:mot@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require'; for (const t of [u, ` ${u}\n`, `'${u}'`, `psql '${u}'`, `"${u}"`]) assert.equal(adresse(t), u); assert.equal(adresse(undefined), ''); assert.equal(adresse('  '), ''); assert.throws(() => adresse('mon mot de passe'), /postgresql/);
});
test('comptes, triche et fichiers', async () => {
  const s = await boot({ file: ':memory:' }); try {
    const a = client(s), b = client(s); assert.equal((await a('moi')).code, 401);
    const r = await a('inscription', { name: 'Zoé', pass: 'secret12' }); assert.equal(r.code, 200); assert.match(r.set, /HttpOnly; SameSite=Lax/); assert.equal(r.me.name, 'Zoé'); assert.ok(!JSON.stringify(r).includes('hash')); assert.match(r.secret, /^[a-z2-9]{10}$/, 'un code secret, sans rien demander');
    assert.match((await b('inscription', { name: 'zoe', pass: 'secret12' })).error, /déjà pris/); assert.equal((await b('inscription', { name: '<b>' })).code, 400); assert.match((await b('inscription', { name: 'constructor' })).me.name, /constructor/); assert.match((await b('inscription', { name: 'constructor' })).error, /déjà pris/);
    assert.equal((await b('connexion', { name: 'Zoé', pass: 'mauvais1' })).code, 400); assert.equal((await b('connexion', { name: '__proto__', pass: 'mauvais1' })).code, 400); assert.equal((await b('connexion', { name: 'ZOE', pass: ' ' + r.secret.slice(0, 5).toUpperCase() + '-' + r.secret.slice(5) })).code, 200, 'le code, écrit comme on veut');
    const neuf = (await a('code')).secret; assert.equal((await b('connexion', { name: 'Zoé', pass: r.secret })).code, 400, 'l’ancien code ne marche plus'); assert.equal((await b('connexion', { name: 'Zoé', pass: neuf })).code, 200); assert.equal((await client(s)('code')).code, 401);
    await a('seance'); const t = await a('pompes', { reps: Array(40).fill({ d: 600, min: 80, max: 170 }) }); assert.ok(t.ok <= 3, 'crédité ' + t.ok);
    assert.equal((await a('constructor')).code, 404); assert.equal((await a('moi', {}, { 'Content-Type': 'text/plain' })).code, 415);
    const map = (await a('carte')).map; assert.ok(map.length > 6); assert.ok(map.every(p => !p.army && !p.defense), 'la carte ne révèle pas la défense');
    for (const p of ['/..%2fpackage.json', '/vendor/three/..%2f..%2f..%2fpackage.json', '/%00', '/server/index.js', '/data/jeu.db']) assert.equal((await fetch(s.url + p)).status, 404, p);
    for (const [p, ty] of [['/', 'text/html'], ['/shared/sim.js', 'text/javascript'], ['/vendor/three/three.module.js', 'text/javascript'], ['/vendor/mediapipe/wasm/vision_wasm_internal.wasm', 'application/wasm'], ['/vendor/fell/im-fell-english-sc-latin-400-normal.woff2', 'font/woff2'], ['/vendor/alegreya/alegreya-sans-latin-800-normal.woff2', 'font/woff2']]) { const q = await fetch(s.url + p, { method: 'HEAD' }); assert.equal(q.status, 200, p); assert.ok(q.headers.get('content-type').startsWith(ty), p); }
    let last; for (let i = 0; i < 9; i++) last = await b('connexion', { name: 'Zoé', pass: 'mauvais1' }); assert.match(last.error, /Trop d’essais/);
  } finally { await s.stop(); }
});
test('un ami attaque : l’autre est prévenu en direct', async () => {
  const s = await boot({ file: ':memory:' }); try {
    const a = client(s), b = client(s), A = (await a('inscription', { name: 'Ana', pass: 'secret12' })).me, B = (await b('inscription', { name: 'Ben', pass: 'secret12' })).me; s.game.p[B.id].shieldUntil = 0; s.game.online = () => true;
    assert.ok((await b('direct', { id: 'rien' })).error, 'rejoindre une bataille n’ouvre pas le flux');
    const es = await fetch(s.url + '/api/direct', { headers: { cookie: b.cookie() } }), rd = es.body.getReader(); await a('defense', { defense: {} });
    const { battle } = await a('attaquer', { id: B.id, groups: [{ side: 'sud', n: { soldat: 4 } }] }); assert.equal((await b('ordres', { id: battle.id, list: [], done: true })).code, 400, 'seul l’attaquant commande'); assert.ok(battle.live, 'Ben est là : la bataille est en direct'); const v = (await b('direct', { id: battle.id })).battle; assert.equal(v.camp, 'D'); assert.equal((await b('direct-ordres', { id: battle.id, list: [{ k: 'replier', u: v.setup ? [0, 1, 2] : [] }] })).code, 200);
    let txt = ''; while (!/Ana attaque/.test(txt)) txt += new TextDecoder().decode((await rd.read()).value); rd.cancel();
    const B2 = s.game.battles[battle.id], U = s.game.simOf(B2).units; B2.live.start = Date.now(); assert.equal((await a('direct-ordres', { id: battle.id, list: [{ k: 'replier', u: U.filter(u => u.side === 'A').map(u => u.id) }] })).code, 200); assert.deepEqual(B2.orders.map(o => o.d || 0), [1, 0]); B2.live.start -= 300000; s.game.tick(); assert.equal((await b('revoir', { id: battle.id })).battle.res.why, 'repli'); assert.equal((await a('moi')).me.id, A.id);
    // Ben parti, Ana joue seule comme avant
    s.game.present = () => false; s.game.p[B.id].shieldUntil = 0; s.game.p[A.id].army = { soldat: 6 }; const seul = (await a('attaquer', { id: B.id, groups: [{ side: 'sud', n: { soldat: 4 } }] })).battle; assert.ok(!seul.live); assert.equal((await b('ordres', { id: seul.id, list: [], done: true })).code, 400, 'seul l’attaquant commande'); assert.equal((await b('revoir', { id: seul.id })).code, 400); const r = await a('ordres', { id: seul.id, list: [{ t: 0, k: 'replier', u: s.game.battles[seul.id] ? Array.from({ length: 40 }, (_, i) => i) : [] }], done: true }); assert.equal(r.res.why, 'repli');
  } finally { await s.stop(); }
});
test('armes, drapeau et amis passent par le serveur', async () => {
  const s = await boot({ file: ':memory:' }); try {
    const a = client(s), b = client(s), A = (await a('inscription', { name: 'Ana', pass: 'secret12' })).me, B = (await b('inscription', { name: 'Ben', pass: 'secret12' })).me, f = { p: 'semis', a: 'azur', b: 'or', c: 'rien', t: 'or' }; s.game.p[A.id].pts = 30;
    let r = await a('armer', { type: 'mousquetaire', arme: 'fusil' }); assert.equal(r.code, 200); assert.equal(r.me.pts, 5); assert.equal(r.me.arms.mousquetaire, 'fusil'); assert.equal((await a('armer', { type: 'soldat', arme: 'epee' })).code, 400); assert.equal((await a('armer', { type: {}, arme: [] })).code, 400);
    r = await a('drapeau', { flag: f, color: '#1f479b' }); assert.deepEqual(r.me.flag, f); assert.equal((await a('drapeau', { flag: '<img>', color: '#1f479b' })).code, 400); assert.equal((await a('ami', { id: B.id, on: true })).code, 200); const m = (await a('carte')).map; assert.equal(m.find(p => p.id === B.id).friend, true); assert.ok(m.every(p => p.flag && !p.friends && !p.owned));
    for (const [p, ty] of [['/art/troupes.bin', 'application/octet-stream'], ['/art/taille_c.webp', 'image/webp'], ['/art/arbres.json', 'application/json']]) { const q = await fetch(s.url + p, { method: 'HEAD' }); assert.equal(q.status, 200, p); assert.ok(q.headers.get('content-type').startsWith(ty), p + q.headers.get('content-type')); }
  } finally { await s.stop(); }
});
test('tout est gardé après un redémarrage', async () => {
  const url = process.env.TEST_DATABASE_URL, dir = mkdtempSync(join(tmpdir(), 'remparts-')), o = url ? { url } : { file: join(dir, 'x.db') }, n = 'Léo' + Date.now().toString(36).slice(-5); try {
    let s = await boot(o); const a = client(s); const { secret } = await a('inscription', { name: n }); const id = (await a('moi')).me.id; s.game.p[id].pts = 77; s.game.p[id].four = 2; s.game.recruit(id, 'cavalier', 2); await s.stop();
    s = await boot(o); const b = client(s), r = await b('connexion', { name: n, pass: secret }); assert.equal(r.me.pts, 47); assert.equal(r.me.army.cavalier, 2); assert.equal((await b('moi', {}, { cookie: a.cookie() })).me.id, id, 'la session tient aussi'); await s.stop();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('sans direct, la relève apporte les nouvelles une seule fois', async () => {
  const s = await boot({ file: ':memory:' }); try {
    const a = client(s), b = client(s), A = (await a('inscription', { name: 'Ana', pass: 'secret12' })).me, B = (await b('inscription', { name: 'Ben', pass: 'secret12' })).me; s.game.p[B.id].shieldUntil = 0;
    assert.equal((await client(s)('suite', {})).code, 401);
    const { f, m } = await b('suite', { f: '', n: 0 }); assert.ok(f); assert.deepEqual(m, []); assert.ok(s.game.online(B.id)); assert.ok(!s.game.online(A.id));
    assert.notEqual((await a('suite', { f, n: 0 })).f, f, 'on ne lit pas le canal d’un autre');
    const lu = []; let n = 0; await a('defense', { defense: {} }); const p = b('suite', { f, n }); await a('attaquer', { id: B.id, groups: [{ side: 'sud', n: { soldat: 4 } }] });
    let r = await p; for (let i = 0; i < 6 && !/Ana attaque/.test(JSON.stringify(lu)); i++) { for (const [k, x] of r.m) { assert.ok(k > n); n = k; lu.push(x); } if (!/Ana attaque/.test(JSON.stringify(lu))) r = await b('suite', { f, n }); }
    assert.equal(lu.filter(x => /Ana attaque/.test(x.msg || '')).length, 1);
    assert.equal((await fetch(s.url + '/partage')).status, 404, 'page de partage absente d’un vrai hébergement');
  } finally { await s.stop(); }
});
