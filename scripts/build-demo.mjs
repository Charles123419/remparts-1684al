// Fabrique la démo solo (sans serveur) dans dist-demo/ : node scripts/build-demo.mjs
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
const O = 'dist-demo'; rmSync(O, { recursive: true, force: true }); mkdirSync(O);
const cp = (a, b) => { mkdirSync(`${O}/${b}`.replace(/\/[^/]+$/, ''), { recursive: true }); cpSync(a, `${O}/${b}`, { recursive: true }); };
cp('public', '.'); rmSync(O + '/models/pose_landmarker_lite.task'); writeFileSync(O + '/models/pose.json', JSON.stringify({ b64: readFileSync('public/models/pose_landmarker_lite.task').toString('base64') })); cp('shared', 'shared');
for (const n of ['troupes', 'arbres']) { writeFileSync(`${O}/art/${n}.b64.json`, JSON.stringify({ b64: readFileSync(`public/art/${n}.bin`).toString('base64') })); rmSync(`${O}/art/${n}.bin`); }
for (const f of ['three.module.js', 'three.core.js']) cp('node_modules/three/build/' + f, 'vendor/three/' + f);
const M = 'node_modules/@mediapipe/tasks-vision/'; cp(M + 'vision_bundle.mjs', 'vendor/mediapipe/vision_bundle.js'); for (const e of ['js', 'wasm']) cp(`${M}wasm/vision_wasm_internal.${e}`, `vendor/mediapipe/wasm/vision_wasm_internal.${e}`);
cp('node_modules/@fontsource/im-fell-english-sc/files/im-fell-english-sc-latin-400-normal.woff2', 'vendor/fell/im-fell-english-sc-latin-400-normal.woff2');
for (const w of [500, 800]) cp(`node_modules/@fontsource/alegreya-sans/files/alegreya-sans-latin-${w}-normal.woff2`, `vendor/alegreya/alegreya-sans-latin-${w}-normal.woff2`);
writeFileSync(O + '/index.html', readFileSync(O + '/index.html', 'utf8').replace('<title>Remparts 1684</title>', '<title>Remparts 1684, démo solo</title>').replace('<link rel="stylesheet"', '<script>window.REMPARTS_DEMO = true</script>\n<link rel="stylesheet"'));
