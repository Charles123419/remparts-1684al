// Boîte à outils 3D : textures dessinées par le code, ciel, lumière, particules, caméra.
import * as THREE from 'three';
export { THREE };
export const MOBILE = matchMedia('(pointer:coarse)').matches;

export function rnd(seed) { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, wrap = 0) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = n => wrap ? ((n % wrap) + wrap) % wrap : n;
  const a = h2(w(X), w(Y)), b = h2(w(X + 1), w(Y)), c = h2(w(X), w(Y + 1)), d = h2(w(X + 1), w(Y + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, y, o = 4, wrap = 0) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y, wrap); x *= 2; y *= 2; wrap *= 2; a *= .5; } return s; };

// ---------- Images : pierre, bois, toits, sols, ciel, arbres (préparées dans atelier/) ----------
if (window.REMPARTS_SEUL) THREE.DefaultLoadingManager.setURLModifier(window.REMPARTS_SEUL);
export let R3 = null; export const setRenderer = r => { R3 = r; };
export const time = { value: 0 };
/** Fichier de formes. La démo solo le range en texte (base64), car son hébergeur ne sert pas toujours les .bin. */
export async function forme(n) { const ok = r => { if (!r.ok) throw new Error('fichier manquant : ' + n); return r; }; if (!window.REMPARTS_DEMO || window.REMPARTS_SEUL) return ok(await fetch(`art/${n}.bin`)).arrayBuffer(); const b = atob((await ok(await fetch(`art/${n}.b64.json`)).json()).b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; }
const ART = {}; let loading = null;
export function loadDecor(on = () => {}) {
  return loading ??= (async () => {
    const L = ['taille_c', 'taille_n', 'taille_o', 'moellon_c', 'moellon_n', 'moellon_o', 'ardoise_c', 'ardoise_n', 'ardoise_o', 'tuile_c', 'tuile_n', 'tuile_o', 'bois_c', 'bois_n', 'bois_o', 'crepi_c', 'crepi_n', 'herbe_c', 'herbe_n', 'terre_c', 'terre_n', 'pave_c', 'pave_n', 'roche_c', 'ciel', 'arbres'], tl = new THREE.TextureLoader(); let k = 0; const n = L.length + 2, tick = p => p.then(v => { on(++k / n); return v; });
    await Promise.all([...L.map(f => tick(tl.loadAsync(`art/${f}.webp`)).then(t => { if (!/_[no]$/.test(f)) t.colorSpace = THREE.SRGBColorSpace; if (f === 'ciel') { t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } else if (f !== 'arbres') { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.anisotropy = MOBILE ? 3 : 8; ART[f] = t; })),
      tick(fetch('art/arbres.json').then(r => r.json())).then(j => { ART.J = j; }), tick(forme('arbres')).then(b => { ART.B = b; })]);
  })().catch(e => { loading = null; throw e; });
}
export const art = k => ART[k];
const SCALE = { pierre: 4, moellon: 4, ardoise: 4, tuile: 4, bois: 1.7, crepi: 3, terre: 6, pave: 4, gravat: 4 }, FILE = { pierre: 'taille', gravat: 'taille' };
/** Le temps qui passe : traînées de pluie, mousse au pied et sur les rebords, lichen, pierres plus chaudes ou plus froides.
 *  force = [contraste des taches, hauteur de la salissure, quantité de mousse, quantité de traînées] */
const patine = (m, force) => { m.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 pWp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\npWp=instanceMatrix*pWp;\n#endif\nvWp=(modelMatrix*pWp).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;
    float hs(vec2 p){p=fract(p*vec2(.1234,.4562));p+=dot(p,p+45.32);return fract(p.x*p.y*95.43);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}`).replace('#include <map_fragment>', `#include <map_fragment>
    ${force[5] ? 'float lp=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(diffuseColor.rgb,lp*vec3(1.03,1.,.93),.42);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.235,.215,.18),smoothstep(.24,.05,lp)*.85);' : ''}
    float gros=dot(texture2D(map,vMapUv*.137+.31).rgb,vec3(.333));float fin=dot(texture2D(map,vMapUv*.041+.7).rgb,vec3(.333));float tache=clamp((gros*.6+fin*.4)*${force[0]},.55,1.45);diffuseColor.rgb*=mix(1.,tache,.6);
    vec3 nw=normalize(cross(dFdx(vWp),dFdy(vWp)));vec2 tg=normalize(vec2(-nw.z,nw.x)+1e-4);vec2 q=vec2(dot(vWp.xz,tg),vWp.y);float haut=smoothstep(.55,.9,abs(nw.y));if(haut>.5)q=vWp.xz;
    float g1=vn(q*vec2(.33,.4)),g2=vn(q*vec2(1.1,1.3)+7.),g3=vn(q*5.3+3.);diffuseColor.rgb*=mix(vec3(.86,.89,.94),vec3(1.1,1.04,.93),g1*.7+g2*.3);
    float coule=smoothstep(.50,.86,vn(vec2(q.x*2.6,q.y*.17))*.75+g3*.25)*(1.-haut);diffuseColor.rgb*=1.-coule*${force[3]};
    float pied=smoothstep(-.2,${force[1]},vWp.y+(g2-.5)*1.6+(tache-1.)*1.6);diffuseColor.rgb*=mix(vec3(.52,.53,.44),vec3(1.),pied);
    float ms=smoothstep(.46,.72,g2*.55+g3*.45+(1.-pied)*.16+haut*.12)*max((1.-pied)*.95,haut*.62)*${force[2]};diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.150,.052)*(.6+g3*.9),ms);
    float li=smoothstep(.74,.82,vn(q*3.1+19.))*smoothstep(.45,.6,g1)*(.4+g3)*${force[4] || '.30'};diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.50,.36),li);
    float dv=length(vViewPosition);diffuseColor.rgb*=1.+(vn(q*17.)*.6+vn(q*46.)*.4-.5)*.34*smoothstep(60.,8.,dv);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=max(roughnessFactor,.72);'); }; m.customProgramCacheKey = () => 'patine' + force; return m; };
