// La 3D des châteaux dessinés : murs de bois ou de pierre, portes, tourelles, fossé et pont.
// Les morceaux pareils sont dessinés d'un seul coup (instances) : même un grand château reste léger.
import { THREE, Kit, M, mat, rnd, noise } from './gfx.js';
import { piece, ruine, debris } from './castle3d.js';
import { coins, PAS, DECOS } from '../shared/plan.js';

const vif = (c, k = 2) => new THREE.Color(c).multiplyScalar(k);   // bois neuf, plus clair que l'image
const BOIS = vif('#e8d3b4'), VIEUX = vif('#b9a58c', 1.8), RONDIN = ['#c4b9a6', '#b0a28e', '#cfc3ae', '#a08f7a', '#beb4a6', '#968878'].map(c => vif(c)), POINTE = vif('#e2d8c4', 2.2), FER = '#4a4a4c', CLAIR = '#fffaf0';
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
  const murs = T.B.filter(b => b.kind === 'mur').map(b => [...b.seg, b.nx, b.nz, b.m]), deco = T.plan.deco.map(o => [o[1] * 1.5, o[2] * 1.5, DECOS[o[0]].r * .8]);
  return { S, plan: true, murs, deco, fosse: f, bord, relief, marche, pave, route };
}

// ---------- Morceaux en bois (posés à l'origine, l'extérieur vers +z) ----------
function palissade(k, L, r, low) {
  const n = Math.round(L / .44); if (low) { k.box(L, BOIS_H, .4, 0, BOIS_H / 2, 0, 'bois', RONDIN[1]); k.box(L, .12, 1.5, 0, BOIS_W, -.95, 'bois', VIEUX); return; }
  for (let i = 0; i < n; i++) { const w = .185 + r() * .055, x = (i + .5) * L / n - L / 2, h = BOIS_H - .6 + r() * .55, c = RONDIN[r() * 6 | 0], p = (r() - .5) * .035, z = (r() - .5) * .09; k.cyl(w * .92, w + .03, h + .5, x, h / 2 - .25, z, 'bois', c, 7, 0, p); k.cone(w * .93, .36 + r() * .22, x - p * h / 2, h + .2, z, 'bois', r() < .3 ? c : POINTE, 7); }
  k.quad([-L / 2, -.05, 1.05], [L / 2, -.05, 1.05], [L / 2, .62, .1], [-L / 2, .62, .1], 'terre', '#d8c8b0'); k.quad([L / 2, -.05, -.75], [-L / 2, -.05, -.75], [-L / 2, .4, -.1], [L / 2, .4, -.1], 'terre', '#d8c8b0');   // la terre tassée au pied des rondins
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
  const lierres = [], G = new THREE.Group(), parts = [], lots = new Map(), st = X.st, lv = X.level, all = low || null, local = { ...X, S: 0, G: null, low: !!low };
  const instances = l => { l.meshes = l.c.map(([n, g]) => { const o = new THREE.InstancedMesh(g, mat(n), l.m.length); l.m.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = o.receiveShadow = true; o.userData.garde = true; G.add(o); return o; }); };
  const kit = (key, f) => { let c = cache.get(key + (low ? 'low' : '')); if (!c) { const k = new Kit(); f(k, rnd(key.length * 37 + 5)); c = low ? k : Object.keys(k.by).map(n => [n, k.geo(n)]); cache.set(key + (low ? 'low' : ''), c); } return c; };
  const poser = (key, m, f, id = -1) => { const c = kit(key, f); if (low) return low.put(c, m); let l = lots.get(key); if (!l) lots.set(key, l = { c, m: [], id: [] }); l.m.push(m); l.id.push(id); };
  const yaw = b => Math.atan2(b.nx, b.nz), faux = b => ({ kind: b.kind, hw: b.hw, nx: 0, nz: 1, x: 0, z: 0, id: b.id });
  for (const b of sim.b) {
    const m = M(b.x, 0, b.z, 0, yaw(b)), L = Math.round(b.hw * 200) / 100;
    if (b.kind === 'mur') { if (b.m === 'p') poser(`p${lv}_${L}`, m, (k, r) => piece(k, faux(b), { ...local, r }), b.id); else poser('b' + L, m, (k, r) => palissade(k, L, r, low), b.id); parts[b.id] = { h: b.m === 'p' ? X.H + 2.4 : BOIS_H + 1, y: b.m === 'p' ? X.W : BOIS_W }; }
    else if (b.kind === 'tour') { if (b.m === 'p') { const v = X.vauban ? 0 : [0, 1, 0, 2, 0, 1][Math.floor(noise(b.x * .37 + 9, b.z * .41 + 4) * 97) % 6], e = X.vauban ? 1 : .95 + noise(b.x * .7, b.z * .9 + 3) * .14; poser('t' + lv + v, M(b.x, 0, b.z, 0, X.vauban ? yaw(b) : v === 2 ? yaw(b) : 0, 0, 1, e, 1), (k, r) => piece(k, { ...faux(b), z: .0001, v }, { ...local, r }), b.id); } else poser('m', M(b.x, 0, b.z), (k, r) => mirador(k, r, low), b.id); parts[b.id] = { h: b.m === 'p' ? X.th + 1.5 + X.tr : 8.6, y: b.m === 'p' ? X.th : 5, tour: b.m }; }
    else { if (b.m === 'p') { if (low) poser('g' + lv, m, (k, r) => piece(k, faux(b), { ...local, r })); else { const P = new THREE.Group(), k = new Kit(); m.decompose(P.position, P.quaternion, P.scale); local.G = P; piece(k, faux(b), local); G.add(P); if (local.shield) (X.shields ??= []).push(local.shield); const d = k.build(); P.add(d); parts[b.id] = { h: X.H + 5, y: 0, d, P }; } }
      else { poser('pb', m, (k, r) => porteBois(k, r, low)); poser('pv', m, (k, r) => vantaux(k, r, low), b.id); } parts[b.id] ??= { h: 6.6, y: 0 };
      if (sim.G.fosse && !sim.G.inside(b.x + b.nx * 4, b.z + b.nz * 4)) poser('pont', m, k => pont(k, 8.6)); }
  }
  for (const c of coins(plan)) { const x = c.i * PAS, z = c.j * PAS; if (c.m === 'p') poser('c' + lv, M(x, 0, z), k => { k.lathe([[1.5, -.6], [1.12, 1.6], [1.05, X.H - .1]], 0, 0, 0, st.mur, st.c, low ? 8 : 16); k.lathe([[1.05, X.H - .3], [1.35, X.H - .1], [1.35, X.H + .75], [1.05, X.H + .75], [1.05, X.H + .2], [0, X.H + .2]], 0, 0, 0, st.mur, CLAIR, low ? 8 : 16); }); else poser('cb', M(x, 0, z), k => { k.cyl(.36, .42, BOIS_H + .9, 0, BOIS_H / 2 + .1, 0, 'bois', RONDIN[3], low ? 6 : 10); k.cone(.36, .5, 0, BOIS_H + .8, 0, 'bois', POINTE, low ? 6 : 10); }); }
  if (!low) for (const l of lots.values()) { instances(l); l.id.forEach((id, i) => { if (id >= 0 && parts[id]) parts[id].lot = [l, i]; }); }
  // du lierre sur quelques vieux murs
  if (!low) for (const b of sim.b) if (b.kind === 'mur' && b.m === 'p' && !X.vauban) { const q = noise(b.x * .53 + 2, b.z * .47 + 8); if (q > .56) lierres.push([M(b.x + b.ux * (q * 9 % 1 - .5) * b.hw + b.nx * .8, 0, b.z + b.uz * (q * 9 % 1 - .5) * b.hw + b.nz * .8, 0, yaw(b), 0, .8 + q * .5), b.id]); }
  if (lierres.length) { const c = kit('lierre', lierre), l = { c, m: lierres.map(a => a[0]), id: lierres.map(a => a[1]) }; lots.set('lierre', l); instances(l); l.id.forEach((id, i) => { parts[id].lot2 = [l, i]; }); }
  // ce qui traîne au pied des murs, dans la cour : tonneaux, bûches, piques, paille
  if (!low) for (const b of sim.b) if (b.kind === 'mur' && b.hw > 1.4) { const q = noise(b.x * .61 + 31, b.z * .57 + 12), w = Math.floor(noise(b.x * .9 + 3, b.z * .8 + 41) * 61) % 5, x = b.x + b.ux * (q - .5) * b.hw - b.nx * 1.75, z = b.z + b.uz * (q - .5) * b.hw - b.nz * 1.75; if (q < .42 || !sim.G.inside(x, z) || plan.deco.some(o => Math.hypot(o[1] * 1.5 - x, o[2] * 1.5 - z) < DECOS[o[0]].r + .9)) continue; poser('bazar' + w, M(x, 0, z, 0, yaw(b) + 3.1416), (k, r) => bazar(k, w, r)); }
  if (!low) for (const [n, l] of lots) if (n.startsWith('bazar')) instances(l);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), r = rnd(lv * 31);
  return { G, parts, lots,
    ruin(id, on) { const p = parts[id], b = sim.b[id]; if (!p || !!p.off === on) return; p.off = on; for (const L of [p.lot, p.lot2]) if (L) for (const o of L[0].meshes) { o.setMatrixAt(L[1], on ? zero : L[0].m[L[1]]); o.instanceMatrix.needsUpdate = true; } if (p.d) p.d.visible = !on;
      if (on && !p.ru) { const f = faux(b); p.ru = b.kind === 'porte' ? debris(f, r) : b.m === 'p' ? ruine(f, 0, r, st, X.H) : eclats(b.kind === 'tour' ? 1.6 : b.hw, r); p.ru.position.set(b.x, 0, b.z); p.ru.rotation.y = yaw(b); G.add(p.ru); } if (p.ru) p.ru.visible = on; } };
}
/** Petits tas rangés contre un mur. */
function bazar(k, w, r) {
  const ton = (x, y, z, a = 0) => { const m = new Kit(); m.lathe([[.25, -.42], [.33, -.15], [.33, .15], [.25, .42], [0, .42]], 0, 0, 0, 'bois', BOIS, 12); for (const q of [-.27, .27]) m.lathe([[.305, q - .04], [.315, q], [.305, q + .04]], 0, 0, 0, 'metal', FER, 12); k.put(m, M(x, y, z, 0, r() * 6, a)); };
  if (w === 0) { ton(-.7, .42, -.1); ton(0, .42, -.2); ton(.72, .42, 0); ton(-.35, 1.26, -.15); ton(1.45, .33, .3, 1.57); }
  else if (w === 1) { for (let j = 0; j < 4; j++) for (let i = 0; i < 8 - j; i++) k.cyl(.1, .11, 1, -.8 + (i + j / 2) * .22, .1 + j * .19, -.1, 'bois', RONDIN[(i + j) % 6], 7, 1.571); k.cyl(.28, .3, .5, 1.5, .25, .4, 'bois', RONDIN[2], 10); k.box(.05, .6, .05, 1.5, .75, .4, 'bois', BOIS, 0, .5); k.box(.05, .1, .26, 1.5, .55, .27, 'metal', '#8a8c92', 0, .5); }
  else if (w === 2) { k.box(2, .09, .09, 0, 1.15, -.1, 'bois', VIEUX); for (const s of [-.95, .95]) k.box(.09, 1.25, .3, s, .6, -.1, 'bois', VIEUX); for (let i = 0; i < 8; i++) { const x = -.8 + i * .23; k.cyl(.018, .022, 2.1, x, 1.02, .1, 'bois', BOIS, 5, -.17); k.cone(.035, .24, x, 2.14, -.08, 'metal', '#9a9ca2', 5); } }
  else if (w === 3) { for (const [x, y, z, a] of [[-.6, .25, 0, .1], [.5, .25, .05, -.1], [-.05, .75, 0, .05]]) { k.box(1, .5, .6, x, y, z, 'crepi', '#e2b75c', a); for (const s of [-.25, .25]) k.box(.03, .52, .62, x + s, y, z, 'uni', '#8a6a34', a); } k.box(1.6, .05, 1.2, 0, .02, .5, 'crepi', '#c99a3e', .2); }
  else { for (const [x, y, z, s] of [[-.6, .35, 0, .7], [.25, .3, .1, .6], [-.3, .95, 0, .5]]) { k.box(s, s, s, x, y, z, 'bois', BOIS, r() * .5); } for (let i = 0; i < 3; i++) k.lathe([[.05, 0], [.27, .1], [.29, .42], [.1, .6], [.14, .7]], .95 + (i % 2) * .5, 0, -.1 + i * .3, 'crepi', '#d8bd92', 9); }
}
/** Un pied de lierre qui grimpe : des centaines de petites feuilles le long de tiges tordues. */
function lierre(k, r) {
  const P = [], N = [], C = [], U = [], c = new THREE.Color(), VERT = ['#3d5a22', '#2f4a1c', '#4f6d2a', '#6b7a33', '#28401a']; const feuille = (x, y, z, s) => { const a = r() * 6.28, tx = (r() - .5) * 1.1, ty = (r() - .2) * .9, n = new THREE.Vector3(tx, ty, 1).normalize(), u = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).cross(n).normalize(), v = n.clone().cross(u), p = (i, j) => [x + u.x * i + v.x * j, y + u.y * i + v.y * j, z + u.z * i + v.z * j], q = [p(-s, -s * .3), p(0, -s * .8), p(s, -s * .3), p(0, s * 1.1)]; c.set(VERT[r() * 5 | 0]).multiplyScalar(.8 + r() * .7); for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); N.push(n.x, n.y, n.z); C.push(c.r, c.g, c.b); U.push(0, 0); } };
  for (let t = 0; t < 7; t++) { let x = (r() - .5) * 1.4, y = 0, d = (r() - .5) * .5, H = 2 + r() * 2.6; while (y < H) { const e = 1 - y / H; for (let i = 0; i < 5 + e * 7; i++) feuille(x + (r() - .5) * (.3 + e * .75), y + (r() - .5) * .35, .06 + r() * .16 + (y < .9 ? .32 - y * .3 : 0), .07 + r() * .065); y += .17; x += d * .17 + (r() - .5) * .14; if (r() < .12) d = (r() - .5) * 1.6; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); for (let i = 0; i < P.length / 3; i += 6) { const h = g.clone(); h.setAttribute('position', new THREE.Float32BufferAttribute(P.slice(i * 3, i * 3 + 18), 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(N.slice(i * 3, i * 3 + 18), 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(U.slice(i * 2, i * 2 + 12), 2)); k.add(h, null, 'plat', new THREE.Color(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]), [1, 1]); }
}
/** Bois cassé. */
function eclats(R, r) { const k = new Kit(); for (let i = 0, n = Math.round(R * 7); i < n; i++) { const x = (r() * 2 - 1) * R; if (r() < .35) { const h = .4 + r() * 1.2; k.cyl(.2, .22, h, x, h / 2, 0, 'bois', RONDIN[i % 4], 7); } else k.cyl(.18, .2, 1 + r() * 2.2, x, .2 + r() * .5, (r() - .5) * 3, 'bois', RONDIN[i % 4], 7, 1.57 + (r() - .5) * .5, r() * 6); } return k.build(); }

