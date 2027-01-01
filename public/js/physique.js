// La physique de la bataille : les corps tombent pour de vrai (articulations, poids, frottement), les armes et les chapeaux
// échappent des mains, les pierres et les boulets rebondissent et roulent. Ce n'est que du spectacle : les dégâts sont décidés dans shared/sim.js.
import { THREE, MOBILE, Kit, mat } from './gfx.js';

const M4 = THREE.Matrix4, V3 = THREE.Vector3, G = 9.81, PAS = 1 / 100, FPS = 20;
// Articulations suivies : [os, rayon, légèreté]
const PT = [[0, .12, .7], [13, .10, .8], [16, .10, .8], [6, .09, .9], [10, .09, .9], [3, .07, .9], [4, .11, 1.1], [7, .05, 1.6], [8, .045, 2], [11, .05, 1.6], [12, .045, 2], [14, .065, 1.3], [15, .07, 1.6], [17, .065, 1.3], [18, .07, 1.6]], NP = PT.length;
const [PEL, HG, HD, SG, SD, COU, TET, EG, MG, ED, MD, KG, FG, KD, FD] = PT.map((_, i) => i);
const a3 = (D, o, x, y, z) => { D[o] = x; D[o + 1] = y; D[o + 2] = z; };

/** Mesures prises une fois sur le mannequin : place des articulations au repos et longueur des membres. */
function mannequin(J) {
  const P = J.h.joints.map(([x, y, z]) => [x, z, -y]), R = PT.map(([b]) => b === 4 ? [P[4][0], P[4][1] + .13, P[4][2] + .03] : P[b]), d = (a, b) => Math.hypot(R[a][0] - R[b][0], R[a][1] - R[b][1], R[a][2] - R[b][2]), L = [];
  const eq = (a, b, k = 1) => L.push(a, b, d(a, b), 0, k), mini = (a, b, m) => L.push(a, b, m, 1, 1), maxi = (a, b, m) => L.push(a, b, m, 2, 1);
  eq(HG, HD); eq(SG, SD); eq(PEL, HG); eq(PEL, HD); for (const h of [HG, HD]) for (const s of [SG, SD]) eq(h, s, .55); eq(COU, SG); eq(COU, SD); eq(COU, HG, .4); eq(COU, HD, .4); eq(PEL, COU, .5); eq(TET, COU); eq(TET, SG, .12); eq(TET, SD, .12); mini(TET, SG, .21); mini(TET, SD, .21);
  for (const [s, e, m, h, k, f] of [[SG, EG, MG, HG, KG, FG], [SD, ED, MD, HD, KD, FD]]) { eq(s, e); eq(e, m); eq(h, k); eq(k, f); mini(s, m, .2); mini(h, f, .42); mini(m, COU, .17); mini(e, PEL, .24); mini(m, PEL, .22); mini(k, COU, .42); mini(f, COU, .55); }
  mini(KG, KD, .15); mini(FG, FD, .13); mini(EG, ED, .3); maxi(KG, KD, .95); maxi(FG, FD, 1.25); mini(TET, KG, .3); mini(TET, KD, .3);
  return { P, R, L: new Float32Array(L), hm: mid(R[HG], R[HD]), sm: mid(R[SG], R[SD]) };
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** Repère d'après deux directions : x (gauche) et y (haut). Écrit les 9 nombres (colonnes) dans o. */
function repere(o, xx, xy, xz, yx, yy, yz) {
  let l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l; const d = xx * yx + xy * yy + xz * yz; xx -= yx * d; xy -= yy * d; xz -= yz * d; l = Math.hypot(xx, xy, xz); if (l < 1e-5) { xx = yy; xy = -yx; xz = 0; l = Math.hypot(xx, xy) || 1; } xx /= l; xy /= l; xz /= l;
  o[0] = xx; o[1] = xy; o[2] = xz; o[3] = yx; o[4] = yy; o[5] = yz; o[6] = xy * yz - xz * yy; o[7] = xz * yx - xx * yz; o[8] = xx * yy - xy * yx; return o;
}
/** out = A · Bᵀ (matrices 3×3 en colonnes) */
function fois_t(o, A, B) { for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = A[r] * B[c] + A[3 + r] * B[3 + c] + A[6 + r] * B[6 + c]; return o; }
/** out = plus petite rotation qui amène la direction u (après R) sur v, composée avec R. */
function tourne(o, R, ux, uy, uz, vx, vy, vz) {
  let ax = R[0] * ux + R[3] * uy + R[6] * uz, ay = R[1] * ux + R[4] * uy + R[7] * uz, az = R[2] * ux + R[5] * uy + R[8] * uz, l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; l = Math.hypot(vx, vy, vz) || 1; vx /= l; vy /= l; vz /= l;
  const c = ax * vx + ay * vy + az * vz, x = ay * vz - az * vy, y = az * vx - ax * vz, z = ax * vy - ay * vx, k = 1 / Math.max(.02, 1 + c);
  const q0 = c + k * x * x, q1 = k * x * y + z, q2 = k * x * z - y, q3 = k * x * y - z, q4 = c + k * y * y, q5 = k * y * z + x, q6 = k * x * z + y, q7 = k * y * z - x, q8 = c + k * z * z;
  for (let i = 0; i < 3; i++) { const a = R[i * 3], b = R[i * 3 + 1], d = R[i * 3 + 2]; o[i * 3] = q0 * a + q3 * b + q6 * d; o[i * 3 + 1] = q1 * a + q4 * b + q7 * d; o[i * 3 + 2] = q2 * a + q5 * b + q8 * d; } return o;
}
const m9 = () => new Float64Array(9), _T = m9(), _B = m9(), _Rp = m9(), _Rt = m9(), _Rd = m9(), _Rh = m9(), _R1 = m9(), _R2 = m9(), _R3 = m9(), _m = new M4(), _n = new M4(), _v = new V3(), _w = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), UP = new V3(0, 1, 0);

