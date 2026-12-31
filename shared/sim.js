// Moteur de bataille. Il est DÉTERMINISTE : mêmes données + mêmes ordres = même résultat.
// Le joueur le fait tourner sur son écran, puis le serveur rejoue les ordres pour vérifier.
// Donc ici : pas de Math.random, pas de sin/cos (ils varient d'un navigateur à l'autre).
import { TYPES, CASTLES, SIDES, MAX_GROUPS, AURA, FIRE_S, statsOf, lvlMul } from './rules.js';
import { Terrain, batiments, KEEP, TAILLE, FOSSES, TOURS } from './plan.js';

export const TICK = 0.1;
export const MAX_TICKS = 3600;           // 6 minutes
export const CAPTURE_S = 6;
export const FIELD = 94;                 // au-delà, on a quitté le champ de bataille
export const ORDER_KINDS = ['tenir', 'aller', 'charger', 'entrer', 'cible', 'replier'];

const sq = Math.sqrt;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (ax, az, bx, bz) => sq((ax - bx) * (ax - bx) + (az - bz) * (az - bz));
function rng(seed) {
  let a = seed | 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const GATE_HW = 2.3;
const SIDE_N = { sud: [0, 1], nord: [0, -1], est: [1, 0], ouest: [-1, 0] };

const FLY = { balle: 0, boulet: 45, mitraille: 60, grenade: 11, bombe: 15 };   // vitesse des projectiles en m/s
const ORDER_A = ['soldat', 'garde', 'sapeur', 'tambour', 'cavalier', 'dragon', 'mousquetaire', 'tireur', 'grenadier', 'canon', 'mortier'], ORDER_R = ['mousquetaire', 'tireur', 'canon', 'grenadier', 'garde', 'soldat', 'sapeur', 'tambour'];

/** setup = { seed, castle, def:{rempart,porte,donjon}, trainD, armsD, groups:[{side, n:{type:nb}}], trainA, armsA } ; arms = {type: arme}
 *  À plusieurs : allies = [{def, train, arms, boost}] défendent aussi le château ; chaque bataillon peut avoir own (numéro du joueur), train, arms, boost.
 *  plan = le château dessiné par son joueur (voir plan.js) ; sans plan, c'est le château carré des brigands et des forteresses de clan.
 *  boost = [force, vie] (savoirs du clan). Chaque soldat garde le numéro de son propriétaire dans u.own. */
export class Sim {
  constructor(setup) {
    this.setup = setup; this.rand = rng(setup.seed);
    this.c = CASTLES[setup.castle]; const S = this.S = setup.plan ? TAILLE[setup.castle] : this.c.s, neuf = setup.v !== 3;   // v3 : batailles commencées avant les grands domaines
    this.keep = { x: 0, z: setup.plan ? KEEP.z : -S * .38, r: this.c.keep || 2.6 + setup.castle * .5 }; this.G = null;
    this.flag = { x: 0, z: this.keep.z + this.keep.r + 2.6 };
    this.tick = 0; this.units = []; this.shots = []; this.events = []; this.fires = []; this.open = []; this.capture = 0; this.over = null;
    this.buildCastle(); if (this.G && neuf) this.S = Math.max(12, Math.ceil(this.G.H)); this.loin = neuf ? Math.min(66, this.S + 28) : this.S + 28; this.placeDefenders(); this.placeAttackers();
    this.hadDef = this.units.some(u => u.side === 'D');
  }

  buildCastle() {
    if (this.setup.plan) { this.b = batiments(this.setup.plan, this.setup.castle); this.G = new Terrain(this.b, this.setup.plan, this.keep.r); return; }
    const { S, c } = this; this.b = [];
    const add = (kind, x, z, hw, side, hp) => { const [nx, nz] = SIDE_N[side]; this.b.push({ id: this.b.length, kind, x, z, hw, side, nx, nz, hp, max: hp, alive: true, cd: 0, hitT: null, deadT: null }); };
    add('porte', 0, S, GATE_HW, 'sud', c.gate);
    const w = (S - GATE_HW) / 2;
    add('mur', -(GATE_HW + w), S, w, 'sud', c.wall); add('mur', GATE_HW + w, S, w, 'sud', c.wall);
    for (const s of ['est', 'nord', 'ouest']) for (const k of [-1, 1]) {
      const [nx, nz] = SIDE_N[s];
      add('mur', nx * S + (nx ? 0 : k * S / 2), nz * S + (nz ? 0 : k * S / 2), S / 2, s, c.wall);
    }
    for (const [x, z, s] of [[-S, S, 'sud'], [S, S, 'sud'], [-S, -S, 'nord'], [S, -S, 'nord']]) {
      add('tour', x, z, 2.6, s, c.tower); this.b[this.b.length - 1].cd = 1 + this.b.length * .2;
    }
    if (c.tours) for (const [x, z, s] of [[S, 0, 'est'], [-S, 0, 'ouest'], [0, -S, 'nord']]) { add('tour', x, z, 2.6, s, c.tower); this.b[this.b.length - 1].cd = 1 + this.b.length * .2; }
  }

  /** w = à qui est ce soldat : { own, train, arms, boost } */
  spawn(side, type, w, x, z, extra) {
    const lvl = w.train?.[type], d = statsOf(type, w.arms?.[type]), m = lvlMul(lvl), hp = d.hp * m * (w.boost?.[1] || 1);
    this.units.push({ id: this.units.length, side, own: w.own || 0, type, d, lvl, hp, max: hp, dmg: d.dmg * m * (w.boost?.[0] || 1), x, z, px: x, pz: z, hx: 0, hz: side === 'A' ? -1 : 1,
      // Toutes les fiches ont exactement les mêmes champs : le moteur JavaScript va alors quatre fois plus vite.
      moved: false, hitT: null, atkT: null, deadT: null, mel: false, fx: 0, fz: 0, stuck: 0, post: '', home: null, wside: '', group: -1, wall: -1, cov: .6, wx: x, wz: z, kx: 0, kz: 0, wt: -1,
      cd: d.cd * this.rand(), alive: true, gone: false, high: false, order: 'tenir', bid: -1, tx: x, tz: z, run: 0, still: 0, atkB: 1, defB: 1, foe: null, tgt: null, ...extra });
  }

  placeDefenders() {
    const { S } = this, { def, trainD, armsD, boostD, allies } = this.setup;
    const W = [{ own: 0, def, train: trainD, arms: armsD, boost: boostD }, ...(allies || []).map((a, i) => ({ own: i + 1, def: a.def, train: a.train, arms: a.arms, boost: a.boost }))];
    if (this.G) return this.placeInPlan(W);
    // Remparts : on garnit d'abord le sud (la porte), puis les autres côtés.
    const spots = [], i = S - 1.1;
    for (let k = 0; k < 12; k++) {
      const o = 3.4 + k * 1.9; if (o < S - 3) spots.push([-o, i, 'sud'], [o, i, 'sud']);
      const e = 1.3 + k * 2.6; if (e < S - 3) spots.push([i, e, 'est'], [-i, e, 'ouest'], [i, -e, 'est'], [-i, -e, 'ouest'], [e, -i, 'nord'], [-e, -i, 'nord']);
    }
    let r = 0;
    for (const t of ORDER_R) for (const w of W) for (let n = 0; n < (w.def.rempart?.[t] || 0); n++) {
      const row = Math.floor(r / spots.length), [x, z, s] = spots[r++ % spots.length], [nx, nz] = SIDE_N[s];
      this.spawn('D', t, w, x - nx * (row % 2) * .9 + (nx ? 0 : row * .85), z - nz * (row % 2) * .9 + (nz ? 0 : row * .85), { post: 'rempart', high: true, wside: s, hx: nx, hz: nz });
    }
    const grid = (post, cx, cz, cols, dz) => {
      let k = 0; const tot = W.reduce((q, w) => q + TYPES.reduce((s, t) => s + (w.def[post]?.[t] || 0), 0), 0);
      for (const t of ORDER_A) for (const o of W) for (let n = 0; n < (o.def[post]?.[t] || 0); n++, k++) {
        const w = Math.min(cols, tot), x = cx + (k % w - (w - 1) / 2) * 1.7, z = cz + Math.floor(k / w) * dz;
        this.spawn('D', t, o, x, z, { post, home: [x, z] });
      }
    };
    grid('porte', 0, S - 4.6, Math.min(13, Math.floor(S / 1.7)), -1.6);
    grid('donjon', 0, this.flag.z - .8, Math.min(13, Math.floor(S / 1.7)), 1.6);
  }

  /** Dans un château dessiné : les tireurs sur les chemins de ronde, les autres derrière la porte et autour du drapeau. */
  placeInPlan(W) {
    const G = this.G, spots = [], D = this.b.filter(b => b.kind === 'porte');
    for (const b of this.b) if (b.kind === 'mur') { const n = Math.max(1, Math.floor(b.hw * 2 / 1.9)), g = Math.min(...D.map(p => dist(p.x, p.z, b.x, b.z))); for (let k = 0; k < n; k++) { const o = (k + .5) * b.hw * 2 / n - b.hw; spots.push({ x: b.x + b.ux * o - b.nx * 1.1, z: b.z + b.uz * o - b.nz * 1.1, b, d: g + Math.max(o, -o) * .3 + (k % 2) * 9 }); } }
    spots.sort((a, b) => a.d - b.d || a.x - b.x || a.z - b.z); let r = 0;
    for (const t of ORDER_R) for (const w of W) for (let n = 0; n < (w.def.rempart?.[t] || 0); n++) { const row = Math.floor(r / spots.length), s = spots[r++ % spots.length], o = row * .85 % 1.7; this.spawn('D', t, w, s.x + s.b.ux * o - s.b.nx * (row % 2) * .9, s.z + s.b.uz * o - s.b.nz * (row % 2) * .9, { post: 'rempart', high: true, wall: s.b.id, cov: s.b.m === 'p' ? .6 : .75, hx: s.b.nx, hz: s.b.nz }); }
    const pris = new Set(), sol = (post, cx, cz) => { const L = G.autour(cx, cz, 24, false).filter(k => !pris.has(k) && (G.in[k] || !G.ferme)).map(k => { const x = G.x(k), z = G.z(k); return { k, x, z, d: dist(x, z, cx, cz) }; }).sort((a, b) => a.d - b.d || a.k - b.k); let q = 0;
      for (const t of ORDER_A) for (const w of W) for (let n = 0; n < (w.def[post]?.[t] || 0); n++) { const s = L[q % L.length], o = Math.floor(q++ / L.length) * .4; pris.add(s.k); const p = post === 'porte' ? D[0] : null; this.spawn('D', t, w, s.x + o, s.z + o * .5, { post, home: [s.x, s.z], hx: p ? p.nx : 0, hz: p ? p.nz : 1 }); } };
    sol('porte', D[0].x - D[0].nx * 5.4, D[0].z - D[0].nz * 5.4); sol('donjon', this.flag.x, this.flag.z - .4);
  }

  placeAttackers() {
    const { groups, trainA, armsA, boostA, big } = this.setup, used = {};
    groups.slice(0, big ? 36 : MAX_GROUPS).forEach((g, gi) => {
      const side = SIDES[g.side] ? g.side : 'sud', [nx, nz] = SIDE_N[side];
      const list = []; for (const t of ORDER_A) for (let n = 0; n < (g.n[t] || 0); n++) list.push(t);
      const off = used[side] || 0, cols = big ? 26 : this.loin > 60 && this.G ? 22 : list.length > 40 ? 16 : 12, w = { own: g.own || 0, train: g.train || trainA, arms: g.arms || armsA, boost: g.boost || boostA }; used[side] = off + Math.ceil(list.length / cols) * 2.2 + (big ? .6 : 2);
      list.forEach((t, k) => {
        const inRow = Math.min(cols, list.length - Math.floor(k / cols) * cols);
        const a = (k % cols - (inRow - 1) / 2) * 2, d = this.loin + off + Math.floor(k / cols) * 2.2;
        this.spawn('A', t, w, nx * d + nz * a, nz * d - nx * a, { group: gi, hx: -nx, hz: -nz });
      });
    });
  }

  // ---------- Ordres du joueur ----------
  /** o = { k: genre, u: [ids], x, z, b: idBâtiment } */
  command(o) {
    if (this.over || !o || !ORDER_KINDS.includes(o.k) || !Array.isArray(o.u)) return;
    const us = [...new Set(o.u)].map(i => this.units[i]).filter(u => u && u.side === 'A' && u.alive && !u.gone);
    if (!us.length) return;
    let x = +o.x, z = +o.z; const b = this.b[o.b];
    if (o.k === 'aller' && !(Number.isFinite(x) && Number.isFinite(z))) return;
    if (o.k === 'cible' && !b?.alive) return;
    if (o.k === 'aller') {
      x = clamp(x, -FIELD + 4, FIELD - 4); z = clamp(z, -FIELD + 4, FIELD - 4);
      // On se range en lignes, face au centre du château
      const d = dist(x, z, 0, 0) || 1, fx = -x / d, fz = -z / d, cols = Math.min(us.length > 30 ? 14 : 9, us.length);
      us.forEach((u, k) => {
        const row = Math.floor(k / cols), inRow = Math.min(cols, us.length - row * cols), a = (k % cols - (inRow - 1) / 2) * 1.9;
        u.order = 'aller'; u.bid = -1; u.tx = x - fz * a - fx * row * 1.9; u.tz = z + fx * a - fz * row * 1.9;
        if (this.inside(u.tx, u.tz) !== this.inside(x, z)) { u.tx = x; u.tz = z; }
        u.fx = fx; u.fz = fz;
      });
      return;
    }
    for (const u of us) { u.order = o.k; u.bid = o.k === 'cible' ? b.id : -1; u.tx = u.x; u.tz = u.z; u.foe = u.tgt = null; }
  }

  // ---------- Déplacements ----------
  inside(x, z) { if (this.G) return this.G.inside(x, z); const S = this.S; return x > -S && x < S && z > -S && z < S; }
  portals() { return this.open; }
  /** Le chemin jusqu'au drapeau est-il fermé pour cet homme ? */
  shut(u) { if (!this.G) return !this.open.length; const G = this.G; return G.pied(G.versDrapeau(false, !!(u.d.mount || u.d.big), this.flag.x, this.flag.z), u.x, u.z) < 0; }
  /** La porte à forcer pour avancer vers le drapeau. */
  gateFor(u) {
    if (!this.G) return this.b[0]; const G = this.G, D = G.versDrapeau(true, false, this.flag.x, this.flag.z); let k = G.pied(D, u.x, u.z), n = 0; if (k < 0) return this.b.find(b => b.kind === 'porte' && b.alive) || null;
    while (D[k] > 0 && n++ < 400) { if (G.gate[k] >= 0) return this.b[G.gate[k]]; k = G.bas(D, k); if (k < 0) break; } return null;
  }
  /** Force le passage : va démolir la porte qui barre la route. */
  force(u) { return this.assault(u, this.G ? this.gateFor(u) : this.b[0]); }
  /** Même travail que route(), dans un château dessiné. b = bâtiment visé. */
  chemin(u, tx, tz, b) {
    const G = this.G, lourd = !!(u.d.mount || u.d.big); if (u.wt > this.tick && (u.kx - tx) * (u.kx - tx) + (u.kz - tz) * (u.kz - tz) < .6 && dist(u.x, u.z, u.wx, u.wz) > .7) return [u.wx, u.wz];
    u.kx = tx; u.kz = tz; let w = null; if (!b && G.droit(u.x, u.z, tx, tz)) { u.wt = this.tick; return [tx, tz]; }
    const S = Math.max(G.S + 13, G.H + 1), loin = !b && (tx > S || tx < -S || tz > S || tz < -S), gx = loin ? Math.round(tx / 8) * 8 : tx, gz = loin ? Math.round(tz / 8) * 8 : tz;   // loin des murs, un groupe partage la même carte
    const id = b ? 'b' + b.id : tx === this.flag.x && tz === this.flag.z ? 'D' : (loin ? 'l' : 'c') + G.at(gx, gz), D = id === 'D' ? G.versDrapeau(false, lourd, tx, tz) : G.champ(id, () => b ? G.autour(b.x, b.z, b.kind === 'tour' ? 4.4 : 2.7, false) : loin ? G.autour(gx, gz, 6, false) : G.autour(tx, tz, 2.4), lourd, false);
    w = G.suite(D, u.x, u.z); if (!w && G.dansFosse(u.x, u.z)) w = G.suite(G.versDrapeau(true, false, this.flag.x, this.flag.z), u.x, u.z);
    if (!w) return null; if (loin && D[w[2]] === 0) { u.wt = this.tick; return [tx, tz]; } if (D[w[2]] === 0 && !b) { u.wt = this.tick; return dist(u.x, u.z, w[0], w[1]) < .8 || G.vue(u.x, u.z, tx, tz) ? [tx, tz] : w; } u.wx = w[0]; u.wz = w[1]; u.wt = this.tick + 6; return w;
  }
  // Le segment a→b traverse-t-il le carré de demi-taille s ?
  crosses(ax, az, bx, bz, s) {
    let t0 = 0, t1 = 1;
    for (const [p, d] of [[ax, bx - ax], [az, bz - az]]) {
      if (d > -1e-9 && d < 1e-9) { if (p <= -s || p >= s) return false; continue; }
      let a = (-s - p) / d, b = (s - p) / d; if (a > b) { const t = a; a = b; b = t; }
      if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 >= t1) return false;
    }
    return true;
  }
  around(x, z, tx, tz) {
    const s = this.S + .8, k = this.S + 4.4;
    if (!this.crosses(x, z, tx, tz, s)) return [tx, tz, dist(x, z, tx, tz)];
    const C = [[k, k], [k, -k], [-k, -k], [-k, k]]; let best = null;
    for (let i = 0; i < 4; i++) {
      if (this.crosses(x, z, C[i][0], C[i][1], s)) continue;
      const d0 = dist(x, z, C[i][0], C[i][1]);
      for (const dir of [1, 3]) {
        let d = d0, j = i, n = 0;
        while (n < 3 && this.crosses(C[j][0], C[j][1], tx, tz, s)) { d += 2 * k; j = (j + dir) % 4; n++; }
        d += dist(C[j][0], C[j][1], tx, tz);
        if (!best || d < best[2]) best = d0 < 1.5 && j !== i ? [C[(i + dir) % 4][0], C[(i + dir) % 4][1], d] : [C[i][0], C[i][1], d];
      }
    }
    return best || [tx, tz, dist(x, z, tx, tz)];
  }
  lateral(p, x, z) { return p.nx ? z - p.z : x - p.x; }
  /** Prochain point à rejoindre pour aller vers (tx,tz), ou null si les murs bloquent. */
  route(u, tx, tz) {
    const iu = this.inside(u.x, u.z), it = this.inside(tx, tz), S = this.S;
    if (iu && it) return [tx, tz];
    if (!iu && !it) { const w = this.around(u.x, u.z, tx, tz); return [w[0], w[1]]; }
    let best = null;
    for (const p of this.portals()) {
      const lat = clamp(this.lateral(p, u.x, u.z), -(p.hw - .9), p.hw - .9);
      const cx = p.nx ? p.x : p.x + lat, cz = p.nx ? p.z + lat : p.z;
      const ox = cx + p.nx * 2.6, oz = cz + p.nz * 2.6, ix = cx - p.nx * 2.6, iz = cz - p.nz * 2.6;
      let wp, d;
      if (!iu) {
        const near = dist(u.x, u.z, ox, oz) < 1.2 || (this.lateral(p, u.x, u.z) === lat && (p.nx ? u.x * p.nx : u.z * p.nz) - S < 3.2);
        const w = this.around(u.x, u.z, ox, oz); d = w[2] + dist(ix, iz, tx, tz); wp = near ? [ix, iz] : [w[0], w[1]];
      } else {
        d = dist(u.x, u.z, ix, iz) + this.around(ox, oz, tx, tz)[2];
        wp = dist(u.x, u.z, ix, iz) < 1.2 || this.lateral(p, u.x, u.z) === lat && S - (p.nx ? u.x * p.nx : u.z * p.nz) < 3.2 ? [ox, oz] : [ix, iz];
      }
      if (!best || d < best.d) best = { d, wp };
    }
    return best?.wp ?? null;
  }
  constrain(u, ox, oz) {
    if (this.G) return this.G.retient(u, ox, oz);
    const S = this.S, was = this.inside(ox, oz);
    let open = null;
    for (const p of this.b) if (!p.alive && p.kind !== 'tour') {
      const l = this.lateral(p, u.x, u.z), h = p.nx ? u.x * p.nx : u.z * p.nz;
      if (l > -p.hw + .5 && l < p.hw - .5 && h > S - 2 && h < S + 2) { open = p; break; }
    }
    if (!open) {
      if (was) { u.x = clamp(u.x, -S + 1.1, S - 1.1); u.z = clamp(u.z, -S + 1.1, S - 1.1); }
      else {
        const o = S + 1.1;
        if (u.x > -o && u.x < o && u.z > -o && u.z < o) {
          const ax = ox < 0 ? -ox : ox, az = oz < 0 ? -oz : oz;
          if (ax > az) u.x = ox < 0 ? -o : o; else u.z = oz < 0 ? -o : o;
        }
      }
      for (const t of this.b) if (t.kind === 'tour' && t.alive) this.pushOut(u, t.x, t.z, 3);
    }
    if (this.inside(u.x, u.z)) this.pushOut(u, this.keep.x, this.keep.z, this.keep.r + .7);
  }
  pushOut(u, cx, cz, r) {
    const dx = u.x - cx, dz = u.z - cz, d = sq(dx * dx + dz * dz);
    if (d < r) { if (d < .01) { u.x += r; return; } u.x = cx + dx / d * r - dz / d * .06; u.z = cz + dz / d * r + dx / d * .06; }
  }
  walk(u, tx, tz, stop = .25, b = null) {
    const d0 = dist(u.x, u.z, tx, tz); if (d0 <= stop) return true;
    const w = this.G ? this.chemin(u, tx, tz, b) : this.route(u, tx, tz); if (!w) return null;
    const dx = w[0] - u.x, dz = w[1] - u.z, d = sq(dx * dx + dz * dz) || 1;
    let v = u.d.speed * (u.atkB > 1 ? 1.06 : 1); if (this.G && this.G.dansFosse(u.x, u.z)) { v *= FOSSES[this.G.fosse].slow; u.run = 0; }
    const step = Math.min(v * TICK, d); u.x += dx / d * step; u.z += dz / d * step;
    u.hx = dx / d; u.hz = dz / d; u.run += step; u.moved = true;
    return false;
  }

  // ---------- Combat ----------
  canHit(u, v, range) {
    const d = dist(u.x, u.z, v.x, v.z); if (d > range) return Infinity;
    if (u.d.min && d < u.d.min) return Infinity;
    // Un mur entre un homme dehors et un homme dans la cour bloque les coups, sauf par une brèche au corps à corps.
    if (u.d.lob) return d;
    if (this.G) { if (!u.d.ranged && !u.high && v.high && d > 2.6) return Infinity; return (u.high || v.high) && (u.d.ranged || u.high) || this.G.vue(u.x, u.z, v.x, v.z) ? d : Infinity; }
    if (!u.high && !v.high && this.inside(u.x, u.z) !== this.inside(v.x, v.z)) {
      if (d > 5 || !this.portals().some(p => dist(p.x, p.z, u.x, u.z) < p.hw + 3)) return Infinity;
    }
    // Au corps à corps, on n'atteint un défenseur du rempart que depuis l'intérieur.
    if (!u.d.ranged && u.high !== v.high && !(u.high ? true : this.inside(u.x, u.z))) return Infinity;
    return d;
  }
  reach(u) { return u.high ? (u.d.ranged ? u.d.range * 1.15 : 9) : u.d.range; }
  nearest(u, range, filter) {
    let best = null, bd = Infinity;
    for (const v of this.units) if (v.side !== u.side && v.alive && !v.gone && (!filter || filter(v))) {
      if (this.G && (v.x - u.x) * (v.x - u.x) + (v.z - u.z) * (v.z - u.z) >= bd * bd) continue;
      const d = this.canHit(u, v, range); if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  /** Ennemi à portée. On garde le même tant qu'il est valable : c'est plus naturel et bien plus rapide. */
  foeOf(u) {
    const r = this.reach(u), k = (this.tick + u.id) % 5, f = u.foe;
    if (f && k && f.alive && !f.gone && this.canHit(u, f, r) < Infinity) return f;
    if (!f && k % 3) return null;
    return u.foe = this.nearest(u, r);
  }
  seek(u, filter) {
    const f = u.tgt; if (f && f.alive && !f.gone && (this.tick + u.id) % 7 && filter(f)) return f;
    if (!f && (this.tick + u.id) % 4) return null; return u.tgt = this.closest(u, filter);
  }
  closest(u, filter) {
    let best = null, bd = Infinity;
    for (const v of this.units) if (v.side !== u.side && v.alive && !v.gone && filter(v)) { const d = dist(u.x, u.z, v.x, v.z); if (d < bd) { bd = d; best = v; } }
    return best;
  }
  hurt(v, dmg, by) {
    if (!v.alive || v.gone) return;
    if (v.high) dmg *= v.cov; else if (v.still > 1.5) dmg *= .85;   // abrité / en position
    dmg *= (v.d.arm || 1) * v.defB;
    v.hp -= dmg; v.hitT = this.tick;
    if (v.hp <= 0) { v.alive = false; v.deadT = this.tick; this.events.push({ e: 'mort', u: v.id }); }
  }
  damageB(b, dmg) {
    if (!b.alive || dmg <= 0) return; b.hp -= dmg; b.hitT = this.tick;
    if (b.hp <= 0) {
      b.hp = 0; b.alive = false; b.deadT = this.tick; if (b.kind !== 'tour') this.open.push(b); if (this.G) this.G.tombe(b); this.events.push({ e: 'ruine', b: b.id });
      if (b.kind === 'mur') for (const u of this.units) if (u.alive && u.high && (this.G ? u.wall === b.id : u.wside === b.side)) {
        const l = this.lateral(b, u.x, u.z); if (this.G || l > -b.hw && l < b.hw) { u.high = false; u.post = 'donjon'; u.x -= b.nx * 2; u.z -= b.nz * 2; u.home = this.G ? [this.flag.x, this.flag.z] : [u.x * .5, this.flag.z + 1.5]; this.hurt(u, 45); }
      }
    }
  }
  /** Temps de vol d'un tir. */
  fly(u, d) { return u.d.shot === 'petard' ? 1.4 : u.d.shot === 'balle' ? .05 : Math.max(.1, d / FLY[u.d.shot]); }
  strike(u, v) {   // u attaque l'homme v
    const d = dist(u.x, u.z, v.x, v.z) || 1; u.hx = (v.x - u.x) / d; u.hz = (v.z - u.z) / d;
    if (u.cd > 0) return; const near = u.d.ranged && u.d.mel && !u.high && !v.high && d < 2.9;   // un tireur armé d'une lame se bat de près
    u.cd = (near ? 1.2 : u.high && !u.d.ranged ? 2.6 : u.d.cd) * (.9 + .2 * this.rand()); u.atkT = this.tick; u.mel = !!near;
    let dmg = (near ? u.d.mel * u.dmg / u.d.dmg : u.dmg) * u.atkB * (.85 + .3 * this.rand());
    if (u.d.ranged && !near) {
      const t = this.fly(u, d), ball = u.d.shot === 'balle', ok = this.rand() < (ball ? u.d.acc - .35 * d / u.d.range : .8);
      this.events.push({ e: 'tir', u: u.id, t: u.type, s: u.d.shot, x: u.x, z: u.z, high: u.high, tx: v.x, tz: v.z, thigh: v.high, T: t });
      if (ball) { if (ok) this.hurt(v, dmg, u); }
      else { const e = ok ? 0 : u.d.lob ? 4 : 2.2; this.shots.push({ at: this.tick + Math.max(1, Math.round(t / TICK)), x: v.x + e * (this.rand() - .5) * 2, z: v.z + e * (this.rand() - .5) * 2, r: u.d.splash, dmg, side: u.side, high: v.high, lob: u.d.lob, fire: u.d.fire, ty: u.type, s: u.d.shot }); }
      return;
    }
    if (u.high) { dmg *= .7; this.events.push({ e: 'pierre', x: u.x, z: u.z, tx: v.x, tz: v.z }); }
    else {
      if (v.d.mount) dmg *= u.d.cav || 1;
      if (u.d.mount) { if (u.run > 7 && u.d.chg > 1) { dmg *= u.d.chg; this.events.push({ e: 'charge', x: v.x, z: v.z }); } if (v.d.ranged) dmg *= 1.25; }
      this.events.push({ e: 'choc', x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 });
      if (u.d.sweep) { let n = u.d.sweep - 1; for (const w of this.units) if (n > 0 && w !== v && w.side !== u.side && w.alive && !w.gone && this.canHit(u, w, u.d.range) < Infinity) { this.hurt(w, dmg * .8, u); n--; } }
    }
    u.run = 0; this.hurt(v, dmg, u);
  }
  strikeB(u, b, tx, tz) {
    const d = dist(u.x, u.z, tx, tz) || 1; u.hx = (tx - u.x) / d; u.hz = (tz - u.z) / d;
    if (u.cd > 0) return; u.cd = u.d.cd * (.9 + .2 * this.rand()); u.atkT = this.tick; u.mel = false;
    const dmg = u.dmg * u.atkB * (b.kind === 'mur' ? u.d.wall : u.d.bld) * (.9 + .2 * this.rand());
    if (u.d.ranged) {
      const T = this.fly(u, d);
      this.events.push({ e: 'tir', u: u.id, t: u.type, s: u.d.shot, x: u.x, z: u.z, tx, tz, bld: true, T });
      this.shots.push({ at: this.tick + Math.max(1, Math.round(T / TICK)), b: b.id, dmg, x: tx, z: tz, ty: u.type, s: u.d.shot });
    } else { this.events.push({ e: 'cogne', x: tx, z: tz }); this.damageB(b, dmg); }
  }
  bpoint(u, b) { // point du bâtiment le plus proche
    if (b.kind === 'tour') { const d = dist(u.x, u.z, b.x, b.z) || 1; return [b.x + (u.x - b.x) / d * 2.4, b.z + (u.z - b.z) / d * 2.4]; }
    if (this.G) { const l = clamp((u.x - b.x) * b.ux + (u.z - b.z) * b.uz, -b.hw + .8, b.hw - .8), s = (u.x - b.x) * b.nx + (u.z - b.z) * b.nz < 0 ? -1 : 1; return [b.x + b.ux * l + b.nx * s * .8, b.z + b.uz * l + b.nz * s * .8]; }
    const l = clamp(this.lateral(b, u.x, u.z), -b.hw + .8, b.hw - .8);
    return b.nx ? [b.x + b.nx * .8, b.z + l] : [b.x + l, b.z + b.nz * .8];
  }
  assault(u, b) {   // va démolir un bâtiment
    if ((b.kind === 'mur' ? u.d.wall : u.d.bld) <= 0) b = this.G ? b?.kind === 'mur' ? this.gateFor(u) : b : this.b[0].alive ? this.b[0] : null;   // une pique ne perce pas la pierre
    if (!b?.alive) return false;
    const [x, z] = this.bpoint(u, b), d = dist(u.x, u.z, x, z), r = Math.max(u.d.ranged ? u.d.range * .92 : 2.6, 2.6);
    if (this.G) {
      if (d <= r && !(u.d.min && d < u.d.min) && this.G.vue(u.x, u.z, x, z, b)) { this.strikeB(u, b, x, z); return true; }
      if (d < 5 && b.kind !== 'tour') { const s = (u.x - b.x) * b.nx + (u.z - b.z) * b.nz < 0 ? -.7 : .7, px = x + b.nx * s, pz = z + b.nz * s; if (this.G.vue(u.x, u.z, px, pz)) { const e = dist(u.x, u.z, px, pz) || 1, q = Math.min(u.d.speed * TICK, e); u.x += (px - u.x) / e * q; u.z += (pz - u.z) / e * q; u.moved = true; u.run += q; return true; } }
      return this.walk(u, b.x, b.z, 0, b) !== null;
    }
    const front = b.kind === 'tour' || (b.nx ? u.x * b.nx : u.z * b.nz) > this.S + .5;
    if (d <= r && front && !(u.d.min && d < u.d.min)) { this.strikeB(u, b, x, z); return true; }
    const ax = b.kind === 'tour' ? x + (x < 0 ? -1 : 1) * 1.5 : x + b.nx * 1.2, az = b.kind === 'tour' ? z + (z < 0 ? -1 : 1) * 1.5 : z + b.nz * 1.2;
    this.walk(u, ax, az); return true;
  }

  thinkA(u) {
    const foe = this.foeOf(u);
    const inU = this.inside(u.x, u.z);
    switch (u.order) {
      case 'replier': {
        const d = dist(u.x, u.z, 0, 0) || 1;
        const w = this.walk(u, u.x / d * (FIELD + 6), inU ? FIELD + 6 : u.z / d * (FIELD + 6));
        if (w === null) { if (foe) this.strike(u, foe); }
        if (Math.max(u.x, -u.x, u.z, -u.z) > FIELD || d > FIELD + 4) { u.gone = true; this.events.push({ e: 'parti', u: u.id }); }
        return;
      }
      case 'aller': {
        const r = this.walk(u, u.tx, u.tz, .5);
        if (r === true) { u.order = 'tenir'; if (!foe) { u.hx = u.fx; u.hz = u.fz; } }
        else if (r === null) { if (!this.force(u)) u.order = 'tenir'; }   // enfermé dehors : on force la porte
        else if ((u.stuck = (u.x - u.px) ** 2 + (u.z - u.pz) ** 2 < .0009 ? (u.stuck || 0) + 1 : 0) > 15) u.order = 'tenir';
        return;
      }
      case 'cible': {
        const b = this.b[u.bid];
        if (foe && !u.d.ranged && dist(u.x, u.z, foe.x, foe.z) < 2.4) return this.strike(u, foe);
        if (!b.alive || !this.assault(u, b)) u.order = 'tenir';
        return;
      }
      case 'charger': {
        if (foe) return this.strike(u, foe);
        const open = !this.shut(u);
        const t = this.seek(u, v => open || this.inside(v.x, v.z) === inU && !v.high);
        if (t && !(t.high && !u.d.ranged && !inU && !open)) { if (this.walk(u, t.x, t.z, 1) !== null) return; }
        if (!inU && (this.G ? !open : this.b[0].alive)) this.force(u); else if (!inU) this.walk(u, this.flag.x, this.flag.z, 2);
        else if (this.walk(u, this.flag.x, this.flag.z, 2.5) === null) this.force(u);
        return;
      }
      case 'entrer': {
        if (!inU) {
          if (foe && !foe.high && dist(u.x, u.z, foe.x, foe.z) < 3) return this.strike(u, foe);
          if (this.shut(u)) { this.force(u); return; }
          this.walk(u, this.flag.x, this.flag.z, 2); return;
        }
        const df = foe ? dist(u.x, u.z, foe.x, foe.z) : 99, near = foe && (foe.high ? df < 6 : df < 14) ? foe : null;
        if (near) return this.strike(u, near);
        const t = this.seek(u, v => !v.high && this.inside(v.x, v.z) && dist(v.x, v.z, u.x, u.z) < 9);
        if (t) { this.walk(u, t.x, t.z, 1); return; }
        const a = u.id % 8, off = [[0, 0], [1.6, .4], [-1.6, .4], [3, 0], [-3, 0], [.8, 1.8], [-.8, 1.8], [2.4, 1.8]][a];
        if (this.walk(u, this.flag.x + off[0], this.flag.z + off[1], .5) === null) this.force(u);
        return;
      }
      default: // tenir
        if (foe) this.strike(u, foe);
    }
  }
  thinkD(u) {
    const foe = this.foeOf(u);
    if (u.high) { if (foe) this.strike(u, foe); return; }
    if (foe) return this.strike(u, foe);
    const lead = u.post === 'porte' ? 16 : 11, cx = u.post === 'porte' ? u.home[0] : this.flag.x, cz = u.post === 'porte' ? u.home[1] : this.flag.z;
    const t = this.seek(u, v => this.inside(v.x, v.z) && (dist(v.x, v.z, cx, cz) < lead || this.capture > 0));
    if (t) { this.walk(u, t.x, t.z, 1); return; }
    if (this.walk(u, u.home[0], u.home[1], .6) === true) { u.hx = 0; u.hz = 1; }
  }

  /** Tambours et étendards : le courage se transmet aux voisins. */
  courage() {
    for (const u of this.units) { u.atkB = 1; u.defB = 1; }
    for (const c of this.units) if (c.d.aura && c.alive && !c.gone) for (const u of this.units) if (u.side === c.side && u.alive && dist(u.x, u.z, c.x, c.z) < c.d.aura) { if (c.d.buf === 'atk') u.atkB = AURA.atk; else u.defB = AURA.def; }
  }
  step() {
    if (this.over) return; if (this.tick % 8 === 0) this.courage(); this.tick++; this.events.length = 0;
    for (const s of this.shots) if (s.at <= this.tick) {
      this.events.push({ e: 'boum', x: s.x, z: s.z, ty: s.ty, s: s.s, b: s.b, high: s.high, fire: s.fire });
      if (s.fire && s.b == null) this.fires.push({ x: s.x, z: s.z, r: s.r, dps: s.fire, side: s.side, end: this.tick + FIRE_S / TICK, at: this.tick });
      if (s.b != null) this.damageB(this.b[s.b], s.dmg);
      else for (const v of this.units) if (v.side !== s.side && v.alive && !v.gone && (s.lob || v.high === s.high)) { const d = dist(v.x, v.z, s.x, s.z); if (d < s.r) this.hurt(v, s.dmg * (1 - .5 * d / s.r)); }
    }
    if (this.shots.length) this.shots = this.shots.filter(s => s.at > this.tick);
    if (this.fires.length) { this.fires = this.fires.filter(f => f.end > this.tick); for (const f of this.fires) if ((this.tick - f.at) % 5 === 0) for (const v of this.units) if (v.side !== f.side && v.alive && !v.gone && !v.high && dist(v.x, v.z, f.x, f.z) < f.r) this.hurt(v, f.dps * .5); }

    for (const u of this.units) if (u.alive && !u.gone) {
      u.px = u.x; u.pz = u.z; u.moved = false; if (u.cd > 0) u.cd -= TICK;
      const ox = u.x, oz = u.z;
      if (u.side === 'A') this.thinkA(u); else this.thinkD(u);
      if (u.moved) { u.still = 0; if (!u.high) this.constrain(u, ox, oz); } else { u.still += TICK; if (u.still > 1) u.run = 0; }
    }
    // Les hommes ne se marchent pas dessus
    const g = this.units.filter(u => u.alive && !u.gone && !u.high).sort((a, b) => a.x - b.x || a.id - b.id);
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const a = g[i], b = g[j], dx = b.x - a.x; if (dx > 2.4) break;
      const dz = b.z - a.z; if (dz > 2.4 || dz < -2.4) continue;
      const min = (a.d.mount || a.d.big ? 1 : .55) + (b.d.mount || b.d.big ? 1 : .55), d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = sq(d2) || .01, p = (min - d) * .25, ux = d2 ? dx / d : 1, uz = d2 ? dz / d : 0, aox = a.x, aoz = a.z, box = b.x, boz = b.z;
      a.x -= ux * p; a.z -= uz * p; b.x += ux * p; b.z += uz * p; this.constrain(a, aox, aoz); this.constrain(b, box, boz);
    }
    for (const b of this.b) if (b.kind === 'tour' && b.alive) {
      b.cd -= TICK; if (b.cd > 0) continue;
      let t = null, bd = 30; for (const v of this.units) if (v.side === 'A' && v.alive && !v.gone) { const d = dist(b.x, b.z, v.x, v.z); if (d < bd) { bd = d; t = v; } }
      if (t) { b.cd = this.c.tcd; const f = b.m ? TOURS[b.m].dmg : 1; this.events.push({ e: 'tir', t: 'tour', x: b.x, z: b.z, tx: t.x, tz: t.z, high: true }); if (this.rand() < .7) this.hurt(t, this.c.tdmg * f * (.9 + .2 * this.rand())); }
    }
    this.checkEnd();
  }

  checkEnd() {
    let a = 0, d = 0, capA = 0, capD = 0;
    for (const u of this.units) if (u.alive && !u.gone) {
      const near = !u.high && dist(u.x, u.z, this.flag.x, this.flag.z);
      if (u.side === 'A') { a++; if (near !== false && near < 5 && this.inside(u.x, u.z)) capA++; } else { d++; if (near !== false && near < 6) capD++; }
    }
    if (capA && !capD) this.capture += TICK; else this.capture = Math.max(0, this.capture - TICK);
    if (this.capture >= CAPTURE_S) this.end(true, 'drapeau');
    else if (this.hadDef && !d && a) this.end(true, 'garnison');
    else if (!a) this.end(false, this.units.some(u => u.side === 'A' && u.gone) ? 'repli' : 'decime');
    else if (this.tick >= MAX_TICKS) this.end(false, 'temps');
  }
  end(win, why) {
    const lost = { A: {}, D: {} }, by = { A: [], D: [] };
    for (const u of this.units) if (!u.alive) { lost[u.side][u.type] = (lost[u.side][u.type] || 0) + 1; const o = by[u.side][u.own] ??= {}; o[u.type] = (o[u.type] || 0) + 1; }
    this.over = { win, why, lost, by, ticks: this.tick };
  }
}

/** Rejoue une bataille entière à partir de la liste d'ordres [{t, ...ordre}]. */
export function replay(setup, orders) {
  const sim = new Sim(setup); let i = 0;
  while (!sim.over) {
    while (i < orders.length && orders[i].t <= sim.tick) sim.command(orders[i++]);
    sim.step();
  }
  return sim;
}
/** Avance une bataille jusqu'au temps voulu. `at` = nombre d'ordres déjà donnés ; renvoie le nouveau nombre. */
export function advance(sim, orders, at, tick) {
  while (!sim.over && sim.tick < tick) { while (at < orders.length && orders[at].t <= sim.tick) sim.command(orders[at++]); sim.step(); }
  return at;
}
