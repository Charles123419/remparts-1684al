// Le plan d'un château dessiné par son joueur : murs, portes, tourelles, fossé et décors.
// Tout est posé sur des piquets espacés de 3 mètres. Ce fichier vérifie les plans, calcule leur prix,
// et sait se déplacer dedans (class Terrain). Il sert au moteur de bataille : pas de hasard, pas de sin/cos.
import { CASTLES } from './rules.js';

export const PAS = 3;                       // mètres entre deux piquets
export const KEEP = { x: 0, z: -6 };        // le donjon ne bouge jamais
export const LAND = [0, 15, 18, 21, 24, 27];          // demi-largeur du terrain selon le niveau du château
export const MAX_TOURS = [0, 6, 8, 10, 12, 14], MAX_PORTES = 3, MAX_DECO = 60;
export const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1]];

// ---------- Prix (en pompes) ----------
export const MURS = { b: { name: 'Mur en bois', prix: 1 / 6, hp: .42, desc: '1 pompe pour 6 mètres. Vite monté, vite cassé.' }, p: { name: 'Mur en pierre', prix: 1 / 3, hp: 1, desc: '1 pompe pour 3 mètres. Deux fois plus solide.' } };
export const PORTES = { b: { name: 'Porte en bois', prix: 3, hp: .5 }, p: { name: 'Grande porte', prix: 10, hp: 1 } };
export const TOURS = { b: { name: 'Tourelle de garde', prix: 5, hp: .45, dmg: .6 }, p: { name: 'Tour en pierre', prix: 10, hp: 1, dmg: 1 } };
export const FOSSES = [{ name: 'Pas de fossé', prix: 0, slow: 1 }, { name: 'Petit fossé', prix: 10, slow: .6 }, { name: 'Fossé profond', prix: 25, slow: .4 }, { name: 'Douves remplies d’eau', prix: 45, slow: .32 }];
// r = place prise au sol ; dur = on ne passe pas à travers
export const DECOS = {
  boulangerie: { name: 'Boulangerie', prix: 0, r: 2.6, dur: 1, un: 1 },
  maison:      { name: 'Maison', prix: 3, r: 2.6, dur: 1 },
  forge:       { name: 'Forge', prix: 5, r: 2.4, dur: 1 },
  chapelle:    { name: 'Chapelle et sa cloche', prix: 8, r: 2.9, dur: 1 },
  moulin:      { name: 'Moulin à vent', prix: 9, r: 2.4, dur: 1 },
  ecurie:      { name: 'Écurie', prix: 6, r: 2.8, dur: 1 },
  puits:       { name: 'Puits', prix: 2, r: 1.4, dur: 1 },
  fontaine:    { name: 'Fontaine', prix: 5, r: 1.8, dur: 1 },
  nichoir:     { name: 'Maison d’oiseaux', prix: 1, r: .6 },
  pigeonnier:  { name: 'Pigeonnier', prix: 4, r: 1.5, dur: 1 },
  poulailler:  { name: 'Poulailler', prix: 2, r: 1.6 },
  niche:       { name: 'Niche du chien', prix: 2, r: 1.1 },
  chat:        { name: 'Panier du chat', prix: 1, r: .7 },
  ruche:       { name: 'Ruches', prix: 2, r: 1 },
  mare:        { name: 'Mare aux canards', prix: 3, r: 2.2 },
  potager:     { name: 'Potager', prix: 2, r: 1.7 },
  pommier:     { name: 'Pommier', prix: 2, r: 1.4 },
  rosier:      { name: 'Massif de fleurs', prix: 1, r: 1 },
  feu:         { name: 'Feu de camp', prix: 1, r: 1.2 },
  cible:       { name: 'Cible de tir', prix: 1, r: 1 },
  mannequin:   { name: 'Mannequin d’entraînement', prix: 1, r: .8 },
  epouvantail: { name: 'Épouvantail', prix: 1, r: .7 },
  tonneaux:    { name: 'Tonneaux', prix: 1, r: 1.1 },
  charrette:   { name: 'Charrette de foin', prix: 2, r: 1.7 },
  linge:       { name: 'Corde à linge', prix: 1, r: 1.6 },
  banc:        { name: 'Banc', prix: 1, r: .9 },
  lanterne:    { name: 'Lanterne', prix: 1, r: .5 },
  statue:      { name: 'Statue du héros', prix: 12, r: 1.3, dur: 1 }
};