/** Le décor solide : sol, murs avec leur chemin de ronde et leur parapet, tours. */
export class Decor {
  /** murs : [{ x, z, nx, nz, ux, uz, hw, h, pa, f, on() }] ; ronds : [{ x, z, r, h, on() }] */
  constructor(sol, murs, ronds) { this.sol = sol; this.murs = murs; this.ronds = ronds; }
  /** Les murs et tours proches, pour ne pas tous les tester à chaque fois. */
  pres(x, z, r = 5) { return { m: this.murs.filter(b => b.on() && Math.abs((x - b.x) * b.ux + (z - b.z) * b.uz) < b.hw + r && Math.abs((x - b.x) * b.nx + (z - b.z) * b.nz) < r + 2), r: this.ronds.filter(t => t.on() && (x - t.x) ** 2 + (z - t.z) ** 2 < (t.r + r) ** 2) }; }
  /** Repousse le point i du tableau P (position) hors des solides ; Q = position d'avant. Renvoie 1 s'il touche, 2 s'il repose dessus. */
  touche(P, Q, i, r, L, frot, rebond) {
    let x = P[i], y = P[i + 1], z = P[i + 2], t = 0, s = this.sol(x, z);
    for (const b of L.m) { // b.f = [chemin de ronde, face côté cour, parapet côté cour, face dehors en haut, face dehors en bas], b.h = hauteur du chemin, b.pa = haut du parapet
      const l = (x - b.x) * b.ux + (z - b.z) * b.uz; if (l > b.hw + .05 || l < -b.hw - .05) continue; const [f0, f1, f2, f3, f4] = b.f, n = (x - b.x) * b.nx + (z - b.z) * b.nz, H = b.h, ext = y > H - 1.2 ? f3 : f4; if (n > ext + r || n < f0) continue; let c;
      if (n < f1 - r || y > H - .45 && n < f2 - r) { if (y > H - .5) s = Math.max(s, H); continue; }          // sur le chemin de ronde, ou dessous
      if (y > b.pa - .25) { s = Math.max(s, b.pa); continue; }                                               // à cheval sur le parapet
      const n0 = (Q[i] - b.x) * b.nx + (Q[i + 2] - b.z) * b.nz; c = n0 > (f2 + ext) / 2 ? ext + r : y > H - .45 ? f2 - r : f1 - r;
      const e = c - n; x += b.nx * e; z += b.nz * e; const vn = (x - Q[i]) * b.nx + (z - Q[i + 2]) * b.nz; Q[i] += b.nx * vn * (1 + rebond * .6); Q[i + 2] += b.nz * vn * (1 + rebond * .6); Q[i + 1] += (y - Q[i + 1]) * .06; t = 1;
    }
    for (const b of L.r) { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d >= b.r + r || d < .01) continue; if (y > b.h - .4) { s = Math.max(s, b.h); continue; } const k = (b.r + r) / d; x = b.x + dx * k; z = b.z + dz * k; Q[i] += (x - Q[i]) * .5; Q[i + 2] += (z - Q[i + 2]) * .5; t = 1; }
    P[i] = x; P[i + 2] = z;
    if (y < s + r) { const vy = y - Q[i + 1]; y = s + r; Q[i + 1] = y + Math.min(0, vy) * rebond; Q[i] += (x - Q[i]) * frot; Q[i + 2] += (z - Q[i + 2]) * frot; t = 2; } P[i + 1] = y; return t;
  }
}

