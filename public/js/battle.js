// La bataille : affichage 3D du moteur + commandement des bataillons.
import { THREE, daylight, tempsDe, Rig, Puffs, mat } from './gfx.js';
import { Stage, field, hill, chemin } from './world.js';
import { buildCastle, terre } from './castle3d.js';
import { camp } from './camp.js';
import { Troops, team } from './soldiers3d.js';
import { Decor, Gravats } from './physique.js';
import { boutonEcran } from './ecran.js';
import { Sim, TICK, MAX_TICKS, MARCHES, SALVE, advance } from '../shared/sim.js';
import { UNITS, TYPES, MAX_GROUPS, SIGNALS, ECHELLE, perceMur } from '../shared/rules.js';
import { flagCanvas } from './flag.js';
import { sfx, ambiance } from './audio.js';

const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const GCOL = ['#ff5a5a', '#5aa8ff', '#ffd24a', '#7ee081', '#d18bff', '#ff9d4a', '#62e0dc', '#ff8fc4', '#c9d66b', '#b9a4ff', '#f0b48a', '#9fd0ff'];
const PCOL = GCOL.slice(6);   // une couleur par joueur ; les six premières sont pour mes bataillons
// Ce que dit le soldat le plus important du front quand on ne peut pas entrer
const CRIS = {
  rien: ['Capitaine, on ne sait pas entrer dans le château ! On n’a ni échelles pour monter, ni bélier à 4 roues pour casser la porte.', `Achète des échelles (${ECHELLE.cost} pompes) ou un bélier (${UNITS.belier.cost} pompes) dans Armée, puis reviens.`],
  deux: ['Capitaine, il reste un mur devant nous ! Il nous faut encore une échelle ou un bélier.', 'Replie tes soldats pour les sauver, ou garde ta position.'],
  porte: ['Capitaine, on ne casse pas une porte à la main ! Il faut un bélier. Mais on a des échelles.', ''],
  belier: ['Capitaine, la porte est fermée ! Le bélier attend tes ordres.', ''],
  trou: ['Capitaine, on n’a ni échelles ni bélier ! Mais on peut encore ouvrir un trou dans un mur.', 'Choisis tes canons, puis touche un mur.'],
  cheval: ['Capitaine, nos chevaux ne montent pas aux échelles ! Il faut un bélier pour casser la porte.', '']
};
const NOMS = ['Barnabé', 'Gaspard', 'Anselme', 'Thibault', 'Mathurin', 'Hyacinthe', 'Léonard', 'Blaise', 'Firmin', 'Ambroise', 'Bertrand', 'Cyprien', 'Eustache', 'Gauvain', 'Jacquemin', 'La Fleur', 'Sans-Souci', 'La Tulipe', 'Belle-Rose', 'Brin d’Amour', 'La Violette', 'Tranche-Montagne', 'Va-de-Bon-Cœur'];
const LAG = 2;   // en direct, l'écran suit l'horloge du serveur avec 0,2 s de retard : les ordres ont le temps d'arriver
const DOING = { tenir: 'Tient sa position', aller: 'En marche', charger: 'Charge', entrer: 'Entre dans le château', cible: 'Démolit', replier: 'Se replie', grimper: 'Monte aux échelles' };
const ORDERS = [
  ['entrer', 'Entrer', 'Prendre le drapeau : par la porte ouverte, une brèche ou les échelles'], ['porte', 'Casser la porte', 'Envoyer le bélier sur la porte'], ['grimper', 'Grimper', 'Dresser les échelles et passer par-dessus le mur'],
  ['charger', 'Charger', 'Foncer sur l’ennemi le plus proche'], ['tenir', 'Tenir', 'Rester sur place : 15 % de dégâts en moins'], ['replier', 'Replier', 'Quitter la bataille et sauver ces soldats']];

// Quand c'est mon château qu'on attaque
const POSTE = { rempart: 'Remparts', porte: 'Porte', donjon: 'Drapeau', cheval: 'Cavaliers' };
const DOING_D = { tenir: 'Garde son poste', aller: 'En marche', charger: 'Sort attaquer', replier: 'Court au drapeau' };
const ORDERS_D = [['replier', 'Tous au drapeau', 'Défendre le drapeau de près'], ['charger', 'Sortir attaquer', 'Ouvrir la porte et foncer sur l’ennemi'], ['tenir', 'Garder ici', 'S’arrêter et défendre cet endroit']];

/** Cratères laissés par les explosions. */
class Scars {
  constructor(scene, n = 48) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128); for (let i = 0; i < 16384; i++) { const x = i % 128 - 64, y = (i >> 7) - 64, a = Math.atan2(y, x), d = Math.hypot(x, y) / 60 * (1 + .16 * Math.sin(a * 5 + 1) + .1 * Math.sin(a * 11) + (Math.random() - .5) * .12), k = Math.max(0, 1 - d); im.data.set([44, 34, 24, 255 * Math.min(.85, k * 1.7)], i * 4); } g.putImageData(im, 0, 0); this.t = new THREE.CanvasTexture(c); this.n = n; this.i = 0; this.m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.t, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), n); this.m.material.userData.own = true; this.m.count = 0; this.m.frustumCulled = false; this.m.receiveShadow = true; scene.add(this.m); }
  add(x, y, z, r) { const i = this.i++ % this.n; this.m.setMatrixAt(i, new THREE.Matrix4().makeRotationY(Math.random() * 6).scale(new THREE.Vector3(r, 1, r)).setPosition(x, y + .05 + i * .0006, z)); this.m.count = Math.min(this.i, this.n); this.m.instanceMatrix.needsUpdate = true; }
  free() { this.t.dispose(); }
}

