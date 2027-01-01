// Moteur de bataille. Il est DÉTERMINISTE : mêmes données + mêmes ordres = même résultat.
// Le joueur le fait tourner sur son écran, puis le serveur rejoue les ordres pour vérifier.
// Donc ici : pas de Math.random, pas de sin/cos (ils varient d'un navigateur à l'autre).
import { murSous, solLibre, places } from './placer.js';
import { TYPES, UNITS, CASTLES, SIDES, MAX_GROUPS, AURA, FIRE_S, statsOf, lvlMul, perceMur } from './rules.js';
import { Terrain, batiments, KEEP, TAILLE, FOSSES, TOURS } from './plan.js';

export const TICK = 0.1;
export const MAX_TICKS = 3600;           // 6 minutes
export const CAPTURE_S = 6;
export const FIELD = 94;                 // au-delà, on a quitté le champ de bataille
/** Ce que le seigneur peut ordonner à sa garnison pendant qu'on l'attaque. */
export const DEF_KINDS = ['aller', 'charger', 'tenir', 'replier', 'salve'];
export const SALVE = 250;   // une salve toutes les 25 secondes
export const MARCHES = 16;   // le temps de l'escalier d'un rempart, en dixièmes de seconde
export const ORDER_KINDS = ['tenir', 'aller', 'charger', 'entrer', 'cible', 'replier', 'grimper', 'salve'];
const GRADE = ['tambour', 'soldat', 'mousquetaire', 'sapeur', 'grenadier', 'tireur', 'dragon', 'cavalier', 'garde'];   // du moins au plus important
export const MONTEE = 34, DESCENTE = 9;   // temps pour grimper à une échelle, puis pour sauter dans la cour (en dixièmes de seconde)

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
const ORDER_A = ['soldat', 'garde', 'sapeur', 'tambour', 'cavalier', 'dragon', 'mousquetaire', 'tireur', 'grenadier', 'canon', 'mortier', 'belier'], ORDER_R = ['mousquetaire', 'tireur', 'canon', 'grenadier', 'garde', 'soldat', 'sapeur', 'tambour'];

/** setup = { seed, castle, def:{rempart,porte,donjon}, trainD, armsD, groups:[{side, n:{type:nb}}], trainA, armsA } ; arms = {type: arme}
 *  À plusieurs : allies = [{def, train, arms, boost}] défendent aussi le château ; chaque bataillon peut avoir own (numéro du joueur), train, arms, boost.
 *  plan = le château dessiné par son joueur (voir plan.js) ; sans plan, c'est le château carré des brigands et des forteresses de clan.
 *  v = version des règles : avant la 5, tout le monde pouvait casser les portes ; depuis, il faut un bélier (ou des échelles : e dans un bataillon).
 *  depuis la 7, la physique compte : élan, recul, hommes renversés, chutes, échelles repoussées, boulets qui rebondissent.
 *  boost = [force, vie] (savoirs du clan). Chaque soldat garde le numéro de son propriétaire dans u.own. */