const sq = Math.sqrt, key = (i, j, d) => i + ',' + j + ',' + d, own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
/** Distance d'un point à un segment. */
export function segd(x, z, a) { const dx = a[2] - a[0], dz = a[3] - a[1], l = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = x - a[0] - dx * t, pz = z - a[1] - dz * t; return sq(px * px + pz * pz); }
const side = (ax, az, bx, bz, x, z) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
/** Les segments P→Q et a se coupent-ils ? */
export function cut(px, pz, qx, qz, a) { const s1 = side(a[0], a[1], a[2], a[3], px, pz), s2 = side(a[0], a[1], a[2], a[3], qx, qz); if (s1 > 0 && s2 > 0 || s1 < 0 && s2 < 0) return false; const t1 = side(px, pz, qx, qz, a[0], a[1]), t2 = side(px, pz, qx, qz, a[2], a[3]); return !(t1 > 0 && t2 > 0 || t1 < 0 && t2 < 0); }
const edgeSeg = (i, j, d) => [i * PAS, j * PAS, (i + DIRS[d][0]) * PAS, (j + DIRS[d][1]) * PAS];
const LONG = [PAS, PAS * sq(2), PAS, PAS * sq(2)];

/** Tous les petits bouts de mur, de piquet à piquet : clé → matière. */
export function edges(plan) { const E = new Map(); for (const [i, j, d, n, m] of plan.murs) for (let k = 0; k < n; k++) E.set(key(i + DIRS[d][0] * k, j + DIRS[d][1] * k, d), m); return E; }
/** Recolle les petits bouts en murs aussi longs que possible. */
export function runs(E) {
  const out = [], left = new Set(E.keys()), P = [...E.keys()].map(k => k.split(',').map(Number)).sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  for (const [i, j, d] of P) { if (!left.has(key(i, j, d))) continue; const m = E.get(key(i, j, d)), [x, z] = DIRS[d]; let a = 0, b = 1; while (left.has(key(i + x * (a - 1), j + z * (a - 1), d)) && E.get(key(i + x * (a - 1), j + z * (a - 1), d)) === m) a--; while (left.has(key(i + x * b, j + z * b, d)) && E.get(key(i + x * b, j + z * b, d)) === m) b++; for (let k = a; k < b; k++) left.delete(key(i + x * k, j + z * k, d)); out.push([i + x * a, j + z * a, d, b - a, m]); }
  return out;
}
/** Tout ce qui existe sur ce plan, en pompes. */
export function prix(plan) { let v = 0; for (const [k, m] of edges(plan)) v += LONG[+k.split(',')[2]] * MURS[m].prix; for (const p of plan.portes) v += PORTES[p[3]].prix; for (const t of plan.tours) v += TOURS[t[2]].prix; for (const d of plan.deco) v += DECOS[d[0]].prix; return Math.ceil(v - 1e-6) + FOSSES[plan.fosse].prix; }
export const metres = plan => { let v = 0; for (const k of edges(plan).keys()) v += LONG[+k.split(',')[2]]; return Math.round(v); };
export const vide = () => ({ murs: [], portes: [], tours: [], fosse: 0, deco: [] });

