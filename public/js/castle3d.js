// Construit un château en 3D, pierre par pierre, avec exactement les mêmes murs que le moteur de bataille.
import { THREE, Kit, M, rnd, noise, trees, dispose, mat as mat2 } from './gfx.js';
import { flagCloth, flagCanvas, bannerCanvas } from './flag.js';
import { Sim } from '../shared/sim.js';
import { CASTLES } from '../shared/rules.js';
import { murs3d, terrePlan, BOIS_W } from './plan3d.js';
import { decors } from './vie.js';

const none = { rempart: {}, porte: {}, donjon: {} };
const PLAN = l => new Sim({ seed: 1, castle: l, def: none, trainD: {}, trainA: {}, groups: [] });
export const wallH = l => 4.4 + l * .6;
export const walkY = l => wallH(l) - 1.25;
export const castleS = l => CASTLES[l].s;
const ARDOISE = new THREE.Color(1.42, 1.3, 1.14);
// Matière des murs, teinte, toits, pierre claire des encadrements
export const STYLE = [null, { mur: 'moellon', c: '#fff3e0', toit: 'tuile', ct: '#d3bfae' }, { mur: 'moellon', c: '#f3efe6', toit: 'tuile', ct: '#c9b5a4' }, { mur: 'pierre', c: '#f6efe2', toit: 'ardoise', ct: ARDOISE }, { mur: 'pierre', c: '#e4e2dd', toit: 'ardoise', ct: ARDOISE }, { mur: 'pierre', c: '#fff2dc', toit: 'ardoise', ct: ARDOISE },
  // forteresses de clan : pierre de plus en plus claire, toits d'ardoise bleue
  { mur: 'pierre', c: '#ebe4d6', toit: 'ardoise', ct: '#b9cbe6' }, { mur: 'pierre', c: '#f4ecdc', toit: 'ardoise', ct: '#a9c2ea' }, { mur: 'pierre', c: '#fff6e6', toit: 'ardoise', ct: '#9dbbee' }];
export const CLAIR = '#fffaf0', BRUT = '#c9bda8', BOIS = '#fff3e2', VIEUX = '#c4b4a2', NOIR = '#14110e', FER = '#4a4a4c';

// ---------- Relief : le fossé, et le glacis de la citadelle ----------
const DEEP = [0, 1.0, 1.25, 1.55, 1.85, 2.3, 2.1, 2.3, 2.5], sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const bord = (x, z, S) => { const a = Math.abs(x) - S, b = Math.abs(z) - S; return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b); };
export function relief(x, z, l) { const d = bord(x, z, castleS(l)), w = l === 5 ? 1.6 : 0; let y = -DEEP[l] * sm(4.3, 6.1, d) * (1 - sm(8.6 + w, 10.6 + w, d)); if (l === 5) y += 1.25 * sm(10.2, 12.4, d) * (1 - sm(12.6, 27, d)); return y; }
export const PONT = 3.1;
/** Hauteur où l'on marche : le pont franchit le fossé. */
export const marche = (x, z, l) => { const S = castleS(l); if (Math.abs(x) < PONT && z > S + 1 && z < S + 27) { const y = relief(x, z, l); return y < 0 ? .06 : z < S + 14 && l === 5 ? Math.max(.06, y * sm(S + 11, S + 15, z)) : y; } return relief(x, z, l); };

