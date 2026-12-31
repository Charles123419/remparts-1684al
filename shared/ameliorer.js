// Les améliorations en un clic : pour chaque partie du château, la prochaine étape, déjà calculée et vérifiée.
import { PAS, DIRS, TOURS, PORTES, FOSSES, AJOUTS, MAX_TOURS, Terrain, batiments, edges, runs, prix, cote, coins, facades, tourOk, elargir, ajouter, range, etendue, verifier } from './plan.js';

const clone = o => JSON.parse(JSON.stringify(o)), s = n => n > 1 ? 's' : '';
const bouts = c => Array.from({ length: c.n }, (_, k) => `${c.i + DIRS[c.d][0] * k},${c.j + DIRS[c.d][1] * k},${c.d}`);
/** Les côtés du château, d'un coin à l'autre. */
function cotes(plan) { const E = edges(plan), vu = new Set(), L = []; for (const e of E.keys()) { if (vu.has(e)) continue; const c = cote(plan, e, false, E), b = bouts(c); for (const k of b) vu.add(k); L.push({ b, z: (c.j + DIRS[c.d][1] * c.n / 2) * 2 + (c.i + DIRS[c.d][0] * c.n / 2) * .1, bois: b.some(k => E.get(k) === 'b') }); } return L; }
export const matiere = plan => { let p = 0, b = 0; for (const m of edges(plan).values()) m === 'p' ? p++ : b++; return p >= b ? 'p' : 'b'; };
/** Ce qu'il faudra payer, une fois les matériaux gratuits utilisés. */
export const reste = (plan, avant, stock = 0) => Math.max(0, prix(plan) - prix(avant) - stock);

const faire = {
  murs(P) {
    const L = cotes(P), bois = L.filter(c => c.bois).sort((a, b) => b.z - a.z), o = { nom: 'Murs en pierre', fait: L.length - bois.length, sur: L.length, etat: bois.length ? `${bois.length} côté${s(bois.length)} encore en bois` : 'Tous tes murs sont en pierre' };
    if (!bois.length) return { ...o, fini: true }; const E = edges(P); for (const k of bois[0].b) E.set(k, 'p'); P.murs = runs(E); return { ...o, action: 'Refaire un côté en pierre', gain: 'La pierre est deux fois plus solide que le bois.', plan: P };
  },
  tours(P, castle) {
    const max = MAX_TOURS[castle], n = P.tours.length, o = { nom: 'Tours', fait: n, sur: max, etat: `${n} tour${s(n)} sur ${max}` }, C = coins(P).filter(c => !tourOk(P, c.i, c.j, castle)).sort((a, b) => b.j - a.j || a.i - b.i)[0], gain = 'Elle tire toute seule sur les ennemis.';
    if (C) { P.tours.push([C.i, C.j, C.m]); return { ...o, action: C.m === 'p' ? 'Ajouter une tour en pierre' : 'Ajouter une tourelle en bois', gain, plan: range(P, castle) }; }
    const b = P.tours.find(t => t[2] === 'b'); if (b) { b[2] = 'p'; return { ...o, action: 'Refaire une tourelle en pierre', gain: 'Deux fois plus solide, et elle tire plus fort.', plan: P }; }
    if (n < max) for (const { c } of facades(P, castle).sort((a, b) => b.c.n - a.c.n)) for (const k of [c.n >> 1, (c.n >> 1) - 2, (c.n >> 1) + 2]) { const i = c.i + DIRS[c.d][0] * k, j = c.j + DIRS[c.d][1] * k; if (k > 0 && k < c.n && !tourOk(P, i, j, castle)) { P.tours.push([i, j, 'p']); return { ...o, action: 'Ajouter une tour en pierre', gain, plan: range(P, castle) }; } }
    return { ...o, fini: true, plus: n >= max };
  },
  cour(P, castle) { const l = etendue(P) * 2, r = elargir(P, castle), o = { nom: 'Taille du château', etat: `${l} mètres de large` }; return r.err ? { ...o, fini: true, plus: true } : { ...o, action: 'Pousser tous les murs de 3 mètres', gain: `Plus de place dans la cour : ${etendue(r.plan) * 2} mètres de large.`, plan: r.plan }; },
  porte(P) { const b = P.portes.filter(p => p[3] === 'b').sort((a, c) => c[1] - a[1]), n = P.portes.length, o = { nom: n > 1 ? 'Portes' : 'Porte', fait: n - b.length, sur: n, etat: b.length ? `${b.length} porte${s(b.length)} en bois` : 'Grande porte en place' }; if (!b.length) return { ...o, fini: true }; b[0][3] = 'p'; return { ...o, action: 'Mettre une grande porte', gain: 'L’ennemi met deux fois plus de temps à la casser.', plan: P }; },
  fosse(P, castle) { const f = P.fosse, o = { nom: 'Fossé', fait: f, sur: FOSSES.length - 1, etat: FOSSES[f].name }; if (f >= FOSSES.length - 1) return { ...o, fini: true }; P.fosse = f + 1; return { ...o, action: f + 1 === 3 ? 'Remplir le fossé d’eau' : f ? 'Creuser plus profond' : 'Creuser un fossé', gain: `Les attaquants marchent ${Math.round((1 - FOSSES[f + 1].slow) * 100)} % moins vite.`, plan: range(P, castle) }; }
};
export const PARTIES = Object.keys(faire);