// ---------- Vérification ----------
const near = (ax, az, bx, bz) => sq((ax - bx) * (ax - bx) + (az - bz) * (az - bz));
export const murOk = (i, j, d, castle) => { const n = LAND[castle] / PAS, a = i + DIRS[d][0], b = j + DIRS[d][1]; if (Math.max(i, -i, j, -j, a, -a, b, -b) > n) return 'Ton terrain s’arrête là. Agrandis ton château pour avoir plus de place.'; const s = edgeSeg(i, j, d); return segd(KEEP.x, KEEP.z, s) < 7.9 || segd(0, 1, s) < 3.9 ? 'Trop près du donjon ou du drapeau.' : null; };
/** Peut-on poser une porte ici ? Renvoie sa direction, ou un message. */
export function porteOk(plan, i, j, E = edges(plan)) {
  if (plan.portes.some(p => p[0] !== i || p[1] !== j ? near(p[0], p[1], i, j) * PAS < 11.9 : false)) return 'Deux portes doivent être à 12 mètres l’une de l’autre.';
  if (plan.tours.some(t => near(t[0], t[1], i, j) * PAS < 5.9)) return 'Il y a une tour trop près.';
  const D = [], all = DIRS.flatMap(([x, z], d) => [E.has(key(i, j, d)) && d, E.has(key(i - x, j - z, d)) && d + 4]).filter(v => v !== false); for (let d = 0; d < 4; d++) if (all.includes(d) && all.includes(d + 4)) D.push(d);
  if (!D.length) return 'Une porte se pose au milieu d’un mur droit.'; if (all.length > 2) return 'Pas de porte à un croisement de murs.'; return D[0];
}
export function tourOk(plan, i, j, castle) {
  const n = LAND[castle] / PAS; if (Math.max(i, -i, j, -j) > n) return 'Ton terrain s’arrête là.'; if (near(i * PAS, j * PAS, KEEP.x, KEEP.z) < 8.9 || near(i * PAS, j * PAS, 0, 1) < 5) return 'Trop près du donjon ou du drapeau.';
  if (plan.portes.some(p => near(p[0], p[1], i, j) * PAS < 5.9)) return 'Trop près d’une porte.'; if (plan.tours.some(t => (t[0] !== i || t[1] !== j) && near(t[0], t[1], i, j) * PAS < 5.9)) return 'Trop près d’une autre tour.';
  if (!plan.tours.some(t => t[0] === i && t[1] === j) && plan.tours.length >= MAX_TOURS[castle]) return `Ton château peut avoir ${MAX_TOURS[castle]} tours. Agrandis-le pour en poser plus.`; return null;
}
/** Les décors se posent tous les 1,5 mètre. `skip` = numéro du décor qu'on déplace. */
export function decoOk(plan, k, i, j, castle, skip = -1, segs = [...edges(plan).keys()].map(e => edgeSeg(...e.split(',').map(Number)))) {
  const D = DECOS[k], x = i * 1.5, z = j * 1.5, r = D.r, n = LAND[castle]; if (Math.max(x, -x, z, -z) + r > n + .5) return 'En dehors de ton terrain.'; if (near(x, z, KEEP.x, KEEP.z) < r + 6 || near(x, z, 0, 1) < r + 2.2) return 'Trop près du donjon ou du drapeau.';
  for (const s of segs) if (segd(x, z, s) < r + 1) return 'Trop près d’un mur.'; for (const p of plan.portes) if (near(x, z, p[0] * PAS, p[1] * PAS) < r + 3.6) return 'Laisse le passage devant la porte.'; for (const t of plan.tours) if (near(x, z, t[0] * PAS, t[1] * PAS) < r + (t[2] === 'p' ? 2.9 : 2)) return 'Trop près d’une tour.';
  for (let q = 0; q < plan.deco.length; q++) if (q !== skip) { const o = plan.deco[q]; if (near(x, z, o[1] * 1.5, o[2] * 1.5) < r + DECOS[o[0]].r - .3) return `Il y a déjà : ${DECOS[o[0]].name.toLowerCase()}.`; }
  if (D.un && plan.deco.some((o, q) => q !== skip && o[0] === k)) return `Tu as déjà : ${D.name.toLowerCase()}.`; if (skip < 0 && plan.deco.length >= MAX_DECO) return 'Ton château est plein de décors !'; return null;
}
/** Nettoie un plan venu de l'extérieur. Renvoie { plan } ou { err }. */
export function verifier(raw, castle) {
  const I = v => Number.isInteger(v) && v >= -40 && v <= 40, L = (a, max) => Array.isArray(a) && a.length <= max, bad = { err: 'Ce plan n’est pas valide.' };
  if (!raw || !L(raw.murs, 400) || !L(raw.portes, MAX_PORTES) || !L(raw.tours, 20) || !L(raw.deco, MAX_DECO) || !FOSSES[raw.fosse]) return bad;
  const E = new Map(); for (const w of raw.murs) { if (!Array.isArray(w) || !I(w[0]) || !I(w[1]) || !DIRS[w[2]] || !(I(w[3]) && w[3] > 0) || !own(MURS, w[4])) return bad; for (let k = 0; k < w[3]; k++) { const i = w[0] + DIRS[w[2]][0] * k, j = w[1] + DIRS[w[2]][1] * k, e = murOk(i, j, w[2], castle); if (e) return { err: e }; E.set(key(i, j, w[2]), w[4]); } } if (E.size > 420) return { err: 'Trop de murs.' };
  const P = { murs: runs(E), portes: [], tours: [], fosse: raw.fosse, deco: [] };
  for (const t of raw.tours) { if (!Array.isArray(t) || !I(t[0]) || !I(t[1]) || !own(TOURS, t[2])) return bad; if (P.tours.some(o => o[0] === t[0] && o[1] === t[1])) return bad; const e = tourOk(P, t[0], t[1], castle); if (e) return { err: e }; P.tours.push([t[0], t[1], t[2]]); }
  for (const p of raw.portes) { if (!Array.isArray(p) || !I(p[0]) || !I(p[1]) || !own(PORTES, p[3])) return bad; if (P.portes.some(o => o[0] === p[0] && o[1] === p[1])) return bad; const d = porteOk(P, p[0], p[1], E); if (typeof d === 'string') return { err: d }; P.portes.push([p[0], p[1], d, p[3]]); }
  if (!P.portes.length) return { err: 'Il te faut au moins une porte.' };
  const segs = [...E.keys()].map(e => edgeSeg(...e.split(',').map(Number)));
  for (const o of raw.deco) { if (!Array.isArray(o) || !own(DECOS, o[0]) || !I(o[1]) || !I(o[2]) || ![0, 1, 2, 3].includes(o[3])) return bad; const e = decoOk(P, o[0], o[1], o[2], castle, -1, segs); if (e) return { err: `${DECOS[o[0]].name} : ${e.toLowerCase()}` }; P.deco.push([o[0], o[1], o[2], o[3]]); }
  if (!P.deco.some(o => o[0] === 'boulangerie')) return { err: 'Il te faut ta boulangerie, sinon tes soldats ont faim !' };
  const B = batiments(P, castle), T = new Terrain(B, P); if (!T.passage()) return { err: 'Tes soldats doivent pouvoir aller de la porte au drapeau.' };
  return { plan: P, ouvert: !T.ferme };
}

