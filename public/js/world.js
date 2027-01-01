// Les décors : ton château vu de près, et la grande carte partagée.
import { THREE, daylight, groundMat, Rig, Puffs, trees, grasses, noise, fbm, rnd, dispose, M, MOBILE, Kit, time, mat, art, SUN, HAZE } from './gfx.js';
import { Developpement } from './image.js';
import { buildCastle, terre, bord, castleS, maison, eglise, STYLE } from './castle3d.js';
import { Campagne, tourne, buissons } from './campagne.js';
import { Vie } from './vie.js';
import { Troops, team } from './soldiers3d.js';
import { EAU } from './plan3d.js';
import { windTick, flagCanvas } from './flag.js';
import { Sim } from '../shared/sim.js';
import { murSous } from '../shared/placer.js';
import { TYPES, UNITS, TINTS, defenders, post } from '../shared/rules.js';
import { DECOS } from '../shared/plan.js';
import { RANGS } from '../shared/seigneurs.js';
import { sfx } from './audio.js';

const sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// ---------- Terrain autour d'un château (vue château et bataille) ----------
export const hill = (x, z) => { const d = Math.sqrt(x * x + z * z); return Math.max(0, d - 98) * .13 * (.4 + noise(x * .02 + 3, z * .02 + 8) * 1.5) * sm(98, 130, d); };
export const chemin = z => Math.sin(z * .045) * 5 * sm(32, 75, z);
/** Un petit village : maisons, église. Tout est fondu en quelques maillages. */
function hameau(list, clocher) { const k = new Kit(); for (const [x, y, z, a, w, e, s] of list) k.put(maison(w, 5, { etages: e, seed: s, low: MOBILE }), M(x, y, z, 0, a)); if (clocher) { const [x, y, z] = clocher, m = new Kit(); eglise(m); k.put(m, M(x, y, z, 0, .4)); } return k.build(); }
/** L'eau : vaguelettes calculées dans la carte graphique. */
export function eauMat() { const wm = new THREE.MeshStandardMaterial({ color: '#1d3230', roughness: .10, metalness: 0, transparent: true, opacity: .93 }); wm.userData.own = true; wm.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;'); s.uniforms.tN = { value: art('crepi_n') }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uT;uniform sampler2D tN;').replace('#include <normal_fragment_maps>', `vec2 q=vW.xz;vec2 w=(texture2D(tN,q*.035+vec2(uT*.010,uT*.006)).xy-.5)+(texture2D(tN,q.yx*.083-vec2(uT*.016,-uT*.011)).xy-.5)*.7+(texture2D(tN,q*.21+vec2(-uT*.03,uT*.024)).xy-.5)*.45;w*=.34*smoothstep(420.,30.,length(vViewPosition))+.05;normal=normalize((viewMatrix*vec4(normalize(vec3(w.x,1.,w.y)),0.)).xyz);`).replace('#include <dithering_fragment>', '#include <dithering_fragment>\nfloat fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);gl_FragColor.a=mix(.80,.97,fr);'); }; return wm; }
export function field(scene, seed = 1, level = 1, T = terre(level)) {
  const S = T.S, eaux = T.fosse > 2, ax = [], st = MOBILE ? 1.15 : .8, G = new THREE.Group(); let v = 0, d = st; while (v < 230) { ax.push(v); if (v > Math.max(46, S + 13)) d *= 1.075; v += Math.min(d, 9); } const A = [...ax.slice(1).reverse().map(q => -q), ...ax], n = A.length;
  const deco = T.deco || [], pres = (x, z) => { let d = 99; for (const o of deco) { const q = Math.hypot(x - o[0], z - o[1]) - o[2]; if (q < d) d = q; } return d; };   // distance à la maison ou au champ le plus proche
  const P = new Float32Array(n * n * 3), C = new Float32Array(n * n * 3), U = new Float32Array(n * n * 2), I = []; const H = (x, z) => T.relief(x, z) + hill(x, z) + (bord(x, z, S) > 13 ? (noise(x * .11 + 4, z * .11) - .5) * .22 * sm(13, 24, bord(x, z, S)) : 0);
  for (let j = 0, i = 0; j < n; j++) for (let q = 0; q < n; q++, i++) {
    const x = A[q], z = A[j], b = T.bord(x, z), dd = pres(x, z), pa = T.plan ? T.route(x, z, chemin) : z > S - 3 ? Math.abs(x - chemin(z)) : 99; P.set([x, H(x, z), z], i * 3); U.set([x / 5, z / 5], i * 2);
    let sec = noise(x * .03 + seed * 9, z * .03) * .75 + noise(x * .011, z * .011 + seed) * .5 - .35, ter = 0, pav = 0;
    if (b < .5) { ter = 1; pav = T.plan ? T.pave(x, z) * .95 : Math.max(sm(3.6, 2.4, Math.abs(x)) * (z > -S * .4 ? 1 : 0), sm(5, 2.5, Math.hypot(x, z + S * .3) - S * .2)) * .95; sec = .3; } else { ter = Math.max(sm(3.6, 1.4, pa) * .95, sm(3.2, .6, b) * .75, (T.plan && !T.fosse ? 0 : sm(5.2, 5.6, b) * sm(10.6, 9.4, b) * .52), sm(20, 6, Math.hypot(x, z - S - 26)) * .35); if (level === 5 && b > 10) sec *= .6; ter = Math.max(ter, sm(2.2, -.4, dd) * .85); }
    C.set([Math.max(0, sec), ter, pav], i * 3); if (q < n - 1 && j < n - 1) I.push(i, i + n, i + 1, i + 1, i + n, i + n + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, groundMat('pave')); m.receiveShadow = true; G.add(m); if (eaux) { const o = new THREE.Mesh(new THREE.PlaneGeometry(S * 2 + 26, S * 2 + 26).rotateX(-Math.PI / 2), eauMat()); o.position.y = EAU; o.receiveShadow = true; G.add(o); }
  // un village au bord du chemin
  const r = rnd(seed * 77 + 5), vil = [], side = seed % 2 ? 1 : -1; for (let i = 0; i < 9; i++) { const z = 104 + (i >> 1) * 11 + r() * 3, s = i % 2 ? 1 : -1, x = chemin(z) + s * (8.5 + r() * 2.5); vil.push([x, H(x, z) - .5, z, -s * 1.571 + (r() - .5) * .3, 6.5 + r() * 3, r() < .4 ? 2 : 1, i + seed]); } const cx = side * 27, cz = 122; G.add(hameau(vil, [cx, H(cx, cz) - .6, cz])); const libre = (x, z, e) => vil.every(v => (v[0] - x) ** 2 + (v[2] - z) ** 2 > e * e) && ((cx - x) ** 2 + (cz + 6 - z) ** 2 > (e + 8) ** 2);
  // forêts
  const L = []; let guard = 0; const max = MOBILE ? 800 : 1700; while (L.length < max && guard++ < 20000) { const a = r() * 6.283, d = 101 + r() ** 1.25 * 112, x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 0 && Math.abs(x - chemin(z)) < 7) continue; const f = noise(x * .03 + seed, z * .03); if (f < .40 - sm(140, 190, d) * .2 && r() > .05) continue; if (!libre(x, z, 8)) continue; const h = hill(x, z), q = noise(x * .02 + 30, z * .02) + (r() - .5) * .3; L.push({ x, z, y: H(x, z) - .15, s: .8 + r() * .55, k: q > .60 ? 1 : r() < .07 ? 2 : 0, far: d > (MOBILE ? 108 : 122) }); }
  for (let i = 0; i < 9; i++) { const a = 1.9 + i * .6 + r() * .4, d = S + 30 + r() * 24, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 24 || Math.abs(z) < 24 || Math.hypot(x, z) < 72) continue; L.push({ x, z, y: H(x, z) - .1, s: .8 + r() * .4, k: r() < .8 ? 0 : 2 }); }
  // bosquets, arbres isolés et buissons autour du château, hors des quatre chemins d'attaque
  const hors = (x, z) => Math.abs(x) > 25 && Math.abs(z) > 25 && bord(x, z, S) > 14 && pres(x, z) > 3; for (let i = 0; i < (MOBILE ? 26 : 64); i++) { const a = r() * 6.283, d = S + 34 + r() * 58, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!hors(x, z) || !libre(x, z, 8)) continue; const k = r() < .55 ? 0 : 3; for (let q = 0, n = r() < .4 ? 3 : 1; q < n; q++) { const X = x + (r() - .5) * 9 * (q ? 1 : 0), Z = z + (r() - .5) * 9 * (q ? 1 : 0); if (hors(X, Z)) L.push({ x: X, z: Z, y: H(X, Z) - .12, s: .62 + r() * .5, k }); } }
  const Bu = []; for (let i = 0; i < (MOBILE ? 130 : 420); i++) { const a = r() * 6.283, d = S + 15 + r() ** .8 * 84, x = Math.cos(a) * d, z = Math.sin(a) * d; if (noise(x * .05 + 21, z * .05) < .5 && r() < .8) continue; if (!hors(x, z) || !libre(x, z, 5)) continue; Bu.push({ x, z, y: H(x, z) - .1, s: .45 + r() * .95 }); } for (const t of L) if (!t.far && Bu.length < 900 && r() < .3) Bu.push({ x: t.x + r() * 3 - 1.5, z: t.z + r() * 3 - 1.5, y: t.y, s: .6 + r() * .7 });
  G.add(buissons(Bu)); G.add(trees(L));
  // herbes hautes et fleurs
  const N = MOBILE ? 3200 : 11000, B = []; guard = 0; while (B.length < N && guard++ < N * 4) { const d = 4 + r() ** 1.5 * 84, a = r() * 6.283, sx = Math.cos(a), sz = Math.sin(a), e = Math.max(Math.abs(sx), Math.abs(sz)), x = sx * (S / e + d), z = sz * (S / e + d), b = T.bord(x, z); if (b < 1.6 || pres(x, z) < .3 || (T.plan && (T.route(x, z, chemin) < 2.6 || eaux && b > 4 && b < 10.4)) || (z > 0 && Math.abs(x - chemin(z)) < 2.6 + r())) continue; const f = noise(x * .09 + 7, z * .09); if (f < .34 + r() * .25) continue; B.push({ x, z, y: H(x, z) - .04, s: .55 + r() * .75, k: f > .72 && r() < .5 ? 2 : [0, 1, 3, 3][r() * 4 | 0] }); }
  // au pied des murs : touffes, orties et pierres tombées
  if (T.plan) { const K = new Kit(), pied = T.murs; let q = 0; for (const [a, b, c, d, nx, nz, m] of pied) { const l = Math.hypot(c - a, d - b); for (let i = 0, k = Math.round(l * (MOBILE ? 1.2 : 2.4)); i < k; i++) { const t = r(), s = r() < .72 ? 1 : -1, o = (m === 'p' ? s > 0 ? 1.42 : .95 : 1.05) + r() * r() * .9, x = a + (c - a) * t + nx * o * s, z = b + (d - b) * t + nz * o * s; if (T.route(x, z, chemin) < 2.5 || pres(x, z) < .2) continue; if (r() < .13 && m === 'p' && q++ < 110) { const e = .1 + r() * r() * .26, g = new THREE.DodecahedronGeometry(e, 0); K.add(g, M(x, H(x, z) + e * .3, z, r() * 3, r() * 6, 0, 1.2, .75, 1), 'moellon', ['#f3e8d6', '#d6c8b2', '#fff'][r() * 3 | 0]); } else B.push({ x, z, y: H(x, z) - .04, s: .4 + r() * .55, k: [0, 1, 3, 3][r() * 4 | 0] }); } } G.add(K.build()); }
  G.add(grasses(B)); scene.add(G); return G;
}