// ---------- Morceaux de château ----------
const irr = (i, y) => noise(i * 3.17 + 5.3, y * 2.3 + 1.1) - .5;      // petit hasard, toujours pareil
function creneaux(k, F, len, y, st, low) { // merlons coiffés d'une dalle, avec archère un sur deux ; aucun n'est tout à fait pareil
  const n = Math.max(2, Math.round(len / 2.15)), s = len / n, w = s * .6;
  for (let i = 0; i < n; i++) { const u = (i + .5) * s - len / 2; if (low) { F(w, 1.0, .52, u, y + .5, .98, st.mur, st.c); continue; } const a = irr(i, y + len), b = irr(i + 40, y), W = w + a * .16, h = 1 + b * .2, use = irr(i + 9, len) > .27; F(W, use ? h * .72 : h, .54, u + b * .05, y + (use ? h * .36 : h / 2), .98, st.mur, st.c); if (use) { F(W * .55, h * .24, .5, u - W * .2, y + h * .84, .98, st.mur, st.c); continue; } F(W + .14, .1, .72, u + b * .05, y + h + .05, .98, 'pierre', CLAIR); F(W - .02, .08, .5, u + b * .05, y + h + .14, .98, 'pierre', BRUT); if (i % 2 === 0) F(.09, .62, .58, u, y + .42, .98, 'uni', NOIR); }
}
function machicoulis(k, F, len, y, low) { if (low) { const n = Math.round(len / .95); for (let i = 0; i < n; i++) F(.26, .3, .34, (i + .5) * len / n - len / 2, y - .15, .9, 'pierre', BRUT); return; } const n = Math.round(len / .74); for (let i = 0; i < n; i++) { const u = (i + .5) * len / n - len / 2 + irr(i, y) * .05; F(.24, .2, .5, u, y - .1, 1.0, 'pierre', CLAIR); F(.23, .2, .36, u, y - .3, .93, 'pierre', BRUT); F(.21, .2, .2, u, y - .5, .85, 'pierre', BRUT); } }
/** Pierres qui dépassent un peu et trous laissés par les échafaudages des maçons. */
function relief2(F, L, y0, y1, st, r, o = .755) { for (let i = 0, n = Math.round(L * (y1 - y0) * .5); i < n; i++) { const c = ['#fffdf5', '#d9cdb9', '#c6baa6', '#efe3cf'][r() * 4 | 0]; F(.28 + r() * .42, .17 + r() * .14, .05 + r() * .05, (r() - .5) * (L - .8), y0 + r() * (y1 - y0), o, st.mur, c); } for (let y = y0 + .4; y < y1 - .2; y += 1.45) for (let i = 0, n = Math.max(1, Math.round(L / 2.2)); i < n; i++) F(.16, .16, .05, (i + .5) * L / n - L / 2 + .5 + (r() - .5) * .16, y + (r() - .5) * .08, o, 'uni', '#1c1712'); }
function ring(k, x, z, R, y, h, th, n, fill, mat, c, off = 0) { for (let i = 0; i < n; i++) { const a = (i + off) / n * 6.28318, w = 2 * R * Math.sin(Math.PI / n * fill); k.box(w, h, th, x + Math.sin(a) * R, y, z + Math.cos(a) * R, mat, c, a); } }
function toitRond(k, x, z, R, y, h, st, low, seg = 24, flat = false, ry = 0) { // toit en poivrière avec son égout relevé
  k.lathe([[R + .62, -.32], [R + .02, .28], [R * .7, h * .30], [R * .36, h * .64], [.05, h]], x, y, z, st.toit, st.ct, low ? 12 : seg, flat, ry); if (low) return;
  k.lathe([[R * .3, -.2], [R + .60, -.36]], x, y, z, 'bois', VIEUX, seg, flat, ry); k.lathe([[.17, h - .45], [.1, h - .1], [.16, h + .05], [.06, h + .2], [.03, h + 1.15]], x, y, z, 'uni', '#6d747c', 8); k.box(.62, .05, .02, x + .1, y + h + .95, z, 'uni', '#3b3d40');
}
function lucarne(k, x, z, R, y, a, st) { const m = new Kit(); m.box(.8, .95, 1.1, 0, .47, 0, 'bois', VIEUX); m.box(.5, .62, .06, 0, .5, .56, 'uni', NOIR); m.quad([.58, .85, .72], [.58, .85, -.9], [0, 1.45, -.9], [0, 1.45, .72], st.toit, st.ct); m.quad([-.58, .85, -.9], [-.58, .85, .72], [0, 1.45, .72], [0, 1.45, -.9], st.toit, st.ct); m.quad([-.42, .9, .57], [.42, .9, .57], [0, 1.4, .57], null, 'bois', VIEUX); k.put(m, M(x + Math.sin(a) * R, y, z + Math.cos(a) * R, 0, a)); }
/** Baie dans un mur : encadrement clair, profondeur sombre, meneau. f = 0:+z 1:+x 2:-z 3:-x */
function baie(k, x, y, z, f, w, h, { lueur = 0, croix = 1, appui = 1 } = {}) { const m = new Kit(); m.box(w, h, .06, 0, 0, .02, lueur ? 'lueur' : 'uni', lueur ? '#7a4c1c' : NOIR); for (const s of [-1, 1]) m.box(.2, h + .3, .2, s * (w / 2 + .08), 0, .04, 'pierre', CLAIR); m.box(w + .5, .24, .24, 0, h / 2 + .1, .05, 'pierre', CLAIR); if (appui) m.box(w + .5, .18, .34, 0, -h / 2 - .08, .08, 'pierre', CLAIR); if (croix) { m.box(.09, h, .1, 0, 0, .06, 'pierre', CLAIR); m.box(w, .09, .1, 0, h * .12, .06, 'pierre', CLAIR); } k.put(m, M(x, y, z, 0, f * 1.5708)); }
function toit4(k, x, z, w, d, y, h, ov, st) { // toit à quatre pans
  const W = w / 2 + ov, D = d / 2 + ov, r = Math.max(0, (Math.max(w, d) - Math.min(w, d)) / 2 + .001), rx = w >= d ? r : 0, rz = w >= d ? 0 : r, P = (a, b, c) => [x + a, y + b, z + c], q = (a, b, c, e) => k.quad(a, b, c, e, st.toit, st.ct);
  q(P(-W, 0, D), P(W, 0, D), P(rx, h, rz), P(-rx, h, rz)); q(P(W, 0, -D), P(-W, 0, -D), P(-rx, h, -rz), P(rx, h, -rz)); q(P(W, 0, D), P(W, 0, -D), P(rx, h, -rz), P(rx, h, rz)); q(P(-W, 0, -D), P(-W, 0, D), P(-rx, h, rz), P(-rx, h, -rz)); k.box(W * 2 - .06, .16, D * 2 - .06, x, y - .1, z, 'bois', VIEUX);
}
/** Maison à colombages : soubassement de pierre, crépi, pans de bois, toit à deux pentes. La façade regarde +z. */
export function maison(w, d, { etages = 1, st = STYLE[1], seed = 1, low = false, mur = 'crepi' } = {}) {
  const k = new Kit(), r = rnd(seed * 91), h = 2.5 * etages + .1, H = h + w * 0, rh = d * .58, bc = ['#7d6a58', '#6c5b4c', '#8a7561'][seed % 3], cc = ['#fff6e6', '#f2e0c4', '#e8d9c6'][seed % 3];
  k.box(w, h, d, 0, h / 2, 0, mur, mur === 'crepi' ? cc : '#fff3e0'); k.box(w + .16, .55, d + .16, 0, .27, 0, 'moellon', '#fff');
  const P = (a, b, c) => [a, b, c], o = .42, y = h - .12; k.quad(P(-w / 2 - o, y, d / 2 + o), P(w / 2 + o, y, d / 2 + o), P(w / 2 + o, h + rh, 0), P(-w / 2 - o, h + rh, 0), st.toit, st.ct); k.quad(P(w / 2 + o, y, -d / 2 - o), P(-w / 2 - o, y, -d / 2 - o), P(-w / 2 - o, h + rh, 0), P(w / 2 + o, h + rh, 0), st.toit, st.ct);
  for (const s of [-1, 1]) { const a = P(s * w / 2, h - .02, -s * -d / 2), b = P(s * w / 2, h - .02, s * -d / 2), c = P(s * w / 2, h + rh - .12, 0); k.quad(a, b, c, null, mur, cc); }
  if (low) return k;
  const sl = Math.atan2(rh + .12, d / 2 + o), ll = Math.hypot(rh + .12, d / 2 + o); for (const s of [-1, 1]) for (const q of [-1, 1]) k.box(.12, .2, ll, s * (w / 2 + o - .05), h + (rh - .12) / 2 - .12, q * (d / 2 + o) / 2, 'bois', bc, 0, q * sl);
  for (const q of [-1, 1]) k.quad(q < 0 ? P(-w / 2 - o, y - .02, 0) : P(-w / 2 - o, y - .02, d / 2 + o), q < 0 ? P(-w / 2 - o, y - .02, -d / 2 - o) : P(-w / 2 - o, y - .02, 0), q < 0 ? P(w / 2 + o, y - .02, -d / 2 - o) : P(w / 2 + o, y - .02, 0), q < 0 ? P(w / 2 + o, y - .02, 0) : P(w / 2 + o, y - .02, d / 2 + o), 'bois', '#4e4238');
  const n = Math.max(2, Math.round(w / 1.5)); if (mur === 'crepi') for (const s of [-1, 1]) { const z = s * (d / 2 + .03); for (let i = 0; i <= n; i++) k.box(.17, h - .5, .1, -w / 2 + .09 + i * (w - .18) / n, h / 2 + .25, z, 'bois', bc); for (let e = 0; e <= etages; e++) k.box(w, .18, .12, 0, Math.max(.6, e * 2.5), z, 'bois', bc); for (let e = 0; e < etages; e++) for (const i of [0, n - 1]) k.box(.14, 2.2, .08, -w / 2 + (i + .5) * w / n, e * 2.5 + 1.55, z, 'bois', bc, 0, 0, (i ? 1 : -1) * .5); }
  if (mur === 'crepi') for (const s of [-1, 1]) { for (const q of [-1, 0, 1]) k.box(.1, h - .5, .17, s * (w / 2 + .03), h / 2 + .25, q * (d / 2 - .09), 'bois', bc); for (let e = 1; e <= etages; e++) k.box(.12, .18, d, s * (w / 2 + .03), e * 2.5, 0, 'bois', bc); k.box(.1, rh * .8, .16, s * (w / 2 + .03), h + rh * .4, 0, 'bois', bc); }
  const di = Math.floor(n / 2), z = d / 2; k.box(.95, 1.95, .1, -w / 2 + (di + .5) * w / n, .98, z + .06, 'bois', '#a08871'); k.box(.09, .09, .08, -w / 2 + (di + .5) * w / n + .33, 1, z + .13, 'metal', FER); k.box(1.25, .16, .4, -w / 2 + (di + .5) * w / n, .08, z + .25, 'pierre', BRUT);
  for (let e = 0; e < etages; e++) for (let i = 0; i < n; i++) { if ((!e && i === di) || r() < .25) continue; const x = -w / 2 + (i + .5) * w / n, yy = e * 2.5 + 1.55, l = r() < .4; k.box(.62, .85, .08, x, yy, z + .04, l ? 'lueur' : 'uni', l ? '#96601f' : NOIR); k.box(.05, .85, .1, x, yy, z + .06, 'bois', bc); k.box(.62, .05, .1, x, yy, z + .06, 'bois', bc); k.box(.8, .1, .2, x, yy - .47, z + .07, 'bois', bc); for (const s of [-1, 1]) k.box(.34, .9, .05, x + s * .5, yy, z + .1, 'bois', ['#7f8a78', '#8c6a58', '#6f7f8a'][seed % 3]); }
  k.box(.62, 1.9, .55, w * .3, h + rh + .15, -d * .12, 'moellon', '#fff'); k.box(.76, .14, .7, w * .3, h + rh + 1.12, -d * .12, 'pierre', BRUT); return k;
}