// ---------- Du plan aux bâtiments du moteur de bataille ----------
export function batiments(plan, castle) {
  const c = CASTLES[castle], B = [], E = edges(plan), T = new Set(plan.tours.map(t => t[0] + ',' + t[1])), h = PAS;
  const add = (kind, x, z, hw, m, seg, ux, uz, hp) => B.push({ id: B.length, kind, x, z, hw, m, seg, ux, uz, nx: -uz, nz: ux, side: '', hp, max: hp, alive: true, cd: 0, hitT: null, deadT: null });
  for (const [i, j, d, m] of plan.portes) { const [a, b] = DIRS[d], l = LONG[d] / PAS, ux = a / l, uz = b / l; E.delete(key(i, j, d)); E.delete(key(i - a, j - b, d)); add('porte', i * h, j * h, 2.3, m, [i * h - ux * LONG[d], j * h - uz * LONG[d], i * h + ux * LONG[d], j * h + uz * LONG[d]], ux, uz, Math.round(c.gate * PORTES[m].hp)); }
  for (const [i, j, d, n, m] of runs(E)) { const [a, b] = DIRS[d], L = LONG[d], l = L / PAS, ux = a / l, uz = b / l, max = d % 2 ? 1 : 2; for (let k = 0; k < n;) { let q = 1; while (q < max && k + q < n && !T.has((i + a * (k + q)) + ',' + (j + b * (k + q)))) q++; const x0 = (i + a * k) * h, z0 = (j + b * k) * h, x1 = (i + a * (k + q)) * h, z1 = (j + b * (k + q)) * h; add('mur', (x0 + x1) / 2, (z0 + z1) / 2, L * q / 2, m, [x0, z0, x1, z1], ux, uz, Math.round(c.wall * MURS[m].hp)); k += q; } }
  for (const [i, j, m] of plan.tours) { const d = near(i, j, 0, -2) || 1; add('tour', i * h, j * h, 2.6, m, null, 1, 0, Math.round(c.tower * TOURS[m].hp)); const t = B[B.length - 1]; t.nx = i / d; t.nz = (j + 2) / d; t.cd = 1 + B.length * .2; }
  return B;
}
/** Où les murs se touchent sans tour : il faut un poteau d'angle. */
export function coins(plan) {
  const N = new Map(), E = edges(plan), T = new Set(plan.tours.map(t => t[0] + ',' + t[1])), G = new Set(plan.portes.map(p => p[0] + ',' + p[1])); for (const [k, m] of E) { const [i, j, d] = k.split(',').map(Number); for (const [a, b, s] of [[i, j, d], [i + DIRS[d][0], j + DIRS[d][1], d + 4]]) { const q = a + ',' + b, o = N.get(q) || { i: a, j: b, m: 'b', d: [] }; o.d.push(s); if (m === 'p') o.m = 'p'; N.set(q, o); } }
  return [...N.values()].filter(o => !T.has(o.i + ',' + o.j) && !G.has(o.i + ',' + o.j) && !(o.d.length === 2 && Math.max(o.d[0] - o.d[1], o.d[1] - o.d[0]) === 4));
}

