// Le sergent : il commande les soldats d'un joueur absent pendant un assaut commun.
// Il donne de vrais ordres, enregistrés comme ceux des joueurs : il n'a donc pas besoin d'être déterministe.
import { SALVE } from './sim.js';
const CORPS = { belier: ['belier'], siege: ['canon', 'mortier'], sape: ['sapeur', 'grenadier'], pied: ['soldat', 'garde', 'tambour'], tir: ['mousquetaire', 'tireur'], cheval: ['cavalier', 'dragon'] };
export function pilote(sim, own, memo) {
  const out = [], us = sim.units.filter(u => u.side === 'A' && u.own === own && u.alive && !u.gone); if (!us.length) return out;
  const T = us.filter(u => u.d.shot === 'balle'); if (T.length > 2 && T.filter(u => u.foe).length > T.length * .6 && (sim.salves['A' + own] ?? -1e9) + SALVE < sim.tick) out.push({ k: 'salve', u: T.map(u => u.id) });
  const all = sim.units.reduce((n, u) => n + (u.side === 'A' && u.own === own), 0), open = !sim.shut(us[0]), but = (sim.G ? sim.gateFor(us[0]) : null) || sim.b[0], id = but.id, gate = but.alive;
  const give = (k, key, o) => { const u = us.filter(q => CORPS[k].includes(q.type)).map(q => q.id); if (!u.length || memo[k] === key) return; memo[k] = key; out.push({ ...o, u }); };
  if (us.length < all * .12 && all > 6) { for (const k in CORPS) give(k, 'fuite', { k: 'replier' }); return out; }
  // un point devant la porte visée : l = de côté, d = en avant
  const pt = (l, d) => ({ x: but.x + but.nx * d + but.nz * l, z: but.z + but.nz * d - but.nx * l });
  const px = ((own * 7) % 5 - 2) * 5, percent = sim.units.some(u => u.side === 'A' && u.alive && !u.gone && (sim.siege ? u.d.belier : u.d.bld > 1));
  const dehors = !sim.inside(us[0].x, us[0].z);
  if (!open && sim.siege) {
    // le bélier sur la porte, les canons sur le mur d'à côté, les hommes à pied aux échelles
    const m = sim.moyens(us[0]), w = sim.murPres(but); give('belier', 'porte' + id, { k: 'cible', b: id }); if (w) give('siege', 'mur' + w.id, { k: 'cible', b: w.id });
    for (const k of ['pied', 'sape']) if (m.ech || !m.belier) give(k, 'entre' + id, { k: 'entrer' }); else give(k, 'attend' + id, { k: 'aller', ...pt(px, dehors ? 17 : 9) });
    give('tir', 'tir' + id, { k: 'aller', ...pt(px * 1.6, dehors ? 17 : 8) }); if (dehors) give('cheval', 'attend' + id, { k: 'aller', ...pt(px * 2 + 12, 27) });
  } else if (!open) {
    give('siege', 'porte' + id, { k: 'cible', b: id }); give('sape', 'porte' + id, { k: 'cible', b: id });
    if (percent) give('pied', 'attend' + id, { k: 'aller', ...pt(px, dehors ? 19 : 9) }); else give('pied', 'porte' + id, { k: 'cible', b: id });
    give('tir', 'tir' + id, { k: 'aller', ...pt(px * 1.6, dehors ? 17 : 8) }); if (dehors) give('cheval', 'attend' + id, { k: 'aller', ...pt(px * 2 + 12, 27) });
  } else {
    memo.t ??= sim.tick; give('belier', 'gare', { k: 'entrer' }); give('pied', 'entre', { k: 'entrer' }); give('sape', 'entre', { k: 'entrer' }); if (sim.tick > memo.t + 25) give('cheval', 'entre', { k: 'entrer' }); if (sim.tick > memo.t + 70) give('tir', 'entre', { k: 'entrer' });
    if (gate) give('siege', 'porte' + id, { k: 'cible', b: id }); else give('siege', 'tient', { k: 'tenir' });
  }
  return out;
}