/** Morceaux tombés : souches de mur en escalier, gros blocs et gravats. */
export function ruine(b, S, r, st, H) {
  const k = new Kit(), tour = b.kind === 'tour', al = !!b.nx, R = tour ? 3 : b.hw, stone = (x, z, s, y, m = st.mur) => { const g = new THREE.DodecahedronGeometry(s, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = .72 + noise(p.getX(i) * 9 + x, p.getY(i) * 9 + z * 3 + p.getZ(i) * 5) * .5; p.setXYZ(i, p.getX(i) * n * 1.25, p.getY(i) * n * .8, p.getZ(i) * n); } g.computeVertexNormals(); k.add(g, M(x, y, z, r() * 3, r() * 6, r() * 3), m, ['#f3e8d6', '#d6c8b2', '#fff'][r() * 3 | 0]); };
  const n = tour ? 62 : Math.round(b.hw * 9); for (let i = 0; i < n; i++) { const u = tour ? 0 : (r() * 2 - 1) * R, a = r() * 6.28, q = r() ** .7 * 3.6, o = tour ? 0 : (r() + r() - 1) * 3.4, x = b.x + (tour ? Math.cos(a) * q : al ? o : u), z = b.z + (tour ? Math.sin(a) * q : al ? u : o), c = tour ? 1 - q / 3.7 : 1 - Math.abs(o) / 3.4, s = .16 + r() ** 2 * .62; stone(x, z, s, s * .25 + c * c * (tour ? 1.0 : .55) * r()); }
  if (tour) for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28 + .2, h = 1 + 2.6 * noise(i * .9 + b.x, 3) ** 1.5 * 1.6; k.box(1.6, h, .9, b.x + Math.sin(a) * 2.2, h / 2, b.z + Math.cos(a) * 2.2, st.mur, st.c, a); }
  else for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const w = Math.min(.9, R * .2), h = (H - .6) * (1 - i / 6) ** 1.4 * (.75 + r() * .4), u = s * (R - w * (i + .5)); if (w * i > R * .55 || h < .3) break; k.box(al ? 1.4 : w + .02, h, al ? w + .02 : 1.4, b.x + (al ? 0 : u), h / 2, b.z + (al ? u : 0), st.mur, st.c); }
  for (let i = 0; i < 5; i++) k.box(.16, .16, 1.6 + r() * 1.4, b.x + (r() - .5) * 3, .35 + r() * .5, b.z + (r() - .5) * 3, 'bois', VIEUX, r() * 6, (r() - .5) * .8); return k.build();
}
export function debris(b, r) { const k = new Kit(); for (let i = 0; i < 16; i++) k.box(.3, .1, .9 + r() * 1.6, (r() - .5) * 4.4, .1 + r() * .25, b.z + (r() - .5) * 4.4, 'bois', BOIS, r() * 6, (r() - .5) * .5, (r() - .5) * .5); for (let i = 0; i < 4; i++) k.box(.14, .05, 1.2, (r() - .5) * 4, .2, b.z + (r() - .5) * 3, 'metal', FER, r() * 6, .2); return k.build(); }