/** Un objet rigide posé sur trois points (arme, bouclier, chapeau) : il tombe, bascule et se couche à plat. */
class Objet {
  constructor(B, m, vx, vy, vz, tour = 0) { // B = boîte de la pièce { c, a, b, la, lb, r } ; m = matrice du moment
    this.B = B; this.P = new Float64Array(9); this.Q = new Float64Array(9); const e = m.elements, pt = (k, s, t) => { const x = B.c[0] + B.a[0] * s + B.b[0] * t, y = B.c[1] + B.a[1] * s + B.b[1] * t, z = B.c[2] + B.a[2] * s + B.b[2] * t; a3(this.P, k * 3, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); }; pt(0, -B.la, 0); pt(1, B.la, 0); pt(2, 0, B.lb);
    const s = this.s = Math.hypot(e[0], e[1], e[2]); this.d = [B.la * 2 * s, Math.hypot(B.la, B.lb) * s]; const t = [-tour, tour, tour * .6]; for (let k = 0; k < 3; k++) { const q = k * 3; this.Q[q] = this.P[q] - (vx + t[k] * .5) * PAS; this.Q[q + 1] = this.P[q + 1] - (vy + t[k]) * PAS; this.Q[q + 2] = this.P[q + 2] - (vz + t[(k + 1) % 3] * .4) * PAS; }
    // repère de la pièce au repos
    this.K = repere(m9(), ...B.a, ...B.b); this.cal = null;
  }
  pas(D, L, main) { // main = [tableau, indice, position sur l'axe a] : l'arme est encore tenue
    const P = this.P, Q = this.Q; for (let i = 0; i < 9; i += 3) { for (let c = 0; c < 3; c++) { const v = P[i + c]; P[i + c] += (v - Q[i + c]) * .999; Q[i + c] = v; } P[i + 1] -= G * PAS * PAS; }
    for (let n = 0; n < 4; n++) { this.lie(0, 3, this.d[0]); this.lie(0, 6, this.d[1]); this.lie(3, 6, this.d[1]); if (main) { const [X, j, t] = main, k = (t + 1) / 2; for (let c = 0; c < 3; c++) { const e = X[j + c] - (P[c] * (1 - k) + P[3 + c] * k); P[c] += e * .8; P[3 + c] += e * .8; P[6 + c] += e * .8; X[j + c] -= e * .15; } } }
    for (let i = 0; i < 9; i += 3) D.touche(P, Q, i, this.B.r, L, .3, .22);
  }
  lie(i, j, d) { const P = this.P, x = P[j] - P[i], y = P[j + 1] - P[i + 1], z = P[j + 2] - P[i + 2], l = Math.hypot(x, y, z) || 1, k = (l - d) / l * .5; P[i] += x * k; P[i + 1] += y * k; P[i + 2] += z * k; P[j] -= x * k; P[j + 1] -= y * k; P[j + 2] -= z * k; }
  /** Matrice de la pièce dans le monde. */
  matrice(o) { const P = this.P, mx = (P[0] + P[3]) / 2, my = (P[1] + P[4]) / 2, mz = (P[2] + P[5]) / 2, A = repere(_B, P[3] - P[0], P[4] - P[1], P[5] - P[2], P[6] - mx, P[7] - my, P[8] - mz), R = fois_t(_T, A, this.K), s = this.s, c = this.B.c; for (let i = 0; i < 9; i++) R[i] *= s; return o.set(R[0], R[3], R[6], mx - (R[0] * c[0] + R[3] * c[1] + R[6] * c[2]), R[1], R[4], R[7], my - (R[1] * c[0] + R[4] * c[1] + R[7] * c[2]), R[2], R[5], R[8], mz - (R[2] * c[0] + R[5] * c[1] + R[8] * c[2]), 0, 0, 0, 1); }
  bouge() { const P = this.P, Q = this.Q; let v = 0; for (let i = 0; i < 9; i++) v = Math.max(v, Math.abs(P[i] - Q[i])); return v / PAS; }
}