// ---------- Se déplacer dans un château dessiné ----------
export const C = 1.5, N = 132, O = -99;          // cases de 1,5 m, de −99 à +99 mètres
const cell = v => { const i = Math.floor((v - O) / C); return i < 0 ? 0 : i >= N ? N - 1 : i; };
const MOVES = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
export class Terrain {
  /** B = bâtiments, plan = pour le fossé et les maisons, keepR = rayon du donjon */
  constructor(B, plan, keepR = 5.1) {
    this.B = B; this.plan = plan; this.fosse = plan.fosse; this.keep = { ...KEEP, r: keepR }; this.F = new Map();
    this.obs = [];   // { b, seg, c:[x,z,r], on, cells }
    for (const b of B) if (b.seg) { this.obs.push({ b, seg: b.seg, on: true, cells: [] }); if (b.kind === 'porte') for (const s of [-1, 1]) this.obs.push({ b: null, seg: [b.x + b.ux * s * 2.4, b.z + b.uz * s * 2.4, b.x + b.ux * s * 3.4, b.z + b.uz * s * 3.4], on: true, cells: [] }); } else this.obs.push({ b, c: [b.x, b.z, b.m === 'p' ? 2.9 : 1.9], on: true, cells: [] });
    for (const o of plan.deco) if (DECOS[o[0]].dur) this.obs.push({ b: null, c: [o[1] * 1.5, o[2] * 1.5, DECOS[o[0]].r - .2], on: true, cells: [] });
    this.obs.push({ b: null, c: [KEEP.x, KEEP.z, keepR + .7], on: true, cells: [] });
    this.segs = this.obs.filter(o => o.seg); this.S = 0; for (const o of this.segs) for (const v of o.seg) this.S = Math.max(this.S, v, -v);
    this.blk = new Uint8Array(N * N); this.gate = new Int8Array(N * N).fill(-1); this.lot = [];
    for (const o of this.obs) {
      const s = o.seg || [o.c[0], o.c[1], o.c[0], o.c[1]], r = o.seg ? 1.07 : o.c[2] + .25, w = Math.max(r, o.seg ? 2.6 : o.c[2] + 1.6), x0 = cell(Math.min(s[0], s[2]) - w), x1 = cell(Math.max(s[0], s[2]) + w), z0 = cell(Math.min(s[1], s[3]) - w), z1 = cell(Math.max(s[1], s[3]) + w);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const d = segd(O + (x + .5) * C, O + (z + .5) * C, s), k = z * N + x; if (d < w) (this.lot[k] ??= []).push(o); if (d < r) { this.blk[k]++; o.cells.push(k); if (o.b?.kind === 'porte') this.gate[k] = o.b.id; } }
    }
    this.dedans(); for (const b of B) if (b.kind !== 'tour') this.dehors(b); this.creuse();
  }
  /** Quelles cases sont à l'intérieur des murs quand tout est debout ? */
  dedans() {
    const S = this.S + 4.5, a = cell(-S), b = cell(S), I = this.in = new Uint8Array(N * N), Q = []; for (let z = a; z <= b; z++) for (let x = a; x <= b; x++) I[z * N + x] = 1;
    const go = k => { if (I[k]) { I[k] = 0; Q.push(k); } }; for (let i = a; i <= b; i++) { go(a * N + i); go(b * N + i); go(i * N + a); go(i * N + b); }
    while (Q.length) { const k = Q.pop(), x = k % N, z = (k - x) / N; for (let m = 0; m < 4; m++) { const X = x + MOVES[m][0], Z = z + MOVES[m][1], q = Z * N + X; if (X < a || X > b || Z < a || Z > b || !I[q] || this.murEntre(x, z, X, Z, k)) continue; I[q] = 0; Q.push(q); } }
    this.ferme = !!I[cell(1) * N + cell(.1)];
  }
  murEntre(x, z, X, Z, k) { const L = this.lot[k]; if (!L) return false; for (const o of L) if (o.seg && cut(O + (x + .5) * C, O + (z + .5) * C, O + (X + .5) * C, O + (Z + .5) * C, o.seg)) return true; return false; }
  inside(x, z) { return !!this.in[cell(z) * N + cell(x)] || near(x, z, 0, 1) < 9; }
  /** Tourne chaque mur vers l'extérieur. */
  dehors(b) { const p = this.in[cell(b.z + b.nz * 1.6) * N + cell(b.x + b.nx * 1.6)], q = this.in[cell(b.z - b.nz * 1.6) * N + cell(b.x - b.nx * 1.6)]; if (p === q ? (b.x - KEEP.x) * b.nx + (b.z - KEEP.z) * b.nz < 0 : p) { b.nx = -b.nx; b.nz = -b.nz; } }
  /** Distance aux murs, en dehors du château. */
  bord(x, z) { let d = 1e9; for (const o of this.segs) { const q = segd(x, z, o.seg); if (q < d) d = q; } for (const b of this.B) if (!b.seg) { const q = near(x, z, b.x, b.z) - 1.6; if (q < d) d = q; } return this.inside(x, z) ? -d : d; }
  /** Sur un pont, devant une porte ? */
  pont(x, z, w = 3) { for (const b of this.B) if (b.kind === 'porte') { const dx = x - b.x, dz = z - b.z, l = dx * b.ux + dz * b.uz, h = dx * b.nx + dz * b.nz; if (l < w && l > -w && h > 0 && h < 13) return true; } return false; }
  creuse() { if (!this.fosse) return; const S = this.S + 12, a = cell(-S), b = cell(S); this.eau = new Uint8Array(N * N); for (let z = a; z <= b; z++) for (let x = a; x <= b; x++) { const X = O + (x + .5) * C, Z = O + (z + .5) * C, d = this.bord(X, Z); if (d > 4.4 && d < 9.4 && !this.pont(X, Z)) this.eau[z * N + x] = 1; } }
  dansFosse(x, z) { return this.fosse > 0 && !!this.eau[cell(z) * N + cell(x)]; }
  /** Un bâtiment tombe : le passage s'ouvre. */
  tombe(b) { for (const o of this.obs) if (o.b === b && o.on) { o.on = false; for (const k of o.cells) { this.blk[k]--; if (b.kind === 'porte') this.gate[k] = -1; } } this.F.clear(); }
  /** Y a-t-il un mur debout entre deux points ? (`sauf` = le bâtiment qu'on vise) */
  vue(ax, az, bx, bz, sauf = null) { const S = this.S + 1; if (ax > S && bx > S || ax < -S && bx < -S || az > S && bz > S || az < -S && bz < -S) return true; for (const o of this.segs) if (o.on && o.b !== sauf && cut(ax, az, bx, bz, o.seg)) return false; return true; }
  /** Peut-on marcher tout droit ? */
  droit(ax, az, bx, bz) { const d = near(ax, az, bx, bz), n = Math.ceil(d / .7), S = this.S + 14; if (ax > S && bx > S || ax < -S && bx < -S || az > S && bz > S || az < -S && bz < -S) return true; for (let i = 1; i < n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, k = cell(z) * N + cell(x); if (this.blk[k] && t * d > 1.2 && (1 - t) * d > 1.2) return false; if (this.eau && this.eau[k]) return false; } return this.vue(ax, az, bx, bz); }
  /** Carte des distances jusqu'à un but. seeds = cases d'arrivée ; force = traverser les portes fermées. */
  champ(id, seeds, lourd, force) {
    const k0 = id + (lourd ? 'L' : ''), h = this.F.get(k0); if (h) { this.F.delete(k0); this.F.set(k0, h); return h; } const D = new Int32Array(N * N).fill(-1), Q = Array.from({ length: 512 }, () => []), slow = this.fosse ? Math.round(1 / FOSSES[this.fosse].slow * 2) / 2 : 1; let n = 0, d = 0; const T = new Int32Array(N * N).fill(1e9);
    for (const k of seeds()) { T[k] = 0; Q[0].push(k); n++; }
    while (n) { const L = Q[d & 511]; for (let q = 0; q < L.length; q++) { const k = L[q]; n--; if (T[k] !== d || D[k] >= 0) continue; D[k] = d; const x = k % N, z = (k - x) / N; for (let m = 0; m < 8; m++) { const X = x + MOVES[m][0], Z = z + MOVES[m][1]; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const j = Z * N + X; let c = MOVES[m][2]; if (this.blk[j]) { if (!(force && this.gate[j] >= 0 && m < 4)) continue; c += 90; } if (m > 3 && (this.blk[z * N + X] || this.blk[Z * N + x])) continue; if (this.eau && this.eau[j]) { if (lourd && this.fosse > 2) continue; c = Math.round(c * slow); } if (d + c < T[j]) { T[j] = d + c; Q[(d + c) & 511].push(j); n++; } } } L.length = 0; d++; }
    this.F.set(k0, D); if (this.F.size > 60) this.F.delete(this.F.keys().next().value); return D;
  }
  autour(x, z, r, voir = true) { const L = [], a = cell(x - r), b = cell(x + r), c = cell(z - r), e = cell(z + r); for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) { const X = O + (i + .5) * C, Z = O + (j + .5) * C; if (!this.blk[j * N + i] && near(X, Z, x, z) < r && (!voir || this.vue(X, Z, x, z))) L.push(j * N + i); } return L; }
  /** La case d'où part un homme (il peut être collé à un mur). */
  pied(D, x, z) { const i = cell(x), j = cell(z), k = j * N + i; if (D[k] >= 0) return k; let best = -1, bd = 1e9; for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) { if (a < 0 || b < 0 || a >= N || b >= N) continue; const q = b * N + a, X = O + (a + .5) * C, Z = O + (b + .5) * C; if (D[q] < 0) continue; const d = near(X, Z, x, z) * 12 + D[q]; if (d < bd && this.vue(x, z, X, Z)) { bd = d; best = q; } } return best; }
  at(x, z) { return cell(z) * N + cell(x); }
  x(k) { return O + (k % N + .5) * C; }
  z(k) { return O + (Math.floor(k / N) + .5) * C; }
  /** La case voisine la plus proche du but. */
  bas(D, k) { const i = k % N, j = (k - i) / N; let q = -1, v = D[k]; for (let m = 0; m < 8; m++) { const X = i + MOVES[m][0], Z = j + MOVES[m][1]; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const e = Z * N + X; if (D[e] < 0 || D[e] >= v || m > 3 && (this.blk[j * N + X] || this.blk[Z * N + i])) continue; v = D[e]; q = e; } return q; }
  /** Prochain point à rejoindre en descendant la carte des distances. */
  suite(D, x, z) {
    let k = this.pied(D, x, z); if (k < 0) return null; let best = [O + (k % N + .5) * C, O + (Math.floor(k / N) + .5) * C, k]; const eau = this.eau;
    for (let s = 0; s < 9 && D[k] > 0; s++) { const q = this.bas(D, k); if (q < 0) break; const X = O + (q % N + .5) * C, Z = O + (Math.floor(q / N) + .5) * C; if (s > 0 && (this.gate[q] >= 0 || eau && eau[q] !== eau[k] || !(eau && eau[q] ? this.vue(x, z, X, Z) : this.droit(x, z, X, Z)))) break; best = [X, Z, q]; k = q; if (this.gate[q] >= 0) break; } return best;
  }
  versDrapeau(force, lourd, fx, fz) { return this.champ(force ? 'G' : 'D', () => this.autour(fx, fz, 2), lourd, force); }
  /** Peut-on entrer jusqu'au drapeau, portes ouvertes ? */
