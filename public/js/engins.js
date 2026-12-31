// Les engins de siège : le bélier sur ses 4 roues et les échelles. Chaque pièce est dessinée d'un seul coup pour toute l'armée.
import { THREE, Kit, M, mat } from './gfx.js';

const BOIS = '#8f6d45', CLAIR = '#a98455', FONCE = '#5f452b', FER = '#6d6f74', CUIR = '#6a4a30';
const PIECES = {
  /** Le châssis : longerons, montants et toit de planches couvert de peaux mouillées. L'avant est vers +z. */
  caisse() {
    const k = new Kit(); for (const s of [-1, 1]) { k.box(.2, .24, 4.3, s * .84, .74, 0, 'bois', FONCE); k.box(.14, .14, 4.5, s * .98, 1.98, 0, 'bois', BOIS); for (const z of [-1.95, 0, 1.95]) k.box(.17, 1.3, .17, s * .88, 1.42, z, 'bois', BOIS); k.box(.1, .1, 2.1, s * .9, 1.4, -.98, 'bois', CLAIR, 0, .62); k.box(.1, .1, 2.1, s * .9, 1.4, .98, 'bois', CLAIR, 0, -.62); }
    for (const z of [-1.95, -.65, .65, 1.95]) k.box(1.86, .16, .16, 0, .74, z, 'bois', FONCE); for (const z of [-1.95, 1.95]) { k.box(1.9, .15, .15, 0, 1.98, z, 'bois', BOIS); k.box(.13, .95, .13, 0, 2.4, z, 'bois', BOIS); } k.box(.16, .16, 4.7, 0, 2.86, 0, 'bois', FONCE);
    const r = (i, n = 7) => 4.7 / n * (i + .5) - 2.35; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) k.box(1.48, .07, .64, s * .6, 2.44 + (i % 3) * .008, r(i), 'bois', i % 2 ? CLAIR : BOIS, 0, 0, -s * .72);
    for (const s of [-1, 1]) for (const z of [-1.5, .1, 1.55]) k.box(1.3, .05, 1.35, s * .62, 2.5, z, 'plat', z ? CUIR : '#7b5a3b', 0, 0, -s * .72);   // peaux contre le feu
    for (const z of [-1.95, 1.95]) for (const s of [-1, 1]) k.box(.24, .3, .05, s * .86, .74, z + .22 * Math.sign(z), 'metal', FER); for (const z of [-1.35, 1.35]) k.cyl(.075, .075, 2.3, 0, .56, z, 'metal', FER, 8, 0, Math.PI / 2);
    return k;
  },
  /** Le tronc, pendu à ses cordes, avec sa tête en fer (ou en bronze). */
  tronc(tete = FER) {
    const k = new Kit(); k.cyl(.27, .31, 5, 0, 1.34, .1, 'bois', '#7d5c3b', 14, Math.PI / 2); k.cyl(.36, .33, .62, 0, 1.34, 2.72, 'metal', tete, 14, Math.PI / 2); k.cyl(.16, .36, .4, 0, 1.34, 3.22, 'metal', tete, 14, Math.PI / 2);
    for (const z of [-2, -.9, .3, 1.6]) k.cyl(.33, .33, .1, 0, 1.34, z, 'metal', '#55565b', 14, Math.PI / 2); for (const z of [-1.4, 1.1]) for (const s of [-1, 1]) k.cyl(.028, .028, 1.1, s * .2, 1.95, z, 'uni', '#b99f6e', 5, 0, s * .2); return k;
  },
  bronze() { return PIECES.tronc('#a9793a'); },
  roue() {
    const k = new Kit(); k.add(new THREE.TorusGeometry(.5, .075, 6, 22), M(0, 0, 0, 0, Math.PI / 2), 'bois', FONCE); k.add(new THREE.TorusGeometry(.565, .035, 5, 22), M(0, 0, 0, 0, Math.PI / 2, 0, 1, 1, 2.2), 'metal', '#4c4d52'); k.cyl(.13, .13, .28, 0, 0, 0, 'bois', BOIS, 10, 0, Math.PI / 2); k.cyl(.06, .06, .36, 0, 0, 0, 'metal', FER, 8, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) k.box(.07, .98, .1, 0, 0, 0, 'bois', CLAIR, 0, i * Math.PI / 4); return k;
  },
  /** Une échelle de 6 mètres, pied en bas. */
  echelle() { const k = new Kit(); for (const s of [-1, 1]) k.box(.085, 6, .1, s * .27, 3, 0, 'bois', BOIS); for (let i = 0; i < 15; i++) k.cyl(.034, .034, .58, 0, .3 + i * .39, 0, 'bois', CLAIR, 6, 0, Math.PI / 2); for (const y of [.55, 5.5]) k.box(.66, .07, .13, 0, y, 0, 'bois', FONCE); return k; }
};
const geos = {}, GEO = n => geos[n] ??= (() => { const k = PIECES[n](); return Object.keys(k.by).map(m => { const g = k.geo(m); g.computeBoundingSphere(); return [g, mat(m)]; }); })();
const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _u = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), smooth = k => k * k * (3 - 2 * k);
/** Balancement du bélier selon le temps depuis le dernier coup (s) : il recule doucement, puis part d'un coup. */
export const elan = t => t > 2.9 ? 0 : t < 1.9 ? .75 - 1.55 * smooth(t / 1.9) : t < 2.35 ? -.8 + 1.55 * ((t - 1.9) / .45) ** 2 : .75 * Math.max(0, 1 - (t - 2.35) / .5);