export class Sim {
  constructor(setup) {
    this.setup = setup; this.rand = rng(setup.seed);
    this.c = CASTLES[setup.castle]; const S = this.S = setup.plan ? TAILLE[setup.castle] : this.c.s, neuf = setup.v !== 3;   // v3 : batailles commencées avant les grands domaines
    this.keep = { x: 0, z: setup.plan ? KEEP.z : -S * .38, r: this.c.keep || 2.6 + setup.castle * .5 }; this.G = null;
    this.flag = { x: 0, z: this.keep.z + this.keep.r + 2.6 };
    this.tick = 0; this.units = []; this.shots = []; this.events = []; this.fires = []; this.open = []; this.siege = !(setup.v < 5); this.phys = setup.v > 6; this.MO = this.phys ? 34 : MONTEE; this.DE = this.phys ? 11 : DESCENTE; this.prise = this.siege ? 10 : CAPTURE_S; this.echelles = []; this.cri = {}; this.salves = {}; this.avis = []; this.capture = 0; this.over = null;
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
      cd: d.cd * this.rand(), alive: true, gone: false, high: false, order: 'tenir', bid: -1, tx: x, tz: z, run: 0, still: 0, atkB: 1, defB: 1, foe: null, tgt: null, ech: false, but: null, esc: -1, el: null, pas: -1, pk: -1, dehors: false, sal: 0, tue: 0, st: 0, sd: 0, bx: 0, bz: 0, vb: -1, esk: null, va: 0, ix: 0, iz: 0, bas: 0, par: -99, pous: -99, ...extra });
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
    // D'abord ceux que le joueur a placés lui-même ; si l'endroit n'existe plus (mur déplacé…), ils se rangent avec les autres.
    const pos = W[0].def.pos, mis = {}, main = []; if (pos) for (const post of ['rempart', 'porte', 'donjon']) for (const t of TYPES) (pos[post]?.[t] || []).slice(0, W[0].def[post]?.[t] || 0).forEach(([x, z], pk) => {
      if (post === 'rempart') { const b = murSous(this, x, z); if (!b) return; this.spawn('D', t, W[0], x, z, { post, pk, high: true, wall: b.id, cov: b.m === 'p' ? .6 : .75, hx: b.nx, hz: b.nz }); }
      else { const ou = solLibre(this, x, z); if (!ou) return; const d = dist(x, z, 0, 0) || 1, fx = x / d, fz = z / d; this.spawn('D', t, W[0], x, z, { post, pk, home: [x, z], dehors: ou === 'dehors', fx, fz, hx: fx, hz: fz }); }
      main.push([x, z]); mis[post + t] = (mis[post + t] || 0) + 1;
    });
    const reste = (w, post, t) => (w.def[post]?.[t] || 0) - (w === W[0] && mis[post + t] || 0);
    if (main.length) { const libre = spots.filter(s => main.every(m => dist(s.x, s.z, m[0], m[1]) > 1)); if (libre.length) spots.splice(0, spots.length, ...libre); }
    for (const t of ORDER_R) for (const w of W) for (let n = 0, m = reste(w, 'rempart', t); n < m; n++) { const row = Math.floor(r / spots.length), s = spots[r++ % spots.length], o = row * .85 % 1.7; this.spawn('D', t, w, s.x + s.b.ux * o - s.b.nx * (row % 2) * .9, s.z + s.b.uz * o - s.b.nz * (row % 2) * .9, { post: 'rempart', high: true, wall: s.b.id, cov: s.b.m === 'p' ? .6 : .75, hx: s.b.nx, hz: s.b.nz }); }
    const pris = new Set(), sol = (post, cx, cz) => { const L = G.autour(cx, cz, 24, false).filter(k => !pris.has(k) && (G.in[k] || !G.ferme) && (!main.length || main.every(m => dist(G.x(k), G.z(k), m[0], m[1]) > 1))).map(k => { const x = G.x(k), z = G.z(k); return { k, x, z, d: dist(x, z, cx, cz) }; }).sort((a, b) => a.d - b.d || a.k - b.k); let q = 0;
      for (const t of ORDER_A) for (const w of W) for (let n = 0, m = reste(w, post, t); n < m; n++) { const s = L[q % L.length], o = Math.floor(q++ / L.length) * .4; pris.add(s.k); const p = post === 'porte' ? D[0] : null; this.spawn('D', t, w, s.x + o, s.z + o * .5, { post, home: [s.x, s.z], hx: p ? p.nx : 0, hz: p ? p.nz : 1 }); } };
    sol('porte', D[0].x - D[0].nx * 5.4, D[0].z - D[0].nz * 5.4); sol('donjon', this.flag.x, this.flag.z - .4);
  }

  placeAttackers() {
    const { groups, trainA, armsA, boostA, big } = this.setup, used = {};
    groups.slice(0, big ? 36 : MAX_GROUPS).forEach((g, gi) => {
      const side = SIDES[g.side] ? g.side : 'sud', [nx, nz] = SIDE_N[side];
      const list = []; for (const t of ORDER_A) for (let n = 0; n < (g.n[t] || 0); n++) list.push(t);
      const off = used[side] || 0, cols = big ? 26 : this.loin > 60 && this.G ? 22 : list.length > 40 ? 16 : 12, w = { own: g.own || 0, train: g.train || trainA, arms: g.arms || armsA, boost: g.boost || boostA }; used[side] = off + Math.ceil(list.length / cols) * 2.2 + (big ? .6 : 2);
      const pieds = list.filter(t => !UNITS[t].mount && !UNITS[t].big).length, ne = this.siege ? Math.min(g.e || 0, pieds) : 0, pas = ne ? pieds / ne : 0; let p = 0, mis = 0;   // les porteurs d'échelle, bien répartis
      list.forEach((t, k) => {
        const inRow = Math.min(cols, list.length - Math.floor(k / cols) * cols);
        const a = (k % cols - (inRow - 1) / 2) * 2, d = this.loin + off + Math.floor(k / cols) * 2.2;
        const ech = !UNITS[t].mount && !UNITS[t].big && mis < ne && p++ >= Math.floor(mis * pas); if (ech) mis++;
        this.spawn('A', t, w, nx * d + nz * a, nz * d - nx * a, { group: gi, hx: -nx, hz: -nz, ech });
      });
    });
  }

  // ---------- Ordres du joueur ----------
  /** o = { k: genre, u: [ids], x, z, b: idBâtiment } */
  command(o) {
    if (this.over || !o || !ORDER_KINDS.includes(o.k) || !Array.isArray(o.u)) return; if (o.k === 'salve') return this.salve(o); if (o.d) return this.defends(o);
    const us = [...new Set(o.u)].map(i => this.units[i]).filter(u => u && u.side === 'A' && u.alive && !u.gone);
    if (!us.length) return;
    let x = +o.x, z = +o.z; const b = this.b[o.b];
    if (o.k === 'aller' && !(Number.isFinite(x) && Number.isFinite(z))) return;
    if (o.k === 'cible' && !b?.alive) return; if (this.siege) for (const u of us) { u.but = null; this.cri[u.own] = -999; }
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
    for (const u of us) { u.order = o.k; u.bid = o.k === 'cible' ? b.id : o.k === 'grimper' && b?.alive && b.kind === 'mur' ? b.id : -1; u.tx = u.x; u.tz = u.z; u.foe = u.tgt = null; }
  }

  /** « Feu ! » : tous les tireurs choisis tirent ensemble, mieux et plus fort. Puis il faut 25 secondes pour recommencer. */
  salve(o) {
    const c = o.d ? 'D' : 'A', us = [...new Set(o.u)].map(i => this.units[i]).filter(u => u && u.side === c && u.alive && !u.gone && u.d.shot === 'balle'); if (!us.length) return; const k = c + (o.d ? 0 : us[0].own); if ((this.salves[k] ?? -1e9) + SALVE > this.tick) return; this.salves[k] = this.tick;
    for (const u of us) { const f = this.nearest(u, this.reach(u)); if (f) { u.cd = 0; u.sal = this.tick + 25; u.foe = f; } } this.avis.push({ e: 'feu', x: us[0].x, z: us[0].z, n: us.length, side: c });
  }
  /** Le seigneur du château commande sa garnison : aller (au sol, ou en haut du mur b), charger = sortir se battre, tenir = garder ici, replier = tous au drapeau. */
  defends(o) {
    const us = [...new Set(o.u)].map(i => this.units[i]).filter(u => u && u.side === 'D' && u.alive && !(u.high && u.d.big)); if (!us.length || !this.G || !DEF_KINDS.includes(o.k)) return;
    for (const u of us) { u.foe = u.tgt = u.but = null; u.stuck = 0; }
    if (o.k === 'charger') { for (const u of us) { u.order = 'charger'; u.vb = -1; } return; }
    if (o.k === 'tenir') { for (const u of us) { u.order = 'tenir'; u.vb = -1; u.post = 'porte'; u.pk = 999; u.home = [u.x, u.z]; u.fx = u.hx; u.fz = u.hz; u.dehors = !this.inside(u.x, u.z); } return; }
    let x = o.k === 'replier' ? this.flag.x : +o.x, z = o.k === 'replier' ? this.flag.z : +o.z; if (!Number.isFinite(x) || !Number.isFinite(z)) return; x = clamp(x, -FIELD + 4, FIELD - 4); z = clamp(z, -FIELD + 4, FIELD - 4);
    const G = this.G, b = o.k === 'aller' && this.b[o.b], mur = b && b.alive && b.kind === 'mur' ? b : null, haut = mur ? us.filter(u => !u.d.mount && !u.d.big) : [], bas = us.filter(u => !haut.includes(u)), d = dist(x, z, 0, 0) || 1;
    if (haut.length) {   // en haut : côte à côte sur le mur, puis sur les murs voisins
      const pris = this.units.filter(u => u.side === 'D' && u.alive && u.high && !haut.includes(u)).map(u => [u.x, u.z]), L = places(this, 'soldat', haut.length, x, z, true, pris); if (!L.length) return;
      haut.forEach((u, i) => { const [X, Z] = L[i % L.length], w = murSous(this, X, Z); if (!w) return; u.order = 'aller'; u.post = 'rempart'; u.vb = w.id; u.home = [X, Z]; u.but = this.escalier(w, X, Z); });
    }
    if (bas.length) {
      const p = mur ? this.escalier(mur, x, z) : [x, z], ou = G.inside(p[0], p[1]), gros = bas.some(u => u.d.mount || u.d.big), e = gros ? 2.5 : 1.45, L = [], K = G.autour(p[0], p[1], 16, false).filter(k => G.inside(G.x(k), G.z(k)) === ou && !G.dansFosse(G.x(k), G.z(k))).sort((a, b) => dist(G.x(a), G.z(a), p[0], p[1]) - dist(G.x(b), G.z(b), p[0], p[1]) || a - b);
      for (const k of K) { if (L.length >= bas.length) break; const X = G.x(k), Z = G.z(k); if (L.every(q => dist(q[0], q[1], X, Z) >= e)) L.push([X, Z]); } if (!L.length) return;
      bas.forEach((u, i) => { u.order = o.k; u.post = o.k === 'replier' ? 'donjon' : 'porte'; u.vb = -1; u.pk = 999; u.home = L[i % L.length]; u.tx = L[0][0]; u.tz = L[0][1]; u.dehors = !ou; u.fx = o.k === 'replier' ? 0 : x / d; u.fz = o.k === 'replier' ? 1 : z / d; });
    }
  }
  /** Le bas de l'escalier d'un mur, côté cour. */
  escalier(b, x, z) { const G = this.G, X = x - b.nx * 2.4, Z = z - b.nz * 2.4; let q = null, bd = 1e9; for (const k of G.autour(X, Z, 5, false)) { const a = G.x(k), c = G.z(k); if (!G.inside(a, c) || (a - b.x) * b.nx + (c - b.z) * b.nz > -1.3) continue; const e = dist(a, c, X, Z); if (e < bd) { bd = e; q = [a, c]; } } return q || [X, Z]; }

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
  // ---------- Entrer dans un château fermé : bélier, échelles ou brèche ----------
  /** Axe d'un mur ou d'une porte, dans les deux sortes de châteaux. */
  axe(b) { return b.ux === undefined ? [b.nx ? 0 : 1, b.nx ? 1 : 0] : [b.ux, b.uz]; }
  /** De quel côté de b est-on ? 1 = dehors, -1 = derrière. */
  cote(u, b) { return (u.x - b.x) * b.nx + (u.z - b.z) * b.nz < 0 ? -1 : 1; }
  /** Du côté où l'on grimpe à ce mur : 1 = le long de sa normale. Vu de dehors, toujours la face extérieure. */
  face(u, b) { if (!this.G) return 1; if (!this.inside(u.x, u.z)) { const a = this.inside(b.x + b.nx * 2.2, b.z + b.nz * 2.2), c = this.inside(b.x - b.nx * 2.2, b.z - b.nz * 2.2); if (a !== c) return a ? -1 : 1; } return this.cote(u, b); }
  /** Cet homme est-il du bon côté pour prendre cette échelle ? */
  auPied(u, e) { const i = this.inside(u.x, u.z); if (i !== this.inside(e.x, e.z)) return false; const b = this.b[e.b]; return !i || (u.x - b.x) * e.nx + (u.z - b.z) * e.nz >= 0; }
  /** Est-il derrière cette porte ? Alors il peut lever la barre et l'ouvrir. */
  derriere(u, b) { return !u.d.big && this.inside(u.x, u.z) && this.cote(u, b) < 0; }
  /** Les moyens d'entrer qu'il reste à l'armée. */
  moyens(u) {
    const m = { belier: false, pousse: false, trou: false, ech: false }; for (const v of this.units) if (v.side === 'A' && v.alive && !v.gone) { if (v.d.belier) { m.belier = true; if (v.order !== 'tenir' && v.order !== 'replier') m.pousse = true; } else if (perceMur(v.d)) m.trou = true; if (v.ech) m.ech = true; }
    if (this.echelles.length) m.ech = true; return m;
  }
  /** Le soldat le plus important au front prévient son capitaine. */
  crier(u, why) {
    if (this.tick - (this.cri[u.own] ?? -999) < 200) return; this.cri[u.own] = this.tick; const f = this.flag; let o = null, bv = -1e9, bd = 0;
    for (const v of this.units) if (v.side === 'A' && v.own === u.own && v.alive && !v.gone && !v.d.big && v.esc < 0) { const d = dist(v.x, v.z, f.x, f.z), c = GRADE.indexOf(v.type) - (d > dist(u.x, u.z, f.x, f.z) + 22 ? 100 : 0); if (c > bv || c === bv && d < bd) { bv = c; bd = d; o = v; } }
    this.events.push({ e: 'bloque', u: (o || u).id, own: u.own, why });
  }
  /** On ne peut pas passer : on attend devant la porte, et on prévient. */
  attendre(u, b) {
    b = b || (this.G ? this.gateFor(u) : this.b[0].alive ? this.b[0] : null); if (!b) return false; const m = this.moyens(u), [ux, uz] = this.axe(b), s = this.cote(u, b), k = u.id * 7 % 10, l = (k < 5 ? -3.8 - k * 1.5 : 3.8 + (k - 5) * 1.5), e = (this.G && this.G.fosse ? 11 : 8) + u.id % 3 * 1.8;
    const x = b.x + ux * l + b.nx * s * e, z = b.z + uz * l + b.nz * s * e, r = this.walk(u, x, z, 1.4), la = r !== false || dist(u.x, u.z, b.x, b.z) < 15;
    if (la) { const why = m.pousse ? '' : m.belier ? 'belier' : u.order === 'cible' && m.ech ? 'porte' : m.trou ? 'trou' : m.ech ? (u.d.mount ? 'cheval' : '') : this.inside(u.x, u.z) ? 'deux' : 'rien'; if (why) this.crier(u, why); if (r !== false && why === 'rien' && s > 0) { u.order = 'aller'; u.bid = -1; u.tx = b.x + ux * l * 2 + b.nx * (30 + u.id % 4 * 2); u.tz = b.z + uz * l * 2 + b.nz * (30 + u.id % 4 * 2); u.fx = -b.nx; u.fz = -b.nz; return true; } /* ils reculent à l'abri en attendant */ if (r !== false && (why === 'rien' || why === 'deux' || why === 'porte')) u.order = 'tenir'; }
    if (r !== false) { const f = this.foeOf(u); if (f) this.strike(u, f); else if (!u.moved) { u.hx = -b.nx * s; u.hz = -b.nz * s; } } return true;
  }
  /** Le mur debout le plus proche d'une porte : c'est là que les canons ouvrent une brèche. */
  murPres(b) { let m = null, bd = Infinity; for (const w of this.b) if (w.kind === 'mur' && w.alive) { const d = dist(w.x, w.z, b.x, b.z); if (d < bd) { bd = d; m = w; } } return m; }
  /** Passer malgré les murs, avec ce qu'on a. */
  passer(u) {
    if (!this.siege) return this.force(u); if (!this.shut(u)) return this.sortir(u);
    const g = this.G ? this.gateFor(u) : this.b[0].alive ? this.b[0] : null; if (u.d.belier) return !!g && this.assault(u, g);
    if (!u.d.mount && !u.d.big && this.grimpe(u)) return true;
    if (g && this.derriere(u, g)) return this.assault(u, g); if (g && perceMur(u.d)) { const w = this.murPres(g); if (w && this.assault(u, w)) return true; }
    return this.attendre(u, g);
  }
  /** Enfermé dans la cour : on ouvre la porte de l'intérieur. */
  sortir(u) { const L = this.b.filter(b => b.kind === 'porte' && b.alive && this.derriere(u, b)).sort((a, b) => dist(u.x, u.z, a.x, a.z) - dist(u.x, u.z, b.x, b.z) || a.id - b.id); for (const b of L) if (this.assault(u, b)) return true; return false; }
  /** Où poser une échelle, sur ce mur ou juste à côté, au plus près de (x, z) ? Jamais deux au même endroit, ni contre une tour. */
  pied(u, b0, x, z) {
    const G = this.G, i = this.inside(u.x, u.z); let best = null, bd = Infinity;
    for (const b of this.b) {
      if (b.kind !== 'mur' || !b.alive || b !== b0 && (dist(b.x, b.z, x, z) > 16 + b.hw || i && ((b.x - b0.x) * b0.nx + (b.z - b0.z) * b0.nz > .5 || (b.x - b0.x) * b0.nx + (b.z - b0.z) * b0.nz < -.5 || b.nx * b0.nx + b.nz * b0.nz < .99 && b.nx * b0.nx + b.nz * b0.nz > -.99))) continue;
      const [ux, uz] = this.axe(b), s = this.face(u, b), n = Math.max(0, Math.floor((b.hw - .6) / .85));
      for (let k = -n; k <= n; k++) {
        const px = b.x + ux * k * .85, pz = b.z + uz * k * .85, o = { b: b.id, x: px + b.nx * s * 1.5, z: pz + b.nz * s * 1.5, lx: px - b.nx * s * 2.3, lz: pz - b.nz * s * 2.3, nx: b.nx * s, nz: b.nz * s }; let d = dist(o.x, o.z, x, z) + (b === b0 ? 0 : 1); if (d >= bd) continue;
        if (this.inside(o.x, o.z) !== i || !i && !this.inside(o.lx, o.lz) || G && G.blk[G.at(o.lx, o.lz)] && G.dur[G.at(o.lx, o.lz)]) continue;
        for (const t of this.b) if (t.kind === 'porte' && dist(t.x, t.z, px, pz) < (t.m === 'b' ? 4.6 : 7.6) || t.kind === 'tour' && t.alive && dist(t.x, t.z, px, pz) < 4.2) d += 40;   // le bord des tours : seulement s'il n'y a pas mieux
        if (d < bd && this.echelles.some(e => dist(e.x, e.z, o.x, o.z) < 1.5) || d < bd && this.units.some(v => v !== u && v.ech && v.but && v.alive && dist(v.but.x, v.but.z, o.x, o.z) < 1.5)) d += 20;
        if (d < bd) { bd = d; best = o; }
      }
    } return best;
  }
  /** Monter par les échelles : le porteur la dresse, les autres le suivent. false = pas d'échelle. */
  grimpe(u) {
    if (u.ech) {
      if (u.but && !this.b[u.but.b].alive) u.but = null;
      if (!u.but) { const w = this.b[u.bid]; if (u.order === 'grimper' && w?.alive && w.kind === 'mur') u.but = this.pied(u, w, u.x, u.z); else if (this.G) { const p = this.G.parDessus(u.x, u.z, this.flag.x, this.flag.z); if (p) u.but = this.pied(u, this.b[p.b], p.x, p.z); } else { let m = null, bd = Infinity; for (const b of this.b) if (b.kind === 'mur' && b.alive) { const [x, z] = this.bpoint(u, b), d = dist(u.x, u.z, x, z); if (d < bd) { bd = d; m = b; } } if (m) u.but = this.pied(u, m, u.x, u.z); } if (!u.but) return false; }
      const r = this.walk(u, u.but.x, u.but.z, .7);
      if (r === null) { if (u.bid >= 0) { u.bid = -1; u.but = null; return true; } return false; }
      if (r) { this.echelles.push({ ...u.but, id: this.tick * 1000 + u.id, own: u.own, at: this.tick + 16, pret: this.tick + 16 }); u.ech = false; u.but = null; u.hx = 0 - this.echelles[this.echelles.length - 1].nx; u.hz = 0 - this.echelles[this.echelles.length - 1].nz; this.events.push({ e: 'echelle', x: u.x, z: u.z }); } return true;
    }
    let e = null, bd = Infinity; for (const q of this.echelles) { if (!this.auPied(u, q)) continue; const d = dist(u.x, u.z, q.x, q.z); if (d < bd) { bd = d; e = q; } }
    if (e) {
      if (e.tombe && bd < 2.6 && this.tick > e.tombe + 24) { e.tombe = 0; e.at = e.pret = this.tick + 16; u.hx = -e.nx; u.hz = -e.nz; this.events.push({ e: 'echelle', x: e.x, z: e.z }); return true; }   // on la relève
      if (bd < 2.6 && this.tick >= e.pret) { e.pret = this.tick + (this.phys ? 6 : 5); u.el = e; u.esc = 0; u.x = e.x; u.z = e.z; return true; }
      if (bd > 2.2 && this.walk(u, e.x, e.z, 1.6) === null) return false; const f = bd < 9 && this.foeOf(u); if (f && u.d.ranged) this.strike(u, f); return true;
    }
    // Un camarade porte une échelle : on le suit. S'il ne bouge pas, on la lui prend.
    let p = null; bd = Infinity; for (const v of this.units) if (v.ech && v.side === 'A' && v.alive && !v.gone) { const d = dist(u.x, u.z, v.x, v.z) + (v.own === u.own ? 0 : 60); if (d < bd) { bd = d; p = v; } } if (!p) return false;
    const actif = p.order !== 'tenir' && p.order !== 'replier' && p.order !== 'aller'; if (!actif && p.own === u.own && bd < 3) { p.ech = false; p.but = null; u.ech = true; return true; }
    if (!actif && p.own !== u.own) return false; const c = actif && p.but || p, r = this.walk(u, c.x + (c.nx || 0) * 3, c.z + (c.nz || 0) * 3, actif ? 4 : 2); if (r === null) return false; if (r) { const f = this.foeOf(u); if (f) this.strike(u, f); } return true;
  }
  /** Sur l'échelle : on monte, on passe le mur, on saute dans la cour. */
  monte(u) {
    const e = u.el, f = ++u.esc; u.hx = -e.nx; u.hz = -e.nz; u.still = 0; if (f <= this.MO) { u.x = e.x; u.z = e.z; return; }
    const k = (f - this.MO) / this.DE; u.x = e.x + (e.lx - e.x) * k; u.z = e.z + (e.lz - e.z) * k; if (f < this.MO + this.DE) return;
    u.esc = -1; u.el = null; u.but = null; u.tgt = u.foe = null; if (u.order === 'grimper') { u.order = 'entrer'; u.bid = -1; }
    // Le dernier tire l'échelle derrière lui s'il reste un mur à passer.
    const i = this.echelles.indexOf(e); if (i >= 0 && !u.ech && this.shut(u) && !this.units.some(v => v.side === 'A' && v.alive && !v.gone && !v.d.mount && !v.d.big && v !== u && (v.el === e || v.order !== 'tenir' && v.order !== 'replier' && dist(v.x, v.z, e.x, e.z) < 18 && this.auPied(v, e)))) { this.echelles.splice(i, 1); u.ech = true; }
  }
  /** Le bélier a fini : il libère le passage. */
  garer(u) { let g = null, bd = Infinity; for (const b of this.b) if (b.kind === 'porte' && !b.alive) { const d = dist(u.x, u.z, b.x, b.z); if (d < bd) { bd = d; g = b; } } u.order = 'tenir'; if (!g || bd > 9) return; const [ux, uz] = this.axe(g), s = this.cote(u, g), c = (u.x - g.x) * ux + (u.z - g.z) * uz < 0 ? -1 : 1; u.order = 'aller'; u.bid = -1; u.tx = g.x + g.nx * s * 5.2 + ux * c * 6.5; u.tz = g.z + g.nz * s * 5.2 + uz * c * 6.5; u.fx = -g.nx * s; u.fz = -g.nz * s; }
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
    if (this.G) return this.G.retient(u, ox, oz, u.pas >= this.tick);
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
    let v = u.d.speed * (u.atkB > 1 ? 1.06 : 1); if (this.G && this.G.dansFosse(u.x, u.z)) { v *= FOSSES[this.G.fosse].slow; u.run = 0; } if (this.phys) v = this.elan(u, v, dx / d, dz / d);
    const step = Math.min(v * TICK, d); u.x += dx / d * step; u.z += dz / d * step;
    u.hx = dx / d; u.hz = dz / d; u.run += step; u.moved = true;
    return false;
  }

  // ---------- Physique (règles 7) : tout le monde a un poids et un élan ----------
  /** On ne part pas à pleine vitesse, et on ralentit pour tourner. */
  elan(u, v, x, z) { const c = u.hx * x + u.hz * z; if (c < .2) u.va *= .5; else if (c < .8) u.va *= .85; u.va = Math.min(v, Math.max(u.va, v * .25) + (u.d.mount ? 5 : u.d.big ? 2.5 : 6.5) * TICK); return u.va; }
  /** Un choc : l'homme recule de f mètres par seconde dans la direction (x, z), puis ses pieds le freinent. */
  pousse(v, x, z, f) { if (v.high || v.el || v.st || v.d.big) return; const d = sq(x * x + z * z) || 1, k = f * (v.d.mount ? .35 : 1) / d; v.ix = clamp(v.ix + x * k, -7, 7); v.iz = clamp(v.iz + z * k, -7, 7); }
  /** À terre pour n dixièmes de seconde : il ne fait plus rien tant qu'il n'est pas relevé. */
  renverse(v, n) { if (!v.alive || v.gone || v.high || v.el || v.st || v.d.mount || v.d.big || v.bas > 0) return; v.bas = n; v.va = 0; v.run = 0; v.foe = v.tgt = null; this.events.push({ e: 'renverse', u: v.id, n }); }
  /** Il lâche l'échelle. Plus il est haut, plus il se fait mal. */
  chute(v) {
    const e = v.el, k = Math.min(1, v.esc / this.MO), dedans = v.esc > this.MO; v.el = null; v.esc = -1; this.events.push({ e: 'chute', u: v.id, h: k });
    if (dedans) { v.x = e.lx; v.z = e.lz; } else { const l = (this.rand() - .5) * 1.2, n = .3 + k * .9; v.x = e.x + e.nx * n - e.nz * l; v.z = e.z + e.nz * n + e.nx * l; this.constrain(v, e.x, e.z); }
    this.hurt(v, 3 + 24 * k, null, { f: 0, w: 'chute' }); this.renverse(v, 24 + Math.round(k * 12));
  }
  /** Les défenseurs du haut repoussent l'échelle : facile si elle est vide, impossible si elle est pleine d'hommes. */
  repousse(e) {
    if (e.tombe) return; let m = 0, n = 0; for (const u of this.units) if (u.el === e && u.esc <= this.MO) m++; if (m > 4) { e.eff = 0; return; }
    // Les deux hommes d'armes les plus proches, sur ce mur, courent à l'échelle ; les tireurs ne poussent que s'ils sont déjà à côté.
    const b = this.b[e.b], [ux, uz] = this.axe(b), x = e.x - e.nx * 2.6, z = e.z - e.nz * 2.6, L = []; for (const u of this.units) { if (u.side !== 'D' || !u.high || !u.alive || u.st || u.order !== 'tenir') continue; const l = (u.x - b.x) * ux + (u.z - b.z) * uz; if (l > b.hw || l < -b.hw || Math.abs((u.x - x) * e.nx + (u.z - z) * e.nz) > 2.6) continue; const d = dist(u.x, u.z, x, z); if (d < (u.d.ranged ? 2.3 : 9)) L.push([d, u]); }
    L.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id); for (const [d, u] of L.slice(0, 2)) { u.pous = this.tick; if (d < 2.3) { if (this.tick >= e.at) { n++; u.hx = e.nx; u.hz = e.nz; } continue; } const q = Math.min(u.d.speed * TICK, d); u.hx = (x - u.x) / d; u.hz = (z - u.z) / d; u.x += u.hx * q; u.z += u.hz * q; u.run += q; u.still = 0; u.moved = true; }
    if (!n) { e.eff = 0; return; } e.eff = (e.eff || 0) + n / (1 + m * .6); if (e.eff < 24) return;
    e.tombe = this.tick; e.pret = Infinity; e.eff = 0; this.events.push({ e: 'repousse', x: e.x, z: e.z, id: e.id }); for (const u of this.units) if (u.el === e) this.chute(u);
    for (const u of this.units) if (u.side === 'A' && u.alive && !u.gone && !u.el && !u.bas) { const a = (u.x - e.x) * e.nx + (u.z - e.z) * e.nz, l = (u.x - e.x) * e.nz - (u.z - e.z) * e.nx; if (a > .5 && a < 6 && l < .5 && l > -.5 && this.rand() < .5) { this.hurt(u, 10, null, { x: e.x, z: e.z, f: 1, w: 'chute' }); this.renverse(u, 20); } }
  }
  /** Un mur ou une tour s'écroule : gare à ceux qui sont dessous. */
  ecrase(b) {
    const t = b.kind === 'tour', r = t ? 5.5 : 3.8; for (const v of this.units) { if (!v.alive || v.gone || v.high || v.el || v.st || v.d.big) continue; const [ux, uz] = t ? [0, 0] : this.axe(b), l = (v.x - b.x) * ux + (v.z - b.z) * uz; if (!t && (l > b.hw + .6 || l < -b.hw - .6)) continue;
      const dx = v.x - b.x - ux * l, dz = v.z - b.z - uz * l, d = sq(dx * dx + dz * dz); if (d >= r) continue; this.pousse(v, dx, dz, 4.5 * (1 - d / r) + 1); this.hurt(v, 34 * (1 - d / r) + 6, null, { x: b.x + ux * l, z: b.z + uz * l, f: 3.5, w: 'pierre' }); this.renverse(v, 26); }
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
    if (u.d.belier) return null;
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
  /** o = d'où vient le coup, pour la physique : { x, z, f: force, w: genre }. */
  hurt(v, dmg, by, o) {
    if (!v.alive || v.gone) return; const X = o?.x ?? by?.x ?? v.x, Z = o?.z ?? by?.z ?? v.z, F = o?.f ?? 1, W = o?.w || ''; if (v.bas > 0) dmg *= 1.2;
    if (v.high) dmg *= v.cov; else if (v.still > 1.5) dmg *= .85;   // abrité / en position
    dmg *= (v.d.arm || 1) * v.defB;
    v.hp -= dmg; v.hitT = this.tick;
    if (v.hp <= 0) { if (by) by.tue++; v.alive = false; v.deadT = this.tick; this.events.push({ e: 'mort', u: v.id, x: X, z: Z, f: F, w: W }); if (v.ech) this.releve(v); if (v.el) { const e = v.el, q = v.esc; v.el = null; if (this.phys) for (const w of this.units) if (w.el === e && w.alive && w.esc < q && q - w.esc < 13 && this.rand() < .3) this.chute(w); } } // un corps qui tombe emporte celui d'en dessous
    else { if (W) this.events.push({ e: 'touche', u: v.id, x: X, z: Z, f: F, w: W }); if (this.phys && v.el && (F > 3 || W === 'balle' && this.rand() < .22)) this.chute(v); }
  }
  /** Un porteur tombe : le camarade le plus proche ramasse l'échelle. */
  releve(v) { v.ech = false; let p = null, bd = 16; for (const w of this.units) if (w.side === 'A' && w.own === v.own && w.alive && !w.gone && !w.ech && !w.d.mount && !w.d.big) { const d = dist(v.x, v.z, w.x, w.z); if (d < bd) { bd = d; p = w; } } if (p) { p.ech = true; p.but = v.but; } v.but = null; }
  damageB(b, dmg) {
    if (!b.alive || dmg <= 0) return; b.hp -= dmg; b.hitT = this.tick;
    if (b.hp <= 0) {
      b.hp = 0; b.alive = false; b.deadT = this.tick; if (b.kind !== 'tour') this.open.push(b); if (this.G) this.G.tombe(b); this.events.push({ e: 'ruine', b: b.id }); if (this.phys && b.kind !== 'porte') this.ecrase(b);
      if (b.kind === 'mur' && this.echelles.length) { for (const u of this.units) if (u.el && u.el.b === b.id) { u.x = u.el.x; u.z = u.el.z; u.el = null; u.esc = -1; if (u.alive) this.hurt(u, 30); if (this.phys) this.renverse(u, 30); } this.echelles = this.echelles.filter(e => e.b !== b.id); }
      if (b.kind === 'mur') for (const u of this.units) if (u.alive && u.high && (this.G ? u.wall === b.id : u.wside === b.side)) {
        const l = this.lateral(b, u.x, u.z); if (this.G || l > -b.hw && l < b.hw) { u.high = false; u.post = 'donjon'; u.x -= b.nx * 2; u.z -= b.nz * 2; u.home = this.G ? [this.flag.x, this.flag.z] : [u.x * .5, this.flag.z + 1.5]; this.hurt(u, 45); if (this.phys) this.renverse(u, 32); }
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
      const t = this.fly(u, d), ball = u.d.shot === 'balle', sal = ball && u.sal > this.tick, ok = this.rand() < (ball ? u.d.acc - .35 * d / u.d.range + (sal ? .2 : 0) : .8); if (sal) { u.sal = 0; dmg *= 1.25; }
      this.events.push({ e: 'tir', u: u.id, t: u.type, s: u.d.shot, x: u.x, z: u.z, high: u.high, tx: v.x, tz: v.z, thigh: v.high, T: t });
      if (ball) { if (ok) this.hurt(v, dmg, u, { x: u.x, z: u.z, f: 1.4, w: 'balle' }); }
      else { const e = ok ? 0 : u.d.lob ? 4 : 2.2; this.shots.push({ at: this.tick + Math.max(1, Math.round(t / TICK)), x: v.x + e * (this.rand() - .5) * 2, z: v.z + e * (this.rand() - .5) * 2, r: u.d.splash, dmg, side: u.side, high: v.high, lob: u.d.lob, fire: u.d.fire, ty: u.type, s: u.d.shot, by: u, ux: (v.x - u.x) / d, uz: (v.z - u.z) / d, nb: 0 }); }
      return;
    }
    let f = 1.2, w = 'lame'; if (u.high) { dmg *= .7; w = 'pierre'; f = 1.6; this.events.push({ e: 'pierre', x: u.x, z: u.z, tx: v.x, tz: v.z }); }
    else {
      if (v.d.mount) dmg *= u.d.cav || 1;
      if (u.d.mount) { if (u.run > 7 && u.d.chg > 1) { dmg *= u.d.chg; f = 4.5; w = 'charge'; this.events.push({ e: 'charge', x: v.x, z: v.z }); } if (v.d.ranged) dmg *= 1.25; }
      if (this.phys) {
        // Il voit venir le coup : il peut le parer, surtout avec un bouclier ; l'assaillant, qui s'élance, pare plus souvent.
        if (w === 'lame' && !v.d.ranged && !v.d.mount && !v.d.big && !v.bas && v.hx * (u.x - v.x) + v.hz * (u.z - v.z) > 0 && this.rand() < (v.side === 'A' ? .3 : .1) + (v.d.arme === 'epee' ? .1 : 0)) { dmg *= .15; f = .4; v.par = this.tick; this.events.push({ e: 'pare', u: v.id, by: u.id, x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 }); } else dmg *= 1.2;
        this.pousse(v, v.x - u.x, v.z - u.z, w === 'charge' ? 6 : f * (u.d.mount ? 1.6 : 1.1)); if (w === 'charge') { u.va *= .55; if (this.rand() < .75) this.renverse(v, 28); }
      }
      this.events.push({ e: 'choc', x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 });
      if (u.d.sweep) { let n = u.d.sweep - 1; for (const w of this.units) if (n > 0 && w !== v && w.side !== u.side && w.alive && !w.gone && this.canHit(u, w, u.d.range) < Infinity) { this.hurt(w, dmg * .8, u, { x: u.x, z: u.z, f: 1.6, w: 'lame' }); n--; } }
    }
    u.run = 0; this.hurt(v, dmg, u, { x: u.x, z: u.z, f, w });
  }
  strikeB(u, b, tx, tz) {
    const d = dist(u.x, u.z, tx, tz) || 1; u.hx = (tx - u.x) / d; u.hz = (tz - u.z) / d;
    if (u.cd > 0) return; u.cd = u.d.cd * (.9 + .2 * this.rand()); u.atkT = this.tick; u.mel = false;
    let dmg = u.dmg * u.atkB * (b.kind === 'mur' ? u.d.wall : u.d.bld) * (.9 + .2 * this.rand());
    if (u.d.belier) { let n = 0; for (const v of this.units) if (v.type === 'sapeur' && v.side === u.side && v.alive && !v.gone && dist(v.x, v.z, u.x, u.z) < 9) n++; dmg *= 1 + .25 * Math.min(3, n); this.events.push({ e: 'belier', u: u.id, x: tx, z: tz }); this.damageB(b, dmg); return; }
    if (this.siege && b.kind === 'porte') { this.events.push({ e: 'cogne', x: tx, z: tz }); this.damageB(b, b.max * .05); return; }   // de l'intérieur, on lève la barre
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
    if (this.siege) { if (!b?.alive) return false; if (u.d.belier && b.kind !== 'porte') { b = this.G ? this.gateFor(u) : this.b[0].alive ? this.b[0] : null; if (!b) return false; } if (b.kind === 'porte' && !u.d.belier && !this.derriere(u, b)) { const w = perceMur(u.d) && this.murPres(b); if (!w) return this.attendre(u, b); b = w; } else if (b.kind === 'mur' && !perceMur(u.d)) return this.shut(u) && this.passer(u); }
    else if ((b.kind === 'mur' ? u.d.wall : u.d.bld) <= 0) b = this.G ? b?.kind === 'mur' ? this.gateFor(u) : b : this.b[0].alive ? this.b[0] : null;   // une pique ne perce pas la pierre
    if (!b?.alive) return false;
    const [x, z] = this.bpoint(u, b), d = dist(u.x, u.z, x, z), r = u.d.belier ? 3.6 : Math.max(u.d.ranged && !(this.siege && b.kind === 'porte') ? u.d.range * .92 : 2.6, 2.6);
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

  /** Au cri de « Feu ! », on s'arrête un instant pour tirer, puis on reprend l'ordre en cours. */
  feu(u) { if (u.sal <= this.tick) return false; const f = u.foe; if (!f || !f.alive || f.gone || this.canHit(u, f, this.reach(u)) === Infinity) return false; this.strike(u, f); return true; }
  thinkA(u) {
    if (u.el) return this.monte(u); if (this.feu(u)) return;
    const foe = this.foeOf(u);
    const inU = this.inside(u.x, u.z);
    switch (u.order) {
      case 'replier': {
        const d = dist(u.x, u.z, 0, 0) || 1;
        const w = this.walk(u, u.x / d * (FIELD + 6), inU ? FIELD + 6 : u.z / d * (FIELD + 6));
        if (w === null) { if (foe) this.strike(u, foe); else if (this.siege) this.sortir(u); }
        if (Math.max(u.x, -u.x, u.z, -u.z) > FIELD || d > FIELD + 4) { u.gone = true; this.events.push({ e: 'parti', u: u.id }); }
        return;
      }
      case 'aller': {
        const r = this.walk(u, u.tx, u.tz, .5);
        if (r === true) { u.order = 'tenir'; if (!foe) { u.hx = u.fx; u.hz = u.fz; } }
        else if (r === null) { if (!this.passer(u)) u.order = 'tenir'; }   // enfermé dehors : on force la porte
        else if ((u.stuck = (u.x - u.px) ** 2 + (u.z - u.pz) ** 2 < .0009 ? (u.stuck || 0) + 1 : 0) > 15) u.order = 'tenir';
        return;
      }
      case 'cible': {
        const b = this.b[u.bid]; if (u.d.belier && !b.alive && this.siege) { u.order = 'entrer'; return; }
        if (foe && !u.d.ranged && dist(u.x, u.z, foe.x, foe.z) < 2.4) return this.strike(u, foe);
        if (!b.alive || !this.assault(u, b)) u.order = 'tenir';
        return;
      }
      case 'charger': {
        if (u.d.belier) { u.order = 'entrer'; return; } if (foe) return this.strike(u, foe);
        const open = !this.shut(u);
        const t = this.seek(u, v => open || this.inside(v.x, v.z) === inU && !v.high);
        if (t && !(t.high && !u.d.ranged && !inU && !open)) { if (this.walk(u, t.x, t.z, 1) !== null) return; }
        if (!inU && (this.G ? !open : this.b[0].alive)) this.passer(u); else if (!inU) this.walk(u, this.flag.x, this.flag.z, 2);
        else if (this.walk(u, this.flag.x, this.flag.z, 2.5) === null) this.passer(u);
        return;
      }
      case 'grimper': {
        if (u.d.mount || u.d.big || (inU && !this.shut(u))) { u.order = 'entrer'; return; } if (foe && !foe.high && dist(u.x, u.z, foe.x, foe.z) < 3) return this.strike(u, foe);
        if (!this.grimpe(u)) { if (!this.shut(u)) u.order = 'entrer'; else this.attendre(u); } return;
      }
      case 'entrer': {
        if (u.d.belier) { if (this.shut(u)) this.passer(u); else this.garer(u); return; }
        if (!inU) {
          if (foe && !foe.high && dist(u.x, u.z, foe.x, foe.z) < 3) return this.strike(u, foe);
          if (this.shut(u)) { this.passer(u); return; }
          this.walk(u, this.flag.x, this.flag.z, 2); return;
        }
        const df = foe ? dist(u.x, u.z, foe.x, foe.z) : 99, near = foe && (foe.high ? df < 6 : df < 14) ? foe : null;
        if (near) return this.strike(u, near);
        const t = this.seek(u, v => !v.high && this.inside(v.x, v.z) && dist(v.x, v.z, u.x, u.z) < 9);
        if (t) { this.walk(u, t.x, t.z, 1); return; }
        const a = u.id % 8, off = [[0, 0], [1.6, .4], [-1.6, .4], [3, 0], [-3, 0], [.8, 1.8], [-.8, 1.8], [2.4, 1.8]][a];
        if (this.walk(u, this.flag.x + off[0], this.flag.z + off[1], .5) === null) this.passer(u);
        return;
      }
      default: // tenir
        if (foe) this.strike(u, foe);
    }
  }
  /** Monter ou descendre l'escalier du rempart. */
  marches(u) {
    const [ax, az, bx, bz] = u.esk, k = Math.min(1, ++u.st / MARCHES), x = ax + (bx - ax) * k, z = az + (bz - az) * k, d = dist(ax, az, bx, bz) || 1; u.x = x; u.z = z; u.hx = (bx - ax) / d; u.hz = (bz - az) / d; u.moved = true; u.run += .25; u.high = u.sd > 0 ? k > .5 : k < .5;
    const b = this.b[u.wall]; if (!b?.alive) { u.st = 0; u.high = false; u.x = u.sd > 0 ? ax : bx; u.z = u.sd > 0 ? az : bz; return; }
    if (k < 1) return; u.st = 0; if (u.sd > 0) { u.high = true; u.cov = b.m === 'p' ? .6 : .75; u.hx = b.nx; u.hz = b.nz; } else { u.high = false; u.wall = -1; u.home ??= [bx, bz]; }
  }
  descend(u) { const b = this.b[u.wall], p = b ? this.escalier(b, u.x, u.z) : [u.x, u.z]; u.st = 0; u.sd = -1; u.esk = [u.x, u.z, p[0], p[1]]; this.marches(u); }
  /** Un défenseur suit l'ordre de son seigneur. */
  obeit(u) {
    if (u.high && u.d.big) { u.order = 'tenir'; return; }
    if (u.order === 'charger') {
      if (u.high) return this.descend(u); const foe = this.foeOf(u); if (foe) return this.strike(u, foe); const t = this.seek(u, v => !v.el && !v.high); if (!t) return; if (this.walk(u, t.x, t.z, 1) !== null) return;
      // il faut passer par une porte : la garnison sait ouvrir les siennes
      let b = null, bd = 1e9; for (const p of this.b) if (p.kind === 'porte') { const d = dist(p.x, p.z, t.x, t.z); if (d < bd) { bd = d; b = p; } } const s = this.inside(u.x, u.z) ? 4 : -4; if (b) this.poterne(u, b.x + b.nx * s, b.z + b.nz * s); return;
    }
    const w = u.vb >= 0 ? this.b[u.vb] : null; if (w && !w.alive) { u.vb = -1; u.order = 'tenir'; u.post = 'porte'; u.home = u.high ? null : [u.x, u.z]; return; }
    if (u.high) {
      if (!w || u.wall !== w.id) { return this.descend(u); }
      const d = dist(u.x, u.z, u.home[0], u.home[1]), q = Math.min(d, u.d.speed * TICK); if (d < .15) { u.order = 'tenir'; u.vb = -1; u.hx = w.nx; u.hz = w.nz; return; } u.hx = (u.home[0] - u.x) / d; u.hz = (u.home[1] - u.z) / d; u.x += u.hx * q; u.z += u.hz * q; u.run += q; u.moved = true; return;
    }
    const foe = this.foeOf(u); if (foe && dist(u.x, u.z, foe.x, foe.z) < 2.9) return this.strike(u, foe);
    if (w) {
      const p = u.but, r = this.walk(u, p[0], p[1], 1.1); if (r === null) this.poterne(u, p[0], p[1]); else if (r === true || dist(u.x, u.z, p[0], p[1]) < 2.2 && u.stuck > 6) { u.sd = 1; u.st = 0; u.wall = w.id; u.esk = [u.x, u.z, u.home[0], u.home[1]]; this.marches(u); return; }
    } else {
      const [x, z] = u.home, dr = this.G.droit(u.x, u.z, x, z), r = dr ? this.walk(u, x, z, .5) : this.walk(u, u.tx, u.tz, .5); if (r === true) { u.order = 'tenir'; u.hx = u.fx; u.hz = u.fz; return; } if (r === null) this.poterne(u, u.tx, u.tz);
    }
    const cx = u.bx - u.px, cz = u.bz - u.pz; u.bx = u.px; u.bz = u.pz; u.stuck = cx * cx + cz * cz < .0009 ? u.stuck + 1 : 0; if (u.stuck > 60) { u.order = 'tenir'; u.vb = -1; u.post = 'porte'; u.home = [u.x, u.z]; u.dehors = !this.inside(u.x, u.z); }
  }
  thinkD(u) {
    if (u.st) return this.marches(u); if (this.phys && u.high && u.pous === this.tick - 1) return; if (this.feu(u)) return; if (u.order !== 'tenir') return this.obeit(u);
    const foe = this.foeOf(u);
    if (u.high) { if (foe) this.strike(u, foe); return; }
    if (foe) return this.strike(u, foe);
    const lead = u.post === 'porte' ? 16 : 11, cx = u.post === 'porte' ? u.home[0] : this.flag.x, cz = u.post === 'porte' ? u.home[1] : this.flag.z;
    // Un garde posté dehors attaque ce qui approche, et court vers les échelles dès qu'on en dresse une.
    // Depuis qu'on grimpe aux murs, toute la garnison court vers l'intrus dès qu'il est dans la cour.
    const t = this.seek(u, v => !v.el && (this.inside(v.x, v.z) ? this.siege || dist(v.x, v.z, cx, cz) < lead || this.capture > 0 : u.dehors && dist(v.x, v.z, cx, cz) < (this.echelles.length ? 45 : 24)));
    if (t) { if (this.walk(u, t.x, t.z, 1) === null && this.siege && this.G) this.poterne(u); return; }
    const r = this.walk(u, u.home[0], u.home[1], .6); if (r === true) { u.hx = u.pk < 0 ? 0 : u.fx; u.hz = u.pk < 0 ? 1 : u.fz; }
    else if (r === null && u.pk >= 0 && this.G) this.poterne(u, u.home[0], u.home[1]);
  }

  /** Un défenseur enfermé dans l'avant-cour revient au donjon : la garnison sait ouvrir ses propres portes. */
  poterne(u, x, z) {
    const G = this.G, w = G.suite(x === undefined ? G.versDrapeau(true, false, this.flag.x, this.flag.z) : G.champ('h' + G.at(x, z), () => G.autour(x, z, 2.4), !!(u.d.mount || u.d.big), true), u.x, u.z); if (!w) return;
    // passer au milieu de la porte, sans accrocher les montants
    const p = (this.setup.v > 5 || u.order !== 'tenir') && G.gate[w[2]] >= 0 ? this.b[G.gate[w[2]]] : null; if (p) { const l = (u.x - p.x) * p.ux + (u.z - p.z) * p.uz, h = (u.x - p.x) * p.nx + (u.z - p.z) * p.nz, m = p.hw - (u.d.mount || u.d.big ? 1.7 : 1.2), c = clamp(l, -m, m), H = l > m + .2 || l < -m - .2 ? h : h > 0 ? -1.6 : 1.6; w[0] = p.x + p.ux * c + p.nx * H; w[1] = p.z + p.uz * c + p.nz * H; }
    const dx = w[0] - u.x, dz = w[1] - u.z, d = sq(dx * dx + dz * dz); if (d < .05) return;
    const step = Math.min(u.d.speed * TICK, d); u.pas = this.tick; u.wt = -1; u.x += dx / d * step; u.z += dz / d * step; u.hx = dx / d; u.hz = dz / d; u.run += step; u.moved = true;
  }
  /** Tambours et étendards : le courage se transmet aux voisins. */
  courage() {
    for (const u of this.units) { u.atkB = 1; u.defB = 1; }
    for (const c of this.units) if (c.d.aura && c.alive && !c.gone) for (const u of this.units) if (u.side === c.side && u.alive && dist(u.x, u.z, c.x, c.z) < c.d.aura) { if (c.d.buf === 'atk') u.atkB = AURA.atk; else u.defB = AURA.def; }
  }
  step() {
    if (this.over) return; if (this.tick % 8 === 0) this.courage(); this.tick++; this.events.length = 0; if (this.avis.length) { this.events.push(...this.avis); this.avis.length = 0; }
    for (const s of this.shots) if (s.at <= this.tick) {
      this.events.push({ e: 'boum', x: s.x, z: s.z, ty: s.ty, s: s.s, b: s.b, high: s.high, fire: s.fire, nb: s.nb, ux: s.ux, uz: s.uz });
      if (s.fire && s.b == null) this.fires.push({ x: s.x, z: s.z, r: s.r, dps: s.fire, side: s.side, end: this.tick + FIRE_S / TICK, at: this.tick });
      if (s.b != null) this.damageB(this.b[s.b], s.dmg);
      else for (const v of this.units) if (v.side !== s.side && v.alive && !v.gone && (s.lob || v.high === s.high)) { const d = dist(v.x, v.z, s.x, s.z); if (d < s.r) { const k = 1 - d / s.r; if (this.phys) this.pousse(v, v.x - s.x + (s.ux || 0) * .5, v.z - s.z + (s.uz || 0) * .5, 2 + 5 * k); this.hurt(v, s.dmg * (1 - .5 * d / s.r), s.by, { x: s.x - (s.ux || 0) * .4, z: s.z - (s.uz || 0) * .4, f: 2.5 + 4 * k, w: s.s }); if (this.phys && k > .4) this.renverse(v, 22); } }
    }
    // Un boulet plein ne s'arrête pas au premier choc : il rebondit deux fois, de moins en moins fort.
    if (this.phys) for (const s of this.shots) if (s.at <= this.tick && s.s === 'boulet' && s.b == null && !s.high && s.nb < 2) { const x = s.x + s.ux * 5.5, z = s.z + s.uz * 5.5; if (this.G ? this.G.vue(s.x, s.z, x, z) : this.inside(s.x, s.z) === this.inside(x, z)) this.shots.push({ ...s, at: this.tick + 3 + s.nb, x, z, dmg: s.dmg * .5, r: 1.3, nb: s.nb + 1 }); }
    if (this.shots.length) this.shots = this.shots.filter(s => s.at > this.tick);
    if (this.fires.length) { this.fires = this.fires.filter(f => f.end > this.tick); for (const f of this.fires) if ((this.tick - f.at) % 5 === 0) for (const v of this.units) if (v.side !== f.side && v.alive && !v.gone && !v.high && dist(v.x, v.z, f.x, f.z) < f.r) this.hurt(v, f.dps * .5); }

    for (const u of this.units) if (u.alive && !u.gone) {
      u.px = u.x; u.pz = u.z; u.moved = false; if (u.cd > 0) u.cd -= TICK;
      const ox = u.x, oz = u.z; let g = false;
      if (u.bas > 0) { u.bas--; if (u.cd < .5) u.cd = .5; } else if (u.side === 'A') this.thinkA(u); else this.thinkD(u);
      if (this.phys) { if (!u.moved) { if (u.va > 1.5 && !u.high && !u.el && !u.st) this.pousse(u, u.hx, u.hz, u.va * .3); u.va = 0; } if (u.ix || u.iz) { if (!u.high && !u.el && !u.st) { u.x += u.ix * TICK; u.z += u.iz * TICK; g = true; } u.ix *= .72; u.iz *= .72; if (u.ix * u.ix + u.iz * u.iz < .01) u.ix = u.iz = 0; } if (g && !u.moved) this.constrain(u, ox, oz); }
      if (u.moved) { u.still = 0; if (!u.high && !u.el && !u.st) this.constrain(u, ox, oz); } else { u.still += TICK; if (u.still > 1) u.run = 0; }
    }
    if (this.echelles.length) { this.echelles = this.echelles.filter(e => this.b[e.b].alive); if (this.phys) for (const e of this.echelles) this.repousse(e); }
    // Les hommes ne se marchent pas dessus
    const g = this.units.filter(u => u.alive && !u.gone && !u.high && !u.el && !u.st).sort((a, b) => a.x - b.x || a.id - b.id);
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
      if (t) { b.cd = this.c.tcd; const f = b.m ? TOURS[b.m].dmg : 1; this.events.push({ e: 'tir', t: 'tour', x: b.x, z: b.z, tx: t.x, tz: t.z, high: true }); if (this.rand() < .7) this.hurt(t, this.c.tdmg * f * (.9 + .2 * this.rand()), null, { x: b.x, z: b.z, f: 1.6, w: 'balle' }); }
    }
    this.checkEnd();
  }

  checkEnd() {
    let a = 0, d = 0, capA = 0, capD = 0;
    for (const u of this.units) if (u.alive && !u.gone) {
      if (u.d.belier) continue; const near = !u.high && !u.el && dist(u.x, u.z, this.flag.x, this.flag.z);
      if (u.side === 'A') { a++; if (near !== false && near < 5 && this.inside(u.x, u.z)) capA++; } else { d++; if (near !== false && near < 6) capD++; }
    }
    if (capA && !capD) this.capture += TICK; else this.capture = Math.max(0, this.capture - TICK);
    if (this.capture >= this.prise) this.end(true, 'drapeau');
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