export class Physique {
  /** A = données des troupes (soldiers3d) ; T = Troops ; D = Decor */
  constructor(A, T, D) {
    this.A = A; this.T = T; this.D = D; this.M = A.man ??= mannequin(A.J); this.corps = new Map(); this.att = []; this.boites = A.boites ??= {}; this.max = MOBILE ? 16 : 44; this.libres = []; for (let i = A.h.libre + A.h.reserve - 1; i >= A.h.libre; i--) this.libres.push(i); this.reste = 0; this.t = 0; this.ordre = [];
  }
  /** La boîte d'une pièce : centre, deux plus grands axes et leurs demi-longueurs. */
  boite(n) {
    return this.boites[n] ??= (() => { const A = this.A, p = A.J.pieces[n]?.[0]; if (!p) return null; const sc = A.J.echelle / 32767, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let k = 0; k < p[1]; k++) { const a = (p[0] + k) * 3, v = [A.P[a] * sc, A.P[a + 2] * sc, -A.P[a + 1] * sc]; for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], v[c]); hi[c] = Math.max(hi[c], v[c]); } } const c = lo.map((v, i) => (v + hi[i]) / 2), L = lo.map((v, i) => (hi[i] - v) / 2), o = [0, 1, 2].sort((a, b) => L[b] - L[a]), ax = i => [0, 1, 2].map(j => j === i ? 1 : 0); return { c, a: ax(o[0]), b: ax(o[1]), i: o[0], la: Math.max(.05, L[o[0]] * .94), lb: Math.max(.05, L[o[1]] * .9), r: Math.max(.015, L[o[2]] * .55) }; })();
  }
  actifs() { let n = 0; for (const c of this.corps.values()) if (c.etat === 1 && !c.dort) n++; return n; }
  /** Un homme tombe. o = { dx, dz, f, haut, v: [x, y, z], attend, vivant, vole, arme: [pièces], coiffe } */
  tombe(id, o) {
    let c = this.corps.get(id); if (c) { if (o.vivant === false) c.vivant = false; if (c.etat === 1 && o.f) this.elan(c, o); return c; }
    const s = this.T.st.get(id); if (!s?.m || this.t - (s.vu ?? -9) > .25) return null;
    c = { id, o, etat: 0, attend: o.attend || 0, vivant: !!o.vivant, t: 0, dort: false, calme: 0, s }; this.corps.set(id, c); if (!c.attend && !this.lache(c)) return null; return c;
  }
  rang() { if (this.libres.length) return this.libres.pop(); // plus de place : le plus vieux corps couché, loin du regard, disparaît
    const E = this.T.eye; let b = null, bd = -1; for (const c of this.corps.values()) if (c.dort && !c.vivant) { const d = E ? Math.hypot(c.P[0] - E.x, c.P[2] - E.z) + c.t : c.t; if (d > bd) { bd = d; b = c; } } if (!b) return -1; b.etat = 3; const r = b.row; b.row = -1; return r; }
  /** Passe du geste à la physique : les articulations partent avec la vitesse qu'elles avaient. */
  lache(c) {
    if (this.actifs() >= this.max) { this.corps.delete(c.id); return false; } const row = this.rang(); if (row < 0) { this.corps.delete(c.id); return false; }
    const { s, o } = c, T = this.T, sk = this.A.h, { P: J, R } = this.M, e = s.m.elements; c.row = row; c.m = s.m.clone(); c.inv = s.m.clone().invert(); c.ech = Math.hypot(e[0], e[1], e[2]); c.P = new Float64Array(NP * 3); c.Q = new Float64Array(NP * 3); c.etat = 1; c.t = 0;
    const av = { f: s.f > 0 ? s.f - 1 : s.f, f1: s.f, w: s.w, g: s.g, wg: 0 }, mo = clip => { const k = sk.clips[clip]; return k && s.f > k.d; }, bouge = mo(s.clip) ? FPS * (c.attend ? 1 : .6) : 0, vx = o.v?.[0] || 0, vy = o.v?.[1] || 0, vz = o.v?.[2] || 0;
    for (let i = 0; i < NP; i++) { const b = PT[i][0], r = R[i], A = T.bone(sk, s, b, _m).elements, x = A[0] * r[0] + A[4] * r[1] + A[8] * r[2] + A[12], y = A[1] * r[0] + A[5] * r[1] + A[9] * r[2] + A[13], z = A[2] * r[0] + A[6] * r[1] + A[10] * r[2] + A[14]; let px = x, py = y, pz = z; if (bouge) { const B = T.bone(sk, av, b, _n).elements; px = B[0] * r[0] + B[4] * r[1] + B[8] * r[2] + B[12]; py = B[1] * r[0] + B[5] * r[1] + B[9] * r[2] + B[13]; pz = B[2] * r[0] + B[6] * r[1] + B[10] * r[2] + B[14]; }
      const lx = (x - px) * bouge, ly = (y - py) * bouge, lz = (z - pz) * bouge, k = i * 3; a3(c.P, k, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); a3(c.Q, k, c.P[k] - (e[0] * lx + e[4] * ly + e[8] * lz + vx) * PAS, c.P[k + 1] - (e[1] * lx + e[5] * ly + e[9] * lz + vy) * PAS, c.P[k + 2] - (e[2] * lx + e[6] * ly + e[10] * lz + vz) * PAS); }
    c.L = new Float32Array(this.M.L); for (let i = 2; i < c.L.length; i += 5) c.L[i] *= c.ech; c.pr = this.D.pres(c.P[0], c.P[2]); c.h0 = this.D.sol(c.P[0], c.P[2]);
    // tenue du corps au départ, dans le repère du torse : les muscles lâchent peu à peu
    this.torse(c, _Rt); c.tonus = new Float32Array(NP * 3); const X = c.P, k = COU * 3; for (let i = 0; i < NP; i++) { const x = X[i * 3] - X[k], y = X[i * 3 + 1] - X[k + 1], z = X[i * 3 + 2] - X[k + 2]; a3(c.tonus, i * 3, _Rt[0] * x + _Rt[1] * y + _Rt[2] * z, _Rt[3] * x + _Rt[4] * y + _Rt[5] * z, _Rt[6] * x + _Rt[7] * y + _Rt[8] * z); }
    c.ob = [null, null, null]; (o.arme || []).forEach((n, i) => { const B = n && this.boite('a_' + n), A = T.bone(sk, s, 19 + i, _m), a = A.elements; if (!B || Math.hypot(a[0], a[1], a[2]) < .5) return; _n.multiplyMatrices(s.m, A); const h = (i ? MG : MD) * 3, ob = c.ob[i] = new Objet(B, _n, (X[h] - c.Q[h]) / PAS, (X[h + 1] - c.Q[h + 1]) / PAS, (X[h + 2] - c.Q[h + 2]) / PAS, c.vivant ? 0 : (Math.random() - .5) * 3); _n.invert(); _v.set(X[h], X[h + 1], X[h + 2]).applyMatrix4(_n); ob.main = Math.max(-1, Math.min(1, (_v.getComponent(B.i) - B.c[B.i]) / B.la)); });
    if (o.coiffe && !c.vivant && Math.random() < (o.f > 2 ? .8 : .42)) { const B = this.boite(o.coiffe); if (B) { _n.multiplyMatrices(s.m, T.bone(sk, s, 4, _m)); const h = TET * 3; c.ob[2] = new Objet(B, _n, (X[h] - c.Q[h]) / PAS + (Math.random() - .5), (X[h + 1] - c.Q[h + 1]) / PAS + 1.2 + Math.random(), (X[h + 2] - c.Q[h + 2]) / PAS + (Math.random() - .5), (Math.random() - .5) * 4); } }
    c.p = { f: row, f1: row, w: 0, g: s.w > .5 ? s.f1 : s.f, wg: 1 }; c.vole = o.vole ? 1 : 0; c.ph = Math.random() * 6; if (o.f) this.elan(c, o); this.ecrit(c); return true;
  }
  /** Un choc : le haut du corps part plus vite que les jambes, l'homme bascule. */
  elan(c, { dx = 0, dz = 0, f = 0, haut = 0 }) { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; c.dort = false; c.calme = 0; for (let i = 0; i < NP; i++) { const g = i === TET || i === COU || i === SG || i === SD ? 1.15 : i >= KG ? .55 : .9, k = f * g * (.9 + Math.random() * .2) * PAS; c.Q[i * 3] -= dx * k; c.Q[i * 3 + 1] -= haut * g * PAS; c.Q[i * 3 + 2] -= dz * k; } }
  torse(c, o) { const P = c.P, g = SG * 3, d = SD * 3, h = HG * 3, j = HD * 3; return repere(o, P[g] - P[d] + (P[h] - P[j]) * .5, P[g + 1] - P[d + 1] + (P[h + 1] - P[j + 1]) * .5, P[g + 2] - P[d + 2] + (P[h + 2] - P[j + 2]) * .5, P[g] + P[d] - P[h] - P[j], P[g + 1] + P[d + 1] - P[h + 1] - P[j + 1], P[g + 2] + P[d + 2] - P[h + 2] - P[j + 2]); }
  /** Un centième de seconde. */
  pas(c) {
    const P = c.P, Q = c.Q, L = c.L, D = this.D, R = this.torse(c, _Rt); c.t += PAS; let sol = 0;
    for (let i = 0; i < NP * 3; i += 3) { for (let k = 0; k < 3; k++) { const v = P[i + k]; P[i + k] += (v - Q[i + k]) * .9985; Q[i + k] = v; } P[i + 1] -= G * PAS * PAS; }
    // muscles : tonus qui s'en va ; en l'air, les bras et les jambes battent
    const k0 = c.leve ? 0 : .09 * Math.exp(-c.t / (c.vivant ? .5 : .16)) + (c.vivant ? .010 : .0025), n = COU * 3; if (k0 > .001) for (let i = EG; i < NP; i++) { const a = i * 3, x = c.tonus[a], y = c.tonus[a + 1], z = c.tonus[a + 2], w = k0 * (i >= KG ? .9 : 1); P[a] += (P[n] + R[0] * x + R[3] * y + R[6] * z - P[a]) * w; P[a + 1] += (P[n + 1] + R[1] * x + R[4] * y + R[7] * z - P[a + 1]) * w; P[a + 2] += (P[n + 2] + R[2] * x + R[5] * y + R[8] * z - P[a + 2]) * w; }
    if (c.vole) { const w = c.t * 11 + c.ph, k = 34 * PAS * PAS; for (const [i, d, s] of [[MG, 0, 1], [MD, 2.4, -1], [FG, 1.2, .5], [FD, 4.2, -.5]]) { const a = i * 3, u = Math.sin(w + d) * k * (i > MD ? .7 : 1), q = Math.cos(w + d) * k * .8; for (let m = 0; m < 3; m++) P[a + m] += R[6 + m] * u + R[3 + m] * q + R[m] * s * k * .35; } }
    if (c.leve) { const T = c.cible, k = Math.min(.30, c.leve * .9); c.leve += PAS; for (let i = 0; i < NP * 3; i++) { const e = (T[i] - P[i]) * k; P[i] += e; Q[i] += e * .75; } }
    for (let it = 0; it < 6; it++) {
      for (let q = 0; q < L.length; q += 5) { const i = L[q] * 3, j = L[q + 1] * 3, d = L[q + 2], g = L[q + 3], x = P[j] - P[i], y = P[j + 1] - P[i + 1], z = P[j + 2] - P[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6; if (g === 1 && l >= d || g === 2 && l <= d) continue; const wi = PT[L[q]][2], wj = PT[L[q + 1]][2], k = (l - d) / l * L[q + 4] / (wi + wj), a = k * wi, b = k * wj; P[i] += x * a; P[i + 1] += y * a; P[i + 2] += z * a; P[j] -= x * b; P[j + 1] -= y * b; P[j + 2] -= z * b; }
      if (it & 1) this.plis(c, R);
    }
    for (const v of c.vois || []) for (const b of [PEL, COU, TET]) { const vx = v.P[b * 3], vy = v.P[b * 3 + 1] - .05, vz = v.P[b * 3 + 2]; for (let i = 0; i < NP; i++) { const a = i * 3, x = P[a] - vx, y = P[a + 1] - vy, z = P[a + 2] - vz, r = .12 + PT[i][1], l2 = x * x + y * y + z * z; if (l2 >= r * r || l2 < 1e-6) continue; const l = Math.sqrt(l2), k = (r - l) / l * .5; P[a] += x * k; P[a + 1] += Math.abs(y) * k; P[a + 2] += z * k; Q[a] += (P[a] - Q[a]) * .2; Q[a + 1] += (P[a + 1] - Q[a + 1]) * .5; Q[a + 2] += (P[a + 2] - Q[a + 2]) * .2; } }
    for (let i = 0; i < NP; i++) if (D.touche(P, Q, i * 3, PT[i][1], c.pr, i >= KG ? .28 : .36, .12) && i < KG) sol++;
    if (sol && c.vole) { c.vole = 0; if (!c.boum) { c.boum = 1; this.choc?.(P[0], P[1], P[2], Math.min(2, Math.abs(P[1] - Q[1]) / PAS / 4 + c.t)); } } if (sol > 1 && !c.boum) { c.boum = 1; this.choc?.(P[0], P[1], P[2], .6); }
    for (let i = 0; i < 2; i++) { const b = c.ob[i]; if (b) b.pas(D, c.pr, c.vivant && !i ? [P, MD * 3, b.main] : c.t < .07 && !c.vivant ? [P, (i ? MG : MD) * 3, b.main] : null); } c.ob[2]?.pas(D, c.pr);
  }
  /** Genoux et coudes ne plient que dans un sens ; la cuisse ne part pas loin en arrière. */
  plis(c, R) {
    const P = c.P; for (const [a, b, e, s] of [[HG, KG, FG, 1], [HD, KD, FD, 1], [SG, EG, MG, -1], [SD, ED, MD, -1]]) { const i = a * 3, j = b * 3, k = e * 3, fx = R[6] * s, fy = R[7] * s, fz = R[8] * s, d = (P[j] - (P[i] + P[k]) * .5) * fx + (P[j + 1] - (P[i + 1] + P[k + 1]) * .5) * fy + (P[j + 2] - (P[i + 2] + P[k + 2]) * .5) * fz, m = s > 0 ? .012 : -.05; if (d < m) { const w = (m - d) * .4; P[j] += fx * w; P[j + 1] += fy * w; P[j + 2] += fz * w; P[i] -= fx * w * .25; P[i + 1] -= fy * w * .25; P[i + 2] -= fz * w * .25; P[k] -= fx * w * .5; P[k + 1] -= fy * w * .5; P[k + 2] -= fz * w * .5; }
      if (s > 0) { const q = (P[j] - P[i]) * fx + (P[j + 1] - P[i + 1]) * fy + (P[j + 2] - P[i + 2]) * fz; if (q < -.16) { const w = (-.16 - q) * .5; P[j] += fx * w; P[j + 1] += fy * w; P[j + 2] += fz * w; P[i] -= fx * w * .4; P[i + 1] -= fy * w * .4; P[i + 2] -= fz * w * .4; } } }
  }
  update(dt) {
    this.t = this.T.t; if (dt <= 0) return; this.reste = Math.min(.12, this.reste + dt); let n = Math.floor(this.reste / PAS); this.reste -= n * PAS; n = Math.min(n, MOBILE ? 6 : 12);
    for (const c of this.corps.values()) {
      if (c.etat === 0) { if ((c.attend -= dt) <= 0) this.lache(c); continue; } if (c.etat !== 1 || c.dort) { if (c.etat === 1 && (c.p.wg = Math.max(0, c.p.wg - dt / .12)) >= 0) c.t += dt; continue; } c.p.wg = Math.max(0, c.p.wg - dt / .12);
      if ((c.nv = (c.nv || 0) - dt) <= 0) { c.nv = .2; c.pr = this.D.pres(c.P[0], c.P[2]); c.vois = []; for (const v of this.corps.values()) if (v !== c && v.etat === 1 && !v.leve && (v.dort || v.id < c.id) && (v.P[0] - c.P[0]) ** 2 + (v.P[2] - c.P[2]) ** 2 < 3.2 && c.vois.length < 5) c.vois.push(v); }
      for (let i = 0; i < n; i++) this.pas(c); if (!n) continue;
      let v = 0; for (let i = 0; i < NP * 3; i++) v = Math.max(v, Math.abs(c.P[i] - c.Q[i])); v /= PAS; for (const o of c.ob) if (o) v = Math.max(v, o.bouge()); c.calme = v < .22 ? c.calme + dt : 0; if (!c.vivant && (c.calme > .35 || c.t > 7)) c.dort = true; this.ecrit(c);
    }
  }
  /** Calcule les os d'après les articulations et les envoie à la carte graphique. M = repère où ils sont écrits. */
  ecrit(c, inv = c.inv) {
    const D = this.A.h.D, nb = this.A.h.nb, o = c.row * nb * 12, { P: J, R: r0, hm, sm } = this.M, W = c.P, L = this._l ??= new Float64Array(NP * 3), e = inv.elements; for (let i = 0; i < NP; i++) { const x = W[i * 3], y = W[i * 3 + 1], z = W[i * 3 + 2]; a3(L, i * 3, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); }
    const g = i => L[i * 3], h = i => L[i * 3 + 1], q = i => L[i * 3 + 2], mx = (a, b, f) => (f(a) + f(b)) / 2, hx = mx(HG, HD, g), hy = mx(HG, HD, h), hz = mx(HG, HD, q), sx = mx(SG, SD, g), sy = mx(SG, SD, h), sz = mx(SG, SD, q);
    const put = (b, R, tx, ty, tz) => { const k = o + b * 12; D[k] = R[0]; D[k + 1] = R[3]; D[k + 2] = R[6]; D[k + 3] = tx; D[k + 4] = R[1]; D[k + 5] = R[4]; D[k + 6] = R[7]; D[k + 7] = ty; D[k + 8] = R[2]; D[k + 9] = R[5]; D[k + 10] = R[8]; D[k + 11] = tz; };
    const pose = (b, R, j, x, y, z) => put(b, R, x - (R[0] * j[0] + R[3] * j[1] + R[6] * j[2]), y - (R[1] * j[0] + R[4] * j[1] + R[7] * j[2]), z - (R[2] * j[0] + R[5] * j[1] + R[8] * j[2]));
    // bassin, torse
    const d0 = (a, b) => [r0[a][0] - r0[b][0], r0[a][1] - r0[b][1], r0[a][2] - r0[b][2]], up0 = [sm[0] - hm[0], sm[1] - hm[1], sm[2] - hm[2]], F = this._f ??= { p: repere(m9(), ...d0(HG, HD), ...up0), t: repere(m9(), ...d0(SG, SD), ...up0), h: repere(m9(), ...d0(SG, SD), ...d0(TET, COU)) };
    fois_t(_Rp, repere(_B, g(HG) - g(HD), h(HG) - h(HD), q(HG) - q(HD), sx - hx, sy - hy, sz - hz), F.p); fois_t(_Rt, repere(_B, g(SG) - g(SD), h(SG) - h(SD), q(SG) - q(SD), sx - hx, sy - hy, sz - hz), F.t); fois_t(_Rh, repere(_B, g(SG) - g(SD), h(SG) - h(SD), q(SG) - q(SD), g(TET) - g(COU), h(TET) - h(COU), q(TET) - q(COU)), F.h);
    for (let i = 0; i < 9; i++) _T[i] = _Rp[i] + _Rt[i]; repere(_Rd, _T[0], _T[1], _T[2], _T[3], _T[4], _T[5]);
    pose(0, _Rp, hm, hx, hy, hz); { const j = J[1], k = o, x = D[k] * j[0] + D[k + 1] * j[1] + D[k + 2] * j[2] + D[k + 3], y = D[k + 4] * j[0] + D[k + 5] * j[1] + D[k + 6] * j[2] + D[k + 7], z = D[k + 8] * j[0] + D[k + 9] * j[1] + D[k + 10] * j[2] + D[k + 11]; pose(1, _Rd, j, x, y, z); }
    for (const b of [2, 5, 9]) pose(b, _Rt, sm, sx, sy, sz); pose(3, _Rh, r0[COU], g(COU), h(COU), q(COU)); pose(4, _Rh, r0[COU], g(COU), h(COU), q(COU));
    // membres : chaque os tourne juste ce qu'il faut depuis son parent
    for (const [R0, a, b, c2, ba, bb, bc] of [[_Rt, SG, EG, MG, 6, 7, 8], [_Rt, SD, ED, MD, 10, 11, 12], [_Rp, HG, KG, FG, 13, 14, 15], [_Rp, HD, KD, FD, 16, 17, 18]]) { const u = d0(b, a), v = d0(c2, b); tourne(_R1, R0, ...u, g(b) - g(a), h(b) - h(a), q(b) - q(a)); tourne(_R2, _R1, ...v, g(c2) - g(b), h(c2) - h(b), q(c2) - q(b)); pose(ba, _R1, r0[a], g(a), h(a), q(a)); pose(bb, _R2, r0[b], g(b), h(b), q(b)); pose(bc, _R2, r0[c2], g(c2), h(c2), q(c2)); }
    for (let i = 0; i < 3; i++) { const b = c.ob[i], k = o + (i < 2 ? 19 + i : 21) * 12; if (b) { const a = _n.multiplyMatrices(inv, b.matrice(_m)).elements; for (let r = 0; r < 3; r++) for (let m = 0; m < 4; m++) D[k + r * 4 + m] = a[m * 4 + r]; } else if (i === 2) D.copyWithin(k, o + 48, o + 60); else D.fill(0, k, k + 12); }
    const t = this.A.h.tex; if (this.A.h.pret) t.addUpdateRange(o, nb * 12); t.needsUpdate = true;
  }
  /** Où est ce corps ? */
  lieu(id) { const c = this.corps.get(id); return c && c.etat === 1 ? c.P : null; }
  /** Il revient à lui : d'abord il se met à plat ventre, puis le geste « se relever » prend la suite. */
  reveille(c) {
    const P = c.P, x = P[TET * 3] - P[0], z = P[TET * 3 + 2] - P[2], yaw = c.yaw = Math.atan2(x, z), s = this.A.h.clips.releve, M = c.mr = new M4().compose(_v.set(P[0], this.D.sol(P[0], P[2]), P[2]), _q.setFromAxisAngle(UP, yaw), _w.setScalar(c.ech)), T = this.T, p = { f: s.d, f1: s.d, w: 0, g: 0, wg: 0 }; c.cible = new Float64Array(NP * 3); const e = M.elements; let bx = 0, bz = 0;
    for (let i = 0; i < NP; i++) { const r = this.M.R[i], A = T.bone(this.A.h, p, PT[i][0], _m).elements, x = A[0] * r[0] + A[4] * r[1] + A[8] * r[2] + A[12], y = A[1] * r[0] + A[5] * r[1] + A[9] * r[2] + A[13], z = A[2] * r[0] + A[6] * r[1] + A[10] * r[2] + A[14]; a3(c.cible, i * 3, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); if (!i) { bx = P[0] - c.cible[0]; bz = P[2] - c.cible[2]; } c.cible[i * 3] += bx; c.cible[i * 3 + 2] += bz; }
    M.elements[12] += bx; M.elements[14] += bz; c.leve = .01; c.dort = false;
  }
  /** Le corps est prêt : rend la main au geste, sans à-coup. Renvoie le repère de départ. */
  debout(c) { this.ecrit(c, _n.copy(c.mr).invert().clone()); const s = c.s; s.clip = 'releve'; s.f = s.f1 = this.A.h.clips.releve.d; s.w = 0; s.g = c.row; s.wg = 1; c.etat = 2; return c.mr; }
  fini(c) { if (c.row >= 0) this.libres.push(c.row); this.corps.delete(c.id); }
  /** Le mur s'écroule : ceux qui étaient couchés dessus tombent avec. */
  secoue(x, z, r) { for (const c of this.corps.values()) if (c.etat === 1 && (c.P[0] - x) ** 2 + (c.P[2] - z) ** 2 < r * r) { c.dort = false; c.calme = 0; c.nv = 0; c.t = Math.min(c.t, 2); } }
}

