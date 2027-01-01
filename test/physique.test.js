// Règles 7 : la physique compte (échelles repoussées, chutes, hommes renversés, parades, boulets qui rebondissent).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, replay } from '../shared/sim.js';
import { Game } from '../shared/engine.js';

const copie = o => JSON.parse(JSON.stringify(o));
const setup = (o = {}) => ({ v: 7, seed: 3, castle: 2, def: { rempart: {}, porte: {}, donjon: { soldat: 2 } }, trainD: {}, trainA: {}, groups: [{ side: 'sud', n: { soldat: 14 }, e: 2 }], ...o });
const mene = (s, max = 1e9) => { const S = new Sim(s), log = [{ t: 0, k: 'entrer', u: S.units.filter(u => u.side === 'A').map(u => u.id) }], ev = []; S.command(log[0]); while (!S.over && S.tick < max) { S.step(); for (const e of S.events) ev.push({ ...e, t: S.tick }); } return { S, ev, log }; };
const graines = (o, f) => { for (let seed = 1; seed < 13; seed++) { const r = mene(setup({ ...o, seed })); if (f(r)) return r; } return null; };

test('les défenseurs du rempart repoussent une échelle, et les hommes tombent', () => {
  const r = graines({ def: { rempart: { soldat: 16 }, porte: {}, donjon: { soldat: 2 } } }, r => r.ev.some(e => e.e === 'repousse') && r.ev.some(e => e.e === 'chute')); assert.ok(r, 'au moins une fois en 12 batailles');
  for (const e of r.ev.filter(e => e.e === 'chute')) { assert.ok(e.h >= 0 && e.h <= 1); assert.equal(r.S.units[e.u].side, 'A'); }
});
test('sans personne en haut, aucune échelle n’est repoussée et on gagne', () => { const { S, ev } = mene(setup()); assert.ok(!ev.some(e => e.e === 'repousse')); assert.equal(S.over.win, true); });
test('un homme à terre ne bouge pas, ne frappe pas, puis se relève', () => {
  const S = new Sim(setup({ def: { rempart: {}, porte: {}, donjon: {} } })), u = S.units[0]; S.command({ t: 0, k: 'aller', u: [u.id], x: u.x + 9, z: u.z }); for (let i = 0; i < 10; i++) S.step(); S.renverse(u, 20); const x = u.x; for (let i = 0; i < 12; i++) S.step(); assert.ok(u.bas > 0 && Math.abs(u.x - x) < .8, 'il reste au sol'); for (let i = 0; i < 30; i++) S.step(); assert.equal(u.bas, 0); assert.ok(u.x > x + .5, 'il repart');
});
test('la charge de cavalerie et les explosions renversent ; l’acier se pare', () => {
  const r = graines({ groups: [{ side: 'sud', n: { soldat: 10, cavalier: 10, grenadier: 5, belier: 1 } }], def: { rempart: {}, porte: {}, donjon: { soldat: 16 } } }, r => r.ev.some(e => e.e === 'renverse') && r.ev.some(e => e.e === 'pare')); assert.ok(r);
});
test('un boulet rebondit, et personne ne traverse un mur en reculant', () => {
  const s = setup({ castle: 3, groups: [{ side: 'sud', n: { soldat: 16, canon: 3 } }], def: { rempart: { mousquetaire: 8 }, porte: {}, donjon: { canon: 2, soldat: 8 } } }), S = new Sim(s); let nb = 0; S.command({ t: 0, k: 'entrer', u: S.units.filter(u => u.side === 'A').map(u => u.id) });
  while (!S.over) { S.step(); for (const e of S.events) if (e.e === 'boum' && e.nb) nb++; for (const u of S.units) { assert.ok(Number.isFinite(u.x + u.z + u.hp)); if (u.side === 'A' && u.alive && !u.el && !S.open.length) assert.ok(!S.inside(u.x, u.z), 'dehors tant que rien n’est ouvert'); } } assert.ok(nb > 0);
});
test('règles 7 : rejouées à l’identique ; anciennes batailles sans physique', () => {
  for (const seed of [1, 2, 3]) { const s = setup({ seed, def: { rempart: { soldat: 8, mousquetaire: 6 }, porte: {}, donjon: { soldat: 6 } } }), { S, log } = mene(s); assert.deepEqual(replay(copie(s), copie(log)).over, S.over); const { ev } = mene({ ...s, v: 6 }); assert.ok(!ev.some(e => ['chute', 'renverse', 'pare', 'repousse'].includes(e.e))); }
  const g = new Game(), a = g.addPlayer('Alice'), b = g.addPlayer('Bob'); assert.equal(g.setupFor(a, b).v, 7);
});
