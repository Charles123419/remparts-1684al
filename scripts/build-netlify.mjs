// Les pages du jeu pour Netlify, dans dist-netlify/ : node scripts/build-netlify.mjs
// Netlify les envoie lui-même aux joueurs ; seules les adresses /api passent par netlify/server/index.mjs.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const O = 'dist-netlify', N = 'node_modules/', M = N + '@mediapipe/tasks-vision/'; rmSync(O, { recursive: true, force: true });
const cp = (a, b) => { mkdirSync(dirname(`${O}/${b}`), { recursive: true }); cpSync(a, `${O}/${b}`, { recursive: true }); };
cpSync('public', O, { recursive: true }); cp('shared', 'shared');
for (const f of ['three.module.js', 'three.core.js']) cp(`${N}three/build/${f}`, `vendor/three/${f}`);
for (const f of ['vision_bundle.mjs', 'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm']) cp(M + f, 'vendor/mediapipe/' + f);
cp(N + '@fontsource/im-fell-english-sc/files/im-fell-english-sc-latin-400-normal.woff2', 'vendor/fell/im-fell-english-sc-latin-400-normal.woff2');
for (const w of [500, 800]) cp(`${N}@fontsource/alegreya-sans/files/alegreya-sans-latin-${w}-normal.woff2`, `vendor/alegreya/alegreya-sans-latin-${w}-normal.woff2`);
// Les gros fichiers restent une semaine dans le navigateur des joueurs : le jeu s'ouvre plus vite et consomme moins.
const garde = d => `/${d}/*\n  Cache-Control: public, max-age=604800\n`;
writeFileSync(O + '/_headers', `/*\n  Permissions-Policy: camera=(self)\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n${['art', 'models', 'vendor'].map(garde).join('')}`);
console.log('dist-netlify prêt');
