// Compteur de pompes : transforme les points du corps détectés par l'IA en répétitions.
// Module pur (ni caméra ni DOM), testé dans test/pushup.test.js.

const L = { ear: 7, sh: 11, el: 13, wr: 15, hip: 23 };
const R = { ear: 8, sh: 12, el: 14, wr: 16, hip: 24 };

export const UP_ANGLE = 145;    // bras (presque) tendus
export const DOWN_ANGLE = 108;  // coudes bien pliés
const MIN_REP_MS = 550;         // plus rapide que ça, ce n'est pas une vraie pompe
const LOST_MS = 1500;           // sans position valable pendant ce temps, on recommence

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = v => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const deg = r => r * 180 / Math.PI;

export function angleAt(a, b, c) {
  const u = sub(a, b), v = sub(c, b), d = len(u) * len(v);
  if (!d) return 180;
  return deg(Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y + u.z * v.z) / d))));
}

/** Mesure une image : position de planche valable ? angle des coudes ? */
export function measure(image, world) {
  if (!image?.length || !world?.length) return { ok: false, why: 'absent' };
  const vis = s => Math.min(image[s.sh].visibility ?? 1, image[s.el].visibility ?? 1, image[s.wr].visibility ?? 1);
  const vl = vis(L), vr = vis(R);
  if (Math.max(vl, vr) < 0.5) return { ok: false, why: 'bras' };
  const ang = s => angleAt(world[s.sh], world[s.el], world[s.wr]);
  // Si les deux bras sont bien vus, on fait la moyenne ; sinon on garde le mieux vu.
  const wl = vl < 0.5 ? 0 : vl, wr = vr < 0.5 ? 0 : vr;
  const angle = (ang(L) * wl + ang(R) * wr) / (wl + wr);

  const sh = mid(world[L.sh], world[R.sh]), hip = mid(world[L.hip], world[R.hip]);
  const torso = sub(sh, hip), n = len(torso) || 1;
  const tilt = deg(Math.acos(Math.min(1, Math.abs(torso.y) / n))); // 0 = debout, 90 = allongé
  if (tilt < 38) return { ok: false, why: 'debout', angle, tilt };

  const s = vl >= vr ? L : R;
  // L'axe y de l'image descend : les mains doivent être plus basses que les épaules.
  if (image[s.wr].y < image[s.sh].y - 0.02) return { ok: false, why: 'mains', angle, tilt };
  return { ok: true, angle, tilt };
}

export class PushupCounter {
  constructor() { this.count = 0; this.reset(); }
  reset() { this.phase = 'cherche'; this.smooth = null; this.lastOk = -Infinity; this.lastT = null; }

  /** @returns {{count:number, phase:string, rep:null|{d:number,min:number,max:number}, depth:number, why?:string}} */
  update(image, world, t) {
    const m = measure(image, world);
    if (!m.ok) {
      if (t - this.lastOk > LOST_MS) this.reset();
      return { count: this.count, phase: this.phase, rep: null, depth: this.depth ?? 0, why: m.why };
    }
    const dt = this.lastT == null ? 1000 : t - this.lastT;
    const k = 1 - Math.exp(-dt / 90);
    this.smooth = this.smooth == null ? m.angle : this.smooth + (m.angle - this.smooth) * k;
    this.lastT = this.lastOk = t;
    const a = this.smooth;
    // 0 = bras tendus, 1 = en bas
    this.depth = Math.max(0, Math.min(1, (UP_ANGLE - a) / (UP_ANGLE - DOWN_ANGLE)));

    let rep = null;
    if (this.phase === 'cherche') {
      if (a > UP_ANGLE) { this.phase = 'haut'; this.leftTop = t; this.max = a; }
    } else if (this.phase === 'haut') {
      if (a > UP_ANGLE) { this.leftTop = t; this.max = Math.max(this.max, a); }
      if (a < DOWN_ANGLE) { this.phase = 'bas'; this.min = a; }
    } else {
      this.min = Math.min(this.min, a);
      if (a > UP_ANGLE) {
        const d = t - this.leftTop;
        if (d >= MIN_REP_MS) {
          this.count++;
          rep = { d: Math.round(d), min: Math.round(this.min), max: Math.round(Math.max(a, this.max)) };
        }
        this.phase = 'haut'; this.leftTop = t; this.max = a;
      }
    }
    return { count: this.count, phase: this.phase, rep, depth: this.depth, angle: a };
  }
}
