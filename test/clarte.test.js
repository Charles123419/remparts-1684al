import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../shared/engine.js';
import { depart, verifier, prix, AJOUTS, MODELES, garnir, TAILLE, PAS, cabane, ancien } from '../shared/plan.js';
import { PARTIES, ameliorer, morceau, reste, change } from '../shared/ameliorer.js';
import { MISSIONS } from '../shared/missions.js';

test('chaque amélioration en un clic se construit vraiment, jusqu’au bout', () => {
  for (const [nom, depuis, castle] of [['départ', depart(), 1], ['départ 3', depart(), 3], ['carré', ancien(2), 2], ['octogone', garnir(MODELES.octogone.f(TAILLE[4] / PAS, 'b'), 4, ['boulangerie', 'maison'], 2), 4]]) for (const k of PARTIES) {
    let P = depuis, n = 0; for (;; n++) { assert.ok(n < 60, `${nom} ${k} ne finit jamais`); const a = ameliorer(P, castle, k); assert.ok(!a.bloque, `${nom} ${k} : ${a.bloque}`); assert.ok(a.nom && a.etat); if (a.fini) break; assert.ok(a.action && a.gain); assert.ok(!verifier(a.plan, castle).err); assert.notEqual(JSON.stringify(a.plan), JSON.stringify(P)); if (k !== 'fosse') assert.ok(change(P, a.plan).length, `${k} doit se voir`); P = a.plan; }
    if (nom === 'départ' && k !== 'cour') assert.ok(n > 0);
  }
});
test('les morceaux se posent tout seuls, et la première amélioration est offerte', () => {
  for (const k of Object.keys(AJOUTS)) for (const castle of [1, 3]) { const r = morceau(depart(), castle, k); assert.ok(r.plan || r.bloque, k); if (castle === 3) assert.ok(r.plan, `${k} : ${r.bloque}`); }
  assert.equal(reste(ameliorer(depart(), 1, 'murs').plan, depart(), 10), 0);
});
test('le guide avance tout seul, et jamais en arrière', () => {
  let t = 1e12; const data = {}, g = new Game({ data, save: (k, v) => { data[k] = v; }, now: () => t }), p = g.addPlayer('Zoé'), n = () => g.viewMe(p.id).guide || 0;
  assert.equal(n(), 0); p.total = 5; p.pts = 60; assert.equal(n(), 1); g.build(p.id, ameliorer(p.plan, 1, 'murs').plan); assert.equal(n(), 2); assert.equal(p.pts, 60, 'payé avec les matériaux offerts');
  g.bake(p.id); assert.equal(n(), 3); g.recruit(p.id, 'soldat', 1); assert.equal(n(), 4); p.army.soldat = 1; assert.equal(n(), 4); g.buyLadders(p.id, 1); assert.equal(n(), 5); p.log.push({ k: 'attaque' }); assert.equal(n(), 6); p.pts = 99; g.upgradeCastle(p.id); assert.equal(n(), MISSIONS.length);
});
