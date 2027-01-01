// Les troupes : corps, uniformes, armes et chevaux réalistes, animés par la carte graphique.
// Tout est préparé dans atelier/ puis chargé depuis public/art/. Un seul appel dessine des centaines d'hommes identiques,
// chacun avec sa pose, sa couleur et sa tête.
import { THREE, MOBILE, forme } from './gfx.js';
import { armOf } from '../shared/rules.js';
import { flagCloth } from './flag.js';
import { Engins } from './engins.js';
import { Physique } from './physique.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4, FPS = 20;
let A = null, loading = null;   // données communes : pièces, squelettes, textures
export const artReady = () => !!A;

// ---------- Chargement ----------
export function loadTroops(on = () => {}) {
  return loading ??= (async () => {
    const tl = new THREE.TextureLoader(), one = async p => { const r = await fetch(p); if (!r.ok) throw new Error('Image introuvable : ' + p); return r; };
    let done = 0; const tick = p => p.then(v => { on(++done / 12); return v; });
    const tex = (n, srgb) => tick(tl.loadAsync(`art/${n}.webp`).then(t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MOBILE ? 2 : 6; return t; }));
    const [J, buf, hc, ho, hn, ec, eo, en, tc, cc, co, cn] = await Promise.all([tick(one('art/troupes.json').then(r => r.json())), tick(forme('troupes')), tex('hommes_c', 1), tex('hommes_o'), tex('hommes_n'), tex('engins_c', 1), tex('engins_o'), tex('engins_n'), tex('tetes_c', 1), tex('cheval_c', 1), tex('cheval_o'), tex('cheval_n')]);
    const S = J.sections, sec = (k, T) => new T(buf, S[k][0], S[k][1]);
    A = { J, P: sec('P', Int16Array), N: sec('N', Int8Array), U: sec('U', Uint16Array), B: sec('B', Uint8Array), W: sec('W', Uint8Array), I: sec('I', Uint16Array), h: skeleton(J.h, sec('hQ', Int16Array), sec('hP', Int16Array), 19, MOBILE ? 150 : 300, 4), c: skeleton(J.c, sec('cQ', Int16Array), sec('cP', Int16Array), 99),
      atlas: { hommes: { map: hc, orm: ho, normalMap: hn }, engins: { map: ec, orm: eo, normalMap: en }, tetes: { map: tc }, cheval: { map: cc, orm: co, normalMap: cn } } };
  })().catch(e => { loading = null; throw e; });
}
/** Transforme les poses (quaternions, repère de l'atelier : z en haut, -y devant) en matrices 3×4 prêtes pour la carte graphique. */
function skeleton(j, Q, P, weapon, reserve = 0, tete = -1) { // reserve = lignes libres pour les corps qui tombent ; tete = os suivi par le chapeau, qui peut s'envoler (os 21)
  const n0 = j.os.length, nb = n0 + (tete >= 0 ? 1 : 0), n = Q.length / 4 / n0, D = new Float32Array((n + reserve) * nb * 12), clipOf = new Uint8Array(n); Object.values(j.clips).forEach((c, k) => clipOf.fill(k, c.d, c.d + c.n));
  for (let f = 0; f < n; f++) for (let b = 0; b < n0; b++) {
    const i = f * n0 + b, o = (f * nb + b) * 12; let x = Q[i * 4] / 32767, y = Q[i * 4 + 1] / 32767, z = Q[i * 4 + 2] / 32767, w = Q[i * 4 + 3] / 32767, X = P[i * 3] / 4096, Y = P[i * 3 + 1] / 4096, Z = P[i * 3 + 2] / 4096; const l = 1 / Math.hypot(x, y, z, w); x *= l; y *= l; z *= l; w *= l;
    [y, z] = [z, -y]; [Y, Z] = [Z, -Y];   // z en haut → y en haut
    if (b >= weapon && Math.min(X, Y, Z) < -7.5) { const p = f && clipOf[f - 1] === clipOf[f] ? o - nb * 12 : -1; D.fill(0, o, o + 12); if (p >= 0) for (const k of [3, 7, 11]) D[o + k] = D[p + k]; continue; } // arme absente de la main
    D.set([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), X, 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), Y, 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), Z], o);
  }
  if (tete >= 0) for (let f = 0; f < n; f++) D.copyWithin((f * nb + n0) * 12, (f * nb + tete) * 12, (f * nb + tete + 1) * 12);
  const t = new THREE.DataTexture(D, nb * 3, n + reserve, THREE.RGBAFormat, THREE.FloatType), sk = { D, nb, clips: j.clips, tex: t, libre: n, reserve, pret: false }; t.onUpdate = () => { sk.pret = true; }; t.needsUpdate = true; return sk;
}