/** Un mur, une tour ou la porte, posés comme dans le château carré (la porte regarde +z, à la distance S). */
export function piece(k, b, X) {
  const { level, st, H, W, th, tr, S, low, vauban, r, flag, G } = X;
  if (b.kind === 'mur') {
      const L = b.hw * 2, al = !!b.nx, F = (len, h, t, u, y, o, m, c) => k.box(al ? t : len, h, al ? len : t, b.x + (al ? b.nx * o : u), y, b.z + (al ? u : b.nz * o), m, c), I = (u, y, o) => [b.x + (al ? b.nx * o : u * b.nz), y, b.z + (al ? -u * b.nx : b.nz * o)];
      F(L, H - 1.2, 1.5, 0, (H - 1.2) / 2, 0, st.mur, st.c);
      if (vauban) { F(L, 1.35, 1.15, 0, H - .5, .62, st.mur, st.c); for (let i = 0, n = Math.round(L / 3.2); i < n; i++) { const u = (i + .5) * L / n - L / 2; F(L / n * .62, .75, 1.15, u, H + .5, .62, st.mur, st.c); F(L / n * .66, .1, 1.25, u, H + .92, .62, 'pierre', CLAIR); } F(L, .28, .3, 0, H - 1.5, .88, 'pierre', CLAIR); }
      else { F(L, 1.2, .52, 0, H - .6, .98, st.mur, st.c); creneaux(k, F, L, H, st, low); if (level >= 3) machicoulis(k, F, L, H - 1.2, low); else { F(L, .2, .5, 0, H - 1.28, .92, 'pierre', BRUT); } F(L, .14, .62, 0, H - .02, .98, 'pierre', CLAIR); }
      if (!low && !vauban) relief2(F, L, 2.1, H - 1.75, st, r);
      const tt = vauban ? 1.0 : .55, hh = vauban ? H - 1.7 : 1.9; k.quad(I(-L / 2, -.6, .76 + tt), I(L / 2, -.6, .76 + tt), I(L / 2, hh, .75), I(-L / 2, hh, .75), st.mur, vauban ? st.c : BRUT);   // fruit du mur
      if (!low) {
        F(L, .16, 1.0, 0, W - .08, .3, 'pierre', BRUT);
        if (level >= 3) { // chemin de ronde en pierre, porté par des arcades
          F(L, .2, 2.5, 0, W - .1, -1.45, 'pierre', '#e6dcc9'); F(L, .14, .2, 0, W - .27, -2.66, 'pierre', CLAIR); const n = Math.max(1, Math.round(L / 3)), w = L / n, a = w / 2 - .42, sp = Math.min(W - .75 - a, 1.9), S1 = new THREE.Shape(); S1.moveTo(-w / 2, -.1); S1.lineTo(-w / 2, W - .2); S1.lineTo(w / 2, W - .2); S1.lineTo(w / 2, -.1); S1.lineTo(a, -.1); S1.lineTo(a, sp); S1.absarc(0, sp, a, 0, Math.PI, false); S1.lineTo(-a, -.1);
          for (let i = 0; i < n; i++) { const u = (i + .5) * w - L / 2, g = new THREE.ExtrudeGeometry(S1, { depth: .55, bevelEnabled: false, curveSegments: 9 }), q = I(b.nz ? u * b.nz : -u * b.nx, 0, -2.62); k.add(g, M(...q, 0, al ? (b.nx > 0 ? 1.5708 : -1.5708) : b.nz > 0 ? 0 : 3.1416), st.mur, st.c); }
          for (let i = 0; i <= n; i++) F(.84, .16, .66, i * w - L / 2, sp, -2.36, 'pierre', CLAIR);
        } else { F(L, .14, 2.3, 0, W - .09, -1.55, 'bois', BOIS); F(L, .2, .16, 0, W - .22, -2.6, 'bois', VIEUX); const n = Math.max(2, Math.round(L / 2.6));
        for (let i = 0; i <= n; i++) { const u = -L / 2 + .2 + i * (L - .4) / n; F(.2, W - .3, .2, u, (W - .3) / 2, -2.55, 'bois', VIEUX); F(.16, .18, 1.9, u, W - .25, -1.6, 'bois', VIEUX); const q = I(b.nz ? u * b.nz : -u * b.nx, W - .72, -2.2); k.box(.12, 1.05, .12, ...q, 'bois', VIEUX, 0, al ? 0 : b.nz * .7, al ? -b.nx * .7 : 0); F(.09, .95, .09, u, W + .45, -2.62, 'bois', VIEUX); } F(L, .09, .09, 0, W + .9, -2.62, 'bois', BOIS); F(L, .07, .07, 0, W + .48, -2.62, 'bois', BOIS); }
        if (!vauban) for (let i = 0, m = Math.floor(L / 4.6); i < m; i++) { const u = (i + .5) * L / m - L / 2; F(.62, 1.45, .08, u, H * .5, .755, 'pierre', CLAIR); F(.11, 1.1, .1, u, H * .5, .77, 'uni', NOIR); F(.4, .1, .1, u, H * .5 + .1, .77, 'uni', NOIR); }
        if (level >= 2 && !vauban && L > 3.5) { const u = -L / 2 + .5, h1 = H * .42, h2 = H - 2.35, w = .95; F(w + .1, h1, .95, u, h1 / 2, 1.15, st.mur, st.c); F(w, h2, .5, u, h2 / 2, .98, st.mur, st.c); for (const [y, o0, o1, e] of [[h1, 1.68, 1.22, .42], [h2, 1.26, .74, .5]]) { const s0 = b.nz ? b.nz : -b.nx, P = (d, y, o) => I((u + d) * s0, y, o), c = [P(-w / 2 * s0 - .05 * s0, y - .02, o0), P(w / 2 * s0 + .05 * s0, y - .02, o0), P(w / 2 * s0 + .05 * s0, y + e, o1), P(-w / 2 * s0 - .05 * s0, y + e, o1)]; k.quad(...c, 'pierre', CLAIR); } }   // contrefort au glacis de pierre
        if (level >= 9) for (let i = 1, m = Math.round(L / 7); i < m; i++) { const u = i * L / m - L / 2; F(1, H - 2.6, .7, u, (H - 2.6) / 2, 1.05, 'pierre', st.c); const q = [I(-.5 + 0, 0, 0)]; F(1.1, .35, .8, u, H - 2.5, 1.05, 'pierre', CLAIR); }
        for (let i = 0; i < 2; i++) { const u = (r() - .5) * (L - 3); F(.5, .3, .5, u, W + .15, -2, 'bois', BOIS); } // caisses sur le chemin de ronde
      }
    } else if (b.kind === 'tour') {
      const R = 2.5, h = th, sg = low ? 10 : 28; 
      if (vauban) { // tour bastionnée : cinq pans, la pointe vers l'ennemi
        const a = Math.atan2(b.x, b.z), P = (q, y0) => q; k.lathe([[4.35, -.8], [3.5, h - 1.5]], b.x, 0, b.z, 'pierre', st.c, 5, true, a); k.lathe([[3.5, h - 1.5], [3.72, h - 1.42], [3.72, h - 1.2], [3.5, h - 1.1], [3.5, h + .5], [3.66, h + .5], [3.66, h + .66], [2.7, h + .66], [2.7, h - .4], [0, h - .4]], b.x, 0, b.z, 'pierre', CLAIR, 5, true, a);
        k.lathe([[2.1, h - .5], [2.1, h + 1.7]], b.x, 0, b.z, 'pierre', st.c, 5, true, a); toitRond(k, b.x, b.z, 2.2, h + 1.7, 2.7, st, low, 5, true, a);
        const ex = b.x + Math.sin(a) * 3.55, ez = b.z + Math.cos(a) * 3.55; k.lathe([[.1, h - 2.6], [.72, h - 1.5], [.82, h - 1.35], [.72, h - 1.2], [.72, h + .9], [.86, h + 1], [.8, h + 1.12]], ex, 0, ez, 'pierre', CLAIR, low ? 6 : 14); k.lathe([[.9, h + 1.1], [.62, h + 1.55], [.05, h + 2.2]], ex, 0, ez, 'ardoise', '#fff', low ? 6 : 14); if (!low) for (const q of [-.7, 0, .7]) k.box(.14, .6, .08, ex + Math.sin(a + q) * .72, h + .2, ez + Math.cos(a + q) * .72, 'uni', NOIR, a + q);
      } else {
        const v = level >= 2 ? b.v || 0 : 0; k.lathe([[R + 1.1, -.8], [R + .12, 2.1], [R, h - .62]], b.x, 0, b.z, st.mur, st.c, sg); if (!low) { for (let i = 0; i < 30; i++) { const a = r() * 6.283, y = 2.3 + r() * (h - 4.2); k.box(.3 + r() * .35, .17 + r() * .14, .1, b.x + Math.sin(a) * (R + .03), y, b.z + Math.cos(a) * (R + .03), st.mur, ['#fffdf5', '#d9cdb9', '#c6baa6'][r() * 3 | 0], a); } for (let y = 2.7; y < h - 1.8; y += 1.5) for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + y; k.box(.16, .16, .06, b.x + Math.sin(a) * (R + .035), y, b.z + Math.cos(a) * (R + .035), 'uni', '#1c1712', a); } } if (!low) k.lathe([[R + .02, h * .55], [R + .16, h * .55 + .07], [R + .02, h * .55 + .16]], b.x, 0, b.z, 'pierre', CLAIR, sg);
        if (low) ring(k, b.x, b.z, R + .28, h - .95, .55, .5, 8, .45, 'pierre', BRUT); else { ring(k, b.x, b.z, R + .3, h - .82, .22, .56, 24, .46, 'pierre', CLAIR); ring(k, b.x, b.z, R + .2, h - 1.04, .22, .4, 24, .44, 'pierre', BRUT); ring(k, b.x, b.z, R + .1, h - 1.26, .22, .24, 24, .4, 'pierre', BRUT); } k.lathe([[R - .1, h - .72], [R + .55, h - .7], [R + .55, h + .35], [R + .05, h + .35], [R + .05, h - .3], [0, h - .3]], b.x, 0, b.z, st.mur, st.c, sg);
        if (level === 1 || v === 2) { ring(k, b.x, b.z, R + .3, h + .8, .95, .5, 8, .62, st.mur, st.c); if (!low) { ring(k, b.x, b.z, R + .3, h + 1.32, .12, .62, 8, .68, 'pierre', CLAIR); k.add(new THREE.CylinderGeometry(R - .1, R - .1, .12, 18), M(b.x, h - .26, b.z), 'pierre', '#d8ccb6'); k.box(.5, .45, .5, b.x + .7, h + .02, b.z - .6, 'bois', BOIS, .4); if (v === 2) { k.lathe([[.95, h - .3], [.95, h + 2.3], [1.08, h + 2.4]], b.x - 1.1, 0, b.z - 1.1, st.mur, st.c, 16); toitRond(k, b.x - 1.1, b.z - 1.1, .95, h + 2.65, 2.1, st, low, 16); k.box(.6, 1.5, .1, b.x - .42, h + .5, b.z - .42, 'bois', VIEUX, .785); } } }
        else if (v === 1) { // hourd : une galerie de bois accrochée en haut de la tour
          k.lathe([[R + .7, h + .3], [R + 1.05, h + .42], [R + 1.1, h + 2.05]], b.x, 0, b.z, 'bois', VIEUX, low ? 8 : 20, true); k.lathe([[R - .1, h - .3], [R - .1, h + 1.9]], b.x, 0, b.z, 'uni', '#241e18', 12); if (!low) { ring(k, b.x, b.z, R + 1.08, h + 1.18, 1.75, .1, 20, .12, 'bois', BOIS, .5); ring(k, b.x, b.z, R + 1.09, h + 1.45, .3, .1, 20, .42, 'uni', NOIR); ring(k, b.x, b.z, R + 1.1, h + .5, .16, .14, 20, 1.01, 'bois', BOIS); ring(k, b.x, b.z, R + .75, h + .16, .2, 1.0, 12, .14, 'bois', VIEUX); } toitRond(k, b.x, b.z, R + .75, h + 2.35, tr, st, low); }
        else { ring(k, b.x, b.z, R + .28, h + .85, 1, .42, low ? 6 : 10, .58, st.mur, st.c, .5); if (!low) k.lathe([[R - .35, h - .3], [R - .35, h + 1.4]], b.x, 0, b.z, 'uni', '#241e18', 14); if (low) k.lathe([[R - .1, h - .3], [R - .1, h + 1.4]], b.x, 0, b.z, 'uni', '#3a332a', 8); else ring(k, b.x, b.z, R + .28, h + 1.4, .14, .5, 20, 1.02, 'bois', VIEUX); toitRond(k, b.x, b.z, R + .1, h + 1.5, tr, st, low); if (!low) { const a = Math.atan2(b.x, b.z); for (const q of level >= 3 ? [-.9, .9] : [0]) lucarne(k, b.x, b.z, R * .74, h + 1.75, a + q, st); } }
        if (!low) for (let f = 0; f < 3; f++) for (let i = 0; i < 4; i++) { const a = i * 1.571 + f * .78, y = 2.4 + f * (h - 4.2) / 2.4; if (y > h - 1.8) continue; k.box(.6, 1.3, .1, b.x + Math.sin(a) * (R + .02), y, b.z + Math.cos(a) * (R + .02), 'pierre', CLAIR, a); k.box(.12, 1, .12, b.x + Math.sin(a) * (R + .035), y, b.z + Math.cos(a) * (R + .035), 'uni', NOIR, a); }
      }
    } else {
      // Châtelet : il reste debout, seule la porte cède
      const g = low ? k : new Kit(), gh = H + 2.0 + level * .15, a = b.hw, sp = 2.35, tx = a + 1.35, R = 1.5, arc = (rx, y0) => { const s = new THREE.Shape(); s.moveTo(-rx, y0); s.lineTo(-rx, sp); s.absarc(0, sp, rx, Math.PI, 0, true); s.lineTo(rx, y0); return s; };
      const F = new THREE.Shape(); F.moveTo(-tx, -.1); F.lineTo(-tx, gh); F.lineTo(tx, gh); F.lineTo(tx, -.1); F.lineTo(a, -.1); F.lineTo(a, sp); F.absarc(0, sp, a, 0, Math.PI, false); F.lineTo(-a, -.1); const seg = low ? 6 : 18, D = 3.0;
      g.add(new THREE.ExtrudeGeometry(F, { depth: D, bevelEnabled: false, curveSegments: seg }), M(0, 0, S - 1.55), st.mur, st.c);
      for (const s of [-1, 1]) { const x = s * (tx + .15), z = S + 1.05, top = gh + (level >= 2 ? .9 : .2); g.lathe([[R + .8, -.8], [R + .08, 1.9], [R, top - .38]], x, 0, z, st.mur, st.c, low ? 8 : 22); ring(g, x, z, R + .15, top - .6, .4, .34, low ? 6 : 12, .45, 'pierre', BRUT); g.lathe([[R, top - .42], [R + .35, top - .4], [R + .35, top + .3], [R - .1, top + .3], [R - .1, top - .1], [0, top - .1]], x, 0, z, st.mur, st.c, low ? 8 : 22); ring(g, x, z, R + .14, top + .72, .85, .36, low ? 5 : 7, .58, st.mur, st.c); if (level >= 2) { if (!low) g.lathe([[R - .25, top - .1], [R - .25, top + 1.2]], x, 0, z, 'uni', '#241e18', 12); toitRond(g, x, z, R, top + 1.25, 2.2 + level * .35, st, low, 20); } if (!low) for (const y of [2.6, 4.6]) { g.box(.5, 1.2, .1, x, y, z + R + .03, 'pierre', CLAIR); g.box(.11, .95, .12, x, y, z + R + .045, 'uni', NOIR); } }
      const L = tx * 2 - R * 2 + .2, FF = (len, h, t, u, y, o, m, c) => g.box(len, h, t, u, y, S + .55 + o, m, c); FF(L, 1.0, .5, 0, gh + .1, .98, st.mur, st.c); creneaux(g, FF, L, gh + .6, st, low); machicoulis(g, FF, L, gh - .4, low);
      if (!low) {
        const n = 15; for (let i = 0; i < n; i++) { const t = Math.PI * (i + .5) / n, rr = a + .28; g.box(.5, .62, .24, Math.cos(t) * rr, sp + Math.sin(t) * rr, S + 1.5, 'pierre', i === 7 ? '#fff' : CLAIR, 0, 0, t - Math.PI / 2); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.box(i % 2 ? .5 : .7, .56, .24, s * (a + (i % 2 ? .25 : .35)), .3 + i * .58, S + 1.5, 'pierre', CLAIR);
        for (let i = -4; i <= 4; i++) g.box(.11, 1.5, .11, i * .52, sp + Math.sqrt(Math.max(.2, a * a - (i * .52) ** 2)) - .65, S + 1.18, 'bois', VIEUX); for (const y of [.55, 1.1, 1.65]) g.box(Math.sqrt(Math.max(.1, a * a - y * y)) * 2, .1, .13, 0, sp + y, S + 1.18, 'bois', VIEUX); // herse relevée
        for (const s of [-1, 1]) { const m = new Kit(); m.box(.08, .08, 5.6, 0, 0, 0, 'metal', FER); g.put(m, M(s * 2.05, 2.75, S + 3.55, .72 * 1, 0)); g.box(.3, .5, .3, s * 2.05, 4.55, S + 1.6, 'bois', VIEUX); }
        for (const s of [-1, 1]) { g.box(.1, .6, .1, s * (a + .1) * 1.0, 3.2, S + 1.75, 'metal', FER); g.cyl(.12, .07, .25, s * (a + .1), 3.55, S + 1.75, 'metal', FER, 8); g.cone(.09, .3, s * (a + .1), 3.78, S + 1.75, 'lueur', '#ff9a3c', 6); }
        G.add(g.build()); const e = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.35), new THREE.MeshStandardMaterial({ map: (() => { const t = new THREE.CanvasTexture(ecu(flag)); t.colorSpace = THREE.SRGBColorSpace; return t; })(), transparent: true, alphaTest: .5, roughness: .8 })); X.shield = e; e.material.userData.own = true; e.position.set(0, Math.min(gh - 1.35, sp + a + .95), S + 1.63); e.receiveShadow = true; G.add(e);
      }
      const door = s => { const q = new THREE.Shape(), e = .02; q.moveTo(s * e, 0); q.lineTo(s * e, sp + a - .05); q.absarc(0, sp, a - .05, Math.PI / 2, s > 0 ? 0 : Math.PI, s > 0); q.lineTo(s * (a - .05), 0); return q; };
      for (const s of [-1, 1]) { const d = new THREE.ExtrudeGeometry(door(s), { depth: .2, bevelEnabled: false, curveSegments: low ? 4 : 10 }), u = d.attributes.uv, p = d.attributes.position; k.add(d, M(0, 0, S + .5), 'bois', BOIS, null, true); if (low) continue; for (const y of [.6, 1.9, 3.1]) { const l = y > sp ? Math.sqrt((a - .1) ** 2 - (y - sp) ** 2) : a - .1; k.box(l - .1, .17, .07, s * l / 2, y, S + .73, 'metal', FER); for (let i = 0; i < 5; i++) k.box(.09, .09, .06, s * (.25 + i * (l - .4) / 4), y, S + .78, 'metal', '#77777a'); } k.cyl(.13, .13, .05, s * .35, 1.35, S + .76, 'metal', FER, 10, 1.571); }
    }
}