export const mats = {};
export function mat(k) {
  return mats[k] ??= (() => {
    const o = { vertexColors: true, roughness: .95, metalness: 0 };
    if (k === 'metal') return new THREE.MeshStandardMaterial({ ...o, roughness: .42, metalness: .8 });
    if (k === 'uni') return new THREE.MeshStandardMaterial(o); if (k === 'plat') return new THREE.MeshStandardMaterial({ ...o, side: THREE.DoubleSide });
    if (k === 'lueur') return new THREE.MeshBasicMaterial({ vertexColors: true });
    const f = FILE[k] || k, t = { map: ART[f + '_c'], normalMap: ART[f + '_n'] }; if (ART[f + '_o'] && !MOBILE) Object.assign(t, { roughnessMap: ART[f + '_o'], aoMap: ART[f + '_o'], roughness: 1 });
    const m = new THREE.MeshStandardMaterial({ ...o, ...t }); if (k === 'pierre' || k === 'moellon' || k === 'gravat') { m.normalScale.setScalar(.72); m.aoMapIntensity = .55; return patine(m, k === 'gravat' ? ['1.9', '-.1', '.12', '.1', '.1', 1] : k === 'pierre' ? ['2.35', '2.2', '1.', '.38', '.34', 1] : ['3.4', '1.9', '1.', '.34', '.30', 1]); } if (k === 'crepi') return patine(m, ['2.1', '1.1', '.35', '.22']); if (k === 'tuile' || k === 'ardoise') return patine(m, [k === 'tuile' ? '3.2' : '3.6', '.1', '.55', '.26', '.05']); if (k === 'bois') { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat lb=dot(diffuseColor.rgb,vec3(.35,.45,.2));diffuseColor.rgb=mix(diffuseColor.rgb,lb*vec3(1.10,1.,.86),.60)*1.75;'); }; m.customProgramCacheKey = () => 'boisgris'; } return m;
  })();
}

// ---------- Assemblage de formes : tout ce qui partage une matière devient un seul maillage ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
export class Kit {
  constructor() { this.by = {}; }
  /** uvs = [répétitions en u, en v] pour garder le plaquage de la forme (cylindres, cônes) ; sinon l'image est projetée selon l'orientation. `sw` : fibres du bois à la verticale. */
  add(geo, m, k, color = 0xffffff, uvs = null, sw = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m || _m.identity());
    if (m && m.determinant() < 0) { const p = g.attributes; for (const a of [p.position, p.normal]) for (let i = 0; i < a.count; i += 3) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, x, y, z); } }
    (this.by[k] ??= []).push({ g, c: _c.set(color).toArray(), uvs, sw }); return this;
  }
  box(w, h, d, x, y, z, k, color, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), M(x, y, z, rx, ry, rz), k, color, null, k === 'bois' && h > w && h > d); }
  cyl(r1, r2, h, x, y, z, k, color, seg = 14, rx = 0, rz = 0) { const e = SCALE[k]; return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), M(x, y, z, rx, 0, rz), k, color, e && [Math.max(.25, Math.round(6.283 * Math.max(r1, r2) / e * 4) / 4), h / e], k === 'bois'); }
  cone(r, h, x, y, z, k, color, seg = 20, ry = 0) { const e = SCALE[k] || 4; return this.add(new THREE.ConeGeometry(r, h, seg, 3), M(x, y, z, 0, ry), k, color, seg > 6 ? [Math.max(1, Math.round(6.283 * r / e)), Math.hypot(r, h) / e] : null); }
  /** Pan de toit ou de mur : a→b en bas, c→d en haut ; l'image suit la pente. */
  quad(a, b, c, d, k, color) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), e = SCALE[k] || 4, u = B.clone().sub(A).normalize(), n = new THREE.Vector3().crossVectors(u, new THREE.Vector3(...(d || c)).sub(A)).normalize(), v = new THREE.Vector3().crossVectors(n, u), P = [], N = [], U = [], q = new THREE.Vector3();
    for (const p of d ? [a, b, c, a, c, d] : [a, b, c]) { P.push(...p); N.push(n.x, n.y, n.z); q.set(...p).sub(A); U.push((q.dot(u) + A.dot(u)) / e, q.dot(v) / e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return this.add(g, null, k, color, [1, 1]);
  }
  /** Profil tourné autour d'un axe vertical : pts = [[rayon, hauteur], …] de bas en haut. */
  lathe(pts, x, y, z, k, color, seg = 24, flat = false, ry = 0) {
    const e = SCALE[k] || 4, L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); let R = 0; for (let i = 1; i < pts.length; i++) R += (pts[i][0] + pts[i - 1][0]) / 2 * (L[i] - L[i - 1]); R /= L[L.length - 1] || 1; const rep = Math.max(1, Math.round(6.283 * R / e)), P = [], N = [], U = [];
    const pt = (i, j) => { const a = j / seg * 6.28318; return [Math.sin(a) * pts[i][0], pts[i][1], Math.cos(a) * pts[i][0]]; }, A = new THREE.Vector3(), B = new THREE.Vector3();
    for (let i = 0; i < pts.length - 1; i++) { const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1, nr = dy / l, ny = -dr / l; for (let j = 0; j < seg; j++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { P.push(...pt(i + a, j + b)); const t = (flat ? j + .5 : j + b) / seg * 6.28318; N.push(Math.sin(t) * nr, ny, Math.cos(t) * nr); U.push((j + b) / seg * rep, L[i + a] / e); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return this.add(g, M(x, y, z, 0, ry), k, color, [1, 1]);
  }
  /** Ajoute une autre boîte de formes, déplacée. */
  put(o, m) { for (const k in o.by) for (const p of o.by[k]) (this.by[k] ??= []).push({ ...p, g: p.g.clone().applyMatrix4(m) }); return this; }
  geo(k, uv = SCALE[k] || 4) {
    const L = this.by[k]; let n = 0; for (const p of L) n += p.g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0;
    for (const { g, c, uvs, sw } of L) {
      const p = g.attributes.position, q = g.attributes.normal, w = g.attributes.uv;
      for (let i = 0; i < p.count; i++, o++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = i - i % 3, ax = Math.abs(q.getX(t) + q.getX(t + 1) + q.getX(t + 2)), ay = Math.abs(q.getY(t) + q.getY(t + 1) + q.getY(t + 2)), az = Math.abs(q.getZ(t) + q.getZ(t + 1) + q.getZ(t + 2));
        P.set([x, y, z], o * 3); N.set([q.getX(i), q.getY(i), q.getZ(i)], o * 3); C.set(c, o * 3); if (uvs) { const a = w.getX(i) * uvs[0], b = w.getY(i) * uvs[1]; U.set(sw ? [b * uv / 1.7, a] : [a, b], o * 2); continue; }
        const u = ay > ax && ay > az ? [x / uv, z / uv] : ax > az ? [z / uv, y / uv] : [x / uv, y / uv]; U.set(sw ? [u[1], u[0]] : u, o * 2);
      }
      g.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    return g;
  }
  build(shadow = true) { const G = new THREE.Group(); for (const k in this.by) { const m = new THREE.Mesh(this.geo(k), mat(k)); m.castShadow = m.receiveShadow = shadow; G.add(m); } return G; }
}
export function dispose(o) { o.traverse(c => { if (!c.userData.garde) c.geometry?.dispose(); if (c.material?.userData.own) c.material.dispose(); c.dispose?.(); }); o.removeFromParent(); }

// ---------- Ciel et lumière d'une fin d'après-midi ----------
export const SUN = new THREE.Vector3(-.62, .52, .6).normalize(), HAZE = new THREE.Color().setRGB(.56, .60, .60);
const skyMat = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ciel: { value: ART.ciel }, dec: { value: .601 - Math.atan2(SUN.z, SUN.x) / 6.28318 }, haze: { value: HAZE }, env: { value: 0 }, teinte: { value: new THREE.Color(1, 1, 1) }, gris: { value: 0 } },
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform sampler2D ciel;uniform float dec,env,gris;uniform vec3 haze,teinte;void main(){vec3 v=normalize(d);float h=asin(clamp(v.y,-1.,1.))/1.5708;vec3 c=texture2D(ciel,vec2(atan(v.z,v.x)/6.28318+dec,max(h*.93+.07,.07))).rgb;c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.62,.66,.7),gris)*teinte;c=mix(haze,c,smoothstep(-.01,.13+gris*.12,h));if(env>.5&&v.y<0.)c=mix(haze*.7,vec3(.13,.125,.065),smoothstep(0.,.25,-v.y));gl_FragColor=vec4(c*mix(1.,1.15,env),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
let envTex = null;
export function environment() { if (envTex || !R3) return envTex; const s = new THREE.Scene(), m = skyMat(); m.uniforms.env.value = 1; const o = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), m); s.add(o); const p = new THREE.PMREMGenerator(R3), t = R3.toneMapping; R3.toneMapping = THREE.NoToneMapping; envTex = p.fromScene(s, 0, .1, 100).texture; R3.toneMapping = t; o.geometry.dispose(); m.dispose(); return envTex; }
/** Le temps qu'il fait : [soleil, force, brume, ciel, gris, lumière d'ambiance, début et fin du brouillard, pluie] */
export const TEMPS = {
  soir: ['#ffe3bd', 4.4, [.56, .60, .60], [1, 1, 1], 0, .95, 1, 1, 0],
  aube: ['#ffc794', 3.5, [.66, .55, .49], [1.12, .9, .8], 0, .84, .6, .8, 0],
  midi: ['#fff6e6', 5, [.55, .65, .73], [.93, 1.02, 1.1], 0, 1.05, 1.15, 1.2, 0],
  brume: ['#ffeccf', 2.5, [.63, .63, .60], [1, .97, .92], .55, .95, .3, .5, 0],
  pluie: ['#cfd9e6', 1.7, [.40, .43, .46], [.74, .79, .86], .92, .82, .45, .68, 1]
};
/** Chaque bataille a son temps, tiré de son numéro : tout le monde voit le même. */
export const tempsDe = n => ['soir', 'midi', 'aube', 'soir', 'pluie', 'midi', 'brume', 'soir', 'aube', 'pluie', 'midi'][Math.abs(Math.floor(n)) % 11];
class Pluie {
  constructor(scene, n = MOBILE ? 900 : 2200) {
    const p = new Float32Array(n * 6), b = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); b[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('bout', new THREE.BufferAttribute(b, 1));
    this.m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: time, c: { value: new THREE.Vector3() }, L: { value: 60 } }, vertexShader: 'attribute float bout;uniform float t,L;uniform vec3 c;varying float a;void main(){vec3 v=vec3(.09,-1.,.05),p=position*L+v*t*L*.55*(.85+position.x*.3);p=c+mod(p-c,L)-L*.5;p+=v*bout*L*.016;vec4 q=modelViewMatrix*vec4(p,1.);a=smoothstep(1.5,7.,-q.z)*.5*(1.-bout*.6);gl_Position=projectionMatrix*q;}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(.78,.84,.9,a);}' })); this.m.material.userData.own = true; this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m);
  }
  suit(cam, dist) { const u = this.m.material.uniforms; u.L.value = Math.max(28, Math.min(95, dist * 1.05)); u.c.value.copy(cam.position).addScaledVector(cam.getWorldDirection(new THREE.Vector3()), u.L.value * .45); }
}
export function daylight(scene, { far = 260, span = 55, size = MOBILE ? 1536 : 3072, fog = [90, 420], temps = 'soir' } = {}) {
  const [cs, fs, hz, ci, gris, amb, f0, f1, eau] = TEMPS[temps], brume = new THREE.Color().setRGB(...hz), base = brume.clone(), nuit = new THREE.Color().setRGB(.20, .17, .21), or = new THREE.Color('#ff8f4d'), clair = new THREE.Color(cs); fog = [fog[0] * f0, fog[1] * f1];
  const sky = new THREE.Mesh(new THREE.SphereGeometry(Math.min(900, far * 3), 40, 20), skyMat()); sky.material.userData.own = true; sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky); const U = sky.material.uniforms; U.haze.value = brume; U.gris.value = gris; U.teinte.value.setRGB(...ci); const pluie = eau ? new Pluie(scene) : null;
  scene.fog = new THREE.Fog(brume, ...fog); scene.fog.color = brume; scene.environment = environment(); scene.environmentIntensity = amb;
  const sun = new THREE.DirectionalLight(cs, fs); sun.castShadow = true; sun.shadow.mapSize.set(size, size); sun.shadow.bias = -.0005; sun.shadow.normalBias = .045; sun.shadow.radius = 1.6;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 300 }); scene.add(sun, sun.target);
  const px = span * 2 / size, aim = (x, z, y = 0) => { x = Math.round(x / px / 8) * px * 8; z = Math.round(z / px / 8) * px * 8; sun.target.position.set(x, y, z); sun.position.copy(SUN).multiplyScalar(140).add(sun.target.position); sky.position.set(x, 0, z); }; aim(0, 0);
  /** k de 0 à 1 : le soir tombe. */
  const heure = k => { const q = k * k * (3 - 2 * k); sun.color.copy(clair).lerp(or, gris > .8 ? q * .2 : q * .8); sun.intensity = fs * (1 - .62 * q); scene.environmentIntensity = amb * (1 - .5 * q); brume.copy(base).lerp(nuit, q * .75); U.teinte.value.setRGB(ci[0] * (1 - .42 * q), ci[1] * (1 - .6 * q), ci[2] * (1 - .55 * q)); };
  return { sun, sky, aim, heure, pluie, temps, nuages: [1, .55, 0][gris > .8 ? 2 : gris > .3 ? 2 : temps === 'aube' ? 1 : 0], tick: t => { time.value = t; } };
}