// ---------- Matières ----------
const VERT = `
attribute vec4 aB,aW,aF,aT;attribute vec2 aG;varying vec4 vT;varying vec4 vPo;uniform highp sampler2D uOs;
mat4 osAt(float f,float b){int y=int(f+.5),x=int(b+.5)*3;vec4 r=texelFetch(uOs,ivec2(x,y),0),s=texelFetch(uOs,ivec2(x+1,y),0),t=texelFetch(uOs,ivec2(x+2,y),0);return mat4(r.x,s.x,t.x,0.,r.y,s.y,t.y,0.,r.z,s.z,t.z,0.,r.w,s.w,t.w,1.);}
mat4 pose(float b){mat4 m=osAt(aF.x,b);if(aF.z>.01)m=m*(1.-aF.z)+osAt(aF.y,b)*aF.z;if(aG.y>.01)m=m*(1.-aG.y)+osAt(aG.x,b)*aG.y;return m;}
mat4 skinM(){
#if OS==0
return mat4(1.);
#elif OS==1
return pose(aB.x);
#elif OS==2
float k=aW.x+aW.y;return pose(aB.x)*(aW.x/k)+pose(aB.y)*(aW.y/k);
#else
mat4 m=pose(aB.x)*aW.x+pose(aB.y)*aW.y;if(aW.z>.01)m+=pose(aB.z)*aW.z;if(aW.w>.01)m+=pose(aB.w)*aW.w;return m/(aW.x+aW.y+step(.01,aW.z)*aW.z+step(.01,aW.w)*aW.w);
#endif
}
`;
const UVFIX = '#include <uv_vertex>\n#if defined(ROBE)&&defined(USE_MAP)\nif(uv.x<.5&&uv.y>.5){vec2 q=aT.w<.5?vec2(0.):aT.w<1.5?vec2(.5,0.):vec2(0.,-.5);vMapUv+=q;\n#ifdef USE_NORMALMAP\nvNormalMapUv+=q;\n#endif\n#ifdef USE_ROUGHNESSMAP\nvRoughnessMapUv+=q;\n#endif\n#ifdef USE_AOMAP\nvAoMapUv+=q;\n#endif\n}\n#endif';
/** Le drap de laine : plis des basques et des manches, trame, couleur passée par le soleil ; boue et poussière par le bas.
 *  vPo = place sur le mannequin (w = 1 pour une arme tenue), vT.w = numéro tiré au sort de chaque homme. */
const DRAP = `
float hp(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hp(i),hp(i+vec3(1,0,0)),f.x),mix(hp(i+vec3(0,1,0)),hp(i+vec3(1,1,0)),f.x),f.y),mix(mix(hp(i+vec3(0,0,1)),hp(i+vec3(1,0,1)),f.x),mix(hp(i+vec3(0,1,1)),hp(i+vec3(1,1,1)),f.x),f.y),f.z);}
`, HOMME = `
      float corps=1.-vPo.w,gs=vT.w*37.,dv=length(vViewPosition);vec3 po=vPo.xyz;float an=atan(po.x,po.z),jupe=smoothstep(1.06,.62,po.y),bras=smoothstep(.20,.27,abs(po.x))*step(.85,po.y);
      float pli=(sin(an*9.+sin(an*4.+gs)*1.6+n3(vec3(an*2.,po.y*3.,gs))*2.5)*.5+.5)*jupe*.020*(1.-bras)+n3(vec3(an*2.5+gs,po.y*11.-abs(po.x)*9.,gs))*.012*(1.-jupe)*(1.-bras)+(sin(abs(po.x)*52.+n3(vec3(po.yz*9.,gs))*5.)*.5+.5)*.008*bras;
      float pliF=teint*corps*smoothstep(26.,7.,dv);float ombre=pli/(.020*jupe*(1.-bras)+.012*(1.-jupe)*(1.-bras)+.008*bras+1e-4);diffuseColor.rgb*=mix(1.,.62+.50*ombre,teint*corps);
      float us=n3(po*vec3(7.,5.,7.)+gs),tr=n3(po*vec3(420.,420.,420.));vec3 passe=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(1.35,1.2,1.),.16+.20*fract(gs*1.7));diffuseColor.rgb=mix(diffuseColor.rgb,passe*(.80+us*.42)*(1.+(tr-.5)*.5*smoothstep(9.,2.5,dv)),teint);
      diffuseColor.rgb*=mix(1.,.80+.34*fract(gs*3.1),corps*(1.-teint)*.7);
      float boue=corps*clamp(smoothstep(.95,.02,po.y+(n3(po*vec3(9.,7.,9.)+gs)-.5)*.75)*(.35+.65*fract(gs*2.3)),0.,1.)*.72;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.085,.055)*(.7+us*.6),boue);`, TETE = `
      float gs=vT.w*37.,pe=smoothstep(.10,.22,diffuseColor.r-diffuseColor.b);diffuseColor.rgb*=mix(vec3(mix(.62,1.15,fract(gs*1.3))),mix(vec3(.66,.58,.52),vec3(.98,.93,.88),fract(gs*2.9)),pe);float sal=n3(vPo.xyz*vec3(26.)+gs);diffuseColor.rgb*=.80+sal*.34;`;
