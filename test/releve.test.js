import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/index.js';

// Le tunnel gratuit ne laisse pas passer le direct : la page doit basculer toute seule sur la relève.
test('la page passe à la relève quand le direct reste muet', async () => {
  const s = await createServer({ file: ':memory:' }); await new Promise(r => s.server.listen(0, r)); const url = `http://localhost:${s.server.address().port}`, vrai = globalThis.fetch;
  const F = {}; let cookie = '', fermes = 0;
  globalThis.window = {}; globalThis.EventSource = class { close() { fermes++; } };   // ne dit jamais bonjour
  globalThis.fetch = async (u, o) => { const r = await vrai(url + u, { ...o, headers: { ...o.headers, cookie } }), c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; F[u] = (F[u] || 0) + 1; return r; };
  try {
    const { api } = await import('../public/js/api.js'), { me } = await api.call('inscription', { name: 'Emma', pass: 'secret12' }), recu = []; api.listen(m => recu.push(m));
    assert.ok(!s.game.online(me.id)); await new Promise(r => setTimeout(r, 5600)); assert.equal(fermes, 1); assert.ok(s.game.online(me.id)); assert.deepEqual(recu.map(m => m.t), ['ouvert']);
    for (let i = 0; i < 5; i++) { s.game.emit(me.id, { t: 'essai', i }); if (i % 2) await new Promise(r => setTimeout(r, 40)); }
    await new Promise(r => setTimeout(r, 300)); assert.deepEqual(recu.filter(m => m.t === 'essai').map(m => m.i), [0, 1, 2, 3, 4]); assert.ok(F['/api/suite'] < 12, 'pas de rafale');
    api.stop();
  } finally { globalThis.fetch = vrai; await s.stop(); }
});