const lowCache = {};
/** Le sol d'un château : { S, bord, relief, marche } — `sim` si le château est dessiné par un joueur. */
export const terre = (l, sim) => sim?.G ? terrePlan(sim) : { S: castleS(l), bord: (x, z) => bord(x, z, castleS(l)), relief: (x, z) => relief(x, z, l), marche: (x, z) => marche(x, z, l) };
/** P = plan dessiné par le joueur (sinon : château carré). deco = false pour ne pas poser les décors. */
export function buildCastle(level, flag, { low = false, clan = null, plan: P = null, sim = null, deco = true } = {}) {
  let plan = P ? sim || new Sim({ seed: 1, castle: level, plan: P, def: none, trainD: {}, trainA: {}, groups: [] }) : PLAN(level), S = plan.S, H = wallH(level), W = walkY(level), st = STYLE[level], G = new THREE.Group(), r = rnd(level * 31), cloths = [], K = plan.keep, vauban = level === 5;
  let parts = [], ouvrage = null; const all = low ? (!P && lowCache[level] ? null : new Kit()) : null, ready = low && !all, w = K.r * (level < 6 ? 1.74 : 1.5), fort = level >= 6, kh = fort ? 17 + (level - 6) * 3 : 8.4 + level * 1.7, bh = fort ? 8 + (level - 6) * 3.5 : 0, bw = w * .56;   // bh, bw : la grande tour posée sur le donjon des forteresses
  const th = H + (vauban ? 1.2 : 2.3) + level * .25, tr = level >= 2 ? 3.4 + level * .5 : 0;
  const X = { level, st, H, W, th, tr, S, low, vauban, r, flag, G, shield: null };
  if (!ready) {
    if (P) { ouvrage = murs3d(plan, P, X, all); parts = ouvrage.parts; G.add(ouvrage.G); }
    else for (const b of plan.b) {
      const k = low ? all : new Kit(); piece(k, b, X);
      if (!low) { const m = k.build(); G.add(m); const ru = b.kind === 'porte' ? debris(b, r) : ruine(b, S, r, st, H); ru.visible = false; G.add(ru); parts[b.id] = { m, ru, h: b.kind === 'tour' ? th + 1.5 + tr : H + 2.4 }; }
    }
    // ---- Pont sur le fossé ----
    const k = low ? all : new Kit(); if (!P) { k.box(PONT * 2, .22, 11 + (vauban ? 1.6 : 0), 0, -.06, S + 6.9 + (vauban ? .8 : 0), 'bois', BOIS); if (!low) { for (let i = 0; i < 26; i++) k.box(PONT * 2 + .1, .05, .36, 0, .07, S + 1.75 + i * .455, 'bois', ['#d9c9b2', '#c4b39c', '#e6d8c4'][i % 3], (r() - .5) * .02); for (const s of [-1, 1]) { k.box(.2, .3, 11, s * PONT, .12, S + 6.9, 'bois', VIEUX); for (const z of [5.4, 8.6]) { k.box(.9, 3, .9, s * 2.2, -1.6, S + z, 'pierre', BRUT); } } k.box(5.4, .4, .5, 0, -.35, S + 5.4, 'bois', VIEUX); k.box(5.4, .4, .5, 0, -.35, S + 8.6, 'bois', VIEUX); } }
    // ---- Donjon ----
    const zf = K.z + w / 2, big = level >= 3; k.box(w, kh, w, 0, kh / 2, K.z, st.mur, st.c); const tl = .5; for (const [ax, az] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const u = [az, -ax], P = (s, y, o) => [ax * (w / 2 + o) + u[0] * s, y, K.z + az * (w / 2 + o) + u[1] * s]; k.quad(P(-w / 2 - tl, -.1, tl), P(w / 2 + tl, -.1, tl), P(w / 2, 2.2, 0), P(-w / 2, 2.2, 0), st.mur, BRUT); }
    if (!low) for (const x of [-1, 1]) for (const z of [-1, 1]) for (let y = 2.3; y < kh - 1.3; y += .62) { const o = Math.round(y / .62) % 2; k.box(o ? .75 : .45, .58, o ? .45 : .75, x * (w / 2 - (o ? .3 : .15)), y, K.z + z * (w / 2 - (o ? .15 : .3)), 'pierre', CLAIR); }
    for (const [f, x, z] of [[0, 0, 1], [0, 0, -1], [1, 1, 0], [1, -1, 0]]) { const F = (len, h, t, u, y, o, m, c) => k.box(f ? t : len, h, f ? len : t, x * (w / 2 - .75 + o) + (f ? 0 : u), y, K.z + z * (w / 2 - .75 + o) + (f ? u : 0), m, c); F(w + 1, 1.1, .5, 0, kh + .15, .98, st.mur, st.c); machicoulis(k, F, w + .8, kh - .4, low); creneaux(k, F, w + 1, kh + .7, st, low); }
    if (fort) beffroi(k, K.z, w, kh, bw, bh, st, level, low);
    else if (level >= 2) { const rh = 2.6 + level * .75; k.box(w - 1.1, 1.9, w - 1.1, 0, kh + .8, K.z, st.mur, st.c); toit4(k, 0, K.z, w - 1.1, w - 1.1, kh + 1.75, rh, .45, st); if (!low) for (const f of [0, 1, 3]) lucarne(k, 0, K.z, w * .3, kh + 2.1, f * 1.5708, st); }
    else if (!low) k.box(w - .6, .2, w - .6, 0, kh + .1, K.z, 'bois', BOIS);
    if (!low && !fort) { // contreforts plats, tourelle d'escalier, bretèche au-dessus de la porte
      for (const [ax, az] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const F = (len, h, t, u, y, o, m, c) => k.box(ax ? t : len, h, ax ? len : t, ax * (w / 2 - .75 + o) + (ax ? 0 : u), y, K.z + az * (w / 2 - .75 + o) + (ax ? u : 0), m, c); relief2(F, w, 2.6, kh - 1.6, st, r); if (!big) for (const s of [-1, 1]) { F(.85, kh - 1.5, .3, s * (w / 2 - .42), (kh - 1.5) / 2, .86, st.mur, st.c); F(.95, .14, .4, s * (w / 2 - .42), kh - 1.45, .86, 'pierre', CLAIR); } }
      if (!big) { const x = -w / 2 - .1, z = K.z - w / 2 - .1; k.lathe([[1.5, -.3], [1.15, 1.6], [1.12, kh + 1.5], [1.28, kh + 1.62], [1.28, kh + 1.8]], x, 0, z, st.mur, st.c, 20); toitRond(k, x, z, 1.16, kh + 2.1, 2.7, st, low, 20); for (let y = 2.4; y < kh; y += 2.1) k.box(.12, .8, .1, x - .8, y, z - .82, 'uni', NOIR, .785); }
      const y = kh - 2.9; k.box(1.7, 1.7, .8, 0, y, K.z + w / 2 + .36, st.mur, st.c); for (const s of [-.62, 0, .62]) { k.box(.24, .3, .74, s, y - 1, K.z + w / 2 + .3, 'pierre', CLAIR); k.box(.22, .3, .44, s, y - 1.28, K.z + w / 2 + .18, 'pierre', BRUT); } k.box(.1, .7, .06, 0, y + .1, K.z + w / 2 + .78, 'uni', NOIR); k.quad([-.98, y + .85, K.z + w / 2 + .92], [.98, y + .85, K.z + w / 2 + .92], [.98, y + 1.45, K.z + w / 2], [-.98, y + 1.45, K.z + w / 2], st.toit, st.ct);
      k.box(.9, 2.6, .7, w * .28, kh + 2.2, K.z - w * .22, 'moellon', '#fff'); k.box(1.08, .16, .88, w * .28, kh + 3.5, K.z - w * .22, 'pierre', BRUT);
    }
    if (big) for (const x of [-1, 1]) for (const z of [-1, 1]) { const X = x * w / 2, Z = K.z + z * w / 2, t0 = kh - 3.4, t1 = kh + 2.2; k.lathe([[.15, t0 - 1.1], [.95, t0], [1.05, t0 + .12], [.95, t0 + .24], [.95, t1], [1.12, t1 + .1], [1.05, t1 + .25]], X, 0, Z, 'pierre', st.c, low ? 7 : 16); toitRond(k, X, Z, 1.0, t1 + .3, 2.5 + level * .15, st, low, 16); if (!low) for (const q of [0, 1.571, 3.142, 4.712]) k.box(.14, .7, .1, X + Math.sin(q) * .95, t1 - 1, Z + Math.cos(q) * .95, 'uni', NOIR, q); }
    if (!low) {
      for (let f = 0, n = Math.floor((kh - 4.5) / 2.7); f < n; f++) for (const s of w > 6 ? [-1, 0, 1] : [-1, 1]) { const y = 4.9 + f * 2.7; if (!(f === 0 && s === 0)) baie(k, s * w * .27, y, zf, 0, .72, 1.35, { lueur: (f + s) % 2 }); for (const q of [1, 3]) baie(k, (q === 1 ? 1 : -1) * w / 2, y, K.z + s * w * .27, q, .62, 1.2, { lueur: (f * 3 + s + q) % 4 === 0 }); }
      k.box(1.3, 2.3, .14, 0, 1.75, zf + .3, 'bois', '#b39d86'); const A = new THREE.TorusGeometry(.78, .16, 6, 12, Math.PI); k.add(A, M(0, 2.8, zf + .32), 'pierre', CLAIR); for (const s of [-1, 1]) k.box(.3, 2.3, .34, s * .8, 1.7, zf + .3, 'pierre', CLAIR); for (let i = 0; i < 3; i++) k.box(2.4 + i * .5, .2, .5, 0, .5 - i * .2, zf + .62 + i * .36, 'pierre', BRUT);
      if (!P) cour(k, S, level, st, r, K); else if (deco) { const L = decors(k, P, st); if (L.length) G.add(trees(L)); } G.add(k.build());
    }
    if (low && P) { decors(k, P, st, true); const q = plan.G.S; k.box(q * 1.7, .2, q * 1.7, 0, 0, 0, 'terre', '#fff'); }
    else if (low) { const X = S - 5.1; for (let i = 0; i < Math.min(8, level + 1); i++) { const s = i % 2 ? 1 : -1, z = -S * .46 + (i >> 1) * 7.6 + 1.5; k.put(maison(5.4, 3.4, { etages: level > 2 ? 2 : 1, st, seed: i, low: true }), M(s * X, 0, z, 0, -s * 1.5708)); } k.box(S * 2, .3, S * 2, 0, 0, 0, 'terre', '#fff'); k.box(5, .32, S * 1.25, 0, 0, S * .4, 'pave', '#fff'); }
    if (low && !P) lowCache[level] = Object.keys(all.by).map(n => [n, all.geo(n)]); if (low && P) for (const n in all.by) { const m = new THREE.Mesh(all.geo(n), mat2(n)); m.castShadow = m.receiveShadow = true; G.add(m); }
  }
  if (low && !P) { for (const [n, g] of lowCache[level]) { const m = new THREE.Mesh(g, mat2(n)); m.castShadow = m.receiveShadow = true; G.add(m); } }
  // ---- Drapeaux ----
  const bans = [], pk = new Kit(), pole = (x, y, z, h, fw, fh, k2 = false) => { pk.cyl(.045, .08, h, x, y + h / 2, z, 'bois', VIEUX, 8); pk.add(new THREE.SphereGeometry(.13, 8, 6), M(x, y + h + .06, z), 'metal', '#c79a3e'); const f = flagCloth(k2 && clan || flag, fw, fh); f.userData.k2 = k2; f.position.set(x + .05, y + h - fh / 2 - .12, z); f.rotation.y = -.25; f.userData.dim = [fw, fh]; G.add(f); cloths.push(f); };
  const sommet = fort ? kh + bh + 5.6 + (level - 6) : level >= 2 ? kh + 4 + level * .75 : kh; if (fort) { pole(0, sommet, K.z, low ? 9 : 7, low ? 10 : 6.4, low ? 7.5 : 4.8); etendards(G, flag, K.z, w, kh, bw, bh, S, H, low, bans); } else pole(0, sommet, K.z, low ? 6.5 : 4.2, low ? 6.4 : 3.2, low ? 4.8 : 2.4); if (!low) { pole(plan.flag.x, 0, plan.flag.z, 5.8, 2.5, 1.9); pk.cyl(.5, .7, .35, plan.flag.x, .17, plan.flag.z, 'pierre', CLAIR, 12); pk.cyl(.3, .42, .3, plan.flag.x, .45, plan.flag.z, 'pierre', CLAIR, 12);
    if (level >= 2 && !P) for (const s of [-1, 1]) pole(s * 3.8, H + 6.25 + level * .5, S + 1.05, 1.7, 1.3, 1, true); } G.add(pk.build());
  const murH = (x, z) => { if (!P) return W; let d = 1e9, y = W; for (const b of plan.b) if (b.kind === 'mur') { const q = (b.x - x) ** 2 + (b.z - z) ** 2; if (q < d) { d = q; y = b.m === 'p' ? W : BOIS_W; } } return y; };
  const C = { G, parts, S, plan, haut: murH, top: fort ? sommet + 8 : kh + 9, tick() {},
    /** Change le drapeau sans reconstruire le château. */
    setFlag(fl, cl = clan) { clan = cl; cloths.forEach((f, i) => { const n = flagCloth(f.userData.k2 && cl || fl, ...f.userData.dim); n.userData.k2 = f.userData.k2; n.position.copy(f.position); n.rotation.copy(f.rotation); n.userData.dim = f.userData.dim; f.userData.free(); G.remove(f); G.add(n); cloths[i] = n; }); for (const e of [X.shield, ...(X.shields || [])]) if (e) { e.material.map.image = ecu(fl); e.material.map.needsUpdate = true; } }, free() { for (const f of cloths) f.userData.free(); for (const t of bans) t.dispose(); }, ruin(id, on = true) { if (ouvrage) return ouvrage.ruin(id, on); const p = parts[id]; if (p) { p.m.visible = !on; p.ru.visible = on; } } };
  /** Change les murs sans refaire le donjon (écran « Construire »). */
  C.remur = (P2, sim2) => { dispose(ouvrage.G); X.shields = []; plan = C.plan = sim2; ouvrage = murs3d(sim2, P2, X, null); C.parts = ouvrage.parts; C.S = sim2.S; G.add(ouvrage.G); };
  return C;
}
/** Le beffroi : une deuxième tour géante posée sur le donjon des forteresses. */
function beffroi(k, z, w, y0, b, h, st, level, low) {
  k.box(w - .9, 1.4, w - .9, 0, y0 + .6, z, st.mur, st.c); k.lathe([[w * .66, 0], [b * .74, 2.6]], 0, y0 + 1.2, z, st.toit, st.ct, 4, true, .785); k.box(b, h, b, 0, y0 + 1.2 + h / 2, z, st.mur, st.c); const y = y0 + 1.2 + h;
  for (const [f, x, q] of [[0, 0, 1], [0, 0, -1], [1, 1, 0], [1, -1, 0]]) { const F = (len, t, d, u, v, o, m, c) => k.box(f ? d : len, t, f ? len : d, x * (b / 2 - .75 + o) + (f ? 0 : u), v, z + q * (b / 2 - .75 + o) + (f ? u : 0), m, c); F(b + 1, 1, .5, 0, y + .1, .98, st.mur, st.c); machicoulis(k, F, b + .8, y - .4, low); creneaux(k, F, b + 1, y + .6, st, low); if (!low) for (const u of [-1, 1]) baie(k, f ? x * b / 2 : u * b * .22, y0 + 3.9 + h * .34, f ? z + u * b * .22 : z + q * b / 2, f ? (x > 0 ? 1 : 3) : q > 0 ? 0 : 2, .7, 1.7, { lueur: (u > 0) ^ f }); }
  toit4(k, 0, z, b - .8, b - .8, y + 1.2, 5 + (level - 6), .4, st); if (!low) for (const f of [0, 1, 3]) lucarne(k, 0, z, b * .28, y + 1.7, f * 1.5708, st);
  for (const x of [-1, 1]) for (const q of [-1, 1]) { const X = x * b / 2, Z = z + q * b / 2; k.lathe([[.1, y - 3.6], [.72, y - 2.6], [.72, y + 1.6], [.86, y + 1.75]], X, 0, Z, 'pierre', st.c, low ? 6 : 14); toitRond(k, X, Z, .76, y + 1.9, 2.6, st, low, 14); }
}
/** Les longues bannières du clan sur le beffroi, le donjon et la porte. */
function etendards(G, flag, z, w, kh, bw, bh, S, H, low, out) {
  const t = new THREE.CanvasTexture(bannerCanvas(flag, 128, 352)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, side: THREE.DoubleSide, roughness: .9 }); m.userData.own = true; out.push(t);
  const pend = (x, y, zz, a, W, h) => { const g = new THREE.PlaneGeometry(W, h, 1, low ? 1 : 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = .5 - p.getY(i) / h; p.setZ(i, Math.sin(v * 5) * .1 * v); } g.computeVertexNormals(); const q = new THREE.Mesh(g, m); q.position.set(x, y - h / 2, zz); q.rotation.y = a; q.castShadow = q.receiveShadow = true; G.add(q); };
  for (const a of [0, 1, 2, 3]) { const s = Math.sin(a * 1.5708), c = Math.cos(a * 1.5708); if (low && a === 2) continue; pend(s * (bw / 2 + .16), kh + 1 + bh * .92, z + c * (bw / 2 + .16), a * 1.5708, bw * .3, Math.min(bh * .72, bw * .95)); if (a !== 2) for (const u of [-1, 1]) pend(s * (w / 2 + .2) + c * u * w * .4, kh - 1.6, z + c * (w / 2 + .2) - s * u * w * .4, a * 1.5708, w * .13, w * .42 + kh * .18); }
}
/** Blason de pierre au-dessus de la porte. */
function ecu(flag) { const c = document.createElement('canvas'); c.width = 236; c.height = 256; const g = c.getContext('2d'), path = m => { g.beginPath(); g.moveTo(m, m); g.lineTo(236 - m, m); g.lineTo(236 - m, 130); g.quadraticCurveTo(236 - m, 216 - m * .5, 118, 252 - m); g.quadraticCurveTo(m, 216 - m * .5, m, 130); g.closePath(); }; path(2); g.fillStyle = '#d8ccb4'; g.fill(); path(9); g.fillStyle = '#8f8570'; g.fill(); g.save(); path(18); g.clip(); g.drawImage(flagCanvas(flag, 320, 240), -42, 8); g.restore(); return c; }
/** La vie dans la cour : maisons, puits, charrette, tonneaux, paille, bois, boulets. */
function cour(k, S, level, st, r, K) {
  const X = S - 5.1, n = [0, 2, 2, 4, 4, 6, 6, 6, 8][level]; for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, z = -S * .46 + Math.floor(i / 2) * 7.6 + 1.5; if (z > S - 7) break; const L = 5.2 + (i % 3) * .5, m = maison(L, 3.4, { etages: level >= 3 && i % 3 !== 1 ? 2 : 1, st, seed: i + level * 3, mur: i === 3 ? 'moellon' : 'crepi' }); k.put(m, M(s * X, 0, z, 0, -s * 1.5708)); }
  if (level >= 3) for (const s of [-1, 1]) for (let i = 0; i < (level >= 5 ? 2 : 1); i++) k.put(maison(6 + i, 3.6, { etages: 2 - i, st, seed: i + s + 9 + level, mur: s < 0 ? 'crepi' : 'moellon' }), M(s * (S * .32 + i * 7.6), 0, -S + 5));
  const bx = X - 4.2, bz = S * .3; // puits
  k.lathe([[1.12, 0], [1.05, .85], [1.15, .86], [1.15, 1], [.8, 1], [.8, .3], [0, .3]], bx, 0, bz, 'pierre', CLAIR, 20); k.lathe([[.8, .55], [0, .55]], bx, 0, bz, 'metal', '#26343a', 14); for (const s of [-1, 1]) k.box(.14, 2.4, .14, bx + s * 1.02, 1.2, bz, 'bois', VIEUX); k.cyl(.12, .12, 2, bx, 2, bz, 'bois', BOIS, 8, 0, 1.571); k.cyl(.02, .02, .8, bx, 1.6, bz, 'uni', '#8a7a5a', 5); k.cyl(.17, .14, .3, bx, 1.15, bz, 'bois', BOIS, 10); for (const s of [-1, 1]) k.quad([bx - s * 1.35, 2.3, bz + s * .85], [bx + s * 1.35, 2.3, bz + s * .85], [bx + s * 1.35, 3, bz], [bx - s * 1.35, 3, bz], st.toit, st.ct);
  const ton = (x, y, z, rz = 0) => { const m = new Kit(); m.lathe([[.25, -.42], [.33, -.15], [.33, .15], [.25, .42], [0, .42]], 0, 0, 0, 'bois', '#c9b195', 12); for (const q of [-.27, .27]) m.lathe([[.305, q - .04], [.315, q], [.305, q + .04]], 0, 0, 0, 'metal', FER, 12); k.put(m, M(x, y, z, 0, r() * 6, rz)); };
  for (let i = 0; i < 7; i++) ton(-X + 3.7 + (i % 4) * .72, .42 + (i > 3 ? .84 : 0), S * .32 + (i > 3 ? .1 : (i % 2) * .15)); ton(-X + 7, .33, S * .32 + .9, 1.57);
  for (let i = 0; i < 6; i++) { const s = .55 + r() * .3; k.box(s, s, s, X - 2.4 - (i % 3) * .95, s / 2 + (i > 2 ? .75 : 0), S - 5.6 + r() * .2, 'bois', ['#d9c9b2', '#bfae98'][i % 2], r() * .4); }
  for (let i = 0; i < 6; i++) { k.box(1.05, .5, .6, -X + 2.6 + (i % 2) * 1.12, .25 + Math.floor(i / 2) * .5, S - 5.4 + (i > 3 ? .1 : 0), 'crepi', '#e8b95e', (r() - .5) * .12); }
  for (let i = 0; i < 3; i++) for (let j = 0; j <= 3 - i; j++) for (let q = 0; q <= 3 - i; q++) k.add(new THREE.SphereGeometry(.15, 8, 6), M(4.2 + (j + i / 2) * .3, .15 + i * .23, S - 6.4 + (q + i / 2) * .3), 'metal', '#33343a'); // pyramide de boulets
  for (let i = 0; i < 20; i++) k.cyl(.1, .1, 1.1, -X + 2.2 + (i % 7) * .2, .1 + Math.floor(i / 7) * .19, -S * .75 + 1, 'bois', '#a89078', 6, 1.571);
  { const m = new Kit(); m.box(1.3, .1, 2.6, 0, .85, 0, 'bois', BOIS); for (const s of [-1, 1]) { m.box(.07, .5, 2.6, s * .65, 1.1, 0, 'bois', BOIS); m.box(.09, .09, 2.4, s * .45, .72, 2.2, 'bois', VIEUX, 0, .3); const w = new Kit(); w.lathe([[.6, -.05], [.6, .05], [.5, .05], [.5, -.05], [.6, -.05]], 0, 0, 0, 'bois', VIEUX, 16); for (let i = 0; i < 4; i++) w.box(1.05, .05, .07, 0, 0, 0, 'bois', VIEUX, i * .785); w.cyl(.12, .12, .16, 0, 0, 0, 'bois', VIEUX, 8); m.put(w, M(s * .8, .6, -.2, 0, 0, 1.571)); } for (let i = 0; i < 5; i++) m.lathe([[.05, 0], [.26, .1], [.28, .4], [.1, .56], [.14, .66]], (r() - .5) * .8, .9, -.9 + i * .42, 'crepi', '#d8bd92', 8); k.put(m, M(bx - 3.4, 0, bz + 3.2, 0, 2.2)); }
  for (const s of [-1, 1]) { const x = s * (K.r * 1.5 / 2 + 1.2), z = K.z + K.r * .75 + 1; k.box(1.9, .09, .09, x, 1.15, z, 'bois', VIEUX); for (const q of [-.85, .85]) k.box(.09, 1.2, .3, x + q, .6, z, 'bois', VIEUX); for (let i = 0; i < 7; i++) k.cyl(.018, .025, 1.55, x - .7 + i * .23, .78, z + .16, i % 2 ? 'metal' : 'bois', i % 2 ? '#7c7c80' : BOIS, 5, -.16); }
}
