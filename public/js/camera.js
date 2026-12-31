// Séance de pompes : caméra → IA de posture (dans l'appareil) → compteur. Aucune image n'est envoyée ni gardée.
import { PushupCounter } from './pushup.js';
import { sfx, say } from './audio.js';

// Dans le jeu en un seul fichier (scripts/build-html.mjs), REMPARTS_SEUL donne l'adresse de chaque morceau rangé dans la page.
const SEUL = window.REMPARTS_SEUL, lieu = p => SEUL ? SEUL(p) : new URL('../' + p, import.meta.url).href, V = 'vendor/mediapipe/', TEXTE = window.REMPARTS_DEMO && !SEUL, MODEL = lieu(TEXTE ? 'models/pose.json' : 'models/pose_landmarker_lite.task');
const BONES = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const HINT = { absent: 'Je ne te vois pas. Recule un peu.', bras: 'Montre bien tes bras à la caméra.', debout: 'Mets-toi en position de pompe.', mains: 'Pose les mains au sol, sous les épaules.' };
let brain;

async function fetchProgress(url, on) {
  const r = await fetch(url); if (!r.ok) throw new Error('modèle introuvable'); const total = +r.headers.get('content-length') || (TEXTE ? 7703674 : 5777746), rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; on(Math.min(1, n / total)); }
  const b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; }
  if (!url.endsWith('.json')) return b; // la démo range le modèle en texte (base64)
  const s = atob(JSON.parse(new TextDecoder().decode(b)).b64), d = new Uint8Array(s.length); for (let i = 0; i < d.length; i++) d[i] = s.charCodeAt(i); return d;
}
export async function loadBrain(on = () => {}) {
  if (brain) return brain;
  const [{ PoseLandmarker }, buf] = await Promise.all([import(lieu(V + (TEXTE ? 'vision_bundle.js' : 'vision_bundle.mjs'))), fetchProgress(MODEL, p => on(p * .8))]); on(.85);
  const files = { wasmLoaderPath: lieu(V + 'wasm/vision_wasm_internal.js'), wasmBinaryPath: lieu(V + 'wasm/vision_wasm_internal.wasm') };
  const make = delegate => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: buf.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1 });
  try { brain = await make('GPU'); } catch { brain = await make('CPU'); } on(1); return brain;
}

export class Workout {
  /** ui = éléments du DOM, onReps(liste) = envoi des pompes validées */
  constructor(ui, onReps) { this.ui = ui; this.onReps = onReps; this.n = 0; this.queue = []; this.alive = true; }
  hint(t) { if (this.ui.hint.textContent !== t) this.ui.hint.textContent = t; }
  async start() {
    const { video, canvas } = this.ui; this.hint('J’allume la caméra…');
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ce navigateur ne donne pas accès à la caméra. Il faut une adresse en https.');
    try { this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false }); }
    catch (e) { throw new Error({ NotAllowedError: 'La caméra est bloquée ici. Autorise-la dans les réglages du navigateur, puis réessaie.', NotFoundError: 'Aucune caméra trouvée sur cet appareil.', NotReadableError: 'La caméra est déjà utilisée par une autre application.' }[e.name] || 'Impossible d’allumer la caméra.'); }
    if (!this.alive) return this.stop(); video.srcObject = this.stream; await video.play();
    let b; try { b = await loadBrain(p => this.hint(`Je réveille l’IA… ${Math.round(p * 100)} %`)); } catch (e) { console.error(e); throw new Error('L’IA n’a pas pu se charger. Vérifie ta connexion et réessaie.'); }
    if (!this.alive) return; try { this.lock = await navigator.wakeLock?.request('screen'); } catch {}
    this.count = new PushupCounter(); this.g = canvas.getContext('2d'); let last = -1, wait = 0; this.hint(HINT.debout);
    const loop = () => {
      if (!this.alive) return; this.raf = requestAnimationFrame(loop); if (video.currentTime === last || !video.videoWidth) return; last = video.currentTime; const t = performance.now(); if (t < wait) return;
      const r = b.detectForVideo(video, t); wait = t + Math.min(60, (performance.now() - t) * .4); // laisse souffler les petits téléphones
      const s = this.count.update(r.landmarks[0], r.worldLandmarks[0], t); this.draw(r.landmarks[0], s);
      if (s.rep) this.rep(s.rep); else if (s.why) this.hint(HINT[s.why]); else if (s.phase === 'cherche') this.hint('Tends les bras pour commencer.'); else this.hint(s.phase === 'haut' ? (s.depth > .35 ? 'Plus bas…' : 'Descends !') : 'Pousse !');
    }; loop();
  }
  /** Sans caméra (démo) : téléphone au sol, on touche l'écran avec le nez à chaque descente. */
  startTouch(zone) { this.lastTap = performance.now(); this.hint('Pose l’écran sous ton visage et touche-le avec le nez à chaque pompe.'); this.tapF = e => { e.preventDefault(); const t = performance.now(), d = t - this.lastTap; if (d < 700) return; this.lastTap = t; this.rep({ d: Math.min(d, 1500), min: 90, max: 165 }); }; this.zone = zone; zone.addEventListener('pointerdown', this.tapF); }
  rep(r) { this.n++; this.ui.count.textContent = this.n; this.ui.count.animate?.([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); sfx.pompe(this.n); say(String(this.n)); this.queue.push(r); this.flush(); }
  async flush() {
    if (this.sending || !this.queue.length) return; this.sending = true; const l = this.queue.splice(0, 40);
    try { await this.onReps(l); this.miss = 0; } catch (e) { if (e.net && (this.miss = (this.miss || 0) + 1) < 8) { this.queue.unshift(...l); setTimeout(() => this.flush(), 1500); } else this.hint(e.message); } finally { this.sending = false; } if (this.queue.length && !this.miss) this.flush();
  }
  draw(p, s) {
    const c = this.ui.canvas, v = this.ui.video, g = this.g; if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; } g.clearRect(0, 0, c.width, c.height); this.ui.gauge.style.height = Math.round((s.why ? 0 : s.depth) * 100) + '%'; if (!p) return;
    const ok = !s.why; g.lineWidth = c.width / 90; g.lineCap = 'round'; g.strokeStyle = ok ? '#7ff0b2' : 'rgba(255,255,255,.55)'; g.fillStyle = '#fff'; g.beginPath(); for (const [a, b] of BONES) if (p[a].visibility > .4 && p[b].visibility > .4) { g.moveTo(p[a].x * c.width, p[a].y * c.height); g.lineTo(p[b].x * c.width, p[b].y * c.height); } g.stroke();
    for (const i of [11, 12, 13, 14, 15, 16]) if (p[i].visibility > .4) { g.beginPath(); g.arc(p[i].x * c.width, p[i].y * c.height, c.width / 80, 0, 7); g.fill(); }
  }
  async stop() { this.alive = false; cancelAnimationFrame(this.raf); this.zone?.removeEventListener('pointerdown', this.tapF); this.stream?.getTracks().forEach(t => t.stop()); this.ui.video.srcObject = null; this.g?.clearRect(0, 0, 9999, 9999); this.lock?.release?.().catch(() => {}); await this.flush(); }
}