class Stage {
  constructor(R, fov = 42) { this.R = R; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(fov, 1, .5, 1400); this.resize(); }
  resize() { const c = this.R.domElement; this.cam.aspect = c.clientWidth / Math.max(1, c.clientHeight); this.cam.fov = this.cam.aspect < .8 ? 54 : 42; this.frame(); this.px = c.height / (2 * Math.tan(this.cam.fov * Math.PI / 360)); }
  /** Décale l'image pour que le sujet reste visible à côté d'un panneau. */
  inset(right = 0, bottom = 0, left = 0) { this.ins = [right, bottom, left]; this.frame(); }
  frame() { const c = this.R.domElement, w = c.clientWidth, h = c.clientHeight, [r, b, l] = this.ins || [0, 0, 0]; if (r || b || l) this.cam.setViewOffset(w, h, (r - l) / 2, b / 2, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); }
  /** À appeler une fois par image, caméra déjà placée. */
  clock(t) { this.light?.pluie?.suit(this.cam, this.rig?.dist || 60); time.value = t; windTick(t); this.cam.updateMatrixWorld(); this.troops?.view(this.cam, this.px); }
  /** L'appareil qui développe l'image, commun à toutes les scènes. */
  get image() { return this.R.developpement ??= new Developpement(this.R); }
  render() { this.image.rendu(this.scene, this.cam, { nuages: this.light?.nuages ?? 1 }); }
  /** Le mur, la tour ou la porte sous le doigt (le plus proche), quelle que soit son orientation. */
  vise(ray) {
    let hit = null, hd = Infinity; const o = ray.origin, d = ray.direction;
    for (const b of this.sim.b) { const p = this.castle.parts[b.id]; if (!p || !b.alive) continue; const t = b.kind === 'tour', nx = t ? 0 : b.nx, nz = t ? 1 : b.nz, ox = o.x - b.x, oz = o.z - b.z; let a = 0, z = Infinity;
      for (const [q, v, lo, hi] of [[ox * nz - oz * nx, d.x * nz - d.z * nx, t ? -2.4 : -b.hw, t ? 2.4 : b.hw], [ox * nx + oz * nz, d.x * nx + d.z * nz, t ? -2.4 : -1.7, t ? 2.4 : 1], [o.y, d.y, 0, p.h]]) { if (Math.abs(v) < 1e-9) { if (q < lo || q > hi) z = -1; continue; } const m = (lo - q) / v, n = (hi - q) / v; a = Math.max(a, Math.min(m, n)); z = Math.min(z, Math.max(m, n)); }
      if (a < z && a < hd) { hd = a; hit = b.id; } }
    this.viseT = hd; return hit;
  }
  screen(x, y, z, v = this._v ??= new THREE.Vector3()) { v.set(x, y, z).project(this.cam); const c = this.R.domElement; return { x: (v.x * .5 + .5) * c.clientWidth, y: (-v.y * .5 + .5) * c.clientHeight, ok: v.z < 1 }; }
  free() { this.rig?.free(); this.troops?.free(); this.castle?.free(); dispose(this.scene); }
}
export { Stage };

