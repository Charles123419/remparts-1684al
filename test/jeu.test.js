import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, replay } from '../shared/sim.js';
import { Game } from '../shared/engine.js';
import { count, defenders, CASTLES, TYPES, ARMS, UNITS, statsOf, defaultFlag, flagOk } from '../shared/rules.js';

const rep = { d: 1500, min: 80, max: 165 }, reps = n => Array(n).fill(rep), MIN = 60e3;
const world = () => { let t = 1e12, k = 7; const g = new Game({ now: () => t, rand: () => (k = k * 16807 % 2147483647) / 2147483647 }); const a = g.addPlayer('Alice'), b = g.addPlayer('Bob'); return { g, a, b, wait: ms => t += ms, now: () => t }; };
const push = (w, p, n) => { w.g.startSession(p.id); w.wait(n * 1500); return w.g.reps(p.id, reps(n)); };

test('une pompe = un point, et 5 pompes protègent 20 minutes', () => {
  const w = world(); w.wait(21 * MIN); assert.ok(w.a.shieldUntil < w.now());
  push(w, w.a, 4); assert.equal(w.a.pts, 4); assert.ok(w.a.shieldUntil < w.now());
  assert.equal(push(w, w.a, 1).shielded, true); assert.equal(w.a.shieldUntil, w.now() + 20 * MIN);
  w.wait(21 * MIN); assert.ok(w.a.shieldUntil < w.now(), 'sans pompes, la protection tombe');
});
test('4 pompes puis plus de 20 minutes : il faut recommencer', () => { const w = world(); w.wait(30 * MIN); push(w, w.a, 4); w.wait(21 * MIN); assert.equal(push(w, w.a, 1).shielded, false); });
test('les fausses pompes sont refusées', () => {
  const w = world(), g = w.g; assert.throws(() => g.reps(w.a.id, reps(1)), /séance/); g.startSession(w.a.id); w.wait(3000);
  assert.ok(g.reps(w.a.id, reps(40)).ok <= 3, 'pas plus que le temps écoulé'); w.wait(60e3);
  for (const bad of [{ d: 100, min: 80, max: 165 }, { d: 1500, min: 130, max: 165 }, { d: 1500, min: 80, max: 120 }, {}, null, { d: 'x' }]) assert.equal(g.reps(w.a.id, [bad]).ok, 0);
});
test('recruter coûte le bon prix et respecte la place', () => {
  const w = world(), g = w.g, id = w.a.id; assert.throws(() => g.recruit(id, 'soldat', 1), /pain|nourrit/); w.a.four = 9; assert.throws(() => g.recruit(id, 'soldat', 1), /manque/); w.a.pts = 500;
  g.recruit(id, 'cavalier', 1); assert.equal(w.a.pts, 485); g.recruit(id, 'soldat', 1); assert.equal(w.a.pts, 480);
  assert.throws(() => g.recruit(id, 'soldat', 80), /loger/); for (const n of [-1, 0, 1.5, NaN, '3']) assert.throws(() => g.recruit(id, 'soldat', n)); assert.throws(() => g.recruit(id, 'constructor', 1)); assert.equal(w.a.pts, 480);
});
test('attaque : protection, soldats en défense, un seul siège à la fois', () => {
  const w = world(), g = w.g, G = [{ side: 'sud', n: { soldat: 4 } }]; assert.throws(() => g.startAttack(w.a.id, w.b.id, G), /protégé/); w.wait(21 * MIN);
  assert.throws(() => g.startAttack(w.a.id, w.b.id, G), /défense/); g.setDefense(w.a.id, {}); assert.throws(() => g.startAttack(w.a.id, w.a.id, G));
  const b = g.startAttack(w.a.id, w.b.id, G); assert.throws(() => g.startAttack(w.a.id, w.b.id, G)); assert.throws(() => g.setDefense(w.a.id, { porte: { soldat: 9 } }), /assez/);
  g.orders(w.a.id, b.id, [{ t: 0, k: 'entrer', u: [10, 11, 12, 13] }], false); const r = g.orders(w.a.id, b.id, [], true).res;
  assert.equal(r.win, false); assert.equal(w.a.army.soldat, 6 - (r.A.dead.soldat || 0)); assert.equal(w.a.log.length, 1); assert.equal(w.b.log[0].win, true); assert.ok(count(defenders(w.b.defense)) <= count(w.b.army));
  assert.deepEqual(g.orders(w.a.id, b.id, [], true).res, r, 'finir deux fois ne change rien');
});
test('une victoire pille un quart des pompes et protège le vaincu', () => {
  const w = world(), g = w.g; w.wait(21 * MIN); w.b.pts = 40; w.b.defense = { rempart: {}, porte: {}, donjon: {} }; g.setDefense(w.a.id, {}); w.a.echelles = 1;
  const b = g.startAttack(w.a.id, w.b.id, [{ side: 'sud', n: { soldat: 4, mousquetaire: 2 }, e: 1 }]), r = g.orders(w.a.id, b.id, [{ t: 0, k: 'entrer', u: [0, 1, 2, 3, 4, 5] }], true).res;
  assert.equal(r.win, true); assert.equal(r.loot, 10); assert.equal(w.b.pts, 30); assert.equal(w.a.pts, 10); assert.equal(w.b.shieldUntil, w.now() + 20 * MIN);
});
test('on peut protéger un voisin pour 5 pompes', () => { const w = world(); w.wait(21 * MIN); assert.throws(() => w.g.protect(w.a.id, w.b.id), /manque/); w.a.pts = 6; w.g.protect(w.a.id, w.b.id); assert.equal(w.a.pts, 1); assert.equal(w.b.shieldUntil, w.now() + 20 * MIN); });
test('attaquant disparu : la bataille se termine toute seule', () => { const w = world(), g = w.g; w.wait(21 * MIN); g.setDefense(w.a.id, {}); g.startAttack(w.a.id, w.b.id, [{ side: 'est', n: { soldat: 2 } }]); w.wait(16 * MIN); g.sweep(); assert.equal(g.besieged(w.b.id), false); assert.equal(w.a.log.length, 1); });
test('100 joueurs : personne sur le même emplacement', () => { const g = new Game(); for (let i = 0; i < 100; i++) g.addPlayer('J' + i); const P = Object.values(g.p); let m = 1e9; for (const a of P) for (const b of P) if (a !== b) m = Math.min(m, Math.hypot(a.x - b.x, a.z - b.z)); assert.ok(m > 50, 'écart ' + m); });