export class BattleScene extends Stage {
  /** b = bataille renvoyée par le serveur ; hooks = { flush(list), end(over) }
   *  Assaut commun en direct (b.live) : hooks = { now(), send(list), signal(k, x, z), resync(), end(over), quit() } */
  constructor(R, b, root, hooks) {
    super(R); this.b = b; this.root = root; this.hooks = hooks; this.co = !!b.live && !b.res; this.camp = b.camp === 'D' && !b.res ? 'D' : 'A'; this.live = (b.mine || this.camp === 'D') && !b.res; this.sim = new Sim(b.setup); this.log = this.co ? b.orders.slice() : this.live ? [] : b.orders; this.oi = 0; this.sent = 0;
    this.lvl = b.setup.castle; this.T = terre(this.lvl, this.sim); this.sol = this.T.marche; this.light = daylight(this.scene, { span: 74, temps: tempsDe(b.setup.seed) }); field(this.scene, b.setup.seed % 9 + 1, this.lvl, this.T); this.castle = buildCastle(this.lvl, b.defFlag, { plan: b.setup.plan, sim: b.setup.plan ? this.sim : null }); this.scene.add(this.castle.G);
    this.puffs = new Puffs(this.scene); this.troops = new Troops(this.scene, this.sim.units.length + 4); { const A = b.parts || [{ color: b.attColor, flag: b.attFlag }], cols = new Set(A.map(p => p.color)), D = [{ color: b.defColor, flag: b.defFlag }, ...(b.setup.allies || [])]; this.teams = { A: A.map(p => team(p.color, p.flag)), D: D.map(p => team(cols.has(p.color) ? '#5a5048' : p.color, p.flag)) }; } this.haut = this.castle.haut;
    { const S = this.sim, P = this.castle.parts, k = S.keep; this.decor = new Decor(this.sol, S.b.filter(b => b.kind === 'mur').map(b => { const [ux, uz] = S.axe(b), bois = b.m === 'b', h = this.haut(b.x - b.nx * .5, b.z - b.nz * .5); return { id: b.id, x: b.x, z: b.z, nx: b.nx, nz: b.nz, ux, uz, hw: b.hw, h, pa: h + (bois ? 1.15 : 1.25), f: bois ? [-1.75, -.2, -.2, .24, .24] : [-2.75, -.78, .7, 1.26, .8], on: () => b.alive }; }), [...S.b.filter(b => b.kind === 'tour').map(b => ({ x: b.x, z: b.z, r: 2.6, h: (P[b.id]?.h || 9) - 3, on: () => b.alive })), { x: k.x, z: k.z, r: k.r, h: 12, on: () => true }]); this.gravats = new Gravats(this.scene, this.decor); this.ech = new Map(); }
    this.r = this.sim.units.map(u => ({ y: u.high ? this.haut(u.x, u.z) : this.sol(u.x, u.z), yaw: Math.atan2(u.hx, u.hz), run: 0, x: u.x, z: u.z, vx: 0, vz: 0, lx: 0, lz: 0, wx: 0, wz: 0, ox: 0, oy: 0, oz: 0 })); this.balls = []; this.ballGeo = new THREE.SphereGeometry(.2, 8, 6); this.ballMat = new THREE.MeshStandardMaterial({ color: '#1d1d22', roughness: .4, metalness: .6 }); this.ballMat.userData.own = true;
    const ring = new THREE.RingGeometry(.76, .9, 22).rotateX(-Math.PI / 2); this.rings = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: .62, depthWrite: false }), Math.max(1, this.sim.units.length * 2)); this.rings.material.userData.own = true; this.rings.frustumCulled = false; this.rings.setColorAt(0, new THREE.Color(1, 1, 1)); this.scene.add(this.rings);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false })); this.mark.material.userData.own = true; this.mark.visible = false; this.scene.add(this.mark);
    this.here = b.parts?.map(p => p.in) || []; this.makeGroups();
    this.sel = new Set(this.groups.length ? [0] : []); this.speed = 1; this.paused = true; this.acc = 0; this.shake = 0; this.ray = new THREE.Raycaster();
    const S = this.sim.S; this.scars = new Scars(this.scene); this.rig = new Rig(this.cam, R.domElement, { x: 0, z: S * .5 + 11, dist: this.cam.aspect < .8 ? 108 : 80, yaw: .16, pitch: .6, min: 8, max: 135, pmin: .1, lim: 72, tap: (x, y) => this.tap(x, y) });
    const cote = b.setup.groups[0]?.side || 'sud', [ax, az] = { sud: [0, 1], nord: [0, -1], est: [1, 0], ouest: [-1, 0] }[cote] || [0, 1], d = this.camp === 'D', dos = Math.atan2(d ? -ax : ax, d ? -az : az), F = this.sim.flag, L = this.sim.loin;
    this.bivouac = camp(this.scene, { side: cote, loin: L + Math.min(12, Math.ceil(this.sim.units.filter(u => u.side === 'A').length / 22) * 2.2), sol: (x, z) => this.sol(x, z) + hill(x, z), seed: b.setup.seed % 997, color: b.attColor, flag: b.attFlag, route: chemin });
    // L'arrivée : la caméra part au ras des hommes, puis s'envole jusqu'à la place du capitaine.
    Object.assign(this.rig.g, d ? { x: ax * S * .55, z: az * S * .55, yaw: dos + .16, pitch: .68, dist: this.cam.aspect < .8 ? 112 : 84 } : { x: ax * (S * .5 + 11), z: az * (S * .5 + 11), yaw: dos + .16 });
    if (this.live && !matchMedia('(prefers-reduced-motion:reduce)').matches) { Object.assign(this.rig, d ? { x: F.x, z: F.z, dist: 17, pitch: .2, yaw: dos + .9 } : { x: ax * L, z: az * L, dist: 14, pitch: .17, yaw: dos + .45 }); this.rig.lent = 3.4; }
    this.bruit = 0; this.pasT = 0; this.rig.floor = (x, z) => this.sol(x, z) - 1; this.ui(); this.inset(0, this.live ? 150 : 0); if (!this.live || this.co) this.paused = false; if (this.co) this.catchUp(Math.max(0, this.clockTick() - 1), true);
  }
  /** Le mur sur lequel se tenait ce soldat est-il tombé ? */
  fallen(u) { return this.sim.b.some(b => { if (b.kind !== 'mur' || b.alive) return false; const x = u.x - b.x, z = u.z - b.z; return Math.abs(x * b.nx + z * b.nz) < 3.2 && Math.abs(x * b.nz - z * b.nx) < b.hw; }); }
  /** La porte la plus proche des bataillons choisis (il peut y en avoir plusieurs). */
  porte() { const u = this.sim.units[this.ids()[0]]; return ((this.sim.G && u ? this.sim.gateFor(u) : null) || this.sim.b.find(b => b.kind === 'porte' && b.alive) || this.sim.b[0]).id; }
  /** En assaut commun : mes bataillons, et (pour le chef) un bataillon par joueur absent. */
  makeGroups() {
    if (this.camp === 'D') { const L = this.sim.units.filter(u => u.side === 'D'), q = u => u.d.mount ? 'cheval' : u.post; this.groups = ['rempart', 'porte', 'donjon', 'cheval'].map(k => ({ own: -1, nom: POSTE[k], ids: L.filter(u => q(u) === k).map(u => u.id) })).filter(g => g.ids.length); return this.regroup(); }
    this.pick = null; this.drawQui(); const S = this.b.setup.groups, of = f => this.sim.units.filter(u => u.side === 'A' && f(u)).map(u => u.id); if (!this.co) { this.groups = S.map((g, i) => ({ ids: of(u => u.group === i) })); return this.regroup(); }
    const me = this.b.me, mine = (this.groups || []).filter(g => g.own === me); this.groups = mine.length ? mine : S.flatMap((g, i) => g.own === me ? [{ own: me, ids: of(u => u.group === i) }] : []); if (me === 0) this.b.parts.forEach((p, i) => { if (i && !this.here[i]) this.groups.push({ own: i, who: p.name, ids: of(u => u.own === i) }); }); this.regroup();
  }
  /** Couleur d'un bataillon : la mienne, ou celle du joueur absent que je mène. */
  tint(i) { const g = this.groups[i]; return g?.who ? PCOL[g.own] : GCOL[(i ?? 0) % 6]; }
  // ---------- Horloge partagée ----------
  clockTick() { return (this.hooks.now() - this.b.live.start) / (TICK * 1000) - LAG; }
  /** Refait toute la bataille jusqu'à `tick` : quand on arrive en retard, ou qu'un ordre est arrivé trop tard. */
  catchUp(tick, first) {
    if (!first) { this.sim = new Sim(this.b.setup); this.oi = 0; } this.oi = advance(this.sim, this.log, this.oi, Math.min(tick, MAX_TICKS + 1)); this.sim.events.length = 0; for (const b of this.sim.b) this.castle.ruin(b.id, !b.alive);
    if (first) for (const u of this.sim.units) { const r = this.r[u.id]; r.y = u.high ? this.haut(u.x, u.z) : this.sol(u.x, u.z); r.yaw = Math.atan2(u.hx, u.hz); }
  }
  onOrder(i, o) { if (!this.co || i < this.log.length) return; if (i > this.log.length) return this.hooks.resync(); this.log.push(o); if (o.t < this.sim.tick) this.catchUp(this.sim.tick); }
  /** L'état complet renvoyé par le serveur après une coupure. */
  onState(b) { if (!this.co || b.res) return; const same = this.log.length <= b.orders.length && this.log.every((o, i) => o.t === b.orders[i].t && o.u.length === b.orders[i].u.length), old = this.log.length; this.log = b.orders.slice(); if (!same || this.log.slice(old).some(o => o.t < this.sim.tick)) this.catchUp(this.sim.tick); this.onParts(b.parts.map(p => p.in)); }
  onParts(on) { const was = this.here; this.here = on; if (!this.co) return; on.forEach((v, i) => { if (v !== !!was[i] && i !== this.b.me) this.say(v ? `${this.b.parts[i].name} est là !` : `${this.b.parts[i].name} est parti : son sergent prend la suite.`, 2600); }); if (this.b.me === 0) { this.makeGroups(); for (const i of [...this.sel]) if (!this.groups[i]) this.sel.delete(i); this.drawCards(); } this.drawParts(); }
  onSignal(e) { const p = this.b.parts[e.by], d = el('div', 'sig', ''); d.append(el('b', '', p.name), el('span', '', SIGNALS[e.k])); d.style.setProperty('--g', PCOL[e.by]); this.labels.append(d); this.sigs.push({ d, x: e.x, z: e.z, t: 0 }); this.beacon(e.x, e.z, PCOL[e.by]); sfx.ordre(); }
  beacon(x, z, c) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.6, 26, 16, 1, true).translate(0, 13, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.material.userData.own = true; m.position.set(x, this.sol(x, z), z); this.scene.add(m); this.beams.push({ m, t: 0 }); }
  drawParts() {
    if (!this.pl) return; const S = this.sim, n = this.b.parts.map(() => 0); for (const u of S.units) if (u.side === 'A' && u.alive && !u.gone) n[u.own]++; if (this.camp === 'D') return;
    this.pl.replaceChildren(...this.b.parts.map((p, i) => { const d = el('div', this.here[i] || p.bot ? '' : 'away'); d.style.setProperty('--g', PCOL[i]); d.append(flagCanvas(p.flag, 40, 30), el('b', '', p.name + (i === this.b.me ? ' (toi)' : p.bot ? ' (ordi)' : '')), el('span', '', n[i])); d.title = this.here[i] ? 'Il commande ses soldats' : 'Absent : son sergent commande'; return d; }));
  }
  regroup() { this.gof = {}; this.groups.forEach((g, i) => g.ids.forEach(id => this.gof[id] = i)); }

  // ---------- Interface ----------
  ui() {
    const r = this.root; r.replaceChildren(); r.hidden = false;
    const top = el('div', 'b-top'); this.tt = el('b', 'b-time'); const names = el('span', 'b-names', `${this.b.attName} attaque ${this.b.defName}`);
    this.bp = el('button', 'sm', 'Pause'); this.bp.onclick = () => this.pause(); this.bs = el('button', 'sm', '×1'); this.bs.onclick = () => { this.speed = this.speed === 1 ? 2 : this.speed === 2 && !this.live ? 4 : 1; this.bs.textContent = '×' + this.speed; };
    top.append(this.tt, names); if (!this.co) top.append(this.bp, this.bs); if (!this.live || this.co) { const q = el('button', 'sm', 'Quitter'); q.onclick = () => this.co ? this.hooks.quit() : this.hooks.end(null); top.append(q); } top.append(boutonEcran());
    this.bars = el('div', 'b-bars'); this.labels = el('div', 'b-labels'); this.msg = el('div', 'b-msg'); r.append(this.labels, top, this.msg); this.sigs = []; this.beams = []; this.names = []; this.pl = null;
    if (this.camp === 'D') names.textContent = `${this.b.attName} attaque ton château`; if (this.b.parts?.length > 1 && this.camp === 'A') { this.pl = el('div', 'b-parts'); r.append(this.pl); this.msg.classList.add('bas'); this.drawParts(); }
    if (this.live) {
      this.cmd = el('div', 'b-cmd'); this.cards = el('div', 'b-cards'); this.qui = el('div', 'b-qui'); this.qui.hidden = true; this.ord = el('div', 'b-ord');
      for (const [k, n, tip] of this.camp === 'D' ? ORDERS_D : ORDERS) { const b = el('button', 'ord ' + k, n); b.title = tip; b.onclick = () => this.order(k === 'porte' ? { k: 'cible', b: this.porte() } : { k }); this.ord.append(b); }
      this.feuB = el('button', 'ord feu', 'Feu !'); this.feuB.title = 'Tous les tireurs choisis tirent ensemble, mieux et plus fort (toutes les 25 secondes)'; this.feuB.onclick = () => this.salve(); this.ord.prepend(this.feuB);
      const d = el('button', 'ord div', 'Diviser'); d.title = 'Envoyer une partie des soldats dans un nouveau bataillon'; d.onclick = () => this.split(); this.ord.append(d);
      if (this.co && this.camp === 'A' && this.b.parts.length > 1) { const g = el('button', 'ord signal', 'Signaler'); g.title = 'Montrer un endroit à tes alliés'; g.onclick = () => this.signals(); this.ord.append(g); }
      this.cmd.append(this.qui, this.cards, this.ord); r.append(this.cmd); this.drawCards();
      if (!this.co) { this.go = el('div', 'b-go'); const h = el('p', '', 'Touche un soldat, choisis combien partent avec lui, puis touche l’endroit où ils doivent aller. Pour bouger tout un bataillon, prends sa carte en bas.'); const b = el('button', 'main', 'À l’attaque !'); b.onclick = () => { this.go.remove(); this.go = null; this.pause(false); sfx.tambour(); }; this.go.append(h, b); r.append(this.go); }
    }
    this.gl = this.groups.map(() => null); this.bl = new Map(); this.flagL = null;
  }
  pause(v = !this.paused) { if (this.go) { this.go.remove(); this.go = null; } this.paused = v; this.bp.textContent = v ? 'Reprendre' : 'Pause'; this.say(v ? 'En pause : tu peux quand même donner des ordres.' : ''); }
  say(t, ms = 0) { this.msg.textContent = t; clearTimeout(this.mt); if (ms) this.mt = setTimeout(() => { this.msg.textContent = this.paused && !this.go ? 'En pause : tu peux quand même donner des ordres.' : ''; }, ms); }
  alive(i) { return this.groups[i].ids.map(id => this.sim.units[id]).filter(u => u.alive && !u.gone); }
  drawCards() {
    const all = el('button', 'card all' + (this.sel.size > 1 && this.sel.size === this.groups.length && !this.pick ? ' on' : ''), 'Tous'); all.onclick = () => { this.lacher(); this.sel = new Set(this.groups.map((_, i) => i)); this.drawCards(); };
    this.cards.replaceChildren(...this.groups.map((g, i) => {
      const us = this.alive(i), b = el('button', 'card' + (this.sel.has(i) && !this.pick ? ' on' : '')); b.style.setProperty('--g', this.tint(i)); const n = {}; us.forEach(u => n[u.type] = (n[u.type] || 0) + 1);
      b.append(el('b', '', g.who || g.nom || ROMAN[i]), el('strong', '', us.length), el('span', '', TYPES.filter(t => n[t]).map(t => `${n[t]} ${n[t] > 1 ? UNITS[t].plural.toLowerCase() : UNITS[t].name.toLowerCase()}`).join(', ') || 'Hors de combat'), el('em', '', us.length ? (this.camp === 'D' ? DOING_D : DOING)[this.doing(us)] : ''));
      b.disabled = !us.length; b.onclick = e => { this.lacher(); if (e.shiftKey || e.ctrlKey) this.sel.has(i) ? this.sel.delete(i) : this.sel.add(i); else this.sel = new Set([i]); sfx.clic(); this.drawCards(); }; return b;
    }), ...(this.groups.length > 1 ? [all] : []));
    this.sig = this.cardSig();
  }
  doing(us) { const c = {}; let best = 'tenir', n = 0; for (const u of us) { c[u.order] = (c[u.order] || 0) + 1; if (c[u.order] > n) { n = c[u.order]; best = u.order; } } return best; }
  cardSig() { return this.groups.map((_, i) => { const u = this.alive(i); return u.length + this.doing(u); }).join(); }
  // ---------- Prendre quelques soldats du doigt ----------
  /** On a touché ce soldat : lui et ses n − 1 camarades les plus proches, du même genre, attendent un ordre. */
  prendre(u) {
    const g = this.gof[u.id], own = this.groups[g].own, L = this.groups.flatMap((q, i) => q.own === own ? this.alive(i) : []).filter(v => v.type === u.type).sort((a, b) => (a.x - u.x) ** 2 + (a.z - u.z) ** 2 - (b.x - u.x) ** 2 - (b.z - u.z) ** 2 || a.id - b.id);
    this.pick = { type: u.type, g, L: L.map(v => v.id), n: Math.min(this.combien || 1, L.length) }; this.sel = new Set([g]); sfx.clic(); this.drawQui(); this.drawCards(); this.say('Touche maintenant l’endroit où ils doivent aller.', 3000);
  }
  lacher() { if (!this.pick) return; this.pick = null; this.drawQui(); }
  pris() { return this.pick.L.filter(i => { const u = this.sim.units[i]; return u.alive && !u.gone; }); }
  drawQui() {
    const q = this.pick, D = this.qui; if (!D) return; D.hidden = !q; if (!q) return; const m = this.pris().length, n = q.n = Math.max(1, Math.min(m, q.n)), met = v => { q.n = Math.max(1, Math.min(m, v)); this.combien = q.n; sfx.clic(); this.drawQui(); };
    const bt = (t, f, k = '', tip) => { const b = el('button', 'sm ' + k, t); b.onclick = f; if (tip) b.setAttribute('aria-label', tip); return b; }, a = bt('−', () => met(n - 1), '', 'Un de moins'), z = bt('+', () => met(n + 1), '', 'Un de plus'), t = el('strong', '', `${n} ${(n > 1 ? UNITS[q.type].plural : UNITS[q.type].name).toLowerCase()}`); a.disabled = n <= 1; z.disabled = n >= m;
    D.replaceChildren(a, t, z, ...[5, 10].filter(v => v < m).map(v => bt(v, () => met(v), n === v ? 'on' : '')), ...(m > 1 ? [bt('Tous', () => met(m), n === m ? 'on' : '')] : []));
  }
  ids() { return this.pick ? this.pris().slice(0, this.pick.n) : [...this.sel].flatMap(i => this.alive(i).map(u => u.id)); }

  order(o, u = this.ids()) {
    if (!this.live || this.sim.over) return; this.cri?.remove(); if (!u.length) return this.say('Choisis d’abord un bataillon.', 2000);
    const c = { t: this.sim.tick, ...o, u }; if (c.x != null) { c.x = Math.round(c.x * 10) / 10; c.z = Math.round(c.z * 10) / 10; }
    if (this.co) { const out = []; for (let i = 0; i < u.length; i += 100) out.push({ ...c, u: u.slice(i, i + 100) }); this.hooks.send(out); } else
    // L'ordre part au serveur ET s'applique ici : les deux moteurs restent identiques.
    for (let i = 0; i < c.u.length; i += 100) { const p = { ...c, u: c.u.slice(i, i + 100) }; this.log.push(p); this.sim.command(p); }
    sfx.ordre(); if (o.k === 'charger') { const v = this.sim.units[u[0]]; sfx.clameur(.4 + .8 * this.vol(v.x, v.z)); } const b = this.sim.b[c.b]; if (o.k === 'cible' && b?.kind !== 'porte' && !u.some(i => b.kind === 'mur' ? perceMur(this.sim.units[i].d) : this.sim.units[i].d.bld > .3)) this.say(b.kind === 'mur' ? 'Il faut des canons ou des mortiers pour trouer un mur, ou des échelles pour passer par-dessus.' : 'Il faut des canons, des mortiers, des grenadiers ou des sapeurs pour abattre ça.', 3500);
    const p = o.k === 'aller' ? [o.x, o.z] : b ? [b.x, b.z] : null; if (p) { const la = b && o.k === 'aller'; this.mark.position.set(p[0], (la ? this.haut(p[0], p[1]) : this.sol(p[0], p[1])) + .15, p[1]); this.mark.visible = true; this.markT = 0; this.mark.material.color.set(b && !la ? '#ff4b4b' : '#fff'); } this.drawCards();
  }
  tireurs() { return this.ids().filter(i => this.sim.units[i].d.shot === 'balle'); }
  attente() { const k = this.camp === 'D' ? 'D0' : 'A' + (this.co ? this.b.me : 0); return Math.max(0, Math.ceil(((this.sim.salves[k] ?? -1e9) + SALVE - this.sim.tick) / 10)); }
  salve() { const t = this.tireurs(); if (!t.length || this.attente()) return; const S = this.sim; if (!t.some(i => S.nearest(S.units[i], S.reach(S.units[i])))) return this.say('Aucun ennemi à portée de tir.', 1800); this.order({ k: 'salve' }, t); }
  /** Choisir une phrase, puis toucher le terrain. */
  signals() { if (this.sb) { this.sb.remove(); this.sb = null; return; } this.sb = el('div', 'b-sig'); SIGNALS.forEach((s, k) => { const b = el('button', 'sm', s); b.onclick = () => { this.sb.remove(); this.sb = null; this.sigK = k; this.say('Touche l’endroit à montrer.', 4000); }; this.sb.append(b); }); this.root.append(this.sb); }
  tap(sx, sy) {
    if (!this.live || this.sim.over) return; const c = this.R.domElement;
    if (this.sigK != null) { const k = this.sigK; this.sigK = null; this.ray.setFromCamera(new THREE.Vector2(sx / c.clientWidth * 2 - 1, 1 - sy / c.clientHeight * 2), this.cam); const o = this.ray.ray, q = -o.origin.y / o.direction.y; this.say(''); if (q > 0) this.hooks.signal(k, Math.round(o.origin.x + o.direction.x * q), Math.round(o.origin.z + o.direction.z * q)); return; }
    let best = null, bd = 26; for (const u of this.sim.units) if (u.alive && !u.gone) { const p = this.screen(u.x, this.r[u.id].y + 1, u.z), d = Math.hypot(p.x - sx, p.y - sy); if (d < bd) { bd = d; best = u; } }
    if (this.camp === 'D') { if (best?.side === 'D') return this.gof[best.id] == null ? null : this.prendre(best); if (best) return this.order({ k: 'charger' }); return this.poste(sx, sy); }
    if (best?.side === 'A') { if (this.gof[best.id] == null) return this.say(`Ces soldats sont à ${this.b.parts[best.own].name}.`, 1800); return this.prendre(best); }
    if (best) return this.order({ k: 'charger' });
    this.ray.setFromCamera(new THREE.Vector2(sx / c.clientWidth * 2 - 1, 1 - sy / c.clientHeight * 2), this.cam);
    const hit = this.vise(this.ray.ray);
    // toucher un mur : les canons le trouent, les hommes à pied y posent leurs échelles
    if (hit != null && this.sim.b[hit].kind === 'mur' && this.sim.siege) { const S = this.sim, U = this.ids().map(i => S.units[i]), gros = U.filter(u => perceMur(u.d)).map(u => u.id), pied = U.filter(u => !u.d.mount && !u.d.big && !perceMur(u.d)).map(u => u.id); if (pied.length && (S.echelles.length || S.units.some(u => u.ech && u.alive && !u.gone && u.side === 'A'))) { if (gros.length) this.order({ k: 'cible', b: hit }, gros); return this.order({ k: 'grimper', b: hit }, pied); } }
    if (hit != null) return this.order({ k: 'cible', b: hit });
    const o = this.ray.ray, k = -o.origin.y / o.direction.y; if (k > 0) this.order({ k: 'aller', x: o.origin.x + o.direction.x * k, z: o.origin.z + o.direction.z * k });
  }
  /** Envoyer mes défenseurs quelque part : en haut d'un mur si on touche le mur, sinon au sol. */
  poste(sx, sy) {
    const c = this.R.domElement; this.ray.setFromCamera(new THREE.Vector2(sx / c.clientWidth * 2 - 1, 1 - sy / c.clientHeight * 2), this.cam); const o = this.ray.ray, hit = this.vise(o), b = hit != null && this.sim.b[hit].kind === 'mur' ? this.sim.b[hit] : null, au = y => { const k = (y - o.origin.y) / o.direction.y; return [o.origin.x + o.direction.x * k, o.origin.z + o.direction.z * k, k]; };
    if (b) { const H = this.haut(b.x - b.nx * 1.1, b.z - b.nz * 1.1), [x, z] = au(H * .8), l = Math.max(.8 - b.hw, Math.min(b.hw - .8, (x - b.x) * b.ux + (z - b.z) * b.uz)); return this.order({ k: 'aller', b: b.id, x: b.x + b.ux * l - b.nx * 1.1, z: b.z + b.uz * l - b.nz * 1.1 }); }
    const [x, z, k] = au(0); if (k > 0) this.order({ k: 'aller', x, z });
  }
  split() {
    this.lacher();
    if (this.sel.size !== 1) return this.say('Choisis un seul bataillon à diviser.', 2200); const free = this.groups.findIndex((_, i) => !this.alive(i).length); if (this.groups.length >= MAX_GROUPS && free < 0) return this.say(`${MAX_GROUPS} bataillons au maximum.`, 2200);
    const gi = [...this.sel][0], us = this.alive(gi); if (us.length < 2) return this.say('Ce bataillon est trop petit.', 2200); const was = this.paused; this.paused = true;
    const box = el('div', 'b-split'), n = {}; box.append(el('h3', '', 'Qui part dans le nouveau bataillon ?'));
    for (const t of TYPES) { const m = us.filter(u => u.type === t).length; if (!m) continue; n[t] = Math.floor(m / 2); const row = el('div', 'step'), v = el('b', '', `${n[t]} / ${m}`); const st = d => { n[t] = Math.max(0, Math.min(m, n[t] + d)); v.textContent = `${n[t]} / ${m}`; }; const a = el('button', 'sm', '−'), b = el('button', 'sm', '+'); a.setAttribute('aria-label', 'Moins'); b.setAttribute('aria-label', 'Plus'); a.onclick = () => st(-1); b.onclick = () => st(1); row.append(el('span', '', UNITS[t].plural), a, v, b); box.append(row); }
    const ok = el('button', 'main', 'Diviser'), no = el('button', 'sm', 'Annuler'), end = () => { box.remove(); this.paused = was; }; no.onclick = end;
    ok.onclick = () => { const mv = []; for (const t in n) mv.push(...us.filter(u => u.type === t).slice(0, n[t]).map(u => u.id)); if (mv.length && mv.length < us.length) { this.groups[gi].ids = this.groups[gi].ids.filter(i => !mv.includes(i)); let k = free >= 0 ? free : this.groups.length; this.groups[k] = { ids: mv, own: this.groups[gi].own, nom: this.groups[gi].nom && `Troupe ${k + 1}` }; this.regroup(); this.sel = new Set([k]); this.drawCards(); this.say('Nouveau bataillon prêt : donne-lui un ordre.', 2500); } end(); };
    const f = el('div', 'row'); f.append(no, ok); box.append(f); this.root.append(box);
  }

  // ---------- Effets ----------
  vol(x, z) { return Math.min(1, 45 / (this.rig.dist + Math.hypot(x - this.rig.x, z - this.rig.z) * .6)); }
  smoke(x, y, z, ux, uz, big) { const P = this.puffs, n = big > 1 ? 16 : 5; for (let i = 0; i < n; i++) { const v = 2 + Math.random() * 5; P.add(x, y, z, { vx: ux * v * big + (Math.random() - .5) * big, vz: uz * v * big + (Math.random() - .5) * big, vy: .3 + Math.random() * .8, r: .28 * big, grow: 1.7 * big, a: .62, life: 1.6 + Math.random() * 2.2 * big, drag: 2.8, c: i % 3 ? '#dedad2' : '#f3efe6' }); } P.add(x, y, z, { r: .9 * big, grow: .5, a: 1, life: .09, c: '#ffc65c' }); P.add(x + ux * .4 * big, y, z + uz * .4 * big, { r: .5 * big, grow: .3, a: 1, life: .07, c: '#fff4cf' }); }
  ball(o) { const m = new THREE.Mesh(this.ballGeo, o.stone ? mat('pierre') : this.ballMat); m.scale.setScalar(o.s || 1); m.castShadow = true; this.scene.add(m); this.balls.push({ m, t: 0, ...o }); }
  blast(x, y, z, k, col = '#9b8a68') { // k = taille de l'explosion
    const P = this.puffs; P.add(x, y + .4, z, { r: 2.6 * k, grow: 1.6, a: 1, life: .15, c: '#ffb347' }); P.add(x, y + .5, z, { r: 1.3 * k, grow: .8, a: 1, life: .1, c: '#fff3c9' }); P.burst(x, y + .3, z, 8, 4 * k, { vy: 3.4 * k, r: .55 * k, grow: 2.5 * k, a: .6, life: 1.7, drag: 1.9, c: col }); P.burst(x, y + .3, z, 5, 2 * k, { vy: 2 * k, r: .5 * k, grow: 2 * k, a: .55, life: 2.4, drag: 1.5, c: '#4a443d' }); P.burst(x, y + .2, z, 12, 7 * k, { vy: 8 * k, g: 14, r: .15, grow: 0, a: 1, life: 1, drag: .2, c: '#4b4236' }); sfx.boum(this.vol(x, z) * .7 * Math.min(1.3, k)); this.shake = Math.max(this.shake, .2 * k * this.vol(x, z));
  }
  fx() {
    const P = this.puffs, S = this.sim; for (const e of S.events) { if (e.e === 'choc') this.bruit = Math.min(1, this.bruit + .05); if (e.e === 'tir') this.bruit = Math.min(1, this.bruit + .02); } for (const e of S.events) switch (e.e) {
      case 'tir': {
        const gun = e.t === 'canon' || e.t === 'mortier', tour = e.t === 'tour', g0 = tour ? 0 : e.high ? this.haut(e.x, e.z) : this.sol(e.x, e.z), y = tour ? (this.castle.parts.find((p, i) => p && Math.abs(this.sim.b[i].x - e.x) + Math.abs(this.sim.b[i].z - e.z) < .1)?.h || 9) * .62 : g0 + (e.t === 'canon' ? 1.0 : e.t === 'mortier' ? .9 : /cavalier|dragon/.test(e.t) ? 2.1 : 1.45), dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, o = e.t === 'canon' ? 1.7 : tour ? 3 : 1.15, x0 = e.x + ux * o, z0 = e.z + uz * o, ty = e.thigh ? this.haut(e.tx, e.tz) + .9 : e.bld ? 2.4 : this.sol(e.tx, e.tz) + .3, T = Math.max(TICK, e.T || 0);
        if (e.s === 'balle') { this.smoke(x0, y, z0, ux, uz, tour ? 1.5 : 1); for (let i = 1; i < 6; i++) P.add(x0 + dx * i / 6, y + (ty + .9 - y) * i / 6, z0 + dz * i / 6, { r: .09, grow: 0, a: .6, life: .07, c: '#ffe9b0' }); sfx.mousquet(this.vol(e.x, e.z) * .8); }
        else if (e.s === 'boulet') { this.smoke(x0, y, z0, ux, uz, 2.4); P.burst(e.x, g0 + .2, e.z, 5, 3, { vy: .5, r: .5, grow: 1.6, a: .4, life: 1.2, c: '#a8946c' }); this.ball({ T, a: [x0, y, z0], b: [e.tx, ty, e.tz], arc: d * .03, s: .55, trail: 1 }); sfx.canon(this.vol(e.x, e.z)); this.shake = Math.max(this.shake, .12 * this.vol(e.x, e.z)); }
        else if (e.s === 'mitraille') { this.smoke(x0, y, z0, ux, uz, 2.6); for (let i = 0; i < 26; i++) { const a = (Math.random() - .5) * .42, v = 45 + Math.random() * 25, cx = ux * Math.cos(a) - uz * Math.sin(a), cz = uz * Math.cos(a) + ux * Math.sin(a); P.add(x0, y, z0, { vx: cx * v, vz: cz * v, vy: -.5 - Math.random() * 2.5, drag: .4, r: .1, grow: 0, a: .9, life: Math.min(.5, d / 45), c: '#ffdf9a' }); if (i % 3 === 0) { const q = d * (.75 + Math.random() * .4); P.add(e.x + cx * q, .2, e.z + cz * q, { vy: 1.6, r: .25, grow: .9, a: .5, life: .7, c: '#a8946c' }); } } sfx.canon(this.vol(e.x, e.z)); }
        else if (e.s === 'bombe') { for (let i = 0; i < 14; i++) P.add(e.x + ux * .4, g0 + 1.1, e.z + uz * .4, { vx: ux * 2 + (Math.random() - .5) * 1.6, vz: uz * 2 + (Math.random() - .5) * 1.6, vy: 3 + Math.random() * 6, r: .6, grow: 3, a: .6, life: 2 + Math.random() * 1.5, drag: 2.4, c: '#dedad2' }); P.add(e.x, g0 + 1.3, e.z, { r: 2, grow: .6, a: 1, life: .1, c: '#ffc65c' }); this.ball({ T, a: [e.x, g0 + 1.1, e.z], b: [e.tx, ty, e.tz], arc: d * .42, s: .85, trail: 2 }); sfx.canon(this.vol(e.x, e.z) * .8); }
        else if (e.s === 'grenade') this.ball({ T, a: [x0, g0 + 1.7, z0], b: [e.tx, ty, e.tz], arc: d * .28, s: .38, trail: 2 });
        else if (e.s === 'petard') P.burst(e.tx, 1, e.tz, 4, 1, { vy: 1, r: .2, grow: .5, a: .7, life: .6, c: '#ffcf6a' });
        break;
      }
      case 'boum': {
        const st = e.b != null, y = st ? 2 : e.high ? this.haut(e.x, e.z) : this.sol(e.x, e.z); if (e.nb > 0) { P.burst(e.x, y, e.z, 7, 3, { vy: 3, r: .28, grow: 1.3, a: .5, life: .9, drag: 1.8, c: '#8d7a58' }); P.burst(e.x, y, e.z, 7, 4, { vy: 5, g: 14, r: .1, grow: 0, a: 1, life: .7, drag: .2, c: '#4b4236' }); break; }
        if (e.s === 'boulet') { const b = st && S.b[e.b], q = b ? -3 : 15, X = b ? b.nx * 4 : (e.ux || 0) * q, Z = b ? b.nz * 4 : (e.uz || 0) * q; this.gravats.add('boulet', e.x + X * .05, y + .2, e.z + Z * .05, X + Math.random() * 2 - 1, b ? 1 : 4.2, Z + Math.random() * 2 - 1, 1.1); if (b) for (let i = 0; i < 5; i++) this.gravats.add(b.kind === 'porte' || b.m === 'b' ? 'planche' : 'pierre', e.x + Math.random() - .5, 1.6 + Math.random() * 1.6, e.z + Math.random() - .5, b.nx * (1 + Math.random() * 4) + Math.random() * 3 - 1.5, 1.5 + Math.random() * 3, b.nz * (1 + Math.random() * 4) + Math.random() * 3 - 1.5, b.kind === 'porte' || b.m === 'b' ? .4 : .3 + Math.random() * .35); } if (e.s === 'balle' || e.s === 'mitraille') { P.burst(e.x, st ? 2 : y + .2, e.z, 2, 1.5, { vy: 1.5, r: .16, grow: .7, a: .6, life: .5, c: '#b8ab95' }); break; }
        const k = { boulet: .75, bombe: 1.5, petard: 1.7, grenade: .85 }[e.s] || 1; if (e.s === 'boulet' && !st) { P.burst(e.x, y, e.z, 9, 4, { vy: 5, r: .35, grow: 1.6, a: .6, life: 1.2, drag: 1.8, c: '#8d7a58' }); P.burst(e.x, y, e.z, 10, 5, { vy: 7, g: 14, r: .13, grow: 0, a: 1, life: .9, drag: .2, c: '#4b4236' }); sfx.boum(this.vol(e.x, e.z) * .5); } else this.blast(e.x, y, e.z, k, st ? '#cfc4ae' : '#9b8a68');
        if (!st && !e.high) this.scars.add(e.x, y, e.z, 1.1 + k * .9); break;
      }
      case 'ruine': { const b = S.b[e.b]; this.castle.ruin(e.b); const L = b.kind === 'tour' ? 3 : b.hw; for (let i = 0; i < 70; i++) { const o = (Math.random() * 2 - 1) * L; P.add(b.x + (b.kind === 'tour' ? Math.random() * 4 - 2 : b.nz * o), Math.random() * (b.kind === 'tour' ? 9 : 5), b.z + (b.kind === 'tour' ? Math.random() * 4 - 2 : -b.nx * o), { vx: (Math.random() - .5) * 7 + b.nx * 2, vz: (Math.random() - .5) * 7 + b.nz * 2, vy: .5 + Math.random() * 2, r: 1.2, grow: 5, a: .6, life: 2 + Math.random() * 3, drag: 1.3, c: b.kind === 'porte' ? '#a48a68' : i % 3 ? '#c9bda6' : '#a59a86' }); } this.eboule(b, L); sfx.ruine(this.vol(b.x, b.z) + .2); this.shake = .6; this.say(b.kind === 'porte' ? 'La porte a cédé !' : b.kind === 'mur' ? 'Une brèche est ouverte dans le mur !' : 'Une tour s’écroule !', 3000); break; }
      case 'belier': { const y = 1.4; P.burst(e.x, y, e.z, 12, 4, { vy: 2.5, g: 7, r: .2, grow: .8, a: .7, life: .8, c: '#b39a75' }); P.burst(e.x, y, e.z, 8, 5, { vy: 3, g: 12, r: .07, grow: 0, a: 1, life: .7, c: '#6d5030' }); const v = this.vol(e.x, e.z); sfx.belier(v); this.shake = Math.max(this.shake, .16 * v); break; }
      case 'feu': sfx.clameur(this.vol(e.x, e.z) * .9); if (this.live && e.side === this.camp) this.say('Feu !', 900); this.bruit = Math.min(1, this.bruit + .2); break;
      case 'echelle': sfx.cogne(this.vol(e.x, e.z)); break;
      case 'bloque': this.bloque(e); break;
      case 'choc': { const y = this.sol(e.x, e.z) + 1.3; P.burst(e.x, y, e.z, 3, 3, { vy: 2, g: 9, r: .06, grow: 0, a: 1, life: .25, c: '#fff1c4' }); if (Math.random() < .6) sfx.choc(this.vol(e.x, e.z)); break; }
      case 'cogne': P.burst(e.x, 1.4, e.z, 3, 2, { vy: 2.5, g: 7, r: .12, grow: .4, life: .6, c: '#b39a75' }); if (Math.random() < .4) sfx.cogne(this.vol(e.x, e.z)); break;
      case 'charge': P.burst(e.x, this.sol(e.x, e.z) + .3, e.z, 6, 4, { vy: 1, r: .5, grow: 1.6, a: .45, life: 1, c: '#a8946c' }); break;
      case 'pierre': { const y = this.haut(e.x, e.z) + 1.6, T = .55; this.gravats.add('pierre', e.x, y, e.z, (e.tx - e.x) / T, (1.2 - y) / T + 4.9 * T, (e.tz - e.z) / T, .55); break; }
      case 'touche': { const r = this.r[e.u], u = S.units[e.u], dx = u.x - e.x, dz = u.z - e.z, d = Math.hypot(dx, dz) || 1, k = Math.min(4, e.f) * (u.d.mount ? .8 : 3); r.wx += dx / d * k; r.wz += dz / d * k; r.coup = e; break; }   // il encaisse : son corps plie sous le coup
      case 'pare': { const y = this.r[e.u].y + 1.35; P.burst(e.x, y, e.z, 7, 3.5, { vy: 2.6, g: 9, r: .05, grow: 0, a: 1, life: .3, c: '#ffe08a' }); sfx.choc(this.vol(e.x, e.z)); break; }
      case 'renverse': case 'chute': this.culbute(S.units[e.u], e, false); break;
      case 'repousse': sfx.clameur(this.vol(e.x, e.z) * .7); sfx.cogne(this.vol(e.x, e.z)); this.say(this.camp === 'D' ? 'Une échelle est repoussée !' : 'Ils ont repoussé une échelle !', 1800); break;
      case 'mort': { const u = S.units[e.u]; this.culbute(u, e, true); P.burst(u.x, this.r[u.id].y + .3, u.z, 4, 1.5, { vy: .6, r: .4, grow: 1.2, a: .35, life: .9, c: '#a8946c' }); if (!u.d.belier && Math.random() < .5) sfx.plainte(this.vol(u.x, u.z)); }
    }
    this.feu(); this.abime();
  }
  /** Le plus important du front prévient : une bulle au-dessus de lui, et son message en grand pour son capitaine. */
  bloque(e) {
    const u = this.sim.units[e.u], [txt, conseil] = CRIS[e.why]; this.bulle?.d.remove(); const d = el('div', 'sig cri', ''); d.append(el('b', '', UNITS[u.type].name), el('span', '', { porte: 'Il faut un bélier !', belier: 'Où est le bélier ?', cheval: 'La porte est fermée !' }[e.why] || 'On ne sait pas entrer !')); this.labels.append(d); this.bulle = { d, u, t: 0 }; sfx.tambour();
    if (!this.live || this.camp === 'D' || this.co && e.own !== this.b.me) return; this.cri?.remove(); const c = this.cri = el('div', 'b-cri'), h = el('div', 'row'), clos = () => { c.remove(); if (this.cri === c) this.cri = null; }, bt = (t, f, k = 'sm') => { const b = el('button', k, t); b.onclick = () => { clos(); f?.(); }; h.append(b); };
    const tous = this.groups.flatMap((_, i) => this.alive(i).map(u => u.id)), pied = tous.filter(i => !this.sim.units[i].d.mount && !this.sim.units[i].d.big), bel = tous.filter(i => this.sim.units[i].d.belier);
    const tete = this.hooks.portrait?.(u.type); if (tete) c.append(tete); c.append(el('b', '', `${UNITS[u.type].name}, au front`), el('p', '', `« ${txt} »`), ...(conseil ? [el('small', '', conseil)] : []), h);
    if (e.why === 'porte' && pied.length) bt('Grimper aux échelles', () => this.order({ k: 'grimper' }, pied), 'main'); if (e.why === 'belier' && bel.length) bt('Envoyer le bélier', () => this.order({ k: 'cible', b: this.porte() }, bel), 'main');
    if (e.why === 'rien' || e.why === 'deux') bt('Replier tout le monde', () => this.order({ k: 'replier' }, tous), 'main'); bt('Compris'); this.root.append(c); setTimeout(clos, 14000);
  }
  /** Un homme tombe, mort ou renversé : la physique prend son corps. */
  culbute(u, e, mort) {
    const ph = this.phys, r = this.r[u.id]; if (u.d.big) return; const el = e.e === 'chute', c = e.e === 'renverse' ? r.coup : e, W = c?.w, f0 = el ? 0 : Math.min(7, c?.f ?? 1); let dx = u.x - (c?.x ?? u.x), dz = u.z - (c?.z ?? u.z); const d = Math.hypot(dx, dz); if (d > .01) { dx /= d; dz /= d; } r.dos = dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw) > 0; if (!ph) return;
    const gros = f0 > 2, v = [r.vx, 0, r.vz]; if (el) { const E = [...this.ech.values()].find(q => q.men?.has(u.id)), k = e.h; if (E?.tombe) { v[0] = E.e.nx * (1.2 + 3.4 * k); v[2] = E.e.nz * (1.2 + 3.4 * k); } else if (E) { v[0] = E.e.nx * 2; v[2] = E.e.nz * 2; } }
    ph.tombe(u.id, { dx, dz, f: el ? 0 : ph.corps.has(u.id) ? f0 * .3 : f0 * (gros ? .85 : .8), haut: gros && !ph.corps.has(u.id) ? f0 * .45 : 0, v, vole: el || r.ech || gros, vivant: !mort, attend: mort && !gros && !r.ech && !u.high && !u.d.mount ? .22 + Math.random() * .3 : 0, arme: this.troops.st.get(u.id)?.arme, coiffe: this.troops.st.get(u.id)?.coiffe });
  }
  /** Un ouvrage s'écroule en vraies pierres (ou en planches). */
  eboule(b, L) {
    const G = this.gravats, bois = b.kind === 'porte' || b.m === 'b', t = b.kind === 'tour', H = t ? 9 : 5; this.phys?.secoue(b.x, b.z, L + 4); G.reveille(b.x, b.z, L + 4); for (let i = 0, n = bois ? 14 : t ? 60 : 46; i < n; i++) { const o = (Math.random() * 2 - 1) * L, q = (Math.random() * 2 - 1) * (t ? 2 : .6), x = b.x + b.nz * o + b.nx * q, z = b.z - b.nx * o + b.nz * q, v = Math.random() * 5 - 1.2, y = .6 + Math.random() * H; G.add(bois ? 'planche' : 'pierre', x, y, z, b.nx * v + Math.random() * 2 - 1, Math.random() * 2.5, b.nz * v + Math.random() * 2 - 1, .5 + Math.random() * 1.1); }
  }
  /** L'échelle posée contre le mur : pied, direction, longueur ; elle se dresse, ou tombe en arrière quand on la repousse. */
  pose(e, a) {
    let E = this.ech.get(e.id); const b = this.sim.b[e.b], bois = b.m === 'b'; if (!E) { const W = this.haut(b.x - b.nx * .5, b.z - b.nz * .5), n = bois ? .30 : 1.30, h = W + (bois ? 1.15 : 1.3), y = this.sol(e.x + e.nx * (n + .05), e.z + e.nz * (n + .05)); E = { e, W, n, h, y, A0: Math.atan2(1.5, h - y), men: new Set(), th: 1.5, w: 0 }; E.X = e.x + e.nx * n; E.Z = e.z + e.nz * n; E.L = Math.hypot(1.5, h - y) + .75; E.y = this.sol(E.X, E.Z); this.ech.set(e.id, E); }   // th = angle avec la verticale, vers l'arrière
    E.vu = this.sim.tick; if (e.tombe) { if (!E.tombe) { E.tombe = true; E.w = .55; } } else { E.tombe = false; const k = Math.max(0, Math.min(1, 1 - (e.at - this.sim.tick - a) / 16)); if (k < 1 || E.th > -E.A0) { E.w = 0; if (k <= 0 || E.d0 == null) E.d0 = E.th; E.th = E.d0 - (E.d0 + E.A0) * k * k * (3 - 2 * k); if (k >= 1) E.d0 = null; } } return E;
  }
  /** Où dessiner un homme sur une échelle : il monte le long du mur, passe par-dessus, saute dans la cour. */
  surEchelle(u, a) {
    const S = this.sim, e = u.el, E = this.pose(e, a), f = Math.min(S.MO + S.DE, u.esc + a), s = Math.sin(E.A0), c = Math.cos(E.A0), D = (E.h - .25 - E.y) / c, K = .39 * E.L / 6, sur = d => [E.X - e.nx * (s * d - c * .46), E.y + c * d + s * .46, E.Z - e.nz * (s * d - c * .46)]; E.men.add(u.id);
    if (f <= S.MO) { const d = D * f / S.MO; return { p: sur(d), pen: E.A0, grimpe: (d - (.3 / .39 * K - .43)) / (2 * K) }; }
    const k = (f - S.MO) / S.DE, [x0, y0, z0] = sur(D), bx = e.x - e.nx * 2.15, bz = e.z - e.nz * 2.15; if (k < .5) { const q = k * 2, m = q * q * (3 - 2 * q); return { p: [x0 + (bx - x0) * m, y0 + (E.W - y0) * m + .55 * Math.sin(q * 3.14), z0 + (bz - z0) * m], pen: E.A0 * (1 - q), grimpe: .12 + q * .3 }; }   // il enjambe le parapet
    const q = (k - .5) * 2, y1 = this.sol(e.lx, e.lz), ch = Math.min(1, q / .72); return { p: [bx + (e.lx + (e.lx - e.x) * .12 - bx) * q, E.W + .25 * Math.sin(ch * 3.14) + (y1 - E.W) * ch * ch, bz + (e.lz + (e.lz - e.z) * .12 - bz) * q], pen: 0, saut: q < .72 ? .15 : .15 + (q - .72) * 2 };   // et saute dans la cour
  }
  /** Un mur, une tour ou une porte bien entamés fument et perdent des pierres. */
  abime() {
    const P = this.puffs; for (const [x, z] of this.bivouac.feux) { const y = this.sol(x, z); if (Math.random() < .5) P.add(x + Math.random() * .4 - .2, y + .25, z + Math.random() * .4 - .2, { vy: 1.1 + Math.random(), r: .3, grow: -.15, a: .9, life: .5, drag: .4, c: Math.random() < .5 ? '#ff9a35' : '#ffc65c' }); if (Math.random() < .14) P.add(x, y + 1.1, z, { vx: .5, vy: 1.5, r: .4, grow: 2.2, a: .26, life: 3.6, drag: .25, c: '#b9b3aa' }); } for (const b of this.sim.b) { if (!b.alive || b.hp > b.max * .65 || Math.random() > .05 + .16 * (1 - b.hp / b.max)) continue; const t = b.kind === 'tour', o = (Math.random() * 2 - 1) * (t ? 1.8 : b.hw * .8), H = (this.castle.parts[b.id]?.h || 6) * (.35 + Math.random() * .6), x = b.x + (t ? b.nx * 2 : b.nz * o + b.nx * .9), z = b.z + (t ? b.nz * 2 + o : -b.nx * o + b.nz * .9), grave = b.hp < b.max * .35;
      P.add(x, H, z, { vx: .5, vy: grave ? 1.5 : .5, r: .6, grow: grave ? 3.4 : 1.8, a: grave ? .42 : .3, life: 2.4, drag: .5, c: grave && b.kind !== 'porte' ? '#4d463f' : '#b5a78f' }); for (let i = 0; i < 3; i++) P.add(x, H, z, { vx: b.nx * 1.5 + Math.random() - .5, vz: b.nz * 1.5 + Math.random() - .5, vy: .5, g: 12, r: .1, grow: 0, a: 1, life: .9, drag: .1, c: b.kind === 'porte' ? '#6d5030' : '#8d816d' }); }
  }
  /** Le bruit de la bataille : la clameur suit la mêlée, les pas et le tambour suivent la marche. */
  sons(dt) {
    const S = this.sim; this.bruit *= Math.exp(-dt * .55); if ((this.sonT = (this.sonT || 0) + dt) < .12) return; this.sonT = 0; const calme = this.paused || S.over; let n = 0, v = 0, tb = false; for (const u of S.units) if (u.alive && !u.gone && u.moved) { n++; v += this.vol(u.x, u.z); if (u.type === 'tambour') tb = true; }
    ambiance({ melee: calme ? 0 : this.bruit * this.vol(this.rig.x, this.rig.z) * 1.5, pluie: this.light.pluie ? 1 : 0 }); if (calme || !n) return; const now = performance.now(); if (now > this.pasT) { this.pasT = now + 290 / this.speed; sfx.pas(Math.min(1, n / 24) * v / n); } if (tb && now > (this.tbT || 0)) { this.tbT = now + 2000; sfx.marche(v / n); }
  }
  /** Bombes incendiaires : flammes et fumée noire tant que le feu brûle. */
  feu() { const P = this.puffs; for (const f of this.sim.fires) { const n = Math.min(4, f.r * .8); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * f.r, x = f.x + Math.cos(a) * q, z = f.z + Math.sin(a) * q, y = this.sol(x, z); P.add(x, y + .2, z, { vy: 1.6 + Math.random() * 1.6, r: .55, grow: -.2, a: .85, life: .45 + Math.random() * .3, drag: .5, c: ['#ff8a2a', '#ffb648', '#ff6a1c'][i % 3] }); if (Math.random() < .22) P.add(x, y + 1.2, z, { vx: .6, vy: 2.2, r: .7, grow: 2.6, a: .38, life: 2.6, drag: .4, c: '#2f2a26' }); } } }
  tag(d, x, y, z) { const p = this.screen(x, y, z); d.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; d.hidden = !p.ok; }

  /** En direct : avance jusqu'à l'heure du serveur. */
  pace(dt) {
    const T = this.clockTick(), go = -LAG - T, S0 = this.sim; if (go > 0) { const s = Math.ceil(go / 10); if (s !== this.cd) { this.cd = s; this.say(this.camp === 'D' ? `${this.b.attName} attaque dans ${s}… Touche tes soldats, puis l’endroit à défendre.` : this.live ? `L’assaut commence dans ${s}… Choisis un bataillon et prépare tes ordres.` : `L’assaut commence dans ${s}…`); if (s <= 3) sfx.clic(); } } else if (this.cd) { this.cd = 0; this.say(this.camp === 'D' ? 'Aux armes ! Défends ton drapeau !' : 'À l’attaque !', 2200); sfx.tambour(); }
    if (T - S0.tick > 60) this.catchUp(Math.floor(T) - 1); const S = this.sim; let n = 0; while (S.tick < T && n++ < 12 && !S.over) { while (this.oi < this.log.length && this.log[this.oi].t <= S.tick) S.command(this.log[this.oi++]); S.step(); this.fx(); } this.frac = Math.max(0, Math.min(1, T - S.tick + 1)); if (T < 0) this.frac = 1; return S;
  }
  update(dt, t) {
    let S = this.sim; if (this.co) S = this.pace(dt); else if (!this.paused && !S.over) { this.acc += dt * this.speed; let n = 0; while (this.acc >= TICK && n++ < 6 && !S.over) { this.acc -= TICK; if (!this.live) while (this.oi < this.log.length && this.log[this.oi].t <= S.tick) S.command(this.log[this.oi++]); S.step(); this.fx(); } if (n >= 6) this.acc = 0; }
    if (this.live && !this.co && this.log.length > this.sent && (t - (this.lastSend || 0) > 2)) { this.lastSend = t; const l = this.log.slice(this.sent); this.sent = this.log.length; this.hooks.flush(l); }
    if (S.over && !this.ended) { this.ended = true; this.paused = true; this.endT = 0; const l = this.log.slice(this.sent); this.sent = this.log.length; this.last = l; const w = S.over; sfx.hourra(.8); this.sb?.remove(); this.cri?.remove(); this.say(this.camp === 'D' ? (w.win ? (w.why === 'drapeau' ? 'Ils ont pris ton drapeau…' : 'Ta garnison est vaincue…') : { repli: 'L’ennemi s’enfuit !', decime: 'Toute l’armée ennemie est tombée !', temps: 'La nuit tombe : ils lèvent le siège !' }[w.why]) : !this.live && this.co ? (w.win ? 'Le château est tombé !' : 'La garnison a tenu !') : w.win ? (w.why === 'drapeau' ? 'Le drapeau est à nous !' : 'La garnison est vaincue !') : { repli: 'Tes troupes se sont repliées.', decime: 'Ton armée est tombée.', temps: 'La nuit tombe : le siège est levé.' }[w.why]); this.cmd?.remove(); }
    this.sons(dt); this.light.heure(Math.max(0, Math.min(1, (S.tick / MAX_TICKS - .12) / .88)));
    if (this.ended && (this.endT += dt) > 2.4 && !this.done) { this.done = true; this.hooks.end(S.over, this.last); }

    this.clock(t); const a = S.over ? 1 : this.co ? this.frac : Math.min(1, this.acc / TICK), T = this.troops, dtS = this.paused ? 0 : dt * this.speed, now = (S.tick + a) * TICK; T.begin(now); let ri = 0; const choix = this.pick && this.live ? new Set(this.ids()) : null, m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (const u of S.units) {
      if (u.gone) continue; const r = this.r[u.id], big = u.d.mount || u.d.big, tm = this.teams[u.side][u.own], corps = this.phys?.corps.get(u.id); let x, z, o;
      if (corps && corps.etat === 1 && u.alive) { // renversé : il gît, puis se remet à plat ventre, puis se relève
        const re = (u.bas - a) * TICK; if (u.bas <= 0) { this.phys.fini(corps); r.ox = r.x - u.x; r.oz = r.z - u.z; } else if (re < 1.78 && !corps.leve) this.phys.reveille(corps); else if (re <= 1.3 && corps.leve) { const e = this.phys.debout(corps).elements; r.mr = [e[12], e[13], e[14]]; r.yaw = corps.yaw; }
      } else if (corps && corps.etat === 2 && (u.bas <= 0 || !u.alive)) { this.phys.fini(corps); if (u.alive) { r.ox = r.oz = 0; } }
      const c1 = this.phys?.corps.get(u.id); if (c1?.etat === 1 && !u.d.mount) { r.ech = false; x = c1.P[0]; z = c1.P[2]; r.x = x; r.z = z; r.y = c1.P[1] - .2; T.draw(u.type, u.d.arme, x, r.y, z, r.yaw, tm, { id: u.id, t: now, dead: u.alive ? -1 : now - u.deadT * TICK }); continue; }
      if (u.el && u.alive) {
        const q = this.surEchelle(u, a), nx = -u.el.nx, nz = -u.el.nz; if (!r.ech) { r.ech = true; r.ox = r.x - q.p[0]; r.oy = r.y - q.p[1]; r.oz = r.z - q.p[2]; } const g = Math.exp(-dtS * 7); r.ox *= g; r.oy *= g; r.oz *= g; x = q.p[0] + r.ox; z = q.p[2] + r.oz; const y = q.p[1] + r.oy; if (dtS) { r.vx = (x - r.x) / dtS; r.vz = (z - r.z) / dtS; } r.x = x; r.y = y; r.z = z;
        let d = Math.atan2(nx, nz) - r.yaw; d -= Math.round(d / 6.2832) * 6.2832; r.yaw += d * Math.min(1, dtS * 12); T.draw(u.type, u.d.arme, x, y, z, r.yaw, tm, { id: u.id, t: now, run: 0, speed: 0, atk: 99, cd: 9, dead: -1, px: nx * q.pen, pz: nz * q.pen, grimpe: q.grimpe, saut: q.saut }); continue; }
      if (r.ech) { r.ech = false; if (u.alive) { r.ox = r.x - u.x; r.oz = r.z - u.z; } }
      { const g = Math.exp(-dtS * 6); r.ox *= g; r.oz *= g; } x = u.px + (u.x - u.px) * (u.alive ? a : 1) + r.ox; z = u.pz + (u.z - u.pz) * (u.alive ? a : 1) + r.oz; const Y = Math.atan2(u.hx, u.hz), sol = u.alive && u.bas > 0; let d = Y - r.yaw; d -= Math.round(d / 6.2832) * 6.2832; if (u.alive) r.yaw += d * Math.min(1, dtS * (big ? 5 : 8) * (sol ? .3 : 1));
      if (corps?.etat === 2 && r.mr) { const k = Math.max(0, Math.min(1, 1 - (u.bas - a) * TICK / 1.3)), m = k * k * (3 - 2 * k); x = r.mr[0] + (x - r.mr[0]) * m; z = r.mr[2] + (z - r.mr[2]) * m; }
      const vx = u.alive ? (u.x - u.px) / TICK : 0, vz = u.alive ? (u.z - u.pz) / TICK : 0, sp = u.moved || big ? Math.hypot(vx, vz) : 0; r.run += sp * dtS; r.sp = (r.sp || 0) + (sp - (r.sp || 0)) * Math.min(1, dt * 10); const up = u.high && !(u.alive ? 0 : this.fallen(u)); if (u.st && u.alive) { const [p, q, v, w] = u.esk, k = Math.min(1, (u.st - 1 + a) / MARCHES), h = u.sd > 0 ? this.haut(v, w) : this.haut(p, q), s = u.sd > 0 ? this.sol(p, q) : this.sol(v, w); r.y = s + (h - s) * (u.sd > 0 ? k : 1 - k); } else r.y += ((up ? this.haut(x, z) : this.sol(x, z)) - r.y) * Math.min(1, dtS * (u.high ? 6 : 14));
      if (dtS && u.alive) { // le corps a un poids : il se penche quand il part, freine, tourne, ou prend un coup
        const g = Math.min(1, dtS * 4.5), ax = vx - r.vx, az = vz - r.vz; r.vx += ax * g; r.vz += az * g; const kl = u.d.mount ? .018 : .05, tx = ax * kl, tz = az * kl, h = Math.min(.04, dtS); r.wx += (110 * (tx - r.lx) - 12 * r.wx) * h; r.wz += (110 * (tz - r.lz) - 12 * r.wz) * h; r.lx = Math.max(-.42, Math.min(.42, r.lx + r.wx * h)); r.lz = Math.max(-.42, Math.min(.42, r.lz + r.wz * h)); }
      const pous = u.alive && u.high && !u.moved && S.tick - u.pous < 3; if (pous) { const e = S.echelles.find(e => Math.hypot(u.x - e.x + e.nx * 2.6, u.z - e.z + e.nz * 2.6) < 2.4); if (e) { r.ox += ((e.x - e.nx * 1.75 + (u.id & 1 ? .32 : -.32) * e.nz) - u.x - r.ox) * Math.min(1, dtS * 11); r.oz += ((e.z - e.nz * 1.75 - (u.id & 1 ? .32 : -.32) * e.nx) - u.z - r.oz) * Math.min(1, dtS * 11); } }
      r.x = x; r.z = z; let gx = 0, gz = 0; if (!u.alive && u.d.mount) { const k = .32 * (1 - Math.exp(-(now - u.deadT * TICK) * 3)); gx = r.vx * k; gz = r.vz * k; }   // le cheval glisse dans son élan
      const atk = u.atkT == null ? 99 : now - u.atkT * TICK, pen = u.alive && !u.d.big; T.draw(u.type, u.d.arme, x + gx, r.y, z + gz, r.yaw, tm, { id: u.id, t: now, run: r.run, speed: r.sp, atk, cd: u.foe ? u.cd - a * TICK : 9, aim: !!u.foe || atk < u.d.cd * 1.4, mel: !!u.mel, haut: u.high, fight: atk < u.d.cd * 1.4 + .6, cheer: !!S.over && (S.over.win ? 'A' : 'D') === u.side, dead: u.alive ? -1 : now - u.deadT * TICK, dos: r.dos, bas: sol ? (u.bas - a) * TICK : 0, par: (S.tick + a - u.par) * TICK, repousse: pous, px: pen ? r.lx : 0, pz: pen ? r.lz : 0 }); if (u.ech && u.alive) T.engins.portee(x, r.y, z, r.yaw);
      if (u.side === this.camp && u.alive) { const g = this.gof[u.id]; if (choix ? choix.has(u.id) : this.co ? g != null && this.sel.has(g) : !this.live || this.sel.has(g)) { if (this.live && this.camp === 'A' && u.order === 'aller' && (u.tx - x) ** 2 + (u.tz - z) ** 2 > 2.5) { m4.makeScale(.55, 1, .55).setPosition(u.tx, this.sol(u.tx, u.tz) + .12, u.tz); this.rings.setMatrixAt(ri, m4); this.rings.setColorAt(ri++, col.set('#ffffff')); } m4.makeScale(big ? 1.9 : 1, 1, big ? 1.9 : 1).setPosition(x, r.y + .09, z); this.rings.setMatrixAt(ri, m4); this.rings.setColorAt(ri++, col.set(this.tint(g) || '#fff')); } }
    }
    for (const e of S.echelles) { const E = this.pose(e, a); if (E.tombe) { // elle bascule en arrière comme un arbre, et rebondit un peu
        const fin = 1.545; for (let q = dtS; q > 0; q -= .02) { const h = Math.min(.02, q); E.w += 14.7 / E.L * Math.sin(Math.max(.05, E.th + E.A0 * .4)) * h; E.th += E.w * h; if (E.th > fin) { E.th = fin; if (E.w > .8) { this.puffs.burst(E.X + e.nx * 3, this.sol(E.X + e.nx * 3, E.Z + e.nz * 3) + .1, E.Z + e.nz * 3, 7, 3, { vy: .6, r: .4, grow: 1.4, a: .4, life: 1, c: '#a8946c' }); sfx.cogne(this.vol(e.x, e.z)); } E.w *= -.16; } } }
      const s = Math.sin(E.th) * E.L, c = Math.cos(E.th) * E.L; T.engins.echelle(E.X, E.y + .04, E.Z, E.X + e.nx * s, Math.max(E.y + c, this.sol(E.X + e.nx * s, E.Z + e.nz * s) + .06), E.Z + e.nz * s); for (const i of E.men) if (S.units[i].el !== e && S.units[i].esc < 0) E.men.delete(i); } for (const [k, E] of this.ech) if (E.vu !== S.tick) this.ech.delete(k);
    this.phys ??= T.physique(this.decor); if (this.phys) { this.phys.choc ??= (x, y, z, f) => { this.puffs.burst(x, this.decor.sol(x, z) + .1, z, 3 + f * 3, 1.5 + f, { vy: .5, r: .35, grow: 1.2, a: .32, life: .9, c: '#a8946c' }); if (f > .8) sfx.cogne(this.vol(x, z) * Math.min(1, f * .5)); }; this.phys.update(dtS); } this.gravats.update(dtS);
    T.end(); this.rings.count = ri; this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true;
    this.balls = this.balls.filter(b => { b.t += dtS; const k = b.t / b.T; if (k >= 1) { b.m.removeFromParent(); return false; } if (b.trail && !this.paused) this.puffs.add(b.m.position.x, b.m.position.y, b.m.position.z, { r: b.trail > 1 ? .22 : .16, grow: .5, a: .4, life: .6, c: b.trail > 1 ? '#cfc8bd' : '#e6e1d8' }); b.m.position.set(b.a[0] + (b.b[0] - b.a[0]) * k, b.a[1] + (b.b[1] - b.a[1]) * k + Math.sin(k * Math.PI) * b.arc, b.a[2] + (b.b[2] - b.a[2]) * k); return true; });
    if (this.mark.visible) { this.markT += dt; const k = this.markT / .8; this.mark.scale.setScalar(1.6 - k * .7); this.mark.material.opacity = 1 - k; if (k > 1) this.mark.visible = false; }
    this.castle.tick(t); this.light.tick(t); this.puffs.update(dtS || dt * .05, this.px); this.rig.update(dt); if (this.shake > .01) { this.cam.position.x += (Math.random() - .5) * this.shake; this.cam.position.y += (Math.random() - .5) * this.shake; this.shake *= Math.exp(-dt * 6); }
    this.cam.updateMatrixWorld();
    // étiquettes
    const left = Math.max(0, MAX_TICKS - S.tick) * TICK; this.tt.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    this.groups.forEach((g, i) => { const us = this.alive(i); let d = this.gl[i]; if (!us.length) { if (d) { d.remove(); this.gl[i] = null; } return; } if (!d) { d = this.gl[i] = el('div', 'tag'); d.style.setProperty('--g', this.tint(i)); this.labels.append(d); } d.textContent = g.who || g.nom || ROMAN[i % 12]; let x = 0, z = 0; for (const u of us) { x += u.x; z += u.z; } x /= us.length; z /= us.length; let c = us[0], cd = 1e9; for (const u of us) { const q = (u.x - x) ** 2 + (u.z - z) ** 2; if (q < cd) { cd = q; c = u; } } this.tag(d, c.x, this.r[c.id].y + 4.1, c.z); d.classList.toggle('on', this.sel.has(i) && this.live); });
    if (this.co) {
      // le nom de chaque allié flotte au-dessus de sa troupe
      this.b.parts.forEach((p, i) => { let d = this.names[i], n = 0, x = 0, z = 0; if (i !== this.b.me && !this.groups.some(g => g.own === i)) for (const u of S.units) if (u.side === 'A' && u.own === i && u.alive && !u.gone) { n++; x += u.x; z += u.z; } if (!n) { if (d) { d.remove(); this.names[i] = null; } return; } x /= n; z /= n; let c = null, cd = 1e9; for (const u of S.units) if (u.side === 'A' && u.own === i && u.alive && !u.gone) { const q = (u.x - x) ** 2 + (u.z - z) ** 2; if (q < cd) { cd = q; c = u; } } if (!d) { d = this.names[i] = el('div', 'tag who', p.name); d.style.setProperty('--g', PCOL[i]); this.labels.append(d); } this.tag(d, c.x, this.r[c.id].y + 4.1, c.z); });
      this.sigs = this.sigs.filter(s => { if ((s.t += dt) > 6) { s.d.remove(); return false; } this.tag(s.d, s.x, this.sol(s.x, s.z) + 7, s.z); return true; }); this.beams = this.beams.filter(s => { if ((s.t += dt) > 6) { s.m.removeFromParent(); s.m.geometry.dispose(); s.m.material.dispose(); return false; } s.m.material.opacity = .5 * Math.min(1, (6 - s.t) / 1.5) * (.75 + .25 * Math.sin(s.t * 6)); return true; });
      if ((this.pt = (this.pt || 0) + dt) > .5) { this.pt = 0; this.drawParts(); }
    }
    for (const b of S.b) { let d = this.bl.get(b.id); const show = b.alive && b.hitT != null && S.tick - b.hitT < 50; if (!show) { if (d) { d.remove(); this.bl.delete(b.id); } continue; } if (!d) { d = el('div', 'hp'); d.append(el('i')); this.bl.set(b.id, d); this.labels.append(d); } d.firstChild.style.width = 100 * b.hp / b.max + '%'; this.tag(d, b.x, this.castle.parts[b.id].h, b.z); }
    if (this.bulle) { const q = this.bulle; if ((q.t += dt) > 9 || !q.u.alive || q.u.gone || S.over) { q.d.remove(); this.bulle = null; } else this.tag(q.d, q.u.x, this.r[q.u.id].y + 4.6, q.u.z); }
    if (S.capture > 0 && !S.over) { this.flagL ??= (() => { const d = el('div', 'cap'); this.labels.append(d); return d; })(); this.flagL.textContent = `Drapeau ${Math.min(100, Math.round(S.capture / S.prise * 100))} %`; this.tag(this.flagL, S.flag.x, 6.6, S.flag.z); } else if (this.flagL) { this.flagL.remove(); this.flagL = null; }
    if (this.pick && this.live && !S.over) { const m = this.pris().length; if (!m) this.lacher(); else if (m !== this.pick.m) { this.pick.m = m; this.drawQui(); } }
    if (this.live && !S.over && this.feuB) { const n = this.tireurs().length, w = this.attente(), k = n ? w : -1; if (k !== this.feuK) { this.feuK = k; this.feuB.hidden = !n; this.feuB.disabled = w > 0; this.feuB.textContent = w ? `Feu dans ${w}` : 'Feu !'; } }
    if (this.live && !S.over && this.cardSig() !== this.sig) { for (const i of [...this.sel]) if (!this.alive(i).length) this.sel.delete(i); if (!this.sel.size) { const i = this.groups.findIndex((_, i) => this.alive(i).length); if (i >= 0) this.sel.add(i); } this.drawCards(); }
  }
  /** Le soldat de mon camp qui a mis le plus d'ennemis à terre. */
  heros() { let h = null; for (const u of this.sim.units) if (u.side === this.camp && !u.d.belier && (!this.co || this.camp === 'D' || u.own === this.b.me) && u.tue > (h?.tue || 1)) h = u; return h && { type: h.type, n: h.tue, vivant: h.alive, nom: NOMS[(h.id * 7 + this.b.setup.seed) % NOMS.length] }; }
  free() { ambiance(null); clearTimeout(this.mt); this.root.replaceChildren(); this.root.hidden = true; for (const b of this.balls) b.m.removeFromParent(); this.ballGeo.dispose(); this.ballMat.dispose(); this.gravats.free(); this.scars.free(); this.bivouac.G.userData.fin?.(); super.free(); }
}
