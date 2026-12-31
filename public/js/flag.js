// Les drapeaux : dessin du motif choisi par le joueur, et tissu qui flotte au vent.
import * as THREE from 'three';
import { TINTS, cleanFlag, defaultFlag } from '../shared/rules.js';
import ART from './emblemes.js';

const col = k => TINTS[k][1], paths = {};
const mark = (g, c, x, y, s, fill, line) => { // emblème centré en (x,y), taille s
  const p = paths[c] ??= new Path2D(ART[c]); g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 512, s / 512); if (line) { g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = line; g.stroke(p); } g.fillStyle = fill; g.fill(p); g.restore();
};
/** Dessine le drapeau dans un rectangle W×H. */
export function drawFlag(g, f, W, H) {
  f = cleanFlag(f) || defaultFlag(0); const a = col(f.a), b = col(f.b), R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, P = (c, ...q) => { g.fillStyle = c; g.beginPath(); q.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * W, y * H)); g.fill(); };
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); R(a, 0, 0, W, H); const u = H * .2;
  switch (f.p) {
    case 'parti': R(b, W / 2, 0, W / 2, H); break; case 'coupe': R(b, 0, H / 2, W, H / 2); break; case 'ecartele': R(b, W / 2, 0, W / 2, H / 2); R(b, 0, H / 2, W / 2, H / 2); break;
    case 'croix': R(b, W / 2 - u / 2, 0, u, H); R(b, 0, H / 2 - u / 2, W, u); break; case 'pal': R(b, W / 3, 0, W / 3, H); break; case 'fasce': R(b, 0, H / 3, W, H / 3); break;
    case 'sautoir': P(b, [0, 0], [.13, 0], [1, .82], [1, 1], [.87, 1], [0, .18]); P(b, [1, 0], [.87, 0], [0, .82], [0, 1], [.13, 1], [1, .18]); break; case 'bande': P(b, [0, 0], [.24, 0], [1, .66], [1, 1], [.76, 1], [0, .34]); break;
    case 'chevron': P(b, [0, 1], [.5, .30], [1, 1], [.72, 1], [.5, .70], [.28, 1]); break; case 'bordure': R(b, 0, 0, W, H); R(a, u * .62, u * .62, W - u * 1.24, H - u * 1.24); break; case 'rayures': for (let i = 0; i < 6; i += 2) R(b, 0, (i + 1) * H / 6, W, H / 6); break;
    case 'losanges': for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { const x = i / 6, y = j / 3 + (i % 2 ? 1 / 6 : 0) - 1 / 6; P(b, [x, y - 1 / 6], [x + 1 / 6 * .5, y], [x, y + 1 / 6], [x - 1 / 6 * .5, y]); } break;
    case 'semis': for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) mark(g, 'lys', (i + (j % 2 ? 1 : .5)) * W / 5.5, (j + .5) * H / 4, H * .2, b); break;
  }
  if (f.c !== 'rien') { const lum = c => { const v = parseInt(c.slice(1), 16); return ((v >> 16) * .3 + (v >> 8 & 255) * .59 + (v & 255) * .11) / 255; }, t = col(f.t); mark(g, f.c, W / 2, H / 2, H * .7, t, lum(t) > .45 ? 'rgba(25,14,8,.85)' : 'rgba(250,240,215,.9)'); }
  g.restore();
}
/** L'emblème seul, avec son contour. */
function charge(g, f, x, y, s) { if (f.c === 'rien') return; const t = col(f.t), v = parseInt(t.slice(1), 16), l = ((v >> 16) * .3 + (v >> 8 & 255) * .59 + (v & 255) * .11) / 255; mark(g, f.c, x, y, s, t, l > .45 ? 'rgba(25,14,8,.85)' : 'rgba(250,240,215,.9)'); }
/** Longue bannière verticale, à queue d'aronde, pour les murs des forteresses et les écrans de clan. */
export function bannerCanvas(f, W = 160, H = 440) {
  f = cleanFlag(f) || defaultFlag(0); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(W / 2, H - W * .42); g.lineTo(0, H); g.closePath(); g.clip();
  drawFlag(g, { ...f, c: 'rien' }, W, H); g.fillStyle = 'rgba(0,0,0,.16)'; for (let x = 0; x < W; x += W / 5) g.fillRect(x, 0, W / 14, H); g.strokeStyle = '#d9ab45'; g.lineWidth = W * .07; g.strokeRect(0, -W, W, H * 3); g.beginPath(); g.moveTo(0, H); g.lineTo(W / 2, H - W * .42); g.lineTo(W, H); g.stroke(); charge(g, f, W / 2, H * .40, W * .82); return c;
}
export function flagCanvas(f, W = 192, H = 144) { const c = document.createElement('canvas'); c.width = W; c.height = H; drawFlag(c.getContext('2d'), f, W, H); return c; }

const cache = new Map(), time = { value: 0 }, key = f => Object.values(cleanFlag(f) || defaultFlag(0)).join();
export const windTick = t => { time.value = t; };
function flagMat(f) { // même image pour tous les drapeaux identiques
  const k = key(f); let m = cache.get(k); if (m) return m; if (cache.size > 60) { const [o, q] = cache.entries().next().value; q.map.dispose(); q.dispose(); cache.delete(o); }
  const cv = flagCanvas(f, 384, 288), g = cv.getContext('2d'), n = g.getImageData(0, 0, 384, 288), d = n.data; // trame du tissu, usure et salissures
  for (let i = 0; i < d.length; i += 4) { const x = i / 4 % 384, y = i / 1536 | 0, w = .93 + ((x + y) % 2 ? .05 : 0) + Math.sin(x * .031 + 2) * Math.sin(y * .043) * .05 - Math.max(0, x / 384 - .9) * .9; d[i] *= w; d[i + 1] *= w; d[i + 2] *= w * .97; } g.putImageData(n, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .9 }); const wave = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;float vag(vec2 p,float h){return sin(p.x*3.1-uT*5.2+h+p.y*.9)*.115*p.x+sin(p.x*6.3-uT*8.4+h*2.-p.y*1.7)*.035*p.x;}').replace('#include <beginnormal_vertex>', 'float ph=modelMatrix[3].x*.7+modelMatrix[3].z*.4;float e0=vag(position.xy,ph);vec3 objectNormal=normalize(vec3(-(vag(position.xy+vec2(.05,0.),ph)-e0)/.05,-(vag(position.xy+vec2(0.,.05),ph)-e0)/.05,1.));').replace('#include <begin_vertex>', `${s.vertexShader.includes('beginnormal') ? '' : ''}float pk=modelMatrix[3].x*.7+modelMatrix[3].z*.4;vec3 transformed=position;transformed.z+=vag(position.xy,pk);transformed.y-=position.x*position.x*.035;transformed.x*=.97;`); };
  m.onBeforeCompile = wave; m.customProgramCacheKey = () => 'drapeau'; m.userData.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.userData.depth.onBeforeCompile = wave; m.userData.depth.customProgramCacheKey = () => 'drapeau-ombre'; cache.set(k, m); return m;
}
/** Un drapeau de w×h mètres, attaché par son bord gauche. */
export function flagCloth(f, w, h) {
  const g = new THREE.PlaneGeometry(w, h, 14, 6); g.translate(w / 2, 0, 0); const m = new THREE.Mesh(g, flagMat(f)); m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = m.material.userData.depth; m.userData.free = () => g.dispose(); return m;
}