const def = { rempart: { mousquetaire: 5, canon: 1 }, porte: { soldat: 6 }, donjon: { cavalier: 2 } }, setup = { seed: 42, castle: 3, def, trainD: {}, trainA: {}, groups: [{ side: 'sud', n: { soldat: 14, mousquetaire: 8 } }, { side: 'est', n: { canon: 2, grenadier: 5, cavalier: 5 } }] };
test('bataille déterministe : le serveur retrouve le même résultat, même après JSON', () => {
  const s = new Sim(setup), log = [], me = s.units.filter(u => u.side === 'A').map(u => u.id), give = o => { log.push({ t: s.tick, ...o }); s.command(o); };
  while (!s.over) { if (s.tick === 0) give({ k: 'cible', b: 4, u: me.slice(22) }); if (s.tick === 60) give({ k: 'aller', x: 3.3, z: 35.7, u: me.slice(0, 22) }); if (s.tick === 300) give({ k: 'entrer', u: me }); if (s.tick === 600) give({ k: 'charger', u: me }); s.step(); }
  const r = replay(JSON.parse(JSON.stringify(setup)), JSON.parse(JSON.stringify(log))); assert.deepEqual(r.over, s.over); assert.deepEqual(r.units.map(u => [u.x, u.z, u.hp]), s.units.map(u => [u.x, u.z, u.hp]));
});
test('personne ne traverse un mur intact', () => {
  for (const side of ['sud', 'nord', 'est', 'ouest']) { const s = new Sim({ ...setup, def: { rempart: {}, porte: {}, donjon: {} }, groups: [{ side, n: { cavalier: 20 } }] }), u = s.units.map(u => u.id); s.command({ k: 'aller', x: 0, z: 0, u });
    while (!s.over) { s.step(); if (!s.portals().length) for (const v of s.units) assert.ok(!s.inside(v.x, v.z), side); if (s.tick > 1500) break; } }
});
test('les canons ouvrent une brèche et l’infanterie entre par là', () => {
  const s = new Sim({ ...setup, def: { rempart: {}, porte: { soldat: 1 }, donjon: {} }, groups: [{ side: 'est', n: { canon: 4, soldat: 12 } }] }), A = s.units.filter(u => u.side === 'A'), c = A.filter(u => u.type === 'canon').map(u => u.id), i = A.filter(u => u.type === 'soldat').map(u => u.id);
  s.command({ k: 'cible', b: 4, u: c }); while (s.b[4].alive && s.tick < 1500) s.step(); assert.equal(s.b[4].alive, false); s.command({ k: 'entrer', u: i }); while (!s.over) s.step(); assert.equal(s.over.win, true); assert.equal(s.b[0].alive, true, 'la porte est restée fermée');
});
test('replier sauve les soldats', () => { const s = new Sim(setup), u = s.units.filter(u => u.side === 'A').map(u => u.id); s.command({ k: 'replier', u }); while (!s.over) s.step(); assert.equal(s.over.why, 'repli'); assert.equal(count(s.over.lost.A), 0); });
test('ordres absurdes ignorés', () => { const s = new Sim(setup); for (const o of [null, {}, { k: 'aller', u: [0] }, { k: 'cible', b: 99, u: [15] }, { k: 'entrer', u: ['a', -1, 999, 0] }, { k: 'x', u: [15] }, { k: 'aller', x: NaN, z: 1, u: [15] }]) s.command(o); assert.ok(s.units.every(u => u.order === 'tenir')); });
test('le plus gros siège possible se rejoue vite', () => { const big = { soldat: 60, garde: 15, mousquetaire: 35, grenadier: 12, cavalier: 18, dragon: 8, canon: 8, mortier: 4 }, s0 = { seed: 1, castle: 5, def: { rempart: { mousquetaire: 60, canon: 5 }, porte: { soldat: 60, garde: 10 }, donjon: { cavalier: 25 } }, trainD: {}, trainA: {}, groups: [{ side: 'sud', n: big }] }; const t = performance.now(); replay(s0, []); const ms = performance.now() - t; assert.ok(ms < 4000, ms + " ms"); assert.ok(CASTLES[5].cap === 160); });