passage() {
    const V = new Uint8Array(N * N), Q = this.autour(0, 1, 2), S = this.S + 3; for (const k of Q) V[k] = 1;
    while (Q.length) { const k = Q.pop(), x = k % N, z = (k - x) / N, X = O + (x + .5) * C, Z = O + (z + .5) * C; if (X > S || X < -S || Z > S || Z < -S) return true; for (let m = 0; m < 4; m++) { const j = (z + MOVES[m][1]) * N + x + MOVES[m][0]; if (!V[j] && (!this.blk[j] || this.gate[j] >= 0)) { V[j] = 1; Q.push(j); } } } return false;
  }
  /** Empêche un homme de traverser les murs. */
  retient(u, ox, oz) {
    const L = this.lot[cell(u.z) * N + cell(u.x)]; if (!L) return; let hit = false;
    for (let p = 0; p < 2; p++) for (const o of L) { if (!o.on) continue;
      if (o.c) { const dx = u.x - o.c[0], dz = u.z - o.c[1], d = sq(dx * dx + dz * dz), r = o.c[2]; if (d < r) { if (d < .01) u.x += r; else { u.x = o.c[0] + dx / d * r - dz / d * .06; u.z = o.c[1] + dz / d * r + dx / d * .06; } } continue; }
      const a = o.seg, ax = a[2] - a[0], az = a[3] - a[1], l = ax * ax + az * az, t = ((u.x - a[0]) * ax + (u.z - a[1]) * az) / l, q = t < 0 ? 0 : t > 1 ? 1 : t, cx = a[0] + ax * q, cz = a[1] + az * q; let dx = u.x - cx, dz = u.z - cz, d = sq(dx * dx + dz * dz); const x = cut(ox, oz, u.x, u.z, a); if (d >= .95 && !x) continue; hit = true;
      if (t > 0 && t < 1) { const L2 = sq(l), nx = -az / L2, nz = ax / L2, s = (ox - a[0]) * nx + (oz - a[1]) * nz < 0 ? -1 : 1; u.x = cx + nx * s * .95; u.z = cz + nz * s * .95; } else if (d > .01) { u.x = cx + dx / d * .95; u.z = cz + dz / d * .95; } }
    if (hit) for (const o of L) if (o.on && o.seg && cut(ox, oz, u.x, u.z, o.seg)) { u.x = ox; u.z = oz; return; }
  }
}