// ---------- Ton château ----------
const total = o => Object.values(o).reduce((s, n) => s + n, 0);
export class HomeScene extends Stage {
  /** ouvre(quoi) : appelé quand on touche la boulangerie, le donjon, le drapeau… */
  constructor(R, me, { show = false, ouvre = () => {} } = {}) {
    super(R); this.light = daylight(this.scene, { span: 52, temps: show ? 'soir' : ['soir', 'midi', 'soir', 'aube', 'midi', 'soir', 'pluie', 'midi', 'brume'][Math.floor(Date.now() / 9e5) % 9] }); this.puffs = new Puffs(this.scene, 160); this.show = show; this.men = []; this.pris = null; this.placer = null;
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(.72, .95, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: .95, depthWrite: false, toneMapped: false }), 400); this.rings.material.userData.own = true; this.rings.frustumCulled = false; this.rings.visible = false; this.scene.add(this.rings);
    this.rig = new Rig(this.cam, R.domElement, { orbit: true, lim: 32, dist: show ? 66 : 58, yaw: .5, pitch: .3, min: 9, max: 160, pmin: .06, y: 3.5, spin: show ? .04 : .02 }); this.rig.floor = (x, z) => hill(x, z) + this.T.relief(x, z) - 1.4; this.ouvre = ouvre; this.rig.tap = (x, y) => this.tap(x, y); this.set(me);
  }
  set(me) {
    if (this.gele) { this.attente = me; return; }
    const old = this.me; this.me = me; const P = me.plan || null, fk = JSON.stringify([me.flag, me.clanFlag]), pk = P ? JSON.stringify([P.murs, P.portes, P.tours]) : '', gk = pk + (P ? P.fosse + JSON.stringify(P.deco.filter(d => DECOS[d[0]].dur)) : ''), neuf = old?.castle !== me.castle, bati = neuf || gk !== this.gk; this.gk = gk;
    // On réutilise le placement du moteur de bataille : ce que tu vois est ta vraie garnison.
    this.sim = new Sim({ seed: 1, castle: me.castle, ...(P && { plan: P }), def: me.defense, trainD: me.train, trainA: {}, groups: [], allies: (me.guests || []).map(g => ({ def: post(g.n) })) });
    if (bati) { this.T = terre(me.castle, this.sim); if (this.castle) { this.castle.free(); dispose(this.castle.G); } this.castle = buildCastle(me.castle, me.flag, { clan: me.clanFlag, plan: P, sim: this.sim, deco: false }); this.scene.add(this.castle.G); this.sol(); } else if (fk !== this.fk) this.castle.setFlag(me.flag, me.clanFlag); this.fk = fk;
    if (neuf) this.rig.g.dist = (this.show ? 52 : 50) + Math.max(castleS(me.castle), this.castle.S) * 1.15;
    if (P) { this.vie ??= new Vie(this, this.puffs, me, q => this.ouvre(q)); this.vie.me = me; this.vie.set(P, STYLE[me.castle], this.T.marche); }
    this.team = team(me.color, me.flag); this.teams = [this.team, ...(me.guests || []).map(g => team(g.color, g.flag))]; this.armsOf = [me.arms || {}, ...(me.guests || []).map(g => g.arms || {})]; const marche = this.T.marche, C3 = this.castle;
    const avant = bati ? [] : this.men || []; this.men = this.sim.units.map(u => ({ type: u.type, own: u.own, post: u.post, pk: u.pk, high: u.high, x: u.x, z: u.z, y: u.high ? (P ? C3.parts[u.wall].y : C3.haut(u.x, u.z)) : marche(u.x, u.z), yaw: Math.atan2(u.hx, u.hz) }));
    if (P) for (const b of this.sim.b) if (b.kind === 'tour' && b.m === 'b') this.men.push({ type: 'mousquetaire', x: b.x, z: b.z, y: 5, yaw: Math.atan2(b.nx, b.nz), guet: true });
    const d = defenders(me.defense), S = this.castle.S, rest = {}; for (const t of TYPES) rest[t] = Math.max(0, (me.army[t] || 0) - (d[t] || 0) - (me.away?.[t] || 0));
    // la réserve s'exerce devant la porte : à pied d'un côté, chevaux et canons de l'autre
    const lay = (list, x0, sx, dx, dz, cols) => list.forEach((t, k) => { const x = x0 + sx * (k % cols) * dx, z = S + 14.5 + Math.floor(k / cols) * dz; this.men.push({ type: t, x, z, y: marche(x, z), yaw: 0, drill: true, own: 0, post: null, pk: -1 }); }); const F = [], C = [];
    for (const t of ['garde', 'soldat', 'mousquetaire', 'tireur', 'grenadier', 'sapeur', 'tambour']) for (let i = 0; i < rest[t]; i++) F.push(t); for (const t of ['cavalier', 'dragon', 'canon', 'mortier', 'belier']) for (let i = 0; i < rest[t]; i++) C.push(t); lay(F, 5.5, 1, 1.5, 1.9, 12); lay(C, -6.5, -1, 2.6, 4.2, 7);
    const need = this.men.length + 6; if (!this.troops || need > this.cap) { this.troops?.free(); this.cap = Math.ceil(need * 1.3) + 10; this.troops = new Troops(this.scene, this.cap); }
    this.serre(avant); if (this.pris) this.choisir(this.pris.t, this.pris.x, this.pris.z, this.pris.n);
  }
  // ---------- Placer ses soldats à la main ----------
  /** Les hommes déjà en marche continuent ; les voisins qui changent de place marchent aussi, au lieu de sauter. */
  serre(avant) {
    const k = m => `${m.type}|${m.x.toFixed(1)}|${m.z.toFixed(1)}|${+!!m.high}`, A = new Map(); for (const m of avant) if (!m.own && !m.guet) A.set(k(m), m); const N = []; for (const m of this.men) { if (m.own || m.guet) continue; const o = A.get(k(m)); if (o) { m.va = o.va; m.dv = o.dv; A.delete(k(m)); } else N.push(m); }
    const O = [...A.values()]; for (const m of N) { let b = null, d = m.high ? 7 : 12; for (const o of O) if (o.type === m.type && !!o.high === !!m.high) { const q = Math.hypot(o.x - m.x, o.z - m.z); if (q < d) { d = q; b = o; } } if (!b) continue; O.splice(O.indexOf(b), 1); this.marche(m, [this.ou(b), [m.x, m.y, m.z]]); }
  }
  /** Où est cet homme à cet instant (il est peut-être encore en chemin) ? */
  ou(m) { if (!m.va) return [m.x, m.y, m.z]; let d = m.dv; const P = m.va; for (let i = 1; i < P.length; i++) { const [a, b, c] = P[i - 1], [x, y, z] = P[i], l = Math.hypot(x - a, y - b, z - c); if (d < l) { const k = d / l; return [a + (x - a) * k, b + (y - b) * k, c + (z - c) * k, Math.atan2(x - a, z - c)]; } d -= l; } return null; }
  marche(m, P) { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); if (L < .2) return; m.va = P; m.dv = 0; m.vv = Math.max(3.2, L / 8); }
  /** Choisir n hommes d'un genre, les plus proches de ce point. */
  choisir(t, x, z, n) { const L = this.men.filter(m => m.type === t && !m.own && !m.guet).sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - (b.x - x) ** 2 - (b.z - z) ** 2); this.pris = L.length ? { t, x, z, n: Math.max(1, Math.min(n, L.length)), max: L.length, L } : null; return this.pris; }
  lesPris() { return this.pris ? this.pris.L.slice(0, this.pris.n) : []; }
  /** Applique la nouvelle défense et fait marcher les hommes choisis jusqu'à leur place. */
  envoie(me, vers, x, z) {
    const G = this.sim.G, from = this.lesPris().map(m => ({ p: this.ou(m), high: m.high })), t = this.pris.t, n = this.pris.n; this.pris = null; this.set(me); const marche = this.T.marche;
    const but = vers ? vers.L.map(([a, b]) => this.men.find(m => m.type === t && !m.own && m.pk >= 0 && Math.abs(m.x - a) < .06 && Math.abs(m.z - b) < .06)).filter(Boolean) : [];
    if (but.length) { const w = vers.post === 'rempart' ? murSous(this.sim, but[0].x, but[0].z) : null, fx = w ? but[0].x - w.nx * 1.6 : but[0].x, fz = w ? but[0].z - w.nz * 1.6 : but[0].z, D = G.champ('va' + G.at(fx, fz) + (w ? 'm' : ''), () => G.autour(fx, fz, 2.3, !w), false, true);
      but.forEach((m, i) => { const f = from[i]; if (!f) return; const P = [f.p]; let [a, , b] = f.p; for (let k = 0; k < 160; k++) { const s = G.suite(D, a, b); if (!s) break; a = s[0]; b = s[1]; P.push([a, marche(a, b), b]); if (D[s[2]] === 0) break; } P.push([m.x, m.y, m.z]); m.va = null; this.marche(m, P); }); }
    this.choisir(t, x, z, n);
  }
  /** L'endroit touché : { mur, x, z }, { x, z } au sol, ou null. */
  endroit(x, y) {
    const ray = this.rayon(x, y), o = ray.origin, d = ray.direction, w = this.vise(ray); if (w != null) { const b = this.sim.b[w]; if (b.kind !== 'mur') return { non: b.kind }; const t = this.viseT, l = Math.max(-b.hw, Math.min(b.hw, (o.x + d.x * t - b.x) * b.ux + (o.z + d.z * t - b.z) * b.uz)); return { mur: true, x: b.x + b.ux * l - b.nx * 1.1, z: b.z + b.uz * l - b.nz * 1.1 }; }
    if (d.y > -.01) return null; const t = -o.y / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  /** Aperçu d'une amélioration : des caisses dorées entourent ce qui est neuf. `vise` = la caméra tourne pour bien le montrer. */
  marque(L, vise) {
    if (this.or) { this.scene.remove(this.or); dispose(this.or); this.or = null; } if (!L?.length) return; const G = this.or = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: .3, depthWrite: false, toneMapped: false });
    for (const o of L) { const b = new THREE.Mesh(new THREE.BoxGeometry(o.l + .8, o.h, o.p || 2.6), m); b.position.set(o.x, o.h / 2 + this.T.marche(o.x, o.z), o.z); b.rotation.y = o.a; G.add(b); } this.scene.add(G);
    if (vise) { const o = L[0], g = this.rig.g; this.rig.spin = 0; if (Math.hypot(o.x, o.z) > 6) { const y = Math.atan2(o.x, o.z) + .3; g.yaw += Math.atan2(Math.sin(y - g.yaw), Math.cos(y - g.yaw)); } g.pitch = Math.max(g.pitch, .5); }
  }
  /** Le terrain change avec le fossé : on le refait (un peu lent, donc seulement quand il le faut). */
  sol() { if (this.land) dispose(this.land); this.land = field(this.scene, 1, this.me.castle, this.T); }
  /** Écran « Construire » : la garnison sort, le terrain redevient plat. */
  chantier(on) {
    if (on) { if (this.me.plan.fosse) { this.T = terre(this.me.castle, new Sim({ seed: 1, castle: this.me.castle, plan: { ...this.me.plan, fosse: 0 }, def: post({}), trainD: {}, trainA: {}, groups: [] })); this.sol(); } this.gele = true; this.mk = null; return; }
    this.gele = false; const m = this.attente || this.me; this.attente = null; this.gk = null; this.set(m);
  }
  montre(P) { const k = JSON.stringify([P.murs, P.portes, P.tours]); if (k !== this.mk) { this.mk = k; this.sim = new Sim({ seed: 1, castle: this.me.castle, plan: { ...P, fosse: 0 }, def: post({}), trainD: {}, trainA: {}, groups: [] }); this.castle.remur(P, this.sim); } this.vie.set({ ...P, fosse: 0 }, STYLE[this.me.castle], () => 0); }
  rayon(x, y) { const c = this.R.domElement, r = c.getBoundingClientRect(); this.ray ??= new THREE.Raycaster(); this.ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), this.cam); return this.ray.ray; }
  /** On touche quelque chose dans le château : tout répond. */
  tap(x, y) {
    if (!this.vie || this.gele) return;
    if (this.placer) { // un soldat sous le doigt ? sinon, s'il y en a de choisis, c'est l'endroit où ils vont
      const c = this.R.domElement.getBoundingClientRect(); let m = null, bd = this.pris ? 13 : 22; for (const q of this.men) { if (q.own || q.guet) continue; const p = this.ou(q) || [q.x, q.y, q.z], s = this.screen(p[0], p[1] + 1, p[2]), e = Math.hypot(s.x - x + c.left, s.y - y + c.top); if (s.ok && e < bd) { bd = e; m = q; } }
      if (m) { m.salut = 1.6; sfx.ordre(); this.vie.bulle(m, UNITS[m.type].big ? 'On le pousse où ?' : ['À vos ordres, capitaine !', 'Où dois-je aller ?', 'Prêt, capitaine !'][Math.random() * 3 | 0], 2.3); return this.placer(m); }
      if (this.pris) { const e = this.endroit(x, y); if (e) this.placer(null, e); return; }
    }
    const ray = this.rayon(x, y), o = ray.origin, d = ray.direction, hit = this.vie.vise(ray); let best = hit, bd = hit ? hit.t : 1e9; const q = new THREE.Vector3(), test = (a, b, c, r, w) => { q.set(a - o.x, b - o.y, c - o.z); const t = q.dot(d); if (t > 0 && t < bd && q.lengthSq() - t * t < r * r) { bd = t; best = w; } };
    for (const m of this.men) test(m.x, m.y + 1, m.z, .75, { m }); const K = this.sim.keep; for (let h = 2; h < this.castle.top - 8; h += 3) test(K.x, h, K.z, K.r * .8, { k: 'donjon' }); for (const b of this.sim.b) if (b.kind !== 'mur') { const p = this.castle.parts[b.id]; for (let h = 1; h < p.h; h += 2) test(b.x, h, b.z, b.kind === 'porte' ? 2.4 : 2, { b }); } test(this.sim.flag.x, 3, this.sim.flag.z, 1.4, { k: 'drapeau' }); if (!best) return;
    if (best.e) return this.vie.touche(best.e); const V = this.vie, un = a => a[Math.random() * a.length | 0];
    if (best.m) { best.m.salut = 1.6; sfx.ordre(); const L = { mousquetaire: ['Mousquet chargé !', 'Je vois tout d’ici.'], tireur: ['Je ne rate jamais.'], cavalier: ['Mon cheval a faim !'], tambour: ['Ran tan plan !'], canon: ['Boulet prêt !'], mortier: ['Ça va faire boum !'], garde: ['Pour le Roi !'], sapeur: ['Ma hache est prête.'], grenadier: ['Touchez pas aux grenades !'] }[best.m.type] || []; return V.bulle(best.m, un([...L, ...L, 'À vos ordres, capitaine !', 'Rien à signaler !', 'Encore des pompes, capitaine !', 'On a faim !', 'Vive le capitaine !']), 2.3); }
    if (best.k) { sfx.clic(); if (best.k === 'donjon') V.bulle({ x: K.x, z: K.z }, 'Ton donjon', this.castle.top - 6); return this.ouvre(best.k); }
    const b = best.b; if (b.kind === 'porte') { sfx.grince(); V.bulle(b, un(['Halte ! Qui va là ?', 'Mot de passe ?', 'La porte est bien gardée.']), this.castle.parts[b.id].h + .5); } else { sfx.toc(); V.bulle(b, un(['Rien à l’horizon !', 'Je monte la garde.', 'Ouh, c’est haut !']), this.castle.parts[b.id].h + .5); }
  }
  free() { this.vie?.free(); super.free(); }
  update(dt, t) {
    if (this.or) this.or.children[0].material.opacity = .26 + Math.sin(t * 4) * .13; this.rig.update(dt); this.castle.tick(t); this.vie?.update(dt, t); this.light.tick(t); this.clock(t); const T = this.troops, A = this.armsOf[0]; T.begin(t);
    if (this.gele) { this.rings.visible = false; T.end(); this.puffs.update(dt, this.px); return; }
    const choix = this.pris ? new Set(this.lesPris()) : null; let ri = 0;
    this.men.forEach((m, i) => { let g = null; if (m.va) { m.dv += dt * m.vv; g = this.ou(m); if (!g) m.va = null; }
      if (choix?.has(m) && ri < 400) { const k = (UNITS[m.type].mount || UNITS[m.type].big ? 1.9 : 1) * (1 + Math.sin(t * 5) * .06), p = g || [m.x, m.y, m.z]; this.rings.setMatrixAt(ri++, (this.m4 ??= new THREE.Matrix4()).makeScale(k, 1, k).setPosition(p[0], p[1] + .12, p[2])); }
      if (g) { T.draw(m.type, this.armsOf[0]?.[m.type], g[0], g[1], g[2], g[3], this.team, { id: i, t, run: m.dv, speed: m.vv, atk: 9, cd: 9, aim: false, mel: false, fight: false, dead: -1 }); return; }
      if (m.salut > 0) m.salut -= dt; const ph = (t * .14 + i * .37 + (m.drill ? 0 : i * .11)) % 1, fight = (m.salut > 0 || m.drill && ph < .3) && !/tambour|canon|mortier|cava|drag/.test(m.type); T.draw(m.type, this.armsOf[m.own || 0]?.[m.type], m.x, m.y, m.z, m.yaw + Math.sin(t * .3 + i * 2) * (m.guet ? .9 : m.drill ? .05 : .22), this.teams[m.own || 0], { id: i, t, run: 0, speed: 0, atk: fight ? (m.salut > 0 ? 1.6 - m.salut : ph * 7) : 9, cd: 2.2, aim: fight, mel: false, fight, dead: -1 }); });
    this.rings.count = ri; this.rings.visible = ri > 0; this.rings.instanceMatrix.needsUpdate = true;
    // deux sentinelles font la ronde au pied des murs
    const S = this.castle.S + (this.me.plan ? 10.5 : 3), e = 2.6, q = S + e, marche = this.T.marche; for (const o of [0, .5]) { const u = ((t * .0085 + o) % 1) * 4, s = Math.floor(u), f = (u - s) * 2 - 1, P = [[f, 1], [1, -f], [-f, -1], [-1, f]][s], Y = [1.571, 3.1416, -1.571, 0][s], x = P[0] * q, z = P[1] * q, b = bord(x, z, S - 3), kk = b > 3.8 ? 1 - (b - 3.8) / Math.hypot(x, z) : 1; T.draw('mousquetaire', A.mousquetaire, x * kk, marche(x * kk, z * kk), z * kk, Y, this.team, { id: 900 + o * 2, t, run: t * 1.36, speed: 1.36, atk: 9, cd: 9, aim: false, dead: -1 }); }
    T.end();
    if (!this.me.plan && Math.random() < dt * 5) this.puffs.add(-this.castle.S + 5, 7.2, -this.castle.S * .4, { vx: .5, vy: 1.1, r: .4, grow: 2.4, a: .22, life: 4, c: '#cfc8bd', drag: .3 });
    this.puffs.update(dt, this.px);
  }
}