// ---------- Pierres, planches et boulets ----------
const TAILLES = { pierre: [.5, .36, .42], planche: [.2, .06, 1.5], boulet: [.22, .22, .22] };
export class Gravats {
  constructor(scene, D, n = MOBILE ? 70 : 200) {
    this.D = D; this.lots = {}; this.L = []; const un = (k, g, m, cap) => { const i = new THREE.InstancedMesh(g, m, cap); i.count = 0; i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.userData.garde = true; scene.add(i); this.lots[k] = { i, cap, n: 0, L: [] }; };
    const kit = (m, c, f) => { const k = new Kit(); f(k, c); return [k.geo(m), mat(m)]; }; un('pierre', ...kit('gravat', '#d6cbb5', (k, c) => { k.box(.5, .36, .42, 0, 0, 0, 'gravat', c); k.box(.38, .40, .30, .03, .01, -.02, 'gravat', c, .35, .2, .1); }), n); un('planche', ...kit('bois', '#8f6d45', (k, c) => k.box(.2, .06, 1.5, 0, 0, 0, 'bois', c)), n >> 2); const b = new THREE.MeshStandardMaterial({ color: '#1d1d22', roughness: .4, metalness: .6 }); b.userData.own = true; un('boulet', new THREE.SphereGeometry(.11, 12, 8), b, 24); this.b = b;
  }
  add(k, x, y, z, vx, vy, vz, s = 1) { const L = this.lots[k], T = TAILLES[k], o = { k, s, r: Math.min(...T) * s * .5, l: Math.max(...T) * s * .5, P: new Float64Array([x, y, z]), Q: new Float64Array([x - vx * PAS, y - vy * PAS, z - vz * PAS]), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)), w: new V3((Math.random() - .5) * 9, (Math.random() - .5) * 6, (Math.random() - .5) * 9), t: 0, dort: false }; o.i = L.n % L.cap; L.n++; L.L[o.i] = o; L.i.count = Math.min(L.n, L.cap); o.pr = this.D.pres(x, z, 7); return o; }
  reveille(x, z, r) { for (const k in this.lots) for (const o of this.lots[k].L) if ((o.P[0] - x) ** 2 + (o.P[2] - z) ** 2 < r * r) { o.dort = false; o.t = 0; o.pr = this.D.pres(o.P[0], o.P[2], 7); } }
  update(dt) {
    if (dt <= 0) return; this.reste = Math.min(.1, (this.reste || 0) + dt); const n = Math.min(8, Math.floor(this.reste / PAS)); this.reste -= n * PAS;
    for (const k in this.lots) { const B = this.lots[k]; let up = false; for (const o of B.L) { if (o.dort) continue; up = true; const P = o.P, Q = o.Q; let v = 0;
      for (let j = 0; j < n; j++) { for (let c = 0; c < 3; c++) { const a = P[c]; P[c] += (a - Q[c]) * .9992; Q[c] = a; } P[1] -= G * PAS * PAS; const t = this.D.touche(P, Q, 0, o.r, o.pr, k === 'boulet' ? .006 : .09, k === 'boulet' ? .42 : .34); const vx = (P[0] - Q[0]) / PAS, vy = (P[1] - Q[1]) / PAS, vz = (P[2] - Q[2]) / PAS; v = Math.hypot(vx, vy, vz);
        if (t === 2) { o.w.x += (vz / o.r - o.w.x) * .2; o.w.z += (-vx / o.r - o.w.z) * .2; o.w.y *= .97; o.w.clampLength(0, 22); if (k !== 'boulet' && v < 1.6) { o.w.multiplyScalar(.8); this.pose(o); } } const a = o.w.length(); if (a > .01) o.q.premultiply(_q.setFromAxisAngle(_v.copy(o.w).divideScalar(a), a * PAS)); }
      o.t += dt; if (v < .12 && o.t > .6 || o.t > 9) { if ((o.c = (o.c || 0) + dt) > .3) o.dort = true; } else o.c = 0; B.i.setMatrixAt(o.i, _m.compose(_v.set(P[0], P[1], P[2]), o.q, _w.setScalar(o.s))); } if (up) B.i.instanceMatrix.needsUpdate = true; }
  }
  /** Couche la pierre sur sa face la plus proche du sol. */
  pose(o) { let b = 0, m = null; for (let i = 0; i < 3; i++) { const a = _v.set(+(i === 0), +(i === 1), +(i === 2)).applyQuaternion(o.q), y = Math.abs(a.y) * (o.k === 'planche' && i === 1 ? 1.5 : 1); if (y > b) { b = y; m = a.clone().multiplyScalar(Math.sign(a.y)); } } _q2.setFromUnitVectors(m, UP); _q.identity().slerp(_q2, .12); o.q.premultiply(_q); }
  free() { for (const k in this.lots) { const i = this.lots[k].i; i.removeFromParent(); i.dispose(); } this.lots.boulet.i.geometry.dispose(); this.b.dispose(); }
}