export class Engins {
  constructor(scene, max = 24) { this.G = new THREE.Group(); scene.add(this.G); this.max = max; this.lots = new Map(); }
  add(n, m) {
    let L = this.lots.get(n); if (!L) { const cap = n === 'roue' ? this.max * 4 : this.max; L = { n: 0, cap, M: GEO(n).map(([g, t]) => { const i = new THREE.InstancedMesh(g, t, cap); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.userData.garde = true; this.G.add(i); return i; }) }; this.lots.set(n, L); }
    if (L.n >= L.cap) return; for (const i of L.M) i.setMatrixAt(L.n, m); L.n++;
  }
  begin() { for (const L of this.lots.values()) L.n = 0; }
  end() { for (const L of this.lots.values()) for (const i of L.M) { i.count = L.n; i.visible = L.n > 0; i.instanceMatrix.needsUpdate = true; } }
  /** m = position du bélier ; o = { run, atk, dead } comme pour un soldat. */
  belier(m, arm, o) {
    const mort = o.dead >= 0, k = mort ? Math.min(1, o.dead * 1.6) : 0; _b.copy(m); if (mort) _b.multiply(_a.makeRotationZ(.2 * k)).multiply(_a.makeTranslation(0, -.2 * k, 0)); this.add('caisse', _b);
    for (let i = 0; i < 4; i++) { const x = i % 2 ? 1.12 : -1.12, z = i < 2 ? 1.35 : -1.35; _a.makeRotationX(o.run / .57 + i); _a.setPosition(x, .57, z); if (mort && i === 1) _a.multiply(_b.makeRotationZ(1.2 * k)).setPosition(x + .7 * k, .57 - .4 * k, z); this.add('roue', _a.premultiply(m)); }
    _b.copy(m).multiply(_a.makeTranslation(0, mort ? -.7 * k : 0, mort ? 0 : elan(o.atk))); if (mort) _b.multiply(_a.makeRotationX(.12 * k)); this.add(arm === 'tete' ? 'bronze' : 'tronc', _b);
  }
  /** Une échelle du point (x,y,z) vers (X,Y,Z) ; sa longueur s'adapte à la hauteur du mur. */
  echelle(x, y, z, X, Y, Z) { _u.set(X - x, Y - y, Z - z); const l = _u.length(); _u.divideScalar(l || 1); const w = Math.hypot(X - x, Z - z); _q.setFromUnitVectors(UP, _u); if (w > .01) { const r = this._r ??= new THREE.Vector3(), f = this._f ??= new THREE.Vector3(); r.set(-(Z - z) / w, 0, (X - x) / w); f.crossVectors(r, _u); _a.makeBasis(r, _u, f); _q.setFromRotationMatrix(_a); } this.add('echelle', _b.compose(_p.set(x, y, z), _q, _s.set(1, l / 6, 1))); }
  /** Portée sur l'épaule d'un homme qui marche dans la direction yaw. */
  portee(x, y, z, yaw) { const s = Math.sin(yaw), c = Math.cos(yaw), ox = x - c * .3, oz = z + s * .3; this.echelle(ox - s * 2.7, y + 1.36, oz - c * 2.7, ox + s * 3.1, y + 1.62, oz + c * 3.1); }
  free() { for (const L of this.lots.values()) for (const i of L.M) i.dispose(); this.G.removeFromParent(); this.lots.clear(); }
}
