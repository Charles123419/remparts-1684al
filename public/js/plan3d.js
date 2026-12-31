// La 3D des châteaux dessinés : murs de bois ou de pierre, portes, tourelles, fossé et pont.
// Les morceaux pareils sont dessinés d'un seul coup (instances) : même un grand château reste léger.
import { THREE, Kit, M, mat, rnd } from './gfx.js';
import { piece, ruine, debris } from './castle3d.js';
import { coins, PAS } from '../shared/plan.js';

const vif = (c, k = 2) => new THREE.Color(c).multiplyScalar(k);   // bois neuf, plus clair que l'image
const BOIS = vif('#e8d3b4'), VIEUX = vif('#b9a58c', 1.8), RONDIN = ['#cdb493', '#bda280', '#d8c2a2', '#b09676'].map(c => vif(c)), POINTE = vif('#ead9bd', 2.3), FER = '#4a4a4c', CLAIR = '#fffaf0';
export const BOIS_H = 3.7, BOIS_W = 2.3;      // hauteur de la palissade, et de son chemin de ronde
const sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// ---------- Le terrain autour d'un château dessiné ----------
const CREUX = [0, 1.5, 2.5, 2.7]; export const EAU = -1.15;
export function terrePlan(sim) {
  const T = sim.G, S = sim.S, f = T.fosse, D = T.B.filter(b => b.kind === 'porte'), bord = (x, z) => T.bord(x, z), hx = S + 14;
  const relief = (x, z) => { if (!f || x > hx || x < -hx || z > hx || z < -hx) return 0; const d = T.bord(x, z); return -CREUX[f] * sm(4.2, 5.9, d) * (1 - sm(8.3, 10.2, d)); };
  const marche = (x, z) => { const y = relief(x, z); return y < 0 && T.pont(x, z, 2.7) ? .1 : y; };
  /** Pavés : du drapeau jusqu'à chaque porte. */
  const pave = (x, z) => { let k = sm(6.5, 4, Math.hypot(x, z - 1)); for (const b of D) { const ex = b.x + b.nx * 9, ez = b.z + b.nz * 9, dx = ex, dz = ez - 1, l = dx * dx + dz * dz, t = Math.max(0, Math.min(1, (x * dx + (z - 1) * dz) / l)); k = Math.max(k, sm(3.3, 2, Math.hypot(x - dx * t, z - 1 - dz * t))); } return k; };
  const g = D.find(b => b.nz > .7), route = (x, z, chemin) => { let q = 99; if (g && z > g.z - 1) q = Math.abs(x - chemin(z) - g.x * (1 - sm(g.z + 4, g.z + 46, z))); for (const b of D) if (b !== g) { const h = (x - b.x) * b.nx + (z - b.z) * b.nz, l = Math.abs((x - b.x) * b.ux + (z - b.z) * b.uz); if (h > 0 && h < 30) q = Math.min(q, l + h * .1); } return q; };
  return { S, plan: true, fosse: f, bord, relief, marche, pave, route };
}

