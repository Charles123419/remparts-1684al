import test from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../server/index.js';

const boot = async o => { const s = await createServer(o); await new Promise(r => s.server.listen(0, r)); s.url = `http://localhost:${s.server.address().port}`; return s; };
const client = s => { let cookie = ''; return async (name, body = {}) => { const r = await fetch(s.url + '/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body) }), c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { code: r.status, ...await r.json() }; }; };

test('en ligne : pseudo unique, mot de passe obligatoire, retour depuis un autre appareil', async () => {
  const s = await boot({ file: ':memory:' }); try {
    const a = client(s), b = client(s);
    assert.match((await a('inscription', { name: 'Zoé' })).error, /au moins 6/); assert.match((await a('inscription', { name: 'Zoé', pass: 'court' })).error, /au moins 6/); assert.match((await a('inscription', { name: 'Camille', pass: 'camille' })).error, /pas être ton pseudo/); assert.deepEqual((await a('libre', { name: 'Zoé' })).libre, true, 'rien n’a été créé');
    const r = await a('inscription', { name: 'Zoé', pass: 'été 2027 !' }); assert.equal(r.code, 200); assert.deepEqual(r.compte, { mdp: true }); assert.ok(!/hash|salt|été 2027/.test(JSON.stringify(r)));
    for (const n of ['zoe', 'ZOÉ', '  Zoé ']) { assert.match((await b('inscription', { name: n, pass: 'secret12' })).error, /déjà pris/); const l = await b('libre', { name: n }); assert.equal(l.libre, false); assert.equal(l.idees.length, 3); for (const q of l.idees) assert.equal((await b('libre', { name: q })).libre, true, q); }
    const npc = Object.values(s.game.p).find(p => p.npc); assert.equal((await b('libre', { name: npc.name.slice(0, 18) })).libre, npc.name.length > 18, 'le nom d’un fort est pris aussi');
    assert.match((await b('connexion', { name: 'Zoé', pass: 'été 2026 !' })).error, /incorrect/); assert.match((await b('connexion', { name: 'Inconnu', pass: 'secret12' })).error, /incorrect/); assert.equal((await b('moi')).code, 401);
    assert.equal((await b('connexion', { name: 'zoe', pass: 'e\u0301te\u0301 2027 !' })).me.id, r.me.id, 'accents tapés sur un autre appareil');
    assert.equal((await a('motdepasse', { pass: 'x' })).code, 400); assert.equal((await a('motdepasse', { pass: 'nouveau12' })).code, 200); assert.equal((await b('moi')).code, 401, 'les autres appareils sont déconnectés'); assert.equal((await a('moi')).me.id, r.me.id);
    assert.equal((await b('connexion', { name: 'Zoé', pass: 'été 2027 !' })).code, 400); assert.equal((await b('connexion', { name: 'Zoé', pass: 'nouveau12' })).code, 200);
    const [x, y] = await Promise.all([client(s)('inscription', { name: 'Lou', pass: 'secret12' }), client(s)('inscription', { name: 'lou', pass: 'secret34' })]); assert.deepEqual([x.code, y.code].sort(), [200, 400], 'deux inscriptions en même temps : une seule gagne');
  } finally { await s.stop(); }
});
test('un joueur d’avant les mots de passe garde son château et peut en choisir un', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'remparts-')), o = { file: join(dir, 'x.db') }; try {
    let s = await boot(o); const { me } = await client(s)('inscription', { name: 'Max', pass: 'secret12' }); s.store.save('a:max', { id: me.id, salt: 'sel', hash: scryptSync('abcde23456', 'sel', 32).toString('hex') }); await s.stop();
    s = await boot(o); const a = client(s), r = await a('connexion', { name: 'Max', pass: 'ABCDE-23456' }); assert.equal(r.me.id, me.id); assert.deepEqual(r.compte, { mdp: false });
    assert.deepEqual((await a('motdepasse', { pass: 'nouveau12' })).compte, { mdp: true }); assert.equal((await client(s)('connexion', { name: 'Max', pass: 'abcde23456' })).code, 400); assert.equal((await client(s)('connexion', { name: 'Max', pass: 'NOUVEAU12' })).code, 400, 'les majuscules comptent'); await s.stop();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('en solo : mêmes règles, gardées dans le navigateur', async () => {
  const ici = mkdtempSync(join(tmpdir(), 'remparts-')); cpSync('public/js/api.js', join(ici, 'js/api.js'), { recursive: true }); cpSync('shared', join(ici, 'shared'), { recursive: true }); writeFileSync(join(ici, 'package.json'), '{"type":"module"}');   // rangés comme dans la page
  const M = {}; globalThis.window = { REMPARTS_DEMO: true }; globalThis.addEventListener ??= () => {}; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => M[k] ?? null, setItem: (k, v) => { M[k] = v; } } });
  const vrai = globalThis.setInterval; globalThis.setInterval = (...a) => { const t = vrai(...a); t.unref(); return t; };
  try {
    const neuf = async n => (await import(join(ici, 'js/api.js?') + n)).api, garde = () => new Promise(r => setTimeout(r, 400)); let api = await neuf(1);
    await assert.rejects(api.call('moi'), e => e.status === 401); await assert.rejects(api.call('inscription', { name: 'Zoé', pass: '123' }), /au moins 6/);
    const { me } = await api.call('inscription', { name: 'Zoé', pass: 'secret12' }); await garde(); assert.ok(!M['remparts-demo'].includes('secret12'));
    api = await neuf(2); assert.equal((await api.call('moi')).me.id, me.id, 'on revient directement'); await api.call('sortie'); await garde();
    api = await neuf(3); await assert.rejects(api.call('moi'), e => e.status === 401); assert.equal((await api.call('libre', { name: 'zoe' })).idees.length, 3); await assert.rejects(api.call('inscription', { name: 'zoe', pass: 'secret12' }), /déjà pris/); await assert.rejects(api.call('connexion', { name: 'Zoé', pass: 'mauvais1' }), /incorrect/);
    const bot = Object.values(api.g.p).find(p => p.bot); assert.equal((await api.call('libre', { name: bot.name })).libre, false);
    const deux = await api.call('inscription', { name: 'Tom', pass: 'secret34' }); assert.notEqual(deux.me.id, me.id); assert.equal(api.bots.id ?? deux.me.id, deux.me.id); await api.call('sortie'); assert.equal((await api.call('connexion', { name: 'ZOE', pass: 'secret12' })).me.id, me.id);
    await api.call('motdepasse', { pass: 'nouveau12' }); await api.call('sortie'); await assert.rejects(api.call('connexion', { name: 'Zoé', pass: 'secret12' }), /incorrect/); assert.equal((await api.call('connexion', { name: 'Zoé', pass: 'nouveau12' })).me.id, me.id); await garde();
    // une partie d'avant les mots de passe s'ouvre toute seule, puis demande d'en choisir un
    const d = JSON.parse(M['remparts-demo']); for (const k in d) if (k.startsWith('a:') || k === 's:moi' || k === 'p:' + deux.me.id) delete d[k]; M['remparts-demo'] = JSON.stringify(d);
    api = await neuf(4); const v = await api.call('moi'); assert.equal(v.me.id, me.id); assert.deepEqual(v.compte, { mdp: false }); assert.deepEqual((await api.call('motdepasse', { pass: 'secret56' })).compte, { mdp: true }); await api.call('sortie'); assert.equal((await api.call('connexion', { name: 'Zoé', pass: 'secret56' })).me.id, me.id);
  } finally { globalThis.setInterval = vrai; rmSync(ici, { recursive: true, force: true }); }
});