// ---------- Plans tout faits ----------
const ligne = (P, a, b, m) => { const [i, j] = a, x = b[0] - i, z = b[1] - j, n = Math.max(x, -x, z, -z); let d = DIRS.findIndex(q => q[0] * n === x && q[1] * n === z); if (d >= 0) P.murs.push([i, j, d, n, m]); else { d = DIRS.findIndex(q => q[0] * n === -x && q[1] * n === -z); P.murs.push([b[0], b[1], d, n, m]); } };
const tour = (P, L, m) => { for (let k = 0; k < L.length; k++) ligne(P, L[k], L[(k + 1) % L.length], typeof m === 'string' ? m : m[k]); };
export const MODELES = {
  carre: { name: 'Carré', desc: 'Simple et sûr.', f: (n, m) => { const P = vide(), c = [[-n, n], [n, n], [n, -n], [-n, -n]]; tour(P, c, m); P.portes.push([0, n, 0, m]); for (const [i, j] of c) P.tours.push([i, j, m]); return P; } },
  octogone: { name: 'Octogone', desc: 'Pas d’angle faible.', f: (n, m) => { const P = vide(), k = Math.max(2, n - 3), c = [[-k, n], [k, n], [n, k], [n, -k], [k, -n], [-k, -n], [-n, -k], [-n, k]]; tour(P, c, m); P.portes.push([0, n, 0, m]); for (const q of n < 7 ? [2, 7, 4, 5] : [2, 7, 3, 6, 4, 5]) P.tours.push([...c[q], m]); return P; } },
  avantcour: { name: 'Avant-cour', desc: 'Deux portes à forcer l’une après l’autre.', f: (n, m) => { const P = vide(), y = Math.min(n - 3, 2), c = [[-n, n], [n, n], [n, -n], [-n, -n]]; tour(P, c, m); ligne(P, [-n, y], [n, y], m); P.portes.push([0, n, 0, m], [n > 6 ? 5 : 3, y, 0, 'b']); for (const [i, j] of c) P.tours.push([i, j, m]); return P; } },
  double: { name: 'Double enceinte', desc: 'Un château dans le château. Cher et terrible.', min: 8, f: (n, m) => { const P = vide(), c = [[-n, n], [n, n], [n, -n], [-n, -n]], q = n - 3, z = Math.min(5, n - 3), d = [[-q, z], [q, z], [q, -q], [-q, -q]]; tour(P, c, m); tour(P, d, m); P.portes.push([0, n, 0, m], [3, z, 0, m]); for (const [i, j] of c) P.tours.push([i, j, m]); for (const [i, j] of d) P.tours.push([i, j, m]); if (n > 8) P.tours.push([n, 0, m], [-n, 0, m]); return P; } }
};
/** Pose les décors demandés là où il y a de la place, toujours pareil pour un même `graine`. */
export function garnir(P, castle, liste, graine = 1) {
  let a = graine * 7919 | 0; const r = () => { a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff; return (a >> 8) % 1000 / 1000; }, n = LAND[castle] / 1.5 - 1, segs = [...edges(P).keys()].map(e => edgeSeg(...e.split(',').map(Number))), T = new Terrain(batiments(P, castle), P);
  for (const k of liste) for (let t = 0; t < 160; t++) { const i = Math.round((r() * 2 - 1) * n), j = Math.round((r() * 2 - 1) * n); if (T.ferme && !T.in[cell(j * 1.5) * N + cell(i * 1.5)] || i > -3 && i < 3 && j > 0 || decoOk(P, k, i, j, castle, -1, segs)) continue; P.deco.push([k, i, j, Math.max(i, -i) > Math.max(j, -j) ? (i > 0 ? 3 : 1) : j > 0 ? 2 : 0]); if (DECOS[k].dur && !new Terrain(batiments(P, castle), P).passage()) { P.deco.pop(); continue; } break; }
  return P;
}
/** Une petite enceinte en bois. */
export function cabane() { const P = vide(), c = [[-4, 4], [4, 4], [4, -5], [-4, -5]]; tour(P, c, 'b'); P.portes.push([0, 4, 0, 'b']); P.tours.push([-4, 4, 'b'], [4, 4, 'b']); return P; }
/** Le château de départ : une façade en pierre, le reste en bois. */
export function depart() { const P = vide(), c = [[-4, 4], [4, 4], [4, -5], [-4, -5]]; tour(P, c, ['p', 'b', 'b', 'b']); P.portes.push([0, 4, 0, 'b']); P.tours.push([-4, 4, 'b'], [4, 4, 'b']); P.deco.push(['boulangerie', -5, 3, 1], ['maison', 5, 3, 3], ['puits', 5, -1, 0], ['nichoir', -6, -2, 0]); return P; }
/** L'ancien château carré, tel quel, pour les parties déjà commencées. */
export function ancien(castle) { const P = MODELES.carre.f(LAND[castle] / PAS, 'p'); P.fosse = castle > 1 ? 1 : 0; return garnir(P, castle, ['boulangerie', 'maison', 'puits', 'maison', 'nichoir', 'tonneaux', 'charrette', ...(castle > 2 ? ['maison', 'maison', 'forge'] : [])], castle); }
