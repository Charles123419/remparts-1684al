// Fabrique le jeu solo en UN SEUL fichier HTML, à ouvrir d'un double-clic : node scripts/build-html.mjs
// Tout est rangé dans la page (images, sons, IA de la caméra) : aucune connexion n'est nécessaire.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { posix } from 'node:path';
const F = new Map(), put = (k, a) => F.set(k, readFileSync(a)), dir = (d, a, ok = () => true) => { for (const f of readdirSync(a)) if (ok(f)) put(`${d}/${f}`, `${a}/${f}`); };
dir('art', 'public/art'); dir('js', 'public/js'); dir('shared', 'shared', f => f.endsWith('.js')); put('models/pose_landmarker_lite.task', 'public/models/pose_landmarker_lite.task');
for (const f of ['three.module.js', 'three.core.js']) put('vendor/three/' + f, 'node_modules/three/build/' + f);
const M = 'node_modules/@mediapipe/tasks-vision/', V = 'vendor/mediapipe/'; put(V + 'vision_bundle.mjs', M + 'vision_bundle.mjs'); for (const e of ['js', 'wasm']) put(`${V}wasm/vision_wasm_internal.${e}`, `${M}wasm/vision_wasm_internal.${e}`);

// Les modules se trouvent entre eux par un nom (« r/js/main.js ») que la carte d'importation relie à leur morceau de page.
for (const [k, b] of F) if (/^(js|shared|vendor\/three)\//.test(k)) {
  const s = b.toString().replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.\.?\/[^'"]+)\2/g, (m, a, q, p) => { const r = posix.join(posix.dirname(k), p); if (!F.has(r)) throw new Error(`${k} : ${p} introuvable`); return `${a}${q}r/${r}${q}`; }); F.set(k, Buffer.from(s));
}
const police = { fell: 'im-fell-english-sc', alegreya: 'alegreya-sans' }, css = readFileSync('public/style.css', 'utf8').replace(/url\(vendor\/(\w+)\/([^)]+)\)/g, (m, d, f) => `url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/${police[d]}/files/${f}`).toString('base64')})`);
const type = k => ({ js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm', webp: 'image/webp', mp4: 'video/mp4', json: 'application/json' })[k.split('.').pop()] || 'application/octet-stream';
let kids = ''; for (const [k, b] of F) { const z = gzipSync(b, { level: 9 }), p = z.length < b.length * .95; kids += `<script type="text/plain" data-f="${k}" data-t="${type(k)}"${p ? ' data-z' : ''}>${(p ? z : b).toString('base64')}</script>\n`; }

const start = `(async () => {
  const U = {}, dit = t => { document.getElementById('b-txt').textContent = t; };
  try {
    await Promise.all([...document.querySelectorAll('script[data-f]')].map(async s => {
      const a = atob(s.textContent), u = new Uint8Array(a.length); for (let i = 0; i < u.length; i++) u[i] = a.charCodeAt(i); let b = u; const f = s.dataset.f, t = s.dataset.t;
      if ('z' in s.dataset) b = await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); s.remove(); U[f] = URL.createObjectURL(new Blob([b], { type: t }));
    }));
    window.REMPARTS_SEUL = u => U[u] || u; const vrai = window.fetch.bind(window); window.fetch = (u, o) => vrai(typeof u === 'string' && U[u] || u, o);
    const m = document.createElement('script'); m.type = 'importmap'; m.textContent = JSON.stringify({ imports: { three: U['vendor/three/three.module.js'], ...Object.fromEntries(Object.keys(U).filter(k => /\\.js$/.test(k)).map(k => ['r/' + k, U[k]])) } }); document.head.append(m);
    const g = document.createElement('script'); g.type = 'module'; g.src = U['js/main.js']; g.onerror = () => dit('Ce navigateur n’arrive pas à ouvrir le jeu. Essaie avec Chrome ou Edge.'); document.body.append(g);
  } catch (e) { console.error(e); dit('Ce navigateur est trop ancien pour le jeu. Essaie avec Chrome, Edge ou Firefox à jour.'); }
})();`;
let h = readFileSync('public/index.html', 'utf8'); const rep = (a, b) => { if (h.split(a).length !== 2) throw new Error('index.html a changé : ' + a); h = h.split(a).join(b); };
rep('<link rel="stylesheet" href="style.css">', '');
h = h.replace(/<script type="importmap">.*?<\/script>/s, () => `<script>window.REMPARTS_DEMO = true</script>\n<style>${css}</style>`);
rep('<script type="module" src="js/main.js"></script>', `${kids}<script>${start}</script>`);
mkdirSync('dist-html', { recursive: true }); writeFileSync('dist-html/Remparts 1684.html', h); console.log((h.length / 1e6).toFixed(1) + ' Mo');
