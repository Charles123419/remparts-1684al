// Placer ses soldats à la main dans son château : « ces 5 mousquetaires, sur ce mur ».
// Les positions choisies vivent dans defense.pos[poste][genre] = [[x, z], …] ; les autres soldats se rangent tout seuls.
import { UNITS, POSTS, POST_KEYS } from './rules.js';

/** Jusqu'où l'on peut se poster devant ses murs, en mètres. */
export const DEVANT = 12;
const loin = (ax, az, bx, bz) => Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz));
const gros = t => !!(UNITS[t].mount || UNITS[t].big);

/** Le mur dont le chemin de ronde passe à cet endroit, ou null. */
export function murSous(sim, x, z) {
  let m = null, d = 1.5; for (const b of sim.b) if (b.kind === 'mur' && b.alive !== false && b.ux !== undefined) { const X = x - b.x, Z = z - b.z, l = Math.abs(X * b.ux + Z * b.uz), h = Math.abs(X * b.nx + Z * b.nz + 1.1); if (l <= b.hw + .2 && h < d) { d = h; m = b; } } return m;
}
/** Peut-on se tenir debout ici ? Renvoie 'dedans', 'dehors' ou null. */
export function solLibre(sim, x, z) {
  const G = sim.G; if (!G || !Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 80 || Math.abs(z) > 80 || G.blk[G.at(x, z)] || G.dansFosse(x, z)) return null;
  return G.inside(x, z) ? 'dedans' : G.bord(x, z) <= DEVANT ? 'dehors' : null;
}
/** Le poste qui correspond à un endroit du sol. */
export function posteDe(sim, x, z) {
  if (!sim.G.inside(x, z)) return 'porte'; let p = 1e9; for (const b of sim.b) if (b.kind === 'porte') p = Math.min(p, loin(x, z, b.x, b.z)); return p < loin(x, z, sim.flag.x, sim.flag.z) ? 'porte' : 'donjon';
}
/** Trouve n places libres autour d'un point. `mur` = en haut des remparts ; `pris` = places déjà occupées [[x, z], …]. */
export function places(sim, t, n, x, z, mur, pris = []) {
  const L = [], e = mur ? (gros(t) ? 2.2 : 1.15) : gros(t) ? 2.7 : 1.45, out = [];
  if (mur) for (const b of sim.b) { if (b.kind !== 'mur' || b.alive === false || b.ux === undefined) continue; const k = Math.max(1, Math.floor(b.hw * 2 / .6)); for (let i = 0; i < k; i++) { const o = (i + .5) * b.hw * 2 / k - b.hw; L.push([b.x + b.ux * o - b.nx * 1.1, b.z + b.uz * o - b.nz * 1.1]); } }
  else { const G = sim.G, ou = solLibre(sim, x, z); if (!ou) return out; for (const k of G.autour(x, z, 15)) { const X = G.x(k), Z = G.z(k); if (solLibre(sim, X, Z) === ou) L.push([X, Z]); } }
  L.sort((a, b) => loin(a[0], a[1], x, z) - loin(b[0], b[1], x, z) || a[0] - b[0] || a[1] - b[1]);
  for (const p of L) { if (out.length >= n) break; if (pris.every(q => loin(p[0], p[1], q[0], q[1]) >= e * .85) && out.every(q => loin(p[0], p[1], q[0], q[1]) >= e)) out.push([Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]); }
  return out;
}
/** Déplace des soldats d'un genre. refs = [{ post, pk }] : d'où ils viennent (post null = réserve ; pk = rang parmi les placés à la main, ou -1).
 *  vers = { post, L: [[x, z], …] }, ou null pour les rendre libres. Renvoie la nouvelle défense. */
export function deplace(def, t, refs, vers) {
  const d = structuredClone(def); d.pos ??= {}; for (const p of POST_KEYS) { d[p] ??= {}; d.pos[p] ??= {}; if (d.pos[p][t]) d.pos[p][t] = d.pos[p][t].slice(0, d[p][t] || 0); }
  if (vers && POSTS[vers.post].ban.includes(t)) return null;
  for (const r of refs) if (r.post) { d[r.post][t]--; if (r.pk >= 0) d.pos[r.post][t][r.pk] = null; }
  for (const p of POST_KEYS) if (d.pos[p][t]) d.pos[p][t] = d.pos[p][t].filter(Boolean);
  if (vers) { d[vers.post][t] = (d[vers.post][t] || 0) + vers.L.length; d.pos[vers.post][t] = [...(d.pos[vers.post][t] || []), ...vers.L]; }
  return d;
}