// ---------- Sol : herbe, terre et pavés mélangés selon la couleur des sommets (r = sécheresse, g = terre, b = pavés ou roche) ----------
export function groundMat(third = 'pave', rep = 1, camp = null) {
  const m = new THREE.MeshStandardMaterial({ map: ART.herbe_c, normalMap: ART.herbe_n, vertexColors: true, roughness: 1 }); m.userData.own = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tT: { value: ART.terre_c }, tTn: { value: ART.terre_n }, tP: { value: ART[third + '_c'] }, tPn: { value: ART.pave_n } });
    if (camp) { s.uniforms.tPe = { value: camp.tex }; s.uniforms.uC = camp.centre; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPe;uniform vec3 uC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPe=(position.xz-uC.xy)/uC.z+.5;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPe;uniform sampler2D tPe;'); }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tT,tTn,tP,tPn;float wT,wP,wM;').replace('#include <color_fragment>', '').replace('#include <map_fragment>', `
      vec2 q=vMapUv*${rep.toFixed(2)};vec3 h1=texture2D(map,q).rgb,h2=texture2D(map,q*.23+.37).rgb;float ma=dot(texture2D(tT,q*.031).rgb,vec3(.333))/.17,mb=dot(texture2D(map,q*.057+.2).rgb,vec3(.333))/.075,mc=dot(texture2D(tT,q*.0093+.6).rgb,vec3(.333))/.17;
      vec3 he=mix(h1,h1*(h2/.075)*vec3(1.05,1.,.9),.5)*clamp(mix(1.,mb,.8),.55,1.45);float lg=dot(he,vec3(.3,.6,.1));
      he=mix(he,lg*vec3(.98,1.14,.40),.60)*vec3(1.0,1.08,.95);                                          // vert d'herbe vraie, pas fluo
      he=mix(he,lg*vec3(1.62,1.38,.62),clamp(vColor.r*.85+(ma-1.)*.85+(mc-1.)*.9,0.,1.)*.72);           // herbe sèche par plaques
      he=mix(he,he*vec3(.62,.80,.60),clamp((1.-ma)*1.5+(1.-mc)*1.2,0.,1.)*.6);                            // trèfle et creux humides
      vec3 te=mix(texture2D(tT,q*.8).rgb,texture2D(tT,q*.19+.4).rgb,.35);float tl=dot(te,vec3(.333));te=mix(te,tl*vec3(1.20,1.04,.66),.68)*1.14*clamp(mix(1.,mb*.5+ma*.5,.75),.6,1.3);
      vec3 pa=texture2D(tP,q*.72).rgb;pa=mix(pa,dot(pa,vec3(.333))*vec3(1.03,1.,.94),.35)*clamp(mix(1.,ma,.8),.65,1.25)*1.05;
      float lt=tl*1.25,lh=dot(h1,vec3(.333));wT=smoothstep(.32,.68,vColor.g+(lt-.19)*1.4-(lh-.07)*2.2+(ma-1.)*.34*step(.02,vColor.g));wP=smoothstep(.35,.65,vColor.b+(dot(pa,vec3(.333))-.28)*.9+(ma-1.)*.35*step(.02,vColor.b));
      wM=wT*(1.-wP)*smoothstep(.86,.70,ma*.55+mb*.45+lt*.6-.1)*.9;te*=1.-wM*.42;
      diffuseColor.rgb=mix(mix(he,te,wT),pa,wP);${camp ? 'vec4 pe=texture2D(tPe,vPe);float pq=clamp(pe.a*(1.+(lt-.19)*2.2-(lh-.07)*3.),0.,1.);diffuseColor.rgb=mix(diffuseColor.rgb,pe.rgb*mix(1.,lt/.20,.55)*mix(1.,ma,.35),pq);wT=max(wT,pq);wM*=1.-pq;' : ''}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(1.,.94,wT),.80,wP)-wM*.50;').replace('#include <normal_fragment_maps>', `vec3 mapN=mix(mix(texture2D(normalMap,q).xyz,texture2D(tTn,q*.8).xyz,wT),${third === 'pave' ? 'texture2D(tPn,q*.72).xyz' : 'texture2D(tTn,q*.5).xyz'},wP)*2.-1.;mapN.xy*=normalScale*1.25*(1.-wM*.75);normal=normalize(tbn*mapN);`);
  };
  m.customProgramCacheKey = () => 'sol' + third + rep + (camp ? 1 : 0); return m;
}

// ---------- Arbres et herbes ----------
let leaf = null; const veg = {};
export function vegMat(kind) {
  return veg[kind] ??= (() => {
    const brin = kind === 'brin', m = new THREE.MeshStandardMaterial({ ...(brin ? { vertexColors: true } : { map: ART.arbres, alphaTest: .42 }), side: THREE.DoubleSide, roughness: brin ? .7 : .95 }), sway = kind === 'herbe' || brin ? 'transformed.xz+=vec2(sin(uT*1.9+w.x*.35+w.z*.2),cos(uT*1.5+w.z*.3))*.11*uv0*uv0;' : kind === 'arbre' ? 'float hh=max(0.,transformed.y-2.)*.012;transformed.xz+=vec2(sin(uT*1.2+w.x),cos(uT*1.05+w.z))*hh+vec2(sin(uT*3.1+transformed.y*2.+w.x),cos(uT*2.7+transformed.x*2.))*hh*.35;' : '';
    const f = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 w=vec3(0.);\n#ifdef USE_INSTANCING\nw=instanceMatrix[3].xyz;\n#endif\nfloat uv0=position.y*2.;${sway}`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <map_fragment>', `#include <map_fragment>\nfloat lf=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(diffuseColor.rgb,lf*vec3(${kind === 'herbe' ? '1.12,1.12,.50' : '.98,1.08,.56'}),.45)*${kind === 'herbe' ? '1.25' : '1.3'};`.replace(/float lf[^]*/, x => brin ? '' : x)).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS>0\nfloat dos=pow(clamp(dot(-directionalLights[0].direction,geometryViewDir),0.,1.),3.)*.5+.10;reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*dos*.20*vec3(1.1,1.15,.55);\n#endif`); };
    m.onBeforeCompile = f; m.customProgramCacheKey = () => 'veg' + kind; m.userData.d = new THREE.MeshDepthMaterial({ map: ART.arbres, alphaTest: .42, side: THREE.DoubleSide }); m.userData.d.onBeforeCompile = f; m.userData.d.customProgramCacheKey = () => 'vegd' + kind; return m;
  })();
}
const vegGeo = e => { const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(ART.B, e.v[0], e.v[1] * 8), 8); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(b, 2, 6)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ART.B, e.i[0], e.i[1]), 1)); return g; };
/** list : [{x,y,z,s,k: espèce 0-3, far: silhouette}] */
export function trees(list, shadow = true) {
  const G = new THREE.Group();
  ART.J.arbres.forEach((a, k) => { for (const far of [false, true]) {
    const L = list.filter(t => t.k === k && !!t.far === far); if (!L.length) continue; const m = new THREE.InstancedMesh(vegGeo(far ? a.loin : a.pres), vegMat(far ? 'loin' : 'arbre'), L.length);
    L.forEach((t, i) => { const v = .82 + noise(t.x * .13, t.z * .13) * .42, j = noise(t.x * .31 + 7, t.z * .31); m.setMatrixAt(i, M(t.x, t.y, t.z, 0, t.x * 7, 0, t.s, t.s * (.88 + j * .28))); m.setColorAt(i, _c.setRGB(v * (.92 + j * .32), v, v * .86)); }); m.castShadow = shadow; m.receiveShadow = !far; m.customDepthMaterial = m.material.userData.d; m.computeBoundingSphere(); G.add(m);
  } });
  return G;
}
/** list : [{x,y,z,s,k}] touffes d'herbe et fleurs */
/** Une touffe de vrais brins d'herbe, courbés, plus clairs au bout. */
const TOUFFE = {}; const touffe = k => TOUFFE[k] ??= (() => {
  const r = rnd(k * 91 + 7), P = [], V = [], C = [], I = [], nb = MOBILE ? 9 : 15, bas = [.035, .05, .016], haut = k ? [.34, .31, .10] : [.17, .25, .055];
  for (let i = 0; i < nb; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * .30, h = .22 + r() * .36, w = .009 + r() * .008, f = .10 + r() * .24, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.283, dx = Math.cos(b), dz = Math.sin(b), o = P.length / 3; for (let s = 0; s < 3; s++) { const t = s / 3 * 1.1, e = w * (1 - t * .55), c = t * t * f; for (const q of [-1, 1]) { P.push(x + dx * c - dz * e * q, h * t, z + dz * c + dx * e * q); V.push(dx * .3 - dz * q * .25, .9, dz * .3 + dx * q * .25); const m = t * .9; C.push(...bas.map((v, j) => v + (haut[j] - v) * m)); } } P.push(x + dx * f, h * (1 - f * .35), z + dz * f); V.push(dx * .4, .85, dz * .4); C.push(...haut); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6); }
  const g = new THREE.BufferGeometry(); for (const [n, A] of [['position', P], ['normal', V], ['color', C]]) g.setAttribute(n, new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); g.userData.garde = true; return g;
})();
export function grasses(list) {
  const G = new THREE.Group(); for (const k of [0, 1]) { const L = list.filter(t => t.k === k); if (!L.length) continue; const m = new THREE.InstancedMesh(touffe(k), vegMat('brin'), L.length); L.forEach((t, i) => { const v = .8 + noise(t.x * .2, t.z * .2) * .5, e = noise(t.x * .05 + 3, t.z * .05); m.setMatrixAt(i, M(t.x, t.y, t.z, 0, t.x * 9, 0, t.s * 1.5, t.s * 1.1, t.s * 1.5)); m.setColorAt(i, _c.setRGB(v * (.85 + e * .6), v, v * .9)); }); m.receiveShadow = true; m.computeBoundingSphere(); G.add(m); }
  ART.J.herbes.forEach((a, k) => { if (k < 2) return; const L = list.filter(t => t.k === k); if (!L.length) return; const m = new THREE.InstancedMesh(vegGeo(a), vegMat('herbe'), L.length); L.forEach((t, i) => { const v = .72 + noise(t.x * .2, t.z * .2) * .5; m.setMatrixAt(i, M(t.x, t.y, t.z, 0, t.x * 9, 0, t.s * 1.25, t.s, t.s * 1.25)); const e = .5 + noise(t.x * .05 + 3, t.z * .05) * .9; m.setColorAt(i, _c.setRGB(v * (.95 + e * .28), v * 1.06, v * .74)); }); m.receiveShadow = true; m.computeBoundingSphere(); G.add(m); }); return G;
}