/** La prochaine étape d'une partie. `plan` n'est là que si on peut vraiment la construire. */
export function ameliorer(plan, castle, k) {
  const r = { k, ...faire[k](clone(plan), castle) }; if (!r.plan) return r;
  const v = verifier(r.plan, castle); if (v.err) return { k, nom: r.nom, etat: r.etat, fait: r.fait, sur: r.sur, bloque: v.err }; r.plan = v.plan; return r;
}
/** Un morceau tout prêt, posé au premier endroit où il tient. */
export function morceau(plan, castle, k) {
  const T = new Terrain(batiments(plan, castle), plan), m = matiere(plan), A = AJOUTS[k], o = { k, nom: A.name, action: A.name, gain: A.desc }, deja = new Set();
  const F = facades(plan, castle, T).sort((a, b) => A.loin ? Math.abs(b.dir[0]) - Math.abs(a.dir[0]) : b.dir[1] - a.dir[1]);
  for (const f of F) for (const c of [cote(plan, bouts(f.c)[0]), f.c]) { const id = `${c.i},${c.j},${c.d},${c.n}`; if (deja.has(id)) continue; deja.add(id); const r = ajouter(plan, k, c, f.dir, m, castle, T); if (r.err) continue; const v = verifier(r.plan, castle); if (!v.err) return { ...o, plan: v.plan }; }
  return { ...o, bloque: 'Pas assez de place. Passe au niveau suivant pour agrandir ton domaine.' };
}
/** Ce qui change entre deux plans, en mètres, pour le montrer à l'écran : { x, z, l, a, h }. */
export function change(a, b) {
  const L = [], A = edges(a), B = edges(b), neuf = new Map([...B].filter(([k, m]) => A.get(k) !== m)), id = o => JSON.stringify(o), tA = new Set(a.tours.map(id)), pA = new Set(a.portes.map(id));
  for (const [i, j, d, n] of runs(neuf)) { const [x, z] = DIRS[d]; L.push({ x: (i + x * n / 2) * PAS, z: (j + z * n / 2) * PAS, l: n * PAS * Math.hypot(x, z), a: -Math.atan2(z, x), h: 6 }); }
  for (const t of b.tours) if (!tA.has(id(t))) L.push({ x: t[0] * PAS, z: t[1] * PAS, l: 5, p: 5, a: 0, h: t[2] === 'p' ? 11 : 9 }); for (const p of b.portes) if (!pA.has(id(p))) L.push({ x: p[0] * PAS, z: p[1] * PAS, l: 6, p: 4, a: -Math.atan2(DIRS[p[2]][1], DIRS[p[2]][0]), h: 8 });
  const dA = {}; for (const o of a.deco) dA[o[0]] = (dA[o[0]] || 0) + 1; const dB = {}; for (const o of b.deco) { dB[o[0]] = (dB[o[0]] || 0) + 1; if (dB[o[0]] > (dA[o[0]] || 0)) L.push({ x: o[1] * 1.5, z: o[2] * 1.5, l: 4, p: 4, a: 0, h: 4 }); }
  return L;
}