const skinned = (m, os, robe, col, genre) => {
  m.defines = { ...m.defines, OS: os ? os.n : 0, ...(robe ? { ROBE: 1 } : {}) };
  m.onBeforeCompile = s => {
    s.uniforms.uOs = { value: os ? os.tex : null }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <uv_vertex>', UVFIX);
    s.vertexShader = s.vertexShader.includes('#include <beginnormal_vertex>') && col ? s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 skM=skinM();vT=aT;vPo=vec4(position,step(18.5,aB.x));vec3 objectNormal=mat3(skM)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(skM*vec4(position,1.)).xyz;') : s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=(skinM()*vec4(position,1.)).xyz;');
    // Dans l'alpha des images : moins de 0,5 = découpe (cheveux) ; au-dessus = part du tissu à teindre.
    if (col) { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT;varying vec4 vPo;' + DRAP).replace('#include <map_fragment>', `#include <map_fragment>
      if(diffuseColor.a<.25)discard;float teint=clamp(diffuseColor.a*2.-1.,0.,1.);diffuseColor.rgb*=mix(vec3(1.),vT.rgb,teint);diffuseColor.a=1.;
      ${genre === 'homme' ? HOMME : genre === 'tete' ? TETE : ''}`);
      if (genre === 'homme') s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.97,max(teint,boue));').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-boue;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(pliF>.01){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float de=dot(sx,r1);vec3 gr=sign(de)*(dFdx(pli)*r1+dFdy(pli)*r2);normal=normalize(abs(de)*normal-gr*pliF);}').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat duvet=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.)*teint;reflectedLight.indirectDiffuse+=diffuseColor.rgb*duvet*.9;'); }
  };
  m.customProgramCacheKey = () => `troupe${col ? 1 : 0}${m.defines.OS}${robe ? 1 : 0}${genre || ''}`; return m;
};
const MATS = {};
function material(atlas, lod, skel) {
  return MATS[atlas + lod + skel] ??= (() => {
    const t = A.atlas[atlas], os = skel && { tex: A[skel].tex, n: [4, 2, 1][lod] }, robe = atlas === 'cheval', o = { map: t.map, roughness: 1, metalness: 0, side: atlas === 'engins' ? THREE.FrontSide : THREE.DoubleSide };
    if (t.orm) Object.assign(o, { roughnessMap: t.orm, metalnessMap: t.orm, metalness: 1 }, lod < 2 && { aoMap: t.orm }); else o.roughness = .78;
    if (t.normalMap && lod === 0) o.normalMap = t.normalMap; o.shadowSide = THREE.DoubleSide;
    const m = skinned(new THREE.MeshStandardMaterial(o), os, robe, true, { hommes: 'homme', tetes: 'tete' }[atlas]), d = skinned(new THREE.MeshDepthMaterial({ map: atlas === 'tetes' || robe ? t.map : null, alphaTest: atlas === 'tetes' || robe ? .25 : 0 }), os, robe, false); return { m, d };
  })();
}

// ---------- Qui porte quoi ----------
const TENUES = {
  soldat: 'habit mains jambes cravate casque cuirasse fourreau', mousquetaire: 'habit mains jambes cravate chapeau bandouliere baudrier fourreau boutons', grenadier: 'habit mains jambes cravate bonnet giberne baudrier sac boutons', tireur: 'habit mains bottes cravate tricorne giberne sac boutons',
  sapeur: 'habit mains jambes cravate tricorne tablier baudrier', tambour: 'habit mains jambes cravate chapeau caisse boutons', etendard: 'habit mains jambes cravate chapeau baudrier fourreau boutons', garde: 'habit mains bottes cravate chapeau cuirasse baudrier fourreau', cavalier: 'habit mains bottes cravate casque cuirasse fourreau', dragon: 'habit mains bottes cravate bonnet_dragon giberne baudrier boutons',
  servant: 'habit mains jambes cravate chapeau giberne boutons' };
/** Tous les hommes d'une compagnie n'ont pas exactement la même tenue. */
const AUTRES = { soldat: ['habit mains jambes cravate chapeau cuirasse baudrier fourreau', 'habit mains bottes cravate tricorne fourreau baudrier boutons'], mousquetaire: ['habit mains jambes cravate tricorne bandouliere baudrier fourreau boutons sac', 'habit mains bottes cravate chapeau bandouliere giberne boutons'], grenadier: ['habit mains bottes cravate bonnet giberne baudrier boutons'], tireur: ['habit mains jambes cravate chapeau giberne boutons'], servant: ['habit mains jambes cravate tricorne giberne boutons'], garde: ['habit mains bottes cravate casque cuirasse baudrier fourreau'], cavalier: ['habit mains bottes cravate chapeau cuirasse fourreau'] };
for (const k in AUTRES) AUTRES[k].forEach((v, i) => { TENUES[k + '+' + i] = v; });
const COIFFES = 'casque chapeau tricorne bonnet_dragon bonnet'.split(' ');
const ESSENTIEL = new Set('habit jambes bottes casque chapeau tricorne bonnet bonnet_dragon cuirasse tablier caisse mains'.split(' '));
// arme → [jeu de gestes, pièces en main droite, pièces en main gauche]
const PRISE = { pique: 'H', hallebarde: 'H', pertuisane: 'H', epee: ['E', 'epee', 'rondache'], mousquet: 'F', fusil: 'F', baionnette: 'F', carabine: 'F', rempart: 'F', hache: 'D', masse: 'D', espadon: 'D', petard: 'G', grenade: 'G', bombe_main: 'G', tambour: ['T', 'baguette', 'baguette'], etendard: ['H', 'hampe'], sabre: 'CS', lance: 'CL', pistolet: 'CP', mousqueton: 'CM', refouloir: 'H', boutefeu: 'H', pousse: ['D', 'rien'] };
const prise = a => { const p = PRISE[a]; return typeof p === 'string' ? [p, a] : p; };
const LEAD = { attaque: .42, tir: .59, G: .59 };   // le coup part un peu après le début du geste

/** Un camp : couleur d'uniforme et drapeau. */
export function team(color, flag) { const c = new THREE.Color(color), g = c.r * .3 + c.g * .6 + c.b * .1, f = v => (v * .86 + g * .14) * .95 + .006; return { tint: [f(c.r), f(c.g), f(c.b)], color, flag }; }

const hash = n => { n = Math.imul(n ^ 0x9E3779B9, 0x85EBCA6B); n ^= n >>> 13; n = Math.imul(n, 0xC2B2AE35); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const _m = new M4(), _r = new M4(), _b = new M4(), _v = new V3(), _s = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _ax = new V3(), UP = new V3(0, 1, 0);

export class Troops {
  constructor(scene, max = 200) { this.scene = scene; this.max = max * 3; this.lots = new Map(); this.st = new Map(); this.flags = new Map(); this.G = new THREE.Group(); scene.add(this.G); this.eye = null; this.t = 0; this.phys = null; }
  /** Met en route la physique des corps. D = le décor solide (voir physique.js). */
  physique(D) { return this.phys = A && new Physique(A, this, D); }
  /** Caméra de la scène, pour choisir la finesse de chaque soldat et ignorer ceux qu'on ne voit pas. */
  view(cam, px) { this.eye = cam.position; this.px = px; (this.fr ??= new THREE.Frustum()).setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.near = 0; }

  lot(key, lod, atlas, skel, parts) { // parts : [nom, os forcé]
    const k = key + '|' + lod; let L = this.lots.get(k); if (L) return L;
    const list = parts.map(([n, b]) => { const p = A.J.pieces[n]; return p && [p[lod] || (lod < 2 ? null : p[1]), b]; }).filter(p => p?.[0]); let nv = 0, ni = 0; for (const [p] of list) { nv += p[1]; ni += p[3]; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), B = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), sc = A.J.echelle / 32767; let v = 0, i = 0;
    for (const [[vo, n, io, m], bone] of list) {
      for (let k = 0; k < n; k++) { const a = (vo + k) * 3, b = (vo + k) * 4, o = v + k; P[o * 3] = A.P[a] * sc; P[o * 3 + 1] = A.P[a + 2] * sc; P[o * 3 + 2] = -A.P[a + 1] * sc; N[o * 3] = A.N[b]; N[o * 3 + 1] = A.N[b + 2]; N[o * 3 + 2] = -A.N[b + 1]; U[o * 2] = A.U[(vo + k) * 2] / 65535; U[o * 2 + 1] = A.U[(vo + k) * 2 + 1] / 65535; for (let q = 0; q < 4; q++) { B[o * 4 + q] = bone ?? A.B[b + q]; W[o * 4 + q] = A.W[b + q]; } }
      for (let k = 0; k < m; k++) I[i + k] = A.I[io + k] + v; v += n; i += m;
    }
    const g = new THREE.BufferGeometry(), at = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm)); at('position', P, 3); at('normal', N, 3); at('uv', U, 2); at('aB', B, 4); at('aW', W, 4, true); g.setIndex(new THREE.BufferAttribute(I, 1));
    const inst = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, F = inst('aF', 4), Gg = inst('aG', 2), T = inst('aT', 4), { m, d } = material(atlas, lod, skel);
    const mesh = new THREE.InstancedMesh(g, m, this.max); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.customDepthMaterial = d; mesh.castShadow = lod < 2 || !MOBILE; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; this.G.add(mesh);
    L = { mesh, F, Gg, T, n: 0 }; this.lots.set(k, L); return L;
  }
  add(L, m, p, tint, w) {
    const i = L.n; if (i >= this.max) return; L.n++; m.toArray(L.mesh.instanceMatrix.array, i * 16); const F = L.F.array, G = L.Gg.array, T = L.T.array;
    F[i * 4] = p.f; F[i * 4 + 1] = p.f1; F[i * 4 + 2] = p.w; G[i * 2] = p.g; G[i * 2 + 1] = p.wg; T[i * 4] = tint[0]; T[i * 4 + 1] = tint[1]; T[i * 4 + 2] = tint[2]; T[i * 4 + 3] = w;
  }
  /** Bélier et échelles : créés seulement si on en a besoin. */
  get engins() { return this._E ??= new Engins(this.G, 48); }
  begin(t) { this._E?.begin(); this.dt = Math.min(.1, Math.max(0, t - this.t)); this.t = t; for (const L of this.lots.values()) L.n = 0; for (const f of this.flags.values()) f.n = 0; }
  end() {
    this._E?.end();
    const up = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
    for (const L of this.lots.values()) { L.mesh.count = L.n; L.mesh.visible = L.n > 0; if (L.n) { up(L.mesh.instanceMatrix, L.n); up(L.F, L.n); up(L.Gg, L.n); up(L.T, L.n); } }
    for (const f of this.flags.values()) for (let i = 0; i < f.all.length; i++) f.all[i].visible = i < f.n;
  }

  /** Avance l'animation d'un personnage : `clip` et image voulue ; adoucit le passage d'un geste à l'autre. */
  pose(id, sk, clip, fr) {
    const c = sk.clips[clip]; let s = this.st.get(id); if (!s) this.st.set(id, s = { clip, f: 0, f1: 0, w: 0, g: 0, wg: 0 });
    if (s.clip !== clip) { s.g = s.w > .5 ? s.f1 : s.f; s.wg = 1; s.clip = clip; } s.wg = Math.max(0, s.wg - this.dt / .17);
    if (c.boucle) fr = ((fr % c.n) + c.n) % c.n; else fr = Math.min(c.n - 1, Math.max(0, fr)); const a = Math.min(c.n - 1, Math.floor(fr)); s.f = c.d + a; s.f1 = c.d + (c.boucle ? (a + 1) % c.n : Math.min(c.n - 1, a + 1)); s.w = fr - a; return s;
  }
  bone(sk, p, b, out) { const D = sk.D, w = sk.nb * 12, o = p.f * w + b * 12, q = p.f1 * w + b * 12, g = p.g * w + b * 12, e = out.elements, k = p.w, h = p.wg; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const j = r * 4 + c; let v = D[o + j] * (1 - k) + D[q + j] * k; if (h > .01) v = v * (1 - h) + D[g + j] * h; e[c * 4 + r] = v; } e[3] = e[7] = e[11] = 0; e[15] = 1; return out; }

  /** Un homme (à pied ou en selle). `mat` = position ; `set` = jeu de gestes de son arme. */
  man(id, mat, lod, tenue, arm, team, p) {
    const A2 = AUTRES[tenue], q = A2 && lod < 2 ? Math.floor(hash(id * 23 + 11) * (A2.length + 1.6)) : 9; if (q < A2?.length) tenue += '+' + q;
    const [, d, g] = prise(arm); if (this.phys) { const s = this.st.get(id); if (s) { (s.m ??= new M4()).copy(mat); s.vu = this.t; s.arme = [d, g]; s.coiffe = COIFFES.find(c => TENUES[tenue].split(' ').includes(c)); } } const w = hash(id * 41 + 9), r = hash(id * 7 + 3), v = .82 + r * .3, tint = this._t ??= [0, 0, 0]; for (let i = 0; i < 3; i++) tint[i] = team.tint[i] * v;
    this.add(this.lots.get(`${tenue}.${arm}|${lod}`) || this.lot(`${tenue}.${arm}`, lod, 'hommes', 'h', [...TENUES[tenue].split(' ').filter(n => lod < 2 || ESSENTIEL.has(n)).map(n => COIFFES.includes(n) ? [n, 21] : [n]), ['a_' + d], ...(g ? [['a_' + g, 20]] : [])]), mat, p, tint, w);
    const h = Math.floor(hash(id * 13 + 5) * 4); this.add(this.lot('tete' + h, lod, 'tetes', 'h', [['tete' + h]]), mat, p, tint, w);
    if (arm === 'etendard' && team.flag) this.banner(team, _b.multiplyMatrices(mat, this.bone(A.h, p, 19, _r)));
  }
  banner(team, m) { // le drapeau suit la hampe
    let f = this.flags.get(team); if (!f) this.flags.set(team, f = { n: 0, all: [] }); let c = f.all[f.n]; if (!c) { c = flagCloth(team.flag, 1.5, 1.15); c.matrixAutoUpdate = false; f.all.push(c); this.G.add(c); } f.n++;
    _v.set(0, 2.18, 0).applyMatrix4(m); _s.setFromMatrixColumn(m, 1).normalize(); c.matrix.copy(m).multiply(_m.makeTranslation(0, 2.2 - .575, 0)); c.matrix.makeRotationY(.35).setPosition(_v.x, _v.y - .6, _v.z); c.matrixWorldNeedsUpdate = true;
  }

  /**
   * Dessine une unité. o = { id, t, run (m parcourus), speed, atk (s depuis le coup), cd (s avant le prochain), aim (vise quelqu'un), mel, dead (s depuis la mort, -1 sinon), cheer }
   */
  draw(type, arm, x, y, z, yaw, team, o) {
    if (!A) return; arm = armOf(type, arm); const id = o.id, big = type === 'canon' || type === 'mortier' || type === 'belier', horse = type === 'cavalier' || type === 'dragon'; let lod = 0;
    if (this.eye) { _v.set(x, y + 1, z); if (!this.fr.intersectsSphere(this._sp ??= new THREE.Sphere(new V3(), 3.6)) && (this._sp.center.copy(_v), !this.fr.intersectsSphere(this._sp))) return; const h = this.px * 1.8 / Math.max(1, this.eye.distanceTo(_v)); this.taille = h; lod = h > (MOBILE ? 330 : 210) && this.near < (MOBILE ? 10 : 26) ? (this.near++, 0) : h > (MOBILE ? 95 : 52) ? 1 : 2; }
    const sz = .965 + hash(id * 31) * .075, m = this._w ??= new M4(); m.compose(_v.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.setScalar(big ? 1 : sz)); if (o.px || o.pz) { const a = Math.hypot(o.px || 0, o.pz || 0); m.compose(_v, _q.premultiply(_q2.setFromAxisAngle(_ax.set((o.pz || 0) / a, 0, -(o.px || 0) / a), a)), _s); }   // penché vers (px, pz)
    const corps = this.phys?.corps.get(id); if (corps && corps.etat === 3) return;
    if (type === 'belier') return this.belier(arm, m, lod, team, o); if (big) return this.gun(type, arm, m, lod, team, o); if (horse) return this.rider(type, arm, m, lod, team, o);
    const tenue = arm === 'etendard' ? 'etendard' : type; if (corps?.etat === 1) return this.man(id, corps.m, lod, tenue, arm, team, corps.p); this.man(id, m, lod, tenue, arm, team, this.act(id, prise(arm)[0], o));
  }
  /** Choisit le geste d'un homme à pied. */
  act(id, set, o) {
    const C = A.h.clips, has = n => C[`${set}_${n}`] ? `${set}_${n}` : null, ph = hash(id * 17);
    if (o.dead >= 0) return this.pose(id, A.h, (o.dos ?? ph > .45) ? 'mort_avant' : 'mort_arriere', o.dead * FPS * (.9 + ph * .3));
    if (o.bas > 0) return this.pose(id, A.h, 'releve', Math.max(0, 1.3 - o.bas) * FPS); if (o.saut >= 0) return this.pose(id, A.h, 'releve', 15 + o.saut * 11);   // à terre ; réception d'un saut
    if (o.grimpe != null) { const S = C[set + '_grimpe'] ? set : 'F'; return this.pose(id, A.h, S + '_grimpe', o.grimpe * C[S + '_grimpe'].n); } if (o.repousse) { const S = set === 'E' ? 'E' : 'F'; return this.pose(id, A.h, S + '_pousse', (o.t + ph * .5) * FPS); }
    if (o.par < .5 && has('pare')) return this.pose(id, A.h, set + '_pare', (o.par + .14) * FPS);
    if (o.speed > .45) { const n = o.speed > 2.1 ? 'course' : 'marche', c = C[`${set}_${n}`]; return this.pose(id, A.h, `${set}_${n}`, (o.run / c.pas + ph) * c.n); }
    if (o.cheer) return this.pose(id, A.h, 'hourra', (o.t + ph * 3) * FPS);
    let hit = o.mel || !has('tir') ? has('attaque') || has('tir') : has('tir'); const st = this.st.get(id); if (hit === 'F_tir' && !o.haut && hash(id * 53 + 1) < .42) hit = 'F_genou';   // le premier rang met un genou à terre
    if (st && hit?.endsWith('attaque')) { const av = o.cd < LEAD.attaque && o.atk > .7; if (!st.coup || av && !st.av) { const V = ['', '2', '3'].filter(n => C[hit + n]); st.coup = hit + V[Math.floor(Math.random() * V.length)]; } st.av = av; hit = st.coup; }   // jamais deux fois le même coup
    if (hit && o.aim) { const lead = set === 'G' ? LEAD.G : /tir|genou/.test(hit) ? LEAD.tir : LEAD.attaque, c = C[hit], s = o.cd < lead && o.atk > .7 ? lead - o.cd : o.atk + lead; if (s >= 0 && s * FPS < c.n - 1) return this.pose(id, A.h, hit, s * FPS); if (has('recharge') && !o.mel && o.atk < 20) return this.pose(id, A.h, has('recharge'), (o.atk - .5) * FPS); }
    const g = (o.aim || set === 'T' && o.fight) && has('garde'); return this.pose(id, A.h, g || `${set}_attente`, (o.t * (g ? 1 : .8 + ph * .4) + ph * 7) * FPS);
  }
  rider(type, arm, m, lod, team, o) {
    const id = o.id, H = A.c, hid = id + 1e6, ph = hash(id * 17), robe = Math.floor(hash(id * 5 + 9) * 2.6), dead = o.dead >= 0, set = prise(arm)[0]; let hp;
    if (dead) hp = this.pose(hid, H, 'mort', o.dead * FPS); else if (o.speed > .45) { const n = o.speed > 5 ? 'galop' : o.speed > 2.4 ? 'trot' : 'marche', st = { galop: 4.9, trot: 2.7, marche: 1.75 }[n], c = H.clips[n]; hp = this.pose(hid, H, n, (o.run / st + ph) * c.n); }
    else if (o.mel !== false && o.aim && set === 'CS' && o.atk < 1 && ph > .7) hp = this.pose(hid, H, 'attaque', o.atk * FPS); else hp = this.pose(hid, H, 'attente', (o.t * .8 + ph * 9) * FPS);
    const v = .8 + ph * .35, tint = [team.tint[0] * v, team.tint[1] * v, team.tint[2] * v]; this.add(this.lot('cheval', lod, 'cheval', 'c', [['cheval'], ['harnais'], ['crins']]), m, hp, tint, robe);
    if (dead && this.phys?.corps.get(id)?.etat === 1) { const c = this.phys.corps.get(id); return this.man(id, c.m, lod, type, arm, team, c.p); } if (dead) { _r.makeTranslation(ph > .5 ? 1.25 : -1.25, 0, .5); return this.man(id, this._w2 = (this._w2 ??= new M4()).multiplyMatrices(m, _r), lod, type, arm, team, this.act(id, set, o)); }
    const [sx, sy, sz] = A.J.c.siege; this.bone(H, hp, 2, _r); _r.multiply(_b.makeTranslation(sx, sz, -sy)); const w = (this._w2 ??= new M4()).multiplyMatrices(m, _r), C = A.h.clips; let p;
    const hit = C[set + '_tir'] ? set + '_tir' : set + '_attaque', lead = hit.endsWith('tir') ? LEAD.tir : LEAD.attaque, c = C[hit], s = o.cd < lead && o.atk > .6 ? lead - o.cd : o.atk + lead;
    if (o.aim && s >= 0 && s * FPS < c.n - 1) p = this.pose(id, A.h, hit, s * FPS); else if (o.speed > .45) { const n = o.speed > 2.4 ? 'course' : 'marche', k = C[`${set}_${n}`]; p = this.pose(id, A.h, `${set}_${n}`, (o.run / (o.speed > 5 ? 4.9 : o.speed > 2.4 ? 2.7 : 1.75) + ph) * k.n); } else p = this.pose(id, A.h, set + '_attente', (o.t + ph * 7) * FPS);
    this.man(id, w, lod, type, arm, team, p);
  }
  gun(type, arm, m, lod, team, o) {
    const id = o.id, k = type === 'canon', dead = o.dead >= 0, rec = o.atk < 1.6 && !dead ? Math.exp(-o.atk * 2.2) * Math.min(1, o.atk * 14) : 0, w = this._w3 ??= new M4(), idl = this._i ??= { f: 0, f1: 0, w: 0, g: 0, wg: 0 };
    w.copy(m); if (k) w.multiply(_r.makeTranslation(0, 0, -.75 * rec)); if (dead) w.multiply(_r.makeRotationZ(Math.min(.16, o.dead * .5))); this.add(this.lot(type, lod, 'engins', null, [['a_' + type]]), w, idl, team.tint, 0);
    _r.makeTranslation(1.15, 0, -1.1); this.add(this.lot(k ? 'boulets' : 'baril', lod, 'engins', null, [[k ? 'a_boulets' : 'a_baril']]), _b.multiplyMatrices(m, _r), idl, team.tint, 0);
    // deux servants : l'un charge, l'autre met le feu
    const mv = o.speed > .3, S = k ? [[-1.05, mv ? -1.3 : .75, mv ? 0 : 2.6, 'refouloir'], [1.05, -1.0, mv ? 0 : -.9, 'boutefeu']] : [[-1, -.5, mv ? 0 : 1.2, 'refouloir'], [1.05, -.6, mv ? 0 : -1.0, 'boutefeu']];
    S.forEach(([x, z, r, a], i) => { const q = id * 3 + 2e6 + i, load = i === 0 ? { cd: 9, atk: (o.atk % 1.7) } : o; _r.compose(_v.set(x, 0, z), _q.setFromAxisAngle(UP, dead ? r + i : r), _s.setScalar(1)); const mm = (this['_g' + i] ??= new M4()).multiplyMatrices(m, _r); this.man(q, mm, lod, 'servant', a, team, this.act(q, 'H', { ...o, ...load, id: q, aim: o.aim && !mv && (i || o.atk > 1 && o.atk < 4.4), dead: dead ? Math.max(0, o.dead - i * .3) : -1 })); });
  }
  /** Le bélier : une charrette couverte à 4 roues, poussée par quatre hommes à l'abri du toit. */
  belier(arm, m, lod, team, o) {
    const id = o.id, dead = o.dead >= 0, mv = o.speed > .3, cogne = !dead && !mv && o.atk < 2.9; this.engins.belier(m, arm, o);
    for (let i = 0; i < 4; i++) { const q = id * 5 + 3e6 + i, x = i % 2 ? .52 : -.52, z = i < 2 ? .75 : -1.0; _r.compose(_v.set(dead ? x * 3.4 : x, 0, z), _q.setFromAxisAngle(UP, dead ? i * 1.7 : 0), _s.setScalar(.97)); const mm = (this['_h' + i] ??= new M4()).multiplyMatrices(m, _r); this.man(q, mm, lod, 'servant', 'pousse', team, cogne ? this.pose(q, A.h, 'D_attente', (o.t + i * .2) * FPS) : this.act(q, 'D', { ...o, id: q, aim: false, dead: dead ? Math.max(0, o.dead - i * .2) : -1 })); }
  }
  free() { this._E?.free(); for (const L of this.lots.values()) { L.mesh.geometry.dispose(); L.mesh.dispose(); } for (const f of this.flags.values()) for (const c of f.all) c.userData.free(); this.G.removeFromParent(); this.lots.clear(); }
}
