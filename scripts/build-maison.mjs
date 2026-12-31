// Fabrique le jeu à télécharger (Windows et Mac), prêt à lancer : node scripts/build-maison.mjs
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const O = 'dist-maison/Remparts 1684', J = O + '/jeu'; rmSync('dist-maison', { recursive: true, force: true }); mkdirSync(J, { recursive: true });
const cp = (a, b) => cpSync(a, `${J}/${b ?? a}`, { recursive: true });
for (const d of ['public', 'shared', 'server', 'package.json', 'README.md', 'lanceur/jouer.mjs', 'lanceur/outil.mjs', 'lanceur/partage.html']) cp(d);
const N = 'node_modules/', M = N + '@mediapipe/tasks-vision/', A = N + '@fontsource/alegreya-sans/', F = N + '@fontsource/im-fell-english-sc/';
for (const f of [N + 'three/build/three.module.js', N + 'three/build/three.core.js', N + 'three/LICENSE', M + 'vision_bundle.mjs', M + 'LICENSE', M + 'wasm/vision_wasm_internal.js', M + 'wasm/vision_wasm_internal.wasm', A + 'LICENSE', A + 'files/alegreya-sans-latin-500-normal.woff2', A + 'files/alegreya-sans-latin-800-normal.woff2', F + 'LICENSE', F + 'files/im-fell-english-sc-latin-400-normal.woff2']) cp(f);
const crlf = s => s.replace(/\r?\n/g, '\r\n');
writeFileSync(O + '/JOUER sur Windows.bat', crlf(readFileSync('lanceur/windows.bat', 'utf8'))); writeFileSync(O + '/LIS-MOI.txt', '\ufeff' + crlf(readFileSync('lanceur/LIS-MOI.txt', 'utf8')));
writeFileSync(O + '/JOUER sur Mac.command', readFileSync('lanceur/mac.command')); chmodSync(O + '/JOUER sur Mac.command', 0o755);
