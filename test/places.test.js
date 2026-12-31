import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../shared/engine.js';
import { PLACES, ABSENCE } from '../shared/seigneurs.js';

const monde = (o = {}) => { let t = 1e12, k = 7; const seen = [], ici = new Set(), g = new Game({ bots: {}, now: () => t, rand: () => (k = k * 16807 % 2147483647) / 2147483647, emit: (w, m) => seen.push([w, m]), ...o }); g.present = g.online = id => ici.has(id); return { g, seen, ici, plus: ms => { t += ms; g.tick(); }, now: () => t }; };
const bots = g => Object.values(g.p).filter(p => p.bot === 'seigneur'), vrais = g => Object.values(g.p).filter(p => !p.npc && !p.bot && !p.dort);
const juste = g => { const L = Object.values(g.p).filter(p => !p.dort); assert.equal(new Set(L.map(p => p.slot)).size, L.length, 'une place chacun'); };

test('chaque joueur qui arrive prend la place d’un ordinateur, tout près des autres joueurs', () => {
  const w = monde(), g = w.g; assert.equal(bots(g).length, PLACES); const J = [];
  for (let i = 1; i <= PLACES; i++) { J.push(g.addPlayer('J' + i)); assert.equal(bots(g).length, PLACES - i); juste(g); }
  const loin = Math.max(...J.slice(0, 5).map(p => Math.hypot(p.x - J[0].x, p.z - J[0].z))); assert.ok(loin < 330, 'les premiers sont voisins : ' + loin);
  g.addPlayer('Un de plus'); assert.equal(bots(g).length, 0); assert.equal(vrais(g).length, PLACES + 1); juste(g); assert.ok(w.seen.some(([a, m]) => a === null && m.qui?.name === 'J3'), 'tout le monde est prévenu');
  assert.equal(g.viewMap(J[0].id).filter(p => p.name === 'J4').length, 1); w.ici.add(J[3].id); assert.equal(g.viewMap(J[0].id).find(p => p.name === 'J4').on, true); assert.equal(g.viewMap(J[0].id).find(p => p.name === 'J5').on, false); assert.equal(g.viewMap(J[0].id).find(p => p.npc).on, undefined);
});
test('un joueur parti longtemps est remplacé par un ordinateur, puis retrouve son château', () => {
  const w = monde(), g = w.g, a = g.addPlayer('Ana'), b = g.addPlayer('Ben'); w.ici.add(a.id); b.pts = 321; b.castle = 3; b.army.soldat = 9; w.plus(ABSENCE / 2); assert.ok(!b.dort, 'pas trop vite');
  w.plus(ABSENCE); assert.ok(b.dort); assert.ok(!a.dort, 'Ana est là'); assert.equal(bots(g).length, PLACES - 1); juste(g); assert.ok(!g.viewMap(a.id).some(p => p.id === b.id)); assert.throws(() => g.startAttack(a.id, b.id, [{ side: 'sud', n: { soldat: 1 } }]), /voyage/); for (let i = 0; i < 400; i++) w.plus(60e3); assert.ok(!b.menace, 'personne ne l’attaque pendant ce temps');
  const again = new Game({ bots: {}, now: w.now, data: Object.fromEntries(Object.values(g.p).map(p => ['p:' + p.id, structuredClone(p)])) }); assert.ok(again.p[b.id].dort, 'gardé après un redémarrage'); assert.equal(bots(again).length, PLACES - 1);
  g.voir(b.id); assert.ok(!b.dort); assert.equal(b.pts, 321); assert.equal(b.castle, 3); assert.equal(b.army.soldat, 9); assert.ok(b.shieldUntil > w.now(), 'protégé le temps de se remettre'); assert.equal(bots(g).length, PLACES - 2); juste(g); assert.ok(g.viewMap(a.id).some(p => p.id === b.id));
});
test('un ordinateur en pleine bataille ne disparaît pas sous les pieds de l’attaquant', () => {
  const w = monde(), g = w.g, a = g.addPlayer('Ana'); a.army.soldat = 10; a.defense = { rempart: {}, porte: {}, donjon: {} }; const pris = bots(g).sort((x, y) => x.slot - y.slot)[0]; pris.shieldUntil = 0; g.startAttack(a.id, pris.id, [{ side: 'sud', n: { soldat: 4 } }]);
  for (let i = 0; i < PLACES + 3; i++) g.addPlayer('J' + i); assert.ok(g.p[pris.id], 'il reste'); juste(g); assert.equal(bots(g).length, 1); w.plus(16 * 60e3); g.sweep(); w.plus(61e3); assert.equal(bots(g).length, 0, 'puis il laisse sa place');
});
