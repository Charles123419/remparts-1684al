import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../shared/engine.js';
import { Bots } from '../shared/bots.js';
import { count, defaultFlag, TYPES } from '../shared/rules.js';

test('démo : les compagnons rejoignent, donnent, se battent, et le clan rival fait la guerre', () => {
  let t = 1e12, k = 11; const seen = [], g = new Game({ now: () => t, rand: () => (k = k * 16807 % 2147483647) / 2147483647, emit: (w, m) => { if (!w || w === me?.id) seen.push(m); } }); let me; me = g.addPlayer('Moi'); g.online = id => id === me.id; let B = new Bots(g, me.id); me.pts = 500; me.four = 9; me.army = { soldat: 12, mousquetaire: 7, tambour: 1 };
  const run = (s, f) => { for (const e = t + s * 1e3; t < e;) { t += 100; g.tick(); B.tick(); for (const p of Object.values(g.p)) if (p.army) { const a = g.awayTroops(p.id); for (const y of TYPES) assert.ok((a[y] || 0) <= (p.army[y] || 0), `${p.name} : ${y}`); } if (f?.()) return true; } };
  assert.equal(Object.values(g.clans).length, 1); run(30); assert.equal(Object.values(g.p).filter(p => p.bot === 'ami' && p.clan).length, 0, 'sans clan, ils attendent');
  g.askClan(me.id, Object.keys(g.clans)[0]); run(6); assert.ok(!me.clan); assert.ok(seen.some(m => /refuse/.test(m.msg)));
  g.createClan(me.id, { name: 'Les Loups', tag: 'LOUP', flag: defaultFlag(2) }); const c = g.clanOf(me.id); run(40); assert.equal(Object.keys(c.members).length, 5); g.give(me.id, 40); run(20); assert.ok(c.chest > 60, 'ils donnent aussi : ' + c.chest); g.buildFort(me.id);
  const n = c.chat.length; g.chat(me.id, 'Envoyez des renforts !'); run(8); assert.ok(c.chat.length > n + 1); assert.ok(g.guests(me.id).length); run(60);
  const f = Object.values(g.p).filter(p => p.npc && !p.fort && p.castle === 1 && !g.refuseTarget(me.id, p))[0]; me.defense = { rempart: {}, porte: {}, donjon: {} }; g.startRally(me.id, f.id, [{ side: 'sud', n: { soldat: 12, mousquetaire: 7 } }]); run(20); const r = g.rallyOf(me.id); assert.equal(r.parts.length, 5); const b = g.launch(me.id, r.id).battle; run(420, () => g.battles[b.id].res); assert.ok(g.battles[b.id].res.win, 'ensemble, ils prennent le fort'); assert.equal(f.clan, c.id);
  g.defy(me.id, Object.values(g.clans).find(x => x.id !== c.id).id); run(6); const w = g.warOf(c.id); assert.ok(w, 'le rival accepte'); me.shieldUntil = 0; let raid; run(400, () => raid = g.lives().find(x => x.clan !== c.id)); assert.ok(raid, 'le rival attaque'); assert.ok(g.viewClan(me.id).clan.lives.length); run(420, () => raid.res); assert.ok(raid.res); assert.ok(w.score[c.id] + w.score[w.b === c.id ? w.a : w.b] > 0);
  run(900, () => Object.values(g.rallies).some(x => g.p[x.by].bot === 'ami')) || assert.fail('un compagnon propose un assaut'); B = new Bots(g, me.id); assert.equal(Object.values(g.p).filter(p => p.bot).length, 8, 'pas de doublons au retour'); g.leaveClan(me.id); run(30); assert.ok(!g.clans[c.id]);
});