// ---------- La grande carte ----------
const cle = m => m.castle + JSON.stringify(m.flag) + (m.plan ? JSON.stringify(m.plan) : '');
const WATER = -3.4, NEAR = MOBILE ? 85 : 135, urls = new Map(), flagUrl = f => { const k = Object.values(f).join(); let u = urls.get(k); if (!u) { u = flagCanvas(f, 60, 45).toDataURL(); if (urls.size > 400) urls.clear(); urls.set(k, u); } return u; };
const MAXT = MOBILE ? 28 : 44, teinte = f => TINTS[/argent|sable/.test(f.a) ? (/argent|sable/.test(f.b) ? (/argent|sable/.test(f.t) ? 'ciel' : f.t) : f.b) : f.a][1];
/** Les terres des clans : une couche transparente posée sur le sol, avec une frontière lumineuse. */
function terres(geo) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { P: { value: Array.from({ length: MAXT }, () => new THREE.Vector3()) }, C: { value: Array.from({ length: MAXT }, () => new THREE.Color()) }, n: { value: 0 }, mine: { value: -1 }, t: { value: 0 }, haze: { value: HAZE } },
    vertexShader: `varying vec3 w;varying float z;void main(){w=position;w.y=max(w.y,${(-3.4).toFixed(1)}+.12)+.12;vec4 q=viewMatrix*vec4(w,1.);z=-q.z;gl_Position=projectionMatrix*q;}`,
    fragmentShader: `varying vec3 w;varying float z;uniform vec3 P[${MAXT}],C[${MAXT}],haze;uniform int n;uniform float t,mine;const float R=90.;void main(){vec2 p=w.xz+vec2(sin(w.z*.055)+sin(w.x*.031+w.z*.02),sin(w.x*.05)+sin(w.z*.037-w.x*.02))*3.2;float d=1e9;int k=-1;for(int i=0;i<${MAXT};i++){if(i>=n)break;float e=distance(p,P[i].xy);if(e<d){d=e;k=i;}}if(k<0||d>R)discard;float id=0.;vec3 c=vec3(0.);vec2 o=vec2(0.);for(int i=0;i<${MAXT};i++)if(i==k){id=P[i].z;c=C[i];}if(id<.5)discard;float e=R-d;for(int i=0;i<${MAXT};i++){if(i>=n)break;if(P[i].z!=id)e=min(e,(distance(p,P[i].xy)-d)*.5);}
      float aa=fwidth(e)+.001,l=smoothstep(0.,aa,e)*(1.-smoothstep(1.7,1.7+aa,e)),me=abs(id-mine)<.5?1.:0.;float a=.13+.42*exp(-e*.10)+me*.06*(.5+.5*sin(e*.22-t*1.4)),in2=smoothstep(.75,.75+aa,e);vec3 q=c*1.25;q=mix(q,mix(vec3(1.,.88,.55),c*1.5,in2),l);a=mix(a,.96,l);gl_FragColor=vec4(q,a*(1.-smoothstep(330.,640.,z)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }); m.userData.own = true; const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = 1; return o;
}
/** Grande flèche courbe d'un château vers la cible d'un assaut. */
function fleche(a, b, y0, y1, color) {
  const dx = b.x - a.x, dz = b.z - a.z, D = Math.hypot(dx, dz) || 1, ux = dx / D, uz = dz / D, r0 = 30, r1 = 44, n = 40, P = [], U = [], I = [], L = D - r0 - r1; if (L < 10) return null; for (let i = 0; i <= n; i++) { const k = i / n, tip = k > .86, w = tip ? 7.5 * (1 - k) / .14 + .01 : 1.5 + k * 1.3, s = r0 + L * k, y = y0 + (y1 - y0) * k + 9 + Math.sin(k * Math.PI) * Math.min(46, D * .2); for (const q of [-1, 1]) { P.push(a.x + ux * s - uz * w * q, y, a.z + uz * s + ux * w * q); U.push(q * .5 + .5, k * L / 12); } if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: time, c: { value: new THREE.Color(color) } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float uT;uniform vec3 c;void main(){float e=abs(u.x-.5)*2.,v=fract(u.y+e*.45-uT*1.3),b=smoothstep(.40,.46,v)*(1.-smoothstep(.94,1.,v)),r=smoothstep(.80,.9,e);gl_FragColor=vec4(mix(c*(.75+.75*b),vec3(1.,.82,.42),r*.9),.78+.2*max(b,r));\n#include <colorspace_fragment>\n}' }); m.userData.own = true; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; return o;
}
export class MapScene extends Stage {
  /** info = { clans: [liste publique], rallies: [assauts préparés par mon clan] } */
  constructor(R, map, onPick, root, info = {}) {
    super(R); this.root = root; this.tags = new Map(); this.light = daylight(this.scene, { span: MOBILE ? 130 : 180, fog: [210, 600], far: 420 }); this.onPick = onPick; this.items = new Map(); this.span = 760; this.sel = null;
    const me = map.find(m => m.me) || { x: 0, z: 0 }, ami = map.filter(m => m.on !== undefined && !m.me).sort((a, b) => b.on - a.on || Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];   // on regarde vers le joueur le plus proche
    this.rig = new Rig(this.cam, R.domElement, { x: me.x, z: me.z, dist: innerWidth < innerHeight ? 235 : 185, yaw: ami ? Math.atan2(me.x - ami.x, me.z - ami.z) + (innerWidth < innerHeight ? .12 : .5) : .35, pitch: .62, min: 42, max: 330, pmin: .28, pmax: 1.3, lim: 0, tap: (x, y) => this.pick(x, y) }); this.rig.floor = (x, z) => this.h(x, z);
    const g = new THREE.PlaneGeometry(this.span, this.span, 180, 180).rotateX(-Math.PI / 2); this.camp = new Campagne(this.scene, this.span); this.ground = new THREE.Mesh(g, groundMat('roche', 1, this.camp)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); this.base = g.attributes.position.array.slice(); this.ground.receiveShadow = true; this.ground.frustumCulled = false; this.scene.add(this.ground); this.lands = terres(g); this.scene.add(this.lands); this.arrows = new THREE.Group(); this.scene.add(this.arrows); this.puffs = new Puffs(this.scene, 120);
    const wm = eauMat();
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(this.span, this.span).rotateX(-Math.PI / 2), wm); this.water.position.y = WATER; this.water.receiveShadow = true; this.scene.add(this.water);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(37, 39.5, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe3a0', transparent: true, opacity: .9, depthWrite: false, toneMapped: false })); this.ring.material.userData.own = true; this.ring.visible = false; this.scene.add(this.ring);
    this.set(map, info);
  }
  raw(x, z) { const v = fbm(x * .0085 + 200, z * .0085 + 200, 4) - .46; return v * 52 + (v > .12 ? (v - .12) * 70 : 0); }
  h(x, z) { // relief, aplani autour des châteaux
    let k = 1; for (const m of this.near || []) { const dx = x - m.x, dz = z - m.z; if (dx > 84 || dx < -84 || dz > 84 || dz < -84) continue; const d = Math.sqrt(dx * dx + dz * dz); if (d < 84) k = Math.min(k, sm(50, 84, d)); } return k ? this.raw(x, z) * k : 0;
  }
  set(map, { clans = [], rallies = [], menace = null } = {}) { this.menace = menace; const at = m => `${m.id},${m.x},${m.z},${m.castle},${m.clan || ''}`, k = map.map(at).join(';'); this.map = map; this.byId = new Map(map.map(m => [m.id, m])); this.clans = new Map(clans.map((c, i) => [c.id, { ...c, i: i + 1, col: teinte(c.flag) }])); this.rallies = rallies; if (k !== this.shape) { this.shape = k; this.dirty = true; } else if (this.near) this.refresh(); this.war(); if (this.sel) this.select(this.sel); }
  /** Mise à jour légère : seulement les drapeaux, les boucliers et les frontières. */
  refresh() { this.near = this.near.map(m => this.byId.get(m.id)).filter(Boolean); for (const it of this.items.values()) it.m = this.byId.get(it.m.id) || it.m; if (this.near.some(m => this.items.get(m.id)?.key !== cle(m))) this.dirty = true; this.borders(); }
  borders() { const u = this.lands.material.uniforms, L = this.near.slice().sort((a, b) => (a.x - this.cx) ** 2 + (a.z - this.cz) ** 2 - (b.x - this.cx) ** 2 - (b.z - this.cz) ** 2).slice(0, MAXT); u.n.value = L.length; u.mine.value = this.clans.get(this.map.find(m => m.me)?.clan)?.i ?? -1; L.forEach((m, i) => { const c = m.clan && this.clans.get(m.clan); u.P.value[i].set(m.x, m.z, c ? c.i : 0); u.C.value[i].set(c ? c.col : '#000'); }); this.lands.visible = L.some(m => m.clan); }
  /** Les flèches des assauts en préparation. */
  war() { const k = JSON.stringify([this.menace?.by, this.rallies.map(r => [r.target, r.parts.map(p => p.id)])]); if (k === this.wk) return; this.wk = k; for (const o of [...this.arrows.children]) dispose(o); if (this.menace) { const a = this.byId.get(this.menace.by), b = this.map.find(m => m.me), o = a && b && fleche(a, b, 0, 0, '#ff3b2a'); if (o) this.arrows.add(o); } for (const r of this.rallies) { const b = this.byId.get(r.target); if (!b) continue; for (const p of r.parts) { const a = this.byId.get(p.id), o = a && fleche(a, b, 0, 0, '#d42a3f'); if (o) this.arrows.add(o); } } }
  select(id) { this.sel = id; const m = this.map.find(q => q.id === id); this.ring.visible = !!m; if (m) { this.ring.position.set(m.x, .6, m.z); this.big = m.fort ? 1.42 : 1; } }
  /** La caméra vole jusqu'à un château et le met en valeur. */
  show(id) { const m = this.map.find(q => q.id === id); if (!m) return null; this.rig.go(m.x, m.z, m.fort ? 185 : 128); this.rig.g.pitch = .5; this.select(id); return m; }
  rebuild() {
    this.dirty = false; const q = 40, cx = this.cx = Math.round(this.rig.x / q) * q, cz = this.cz = Math.round(this.rig.z / q) * q, half = this.span / 2; this.near = this.map.filter(m => Math.abs(m.x - cx) < half + 70 && Math.abs(m.z - cz) < half + 70);
    const g = this.ground.geometry, p = g.attributes.position, col = g.attributes.color, uv = g.attributes.uv, b = this.base;
    for (let i = 0; i < p.count; i++) {
      const x = b[i * 3] + cx, z = b[i * 3 + 2] + cz, y = this.h(x, z); p.setXYZ(i, x, y, z); uv.setXY(i, (x % 1200) / 8, (z % 1200) / 8); let near = 1e9; for (const m of this.near) { const d = (x - m.x) ** 2 + (z - m.z) ** 2; if (d < near) near = d; } near = Math.sqrt(near);
      let sec = noise(x * .02 + 9, z * .02) * .6 - .15, ter = 0, ro = 0; if (y < WATER + 1.6) ter = sm(WATER + 1.6, WATER + .4, y); if (near < 46) ter = Math.max(ter, sm(46, 24, near) * .5);
      col.setXYZ(i, Math.max(0, sec), ter, ro);
    }
    g.computeVertexNormals(); g.computeBoundingSphere(); const nn = g.attributes.normal; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 3) col.setZ(i, Math.max(sm(.90, .78, nn.getY(i)) * sm(3, 6, y), sm(17, 24, y) * .7)); }
    p.needsUpdate = col.needsUpdate = uv.needsUpdate = true; this.water.position.set(cx, WATER, cz);
    this.camp.refaire(cx, cz, this.map, this.near, (x, z) => this.h(x, z), WATER);
    if (this.forest) dispose(this.forest); const L = [], C = 7.2, n = Math.floor(half / C), cap = MOBILE ? 1300 : 3600, cells = []; for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) cells.push([i, j, i * i + j * j]); cells.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of cells) { if (L.length >= cap) break; const X = Math.round(cx / C) + i, Z = Math.round(cz / C) + j, r = rnd(X * 7919 + Z * 104729), x = (X + r()) * C, z = (Z + r()) * C, f = fbm(x * .013 + 70, z * .013, 3); if (f < .475 + r() * .05 && r() > .035) continue; if (this.near.some(m => (m.x - x) ** 2 + (m.z - z) ** 2 < 56 * 56) || this.camp.quoi(x, z)) continue; const y = this.h(x, z); if (y < WATER + .9 || y > 15) continue; const o = noise(x * .02, z * .02); L.push({ x, z, y: y - .3, s: .95 + r() * .75, k: y > 5.5 || o > .64 ? 1 : r() < .09 ? 2 : 0, far: (x - cx) ** 2 + (z - cz) ** 2 > NEAR * NEAR }); }
    this.forest = trees(L, !MOBILE); this.scene.add(this.forest);
    const live = new Set(this.near.map(m => m.id)); for (const [id, it] of this.items) if (!live.has(id)) { it.c.free(); dispose(it.c.G); this.items.delete(id); }
    for (const m of this.near) { const key = cle(m); let it = this.items.get(m.id); if (it && it.key !== key) { it.c.free(); dispose(it.c.G); it = null; } if (!it) { const k = buildCastle(m.castle, m.flag, { low: true, plan: m.plan }), a = tourne(m); k.G.position.set(m.x, .05, m.z); k.G.rotation.y = a; k.G.scale.setScalar(1.18); this.scene.add(k.G);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(k.S * 1.75, 32, 16, 0, 6.2832, 0, 1.5708), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 n,v,p;void main(){p=position;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 n,v,p;uniform float t;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.4);float b=.10*smoothstep(.96,1.,sin(p.y*.55-t*1.6));gl_FragColor=vec4(1.,.86,.52,f*.6+b+.03);}' })); dome.material.userData.own = true; k.G.add(dome); it = { c: k, key, dome }; this.items.set(m.id, it); } it.m = m; }
    this.light.aim(cx, cz); this.borders();
  }
  pick(sx, sy) { let best = null, bd = 70; for (const m of this.near || []) { const p = this.screen(m.x, 6, m.z), d = Math.hypot(p.x - sx, p.y - sy), r = Math.max(34, this.px * 22 / this.rig.dist / Math.min(2, devicePixelRatio)); if (p.ok && d < r && d < bd + r) { bd = d; best = m; } } this.select(best?.id); this.onPick(best); }
  update(dt, t) {
    this.rig.update(dt); if (this.dirty || Math.abs(this.rig.x - this.cx) > 70 || Math.abs(this.rig.z - this.cz) > 70) this.rebuild();
    this.light.tick(t); this.clock(t); const now = Date.now(); for (const it of this.items.values()) { it.dome.visible = it.m.shieldUntil > now && !it.m.npc; it.dome.material.uniforms.t.value = t; it.c.G.scale.y = it.m.npc && it.m.shieldUntil > now ? .5 : 1.18; }
    for (const [id, d] of this.tags) if (!this.items.has(id)) { d.remove(); this.tags.delete(id); }
    for (const [id, it] of this.items) { const m = it.m; let d = this.tags.get(id); if (!d) { d = document.createElement('div'); d.append(document.createElement('img'), document.createElement('em'), document.createElement('span')); d.firstChild.alt = ''; this.tags.set(id, d); this.root.append(d); } const far = Math.hypot(m.x - this.rig.x, m.z - this.rig.z) > 330, k = JSON.stringify(m.flag); if (d.k !== k) { d.k = k; d.firstChild.src = flagUrl(m.flag); } if (d.lastChild.textContent !== m.name) d.lastChild.textContent = m.name; const cl = !m.fort && m.clan && this.clans.get(m.clan), tg = cl ? cl.tag : m.rang ? RANGS[m.rang].name : '', E = d.children[1]; if (E.textContent !== tg) E.textContent = tg; E.hidden = !tg; E.style.background = cl ? cl.col : m.rang ? { nul: '#3f7d3a', moyen: '#b8741a', fort: '#8e1f86' }[m.rang] : ''; d.className = (m.me ? 'me' : m.fort ? 'fort' + (m.ally ? ' ally' : '') : m.ally && !m.npc ? 'ally' : m.friend ? 'ami' : m.npc && !m.clan ? 'npc' : '') + (m.on === undefined ? '' : m.on ? ' vrai la' : ' vrai') + (m.besieged ? ' war' : '') + (id === this.sel ? ' sel' : ''); const p = this.screen(m.x, it.c.top * 1.18 + 4, m.z); d.hidden = far || !p.ok; d.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; }
    this.lands.material.uniforms.t.value = t; if (this.ring.visible) this.ring.scale.setScalar(this.big * (1 + Math.sin(t * 4) * .025));
    for (const it of this.items.values()) if (it.m.besieged && Math.random() < dt * 9) { const a = Math.random() * 6.28, r = it.c.S * (.4 + Math.random() * .7), x = it.m.x + Math.cos(a) * r, z = it.m.z + Math.sin(a) * r, f = Math.random() < .3; this.puffs.add(x, f ? 3 : 6, z, f ? { r: 2.4, grow: 1.5, a: .95, life: .25, c: '#ffb347' } : { vx: 1.4, vy: 5, r: 1.8, grow: 3.2, a: .5, life: 3.4, drag: .3, c: Math.random() < .5 ? '#3a342e' : '#8d857a' }); } this.puffs.update(dt, this.px);
  }
  free() { this.camp.free(); this.root.replaceChildren(); for (const it of this.items.values()) it.c.free(); super.free(); }
}