// ---------- Morceaux en bois (posés à l'origine, l'extérieur vers +z) ----------
function palissade(k, L, r, low) {
  const n = Math.round(L / .44); if (low) { k.box(L, BOIS_H, .4, 0, BOIS_H / 2, 0, 'bois', RONDIN[1]); k.box(L, .12, 1.5, 0, BOIS_W, -.95, 'bois', VIEUX); return; }
  for (let i = 0; i < n; i++) { const x = (i + .5) * L / n - L / 2, h = BOIS_H - .45 + r() * .22, c = RONDIN[r() * 4 | 0], w = .2 + r() * .03; k.cyl(w, w + .02, h + .5, x, h / 2 - .25, (r() - .5) * .05, 'bois', c, 7); k.cone(w, .48, x, h + .24, 0, 'bois', POINTE, 7); }
  for (const y of [1, 2.75]) { k.box(L, .2, .14, 0, y, -.27, 'bois', VIEUX); } k.box(L, .13, 1.45, 0, BOIS_W - .07, -1.02, 'bois', BOIS); k.box(L, .18, .14, 0, BOIS_W - .2, -1.68, 'bois', VIEUX);
  const m = Math.max(1, Math.round(L / 2.4)); for (let i = 0; i <= m; i++) { const x = -L / 2 + .15 + i * (L - .3) / m; k.box(.17, BOIS_W, .17, x, BOIS_W / 2 - .1, -1.66, 'bois', VIEUX); k.box(.11, 1.5, .11, x, BOIS_W - .75, -1.0, 'bois', VIEUX, 0, .85); k.box(.09, .85, .09, x, BOIS_W + .4, -1.68, 'bois', VIEUX); } k.box(L, .08, .08, 0, BOIS_W + .8, -1.68, 'bois', BOIS);
}
function porteBois(k, r, low) {
  const h = 4.3; for (const s of [-1, 1]) { k.cyl(.3, .34, h + 1.1, s * 2.55, h / 2 + .2, 0, 'bois', RONDIN[3], low ? 6 : 12); if (!low) { k.cone(.32, .5, s * 2.55, h + 1, 0, 'bois', POINTE, 10); for (let i = 0; i < 2; i++) k.cyl(.2, .22, 3.8, s * (2.95 + i * .0), 1.7, (i - .5) * .3, 'bois', RONDIN[i], 7); k.box(.16, 1.7, .16, s * 2.05, 3.5, 0, 'bois', VIEUX, 0, 0, s * .75); k.box(.24, 3.4, .24, s * 2.55, 1.5, -1.7, 'bois', VIEUX); k.box(.16, .16, 1.9, s * 2.55, 2.9, -.9, 'bois', VIEUX); } }
  k.box(5.9, .42, .46, 0, h + .05, 0, 'bois', RONDIN[3]); if (!low) { k.box(5.6, .24, .3, 0, h - .55, .02, 'bois', VIEUX); }
  // petit toit au-dessus de la porte
  k.quad([-3.2, h + .35, 1.15], [3.2, h + .35, 1.15], [3.2, h + 1.35, 0], [-3.2, h + 1.35, 0], 'tuile', '#e9d6c4'); k.quad([3.2, h + .35, -1.15], [-3.2, h + .35, -1.15], [-3.2, h + 1.35, 0], [3.2, h + 1.35, 0], 'tuile', '#e9d6c4'); if (!low) { k.box(6.3, .1, 2.2, 0, h + .3, 0, 'bois', VIEUX); }
}
function vantaux(k, r, low) { for (const s of [-1, 1]) { k.box(2.2, 3.6, .16, s * 1.13, 1.84, .05, 'bois', BOIS); if (low) continue; for (let i = 0; i < 5; i++) k.box(.05, 3.6, .19, s * (.24 + i * .44), 1.84, .05, 'bois', '#6d5b48'); for (const y of [.7, 2.9]) { k.box(2.1, .22, .1, s * 1.13, y, .17, 'bois', VIEUX); k.box(1.7, .1, .06, s * 1.3, y, .24, 'metal', FER); } k.box(.16, 3.1, .08, s * 1.13, 1.8, .16, 'bois', VIEUX, 0, 0, s * .72); } if (!low) k.box(1.6, .16, .16, 0, 1.75, -.12, 'bois', RONDIN[3]); }
/** La tourelle de garde : un mirador en bois avec son toit et son échelle. */
function mirador(k, r, low) {
  const p = 4.9; for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(.26, p + 2.6, .26, x * 1.2, (p + 2.6) / 2 - .3, z * 1.2, 'bois', RONDIN[3]); k.box(3.1, .16, 3.1, 0, p, 0, 'bois', BOIS);
  if (!low) { for (const s of [-1, 1]) { for (const y of [1.6, 3.8]) { k.box(.12, 3.1, .12, s * 1.22, y, 0, 'bois', VIEUX, 0, .82); k.box(.12, 3.1, .12, 0, y, s * 1.22, 'bois', VIEUX, 0, 0, .82); } k.box(3.1, .22, .2, 0, p - .18, s * 1.2, 'bois', VIEUX); }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { k.box(.4, 1.05, .1, -1.32 + i * .44, p + .56, s * 1.48, 'bois', RONDIN[i % 4]); k.box(.1, 1.05, .4, s * 1.48, p + .56, -1.32 + i * .44, 'bois', RONDIN[(i + 1) % 4]); }
    for (const s of [-1, 1]) k.box(.09, p + .9, .09, s * .28, p / 2, -1.72, 'bois', VIEUX, 0, .06); for (let i = 0; i < 12; i++) k.box(.56, .06, .06, 0, .35 + i * .4, -1.86 + i * .024, 'bois', BOIS); k.box(.5, .4, .4, .8, p + .28, .8, 'bois', BOIS); }
  else for (const s of [-1, 1]) { k.box(3.1, 1, .12, 0, p + .55, s * 1.48, 'bois', RONDIN[1]); k.box(.12, 1, 3.1, s * 1.48, p + .55, 0, 'bois', RONDIN[1]); }
  const y = p + 2.2, w = 2.05, q = (a, b) => k.quad([a[0] * w, y, a[1] * w], [b[0] * w, y, b[1] * w], [0, y + 1.75, 0], null, 'tuile', '#e9d6c4'); q([-1, 1], [1, 1]); q([1, 1], [1, -1]); q([1, -1], [-1, -1]); q([-1, -1], [-1, 1]); k.box(3.9, .1, 3.9, 0, y - .06, 0, 'bois', VIEUX);
}
function pont(k, L) { k.box(5.6, .2, L, 0, -.02, 4 + L / 2 - .6, 'bois', BOIS); for (let i = 0, n = Math.round(L / .45); i < n; i++) k.box(5.7, .05, .37, 0, .1, 3.7 + i * .45, 'bois', RONDIN[i % 4], 0, 0, 0); for (const s of [-1, 1]) { k.box(.18, .26, L, s * 2.8, .16, 3.4 + L / 2, 'bois', VIEUX); for (const z of [5.2, 9]) { k.box(.4, 3.6, .4, s * 2.3, -1.6, z, 'bois', RONDIN[3]); } for (let i = 0; i < 4; i++) k.box(.12, .95, .12, s * 2.8, .6, 4 + i * (L - 1.4) / 3, 'bois', VIEUX); k.box(.1, .1, L - 1, s * 2.8, 1.05, 3.5 + L / 2, 'bois', BOIS); } }