// ---------- Particules : fumée, poussière, étincelles ----------
export class Puffs {
  constructor(scene, n = MOBILE ? 500 : 900) {
    this.n = n; this.i = 0; this.L = Array.from({ length: n }, () => ({ life: 0 }));
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3); this.dat = new Float32Array(n * 2); this.col = new Float32Array(n * 3); const gr = new Float32Array(n); for (let i = 0; i < n; i++) gr[i] = (i * .6180339) % 1;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('dat', new THREE.BufferAttribute(this.dat, 2)); g.setAttribute('col', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('gr', new THREE.BufferAttribute(gr, 1));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } },
      vertexShader: 'attribute vec2 dat;attribute vec3 col;attribute float gr;varying vec3 c;varying float a,s;uniform float h;void main(){c=col;a=dat.y;s=gr;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=dat.x*h/-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: `varying vec3 c;varying float a,s;
      float ha(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*97.);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ha(i),ha(i+vec2(1,0)),f.x),mix(ha(i+vec2(0,1)),ha(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 q=gl_PointCoord-.5;float d=length(q)*2.;if(d>1.||a<=0.)discard;float g=s*6.28,cg=cos(g),sg=sin(g);vec2 r=mat2(cg,sg,-sg,cg)*q*4.2+s*61.;float n=no(r)*.6+no(r*2.3+7.)*.4,m=1.-smoothstep(.12,1.,d+(n-.5)*.95);if(m<=.003)discard;float l=.84+.3*(n-.5)-(q.x*-.35+q.y*.55)*.42;gl_FragColor=vec4(c*mix(1.,l,min(1.,(1.-a)*2.5)),a*m*1.05);\n#include <tonemapping_fragment>\n
#include <colorspace_fragment>
}` }));
    this.mesh.material.userData.own = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  add(x, y, z, o = {}) { const p = this.L[this.i = (this.i + 1) % this.n]; Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 1, r: .5, grow: 1, a: .7, c: '#dcd6cb', t: 0, life: 1 }, o); p.rgb = _c.set(p.c).toArray(); }
  burst(x, y, z, n, sp, o) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random(); this.add(x, y, z, { ...o, vx: Math.cos(a) * sp * u + (o.vx || 0), vz: Math.sin(a) * sp * u + (o.vz || 0), vy: (o.vy || 0) * (.4 + Math.random()), life: o.life * (.6 + Math.random() * .7) }); } }
  update(dt, camH) {
    this.mesh.material.uniforms.h.value = camH;
    for (let i = 0; i < this.n; i++) { const p = this.L[i]; if (p.life <= 0 || p.t >= p.life) { this.dat[i * 2 + 1] = 0; continue; } p.t += dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y = Math.max(.05, p.y + p.vy * dt); p.z += p.vz * dt; const f = p.t / p.life; this.pos.set([p.x, p.y, p.z], i * 3); this.dat[i * 2] = p.r + p.grow * Math.sqrt(f); this.dat[i * 2 + 1] = p.a * (1 - f) * Math.min(1, f * 12); this.col.set(p.rgb, i * 3); }
    for (const a of ['position', 'dat', 'col']) this.mesh.geometry.attributes[a].needsUpdate = true;
  }
}

// ---------- Caméra : doigt, souris, molette ----------
export class Rig {
  constructor(cam, el, o) {
    Object.assign(this, { cam, el, x: 0, z: 0, y: 0, dist: 60, yaw: 0, pitch: .9, min: 14, max: 140, pmin: .22, pmax: 1.35, lim: 80, orbit: false, tap: null, drag: true, spin: 0 }, o);
    this.P = new Map(); this.ac = new AbortController(); const on = (t, f, e = el) => e.addEventListener(t, f, { signal: this.ac.signal, passive: false });
    this.g = { x: this.x, z: this.z, dist: this.dist, yaw: this.yaw, pitch: this.pitch };
    on('contextmenu', e => e.preventDefault());
    on('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch {} this.P.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.spin = 0; if (this.P.size === 1) { this.moved = 0; this.lent = 0; this.sx = e.clientX; this.sy = e.clientY; this.btn = e.button; } else this.moved = 99; if (this.dess) { this.dess = false; this.trait?.annule(); } else if (this.trait && this.P.size === 1 && e.button === 0 && !e.altKey && (this.trait.prend?.(e.clientX, e.clientY) ?? true)) { this.dess = true; this.trait.down(e.clientX, e.clientY); } });
    on('pointermove', e => {
      const p = this.P.get(e.pointerId); if (!p) return; if (this.dess) { p.x = e.clientX; p.y = e.clientY; return this.trait?.move(e.clientX, e.clientY); } const dx = e.clientX - p.x, dy = e.clientY - p.y, g = this.g;
      if (this.P.size === 2) { const o = [...this.P.entries()].find(([k]) => k !== e.pointerId)[1], a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); g.dist *= a / Math.max(b, 1); let r = Math.atan2(e.clientY - o.y, e.clientX - o.x) - Math.atan2(p.y - o.y, p.x - o.x); if (r > 3) r -= 6.283; if (r < -3) r += 6.283; g.yaw += r; this.pan(dx / 2, dy / 2); }
      else { this.moved += Math.abs(dx) + Math.abs(dy); if (this.moved > 8) { if (this.orbit !== (this.btn === 2 || e.altKey)) { g.yaw -= dx * .006; g.pitch += dy * .005; } else this.pan(dx, dy); } }
      p.x = e.clientX; p.y = e.clientY; this.clamp();
    });
    const up = e => { if (!this.P.delete(e.pointerId)) return; if (this.dess) { this.dess = false; return e.type === 'pointerup' ? this.trait?.up(e.clientX, e.clientY) : this.trait?.annule(); } if (!this.P.size && this.moved <= 8 && e.type === 'pointerup') this.tap?.(e.clientX, e.clientY, this.btn); };
    on('pointerup', up); on('pointercancel', up);
    on('wheel', e => { e.preventDefault(); this.lent = 0; this.g.dist *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022); this.clamp(); });
    this.keys = {}; on('keydown', e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) this.keys[e.code] = 1; }, window); on('keyup', e => { delete this.keys[e.code]; }, window); on('blur', () => { this.keys = {}; }, window);
    this.apply();
  }
  pan(dx, dy) { const k = this.g.dist * .0021 * 1.1, c = Math.cos(this.yaw), s = Math.sin(this.yaw), f = 1 / Math.max(.45, Math.sin(this.pitch)); this.g.x -= (dx * c + dy * f * s) * k; this.g.z -= (-dx * s + dy * f * c) * k; }
  clamp() { const g = this.g, c = (v, a, b) => Math.max(a, Math.min(b, v)); g.dist = c(g.dist, this.min, this.max); g.pitch = c(g.pitch, this.pmin, this.pmax); if (this.lim) { g.x = c(g.x, -this.lim, this.lim); g.z = c(g.z, -this.lim, this.lim); } }
  go(x, z, dist) { this.g.x = x; this.g.z = z; if (dist) this.g.dist = dist; this.clamp(); }
  update(dt) {
    const K = this.keys, v = 60 * 14 * dt; if (!this.orbit) { const dx = (K.ArrowLeft || K.KeyQ || K.KeyA ? 1 : 0) - (K.ArrowRight || K.KeyD ? 1 : 0), dy = (K.ArrowUp || K.KeyZ || K.KeyW ? 1 : 0) - (K.ArrowDown || K.KeyS ? 1 : 0); if (dx || dy) { this.pan(dx * v, dy * v); this.clamp(); } }
    if (this.spin && !this.P.size) this.g.yaw += this.spin * dt;
    if (this.lent > 0) this.lent -= dt; const k = 1 - Math.exp(-dt * (this.lent > 0 ? 1.7 : 11)); for (const a of ['x', 'z', 'dist', 'yaw', 'pitch']) this[a] += (this.g[a] - this[a]) * k; this.apply();
  }
  apply() { const c = this.cam, d = this.dist, h = Math.cos(this.pitch) * d; c.position.set(this.x + Math.sin(this.yaw) * h, this.y + Math.sin(this.pitch) * d, this.z + Math.cos(this.yaw) * h); if (this.floor) c.position.y = Math.max(c.position.y, this.floor(c.position.x, c.position.z) + 3); c.lookAt(this.x, this.y, this.z); }
  free() { this.ac.abort(); }
}