test('armes : payées une seule fois, puis libres, et vraiment utilisées en bataille', () => {
  const w = world(), g = w.g, id = w.a.id; assert.throws(() => g.chooseArm(id, 'soldat', 'hallebarde'), /manque/); w.a.pts = 100; g.chooseArm(id, 'soldat', 'hallebarde'); assert.equal(w.a.pts, 85);
  g.chooseArm(id, 'soldat', 'pique'); g.chooseArm(id, 'soldat', 'hallebarde'); assert.equal(w.a.pts, 85); for (const [t, a] of [['soldat', 'constructor'], ['soldat', 'mousquet'], ['toString', 'x'], ['soldat', null]]) assert.throws(() => g.chooseArm(id, t, a));
  w.wait(21 * MIN); g.setDefense(id, {}); const b = g.startAttack(id, w.b.id, [{ side: 'sud', n: { soldat: 3 } }]); assert.equal(b.setup.armsA.soldat, 'hallebarde'); assert.equal(new Sim(b.setup).units.find(u => u.side === 'A').dmg, 17);
});
test('chaque arme de chaque troupe tient une bataille entière sans erreur', () => {
  for (const t of TYPES) for (const a of Object.keys(ARMS[t])) { const st = statsOf(t, a); assert.ok(st.dmg > 0 && st.range > 0 && st.hp > 0, t + a); const s = new Sim({ seed: 3, castle: 1, def: { rempart: { mousquetaire: 2 }, porte: { soldat: 3 }, donjon: {} }, trainD: {}, trainA: {}, armsA: { [t]: a }, armsD: {}, groups: [{ side: 'sud', n: { [t]: 6 } }] }), u = s.units.filter(q => q.side === 'A').map(q => q.id); s.command({ k: 'cible', b: 0, u }); for (let i = 0; i < 1500 && !s.over; i++) { if (i === 700) s.command({ k: 'entrer', u }); s.step(); } assert.ok(s.units.every(q => Number.isFinite(q.x + q.z + q.hp)), t + a); assert.ok(UNITS[t].plural); }
});
test('drapeau et amis', () => {
  const w = world(), g = w.g, id = w.a.id, f = { p: 'croix', a: 'azur', b: 'argent', c: 'lion', t: 'or' }; g.setFlag(id, { ...f, x: 'intrus' }, '#1f479b'); assert.deepEqual(w.a.flag, f); assert.deepEqual(g.viewMap(w.b.id).find(p => p.id === id).flag, f);
  for (const [q, c] of [[{ ...f, p: '__proto__' }, '#1f479b'], [{ ...f, c: 'constructor' }, '#1f479b'], [null, '#1f479b'], [f, 'red;}']]) assert.throws(() => g.setFlag(id, q, c)); for (let i = 0; i < 200; i++) assert.ok(flagOk(defaultFlag(i)));
  g.friend(id, w.b.id, true); g.friend(id, w.b.id, true); assert.equal(w.a.friends.length, 1); assert.equal(g.viewMap(id).find(p => p.id === w.b.id).friend, true); assert.equal(g.viewMap(w.b.id).find(p => p.id === id).friend, false); g.friend(id, w.b.id, false); assert.equal(w.a.friends.length, 0); assert.throws(() => g.friend(id, id, true)); assert.throws(() => g.friend(id, 'personne', true));
});
test('une partie de la première version continue', () => {
  const data = {}, save = (k, v) => { if (v === null) delete data[k]; else data[k] = JSON.parse(JSON.stringify(v)); }, g = new Game({ data: {}, save }), a = g.addPlayer('Ancien'); a.pts = 33; g.put(a);
  const k = Object.keys(data).find(k => data[k]?.name === 'Ancien'), old = data[k]; for (const q of ['v', 'flag', 'arms', 'owned', 'friends']) delete old[q]; old.army = { soldat: 9, cavalier: 2 }; old.defense = { rempart: {}, porte: { soldat: 3 }, donjon: {} }; old.train = { soldat: 2 }; old.log = [{ k: 'attaque', b: 'x1', who: 'Bob', win: true, dead: 0, loot: 0, at: 1 }];
  const h = new Game({ data: JSON.parse(JSON.stringify(data)) }), me = h.viewMe(a.id); assert.equal(me.pts, 33); assert.ok(me.army.soldat >= 9 && me.army.cavalier >= 2); assert.ok(flagOk(me.flag)); assert.equal(me.train.soldat, 2); assert.equal(me.train.mortier, 1); assert.equal(me.log[0].b, undefined); h.setDefense(a.id, { rempart: {}, porte: { soldat: 2 }, donjon: {} });
});
test('des soldats libérés rejoignent le vainqueur d’un fort de brigands, sans dépasser la place', () => {
  const w = world(), g = w.g, n = Object.values(g.p).find(p => p.npc && p.castle === 1); w.a.four = 9; w.a.echelles = 2; w.a.army = { soldat: 12, mousquetaire: 7, tambour: 1 }; n.defense = { rempart: {}, porte: {}, donjon: {} }; g.setDefense(w.a.id, {}); const b = g.startAttack(w.a.id, n.id, [{ side: 'sud', n: { soldat: 12, mousquetaire: 7, tambour: 1 }, e: 2 }]), r = g.orders(w.a.id, b.id, [{ t: 0, k: 'entrer', u: Array.from({ length: 20 }, (_, i) => i) }], true).res;
  assert.equal(r.win, true); assert.ok(r.join > 0 && r.join <= 4); assert.ok(count(w.a.army) <= CASTLES[1].cap); assert.equal(count(w.a.army), 20 - count(r.A.dead) + r.join);
});
test('une demande piégée (« __proto__ ») n’abîme rien', async () => {
  const { actions } = await import('../shared/actions.js'), g = new Game({ now: () => 1e12 }), a = g.addPlayer('Alice'), A = actions(g); a.pts = 500;
  for (const id of ['__proto__', 'constructor', 'toString']) for (const k in A) if (k !== 'sortie') { try { A[k](a.id, { id, type: id, k: id, role: id, n: 1, on: true, ok: true, groups: [{ side: 'sud', n: { soldat: 1 } }], list: [] }); } catch (e) { assert.equal(e.constructor.name, 'GameError', `${k} ${id} : ${e.message}`); } }
  for (const k in {}) assert.fail('Object.prototype abîmé : ' + k);
});