// ---------- Assemblage ----------
const cache = new Map();   // modèle → [[matière, géométrie]…] gardé pour tout le jeu
/** X = réglages de style du château (voir castle3d.js). Rend { G, parts, walk } */
export function murs3d(sim, plan, X, low) {
  const G = new THREE.Group(), parts = [], lots = new Map(), st = X.st, lv = X.level, all = low || null, local = { ...X, S: 0, G: null, low: !!low };
  const kit = (key, f) => { let c = cache.get(key + (low ? 'low' : '')); if (!c) { const k = new Kit(); f(k, rnd(key.length * 37 + 5)); c = low ? k : Object.keys(k.by).map(n => [n, k.geo(n)]); cache.set(key + (low ? 'low' : ''), c); } return c; };
  const poser = (key, m, f, id = -1) => { const c = kit(key, f); if (low) return low.put(c, m); let l = lots.get(key); if (!l) lots.set(key, l = { c, m: [], id: [] }); l.m.push(m); l.id.push(id); };
  const yaw = b => Math.atan2(b.nx, b.nz), faux = b => ({ kind: b.kind, hw: b.hw, nx: 0, nz: 1, x: 0, z: 0, id: b.id });
  for (const b of sim.b) {
    const m = M(b.x, 0, b.z, 0, yaw(b)), L = Math.round(b.hw * 200) / 100;
    if (b.kind === 'mur') { if (b.m === 'p') poser(`p${lv}_${L}`, m, (k, r) => piece(k, faux(b), { ...local, r }), b.id); else poser('b' + L, m, (k, r) => palissade(k, L, r, low), b.id); parts[b.id] = { h: b.m === 'p' ? X.H + 2.4 : BOIS_H + 1, y: b.m === 'p' ? X.W : BOIS_W }; }
    else if (b.kind === 'tour') { if (b.m === 'p') poser('t' + lv, M(b.x, 0, b.z, 0, X.vauban ? yaw(b) : 0), (k, r) => piece(k, { ...faux(b), z: .0001 }, { ...local, r }), b.id); else poser('m', M(b.x, 0, b.z), (k, r) => mirador(k, r, low), b.id); parts[b.id] = { h: b.m === 'p' ? X.th + 1.5 + X.tr : 8.6, y: b.m === 'p' ? X.th : 5, tour: b.m }; }
    else { if (b.m === 'p') { if (low) poser('g' + lv, m, (k, r) => piece(k, faux(b), { ...local, r })); else { const P = new THREE.Group(), k = new Kit(); m.decompose(P.position, P.quaternion, P.scale); local.G = P; piece(k, faux(b), local); G.add(P); if (local.shield) (X.shields ??= []).push(local.shield); const d = k.build(); P.add(d); parts[b.id] = { h: X.H + 5, y: 0, d, P }; } }
      else { poser('pb', m, (k, r) => porteBois(k, r, low)); poser('pv', m, (k, r) => vantaux(k, r, low), b.id); } parts[b.id] ??= { h: 6.6, y: 0 };
      if (sim.G.fosse) poser('pont', m, k => pont(k, 8.6)); }
  }
  for (const c of coins(plan)) { const x = c.i * PAS, z = c.j * PAS; if (c.m === 'p') poser('c' + lv, M(x, 0, z), k => { k.lathe([[1.5, -.6], [1.12, 1.6], [1.05, X.H - .1]], 0, 0, 0, st.mur, st.c, low ? 8 : 16); k.lathe([[1.05, X.H - .3], [1.35, X.H - .1], [1.35, X.H + .75], [1.05, X.H + .75], [1.05, X.H + .2], [0, X.H + .2]], 0, 0, 0, st.mur, CLAIR, low ? 8 : 16); }); else poser('cb', M(x, 0, z), k => { k.cyl(.36, .42, BOIS_H + .9, 0, BOIS_H / 2 + .1, 0, 'bois', RONDIN[3], low ? 6 : 10); k.cone(.36, .5, 0, BOIS_H + .8, 0, 'bois', POINTE, low ? 6 : 10); }); }
  if (!low) for (const l of lots.values()) { l.meshes = l.c.map(([n, g]) => { const o = new THREE.InstancedMesh(g, mat(n), l.m.length); l.m.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = o.receiveShadow = true; o.userData.garde = true; G.add(o); return o; }); l.id.forEach((id, i) => { if (id >= 0 && parts[id]) parts[id].lot = [l, i]; }); }
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), r = rnd(lv * 31);
  return { G, parts, lots,
    ruin(id, on) { const p = parts[id], b = sim.b[id]; if (!p || !!p.off === on) return; p.off = on; if (p.lot) for (const o of p.lot[0].meshes) { o.setMatrixAt(p.lot[1], on ? zero : p.lot[0].m[p.lot[1]]); o.instanceMatrix.needsUpdate = true; } if (p.d) p.d.visible = !on;
      if (on && !p.ru) { const f = faux(b); p.ru = b.kind === 'porte' ? debris(f, r) : b.m === 'p' ? ruine(f, 0, r, st, X.H) : eclats(b.kind === 'tour' ? 1.6 : b.hw, r); p.ru.position.set(b.x, 0, b.z); p.ru.rotation.y = yaw(b); G.add(p.ru); } if (p.ru) p.ru.visible = on; } };
}
/** Bois cassé. */
function eclats(R, r) { const k = new Kit(); for (let i = 0, n = Math.round(R * 7); i < n; i++) { const x = (r() * 2 - 1) * R; if (r() < .35) { const h = .4 + r() * 1.2; k.cyl(.2, .22, h, x, h / 2, 0, 'bois', RONDIN[i % 4], 7); } else k.cyl(.18, .2, 1 + r() * 2.2, x, .2 + r() * .5, (r() - .5) * 3, 'bois', RONDIN[i % 4], 7, 1.57 + (r() - .5) * .5, r() * 6); } return k.build(); }

