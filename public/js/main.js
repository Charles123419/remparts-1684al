import { THREE, MOBILE, loadDecor, setRenderer, environment } from './gfx.js';
import { TON } from './image.js';
import { HomeScene, MapScene } from './world.js';
import { BattleScene, GCOL } from './battle.js';
import { Troops, team, loadTroops } from './soldiers3d.js';
import { drawFlag, flagCanvas } from './flag.js';
import { Workout, loadBrain } from './camera.js';
import { api, DEMO } from './api.js';
import { boutonEcran, estGrand, grandEcran, peutGrand } from './ecran.js';
import { sfx, wake, isMute, setMute, musique, sansMusique, setMusique, ambiance, loin } from './audio.js';
import { clanPage } from './clan.js';
import { construire } from './build.js';
import { chateauPage } from './chateau.js';
import { PASSE_MIN } from '../shared/comptes.js';
import { MODELES, TAILLE, PAS, garnir, verifier } from '../shared/plan.js';
import { RANGS } from '../shared/seigneurs.js';
import { DEVANT, solLibre, posteDe, places, deplace } from '../shared/placer.js';
import { UNITS, TYPES, CASTLES, POSTS, POST_KEYS, SIDES, TRAIN_COST, TRAIN_NAMES, PROTECT_REPS, ARMS, armOf, statsOf, TINTS, PATTERNS, CHARGES, COLORS, CLAN, CASTLE_MAX, FOURS, FOUR_MAX, ECHELLE, MAX_BELIERS, hommes, aPied, perceMur, defaultFlag, count, defenders } from '../shared/rules.js';

const $ = id => document.getElementById(id);
const el = (t, p = {}, ...kids) => { const e = document.createElement(t); for (const k in p) k === 'class' ? e.className = p[k] : k.startsWith('on') ? e[k] = p[k] : k === 'style' ? e.style.cssText = p[k] : e[k] = p[k]; e.append(...kids.filter(x => x != null && x !== false)); return e; };
const s = n => n > 1 ? 's' : '', clone = o => JSON.parse(JSON.stringify(o));
const clock = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// ---------- Moteur graphique ----------
let R; try { R = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); } catch { $('boot').textContent = 'Ce navigateur ne sait pas afficher la 3D. Essaie avec Chrome, Safari ou Firefox à jour.'; throw new Error('WebGL indisponible'); }
R.shadowMap.enabled = true; R.toneMapping = TON; R.toneMappingExposure = .95; setRenderer(R);
let ratio = Math.min(devicePixelRatio, MOBILE ? 1.6 : 2);
let stage = null, me = null, map = [], clans = [], view = 'chateau', target = null, skew = 0;
const fit = () => { R.setPixelRatio(ratio); R.setSize(innerWidth, innerHeight, false); stage?.resize(); framing(); };
addEventListener('resize', fit);
const now = () => Date.now() + skew;

let chantier = null;
function setStage(st) { chantier?.stop(); stage?.free(); stage = st; fit(); framing(); }
let last = performance.now(), slow = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000, dt = Math.min(.1, raw); last = t; if (!stage || document.hidden || !$('work').hidden || !$('film').hidden) return;
  stage.update(dt, t / 1000); stage?.render(); queue.shift()?.();
  // Si l'appareil peine, on baisse un peu la finesse de l'image.
  if (raw < .5) { slow = slow * .97 + (raw > .034 ? 1 : 0) * .03; if (slow > .7) { if (stage.image.baisse()) slow = 0; else if (ratio > .8) { ratio = Math.max(.8, ratio * .8); slow = 0; fit(); } } }
}

// ---------- Messages ----------
function toast(msg, k = '', btn) { while ($('toasts').children.length > 1) $('toasts').firstChild.remove(); const d = el('div', { class: k }, msg, btn && el('button', { class: 'sm hot', onclick: () => { d.remove(); btn[1](); } }, btn[0])); $('toasts').append(d); setTimeout(() => d.remove(), btn ? 9000 : 5200); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); }
async function act(name, body, ok) { try { const r = await api.call(name, body); if (r.me) setMe(r.me); if (ok) toast(ok, 'good'); return r; } catch (e) { if (e.status === 401) return login(); toast(e.message, 'bad'); return null; } }

function setMe(m) {
  const up = me && m.pts > me.pts, castle = me && m.castle > me.castle; me = m; skew = m.now - Date.now(); $('h-name').textContent = m.name; $('h-castle').textContent = (m.tag ? m.tag + ', ' : '') + (m.tag ? CASTLES[m.castle].name.toLowerCase() : CASTLES[m.castle].name); { const c = $('h-flag'); drawFlag(c.getContext('2d'), m.flag, c.width, c.height); } $('h-pts').textContent = m.pts; if (up) { $('h-pts').classList.add('up'); setTimeout(() => $('h-pts').classList.remove('up'), 900); }
  tickShield(); tickMenace(); if (stage instanceof HomeScene && !stage.fort) stage.set(page.avec(m)); page.guide(); if (castle) sfx.chantier();
}
// ---------- Musique et bruits de fond ----------
// Le premier toucher réveille le son (les navigateurs l'interdisent avant), et chaque bouton fait un petit bruit.
addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true); addEventListener('click', e => { if (e.target.closest?.('button')) sfx.clic(); }, true);
const NATURE = [[() => sfx.piou(), .5, 5], [() => sfx.corbeau(), .16, 2], [() => sfx.vent(), .3, 2], [() => sfx.cloche(), .12, 1], [() => sfx.enclume(), .12, 1], [() => sfx.hennir(), .14, 1], [() => sfx.ouaf(), .1, 1], [() => sfx.cot(), .14, 1]]; let bruitA = 0;
setInterval(() => {
  const sport = !$('work').hidden, bat = stage instanceof BattleScene; musique(document.hidden || !$('film').hidden ? null : bat || sport ? 'combat' : 'calme', sport ? .4 : bat ? .62 : 1); if (bat) return; if (sport || document.hidden || !$('film').hidden || !stage) return ambiance(null);
  const pluie = stage.light?.pluie ? 1 : 0; ambiance({ melee: 0, pluie }); const t = performance.now(); if (t < bruitA) return; bruitA = t + 3500 + Math.random() * 8000; let r = Math.random() * 14; for (const [f, v, p] of NATURE) if ((r -= p) < 0) { if (!(pluie && p === 5)) loin(f, v); break; }
}, 700);
let warned = false;
function tickShield() {
  if (!me) return; const left = me.shieldUntil - now(), b = $('h-shield'), on = left > 0; b.classList.toggle('on', on); b.children[0].textContent = on ? clock(left) : 'Sans défense'; const n = me.block.until > now() ? me.block.n : 0;
  b.children[1].textContent = on ? 'protégé' : `${n}/${PROTECT_REPS} pompes`; b.title = 'Fais 5 pompes pour protéger ton fort pendant 20 minutes';
  if (on && left < 120e3 && !warned) { warned = true; toast('Plus que 2 minutes de protection. Refais 5 pompes !'); } if (left > 120e3) warned = false;
}
/** Un seigneur de l'ordinateur marche sur mon château : compte à rebours en haut de l'écran. */
function tickMenace() { const f = me?.defends, m = f ? { at: 9e15 } : me?.menace, b = $('menace'), on = !!m && $('work').hidden && m.at > now() && !(stage instanceof BattleScene) && !chantier && $('auth').hidden; b.hidden = !on; document.body.classList.toggle('alerte', on); b.classList.toggle('feu', on && !!f); if (on) b.textContent = f ? 'On attaque ton château ! Commander la défense' : `${m.name} arrive dans ${clock(m.at - now())} avec ${m.n} soldat${s(m.n)}`; }
$('menace').onclick = () => { sfx.clic(); if (me?.defends) { wake(); return watch(me.defends); } go('chateau'); };
setInterval(() => { tickShield(); tickMenace(); }, 500);

// ---------- Panneaux ----------
const sheet = $('sheet'), body = $('s-body');
function open(short, ...kids) { body.classList.remove('council'); const y = body.scrollTop; body.replaceChildren(...kids.filter(Boolean)); const key = [view, body.querySelector('h2')?.textContent, body.querySelector('.seg .on')?.textContent.replace(/\d+/g, '')].join('|'), same = sheet.dataset.v === key && !sheet.hidden; sheet.classList.toggle('short', !!short); sheet.hidden = false; sheet.dataset.v = key; body.scrollTop = same ? y : 0; }
// Le château reste visible à côté (ou au-dessus) du panneau ouvert.
function framing() { if (!stage || stage instanceof BattleScene) return; const box = !$('auth').hidden ? document.querySelector('.card0') : sheet.hidden ? null : sheet; if (!box) return stage.inset(0, innerWidth < 700 ? 40 : 0); const r = box.getBoundingClientRect(); if (innerWidth <= 700) stage.inset(0, Math.min(innerHeight * .62, innerHeight - r.top)); else if (box === sheet) stage.inset(innerWidth - r.left); else stage.inset(0, 0, r.right); }
new ResizeObserver(framing).observe(sheet); new MutationObserver(framing).observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
$('s-close').onclick = () => { page.fin(); lacher(); sheet.hidden = true; if (stage instanceof MapScene) stage.select(null); };

/** La vue 3D derrière les panneaux : mon château, ou la forteresse du clan sur la page du clan. */
function homeStage(v = view) {
  const f = v === 'clan' && clan.view?.clan?.fort; if (f) { const o = { ...f, train: f.train || {}, clanFlag: f.flag, name: 'fort' }; if (stage instanceof HomeScene && stage.fort) { const k = JSON.stringify([f.castle, f.flag, f.guests]); if (k !== stage.fk2) { stage.fk2 = k; stage.set(o); } return; } const st = new HomeScene(R, o, { show: true }); st.fort = true; st.fk2 = JSON.stringify([f.castle, f.flag, f.guests]); return setStage(st); }
  if (!(stage instanceof HomeScene) || stage.fort) { setStage(new HomeScene(R, me, { ouvre: touche })); stage.placer = placer; }
}
/** On a touché quelque chose d'important dans la cour. */
function touche(q) { if (chantier || !me) return; if (view !== 'chateau') go('chateau'); if (q === 'drapeau') return flagPanel(); castlePanel(); if (q === 'four' && me.four < FOUR_MAX) page.voir('four'); }
/** L'écran « Construire » : dessiner ses murs, ses tourelles, sa porte, son fossé et ses décors. */
function batir() {
  if (chantier) return; lacher(); if (me.besieged) return toast('Impossible pendant un siège !', 'bad'); page.fin(); homeStage('chateau'); sheet.hidden = true; $('hud').hidden = $('nav').hidden = $('menace').hidden = true;
  chantier = construire({ el, me, stage, toast, valider: async plan => { const r = await act('batir', { plan }, 'Les maçons ont terminé : ton château est prêt !'); if (r) sfx.victoire(); return !!r; }, fini: () => { chantier = null; $('hud').hidden = $('nav').hidden = !me; if (me && stage instanceof HomeScene) { view = 'chateau'; castlePanel(); } } });
}
function go(v, sub) {
  page.fin(); lacher(); view = v; document.body.dataset.vue = v; groups = null; $('find').hidden = v !== 'carte'; target = null; for (const b of $('nav').querySelectorAll('[data-v]')) b.classList.toggle('on', b.dataset.v === v);
  if (v === 'carte') { sheet.hidden = true; refreshMap().then(() => { if (view === 'carte' && !(stage instanceof BattleScene) && !(stage instanceof MapScene)) setStage(new MapScene(R, map, pick, $('tags'), infos())); if (view === 'carte' && sub) flyTo(sub); }); return; }
  homeStage(v); if (v === 'clan') { sheet.hidden = false; clan.show(sub); return; } if (v === 'chateau' && sub !== 'journal') castlePanel(); if (v === 'armee') { if (sub) tab = sub; armyPanel(); } if (sub === 'journal') { view = v = 'journal'; Promise.all([refreshMap(), api.call('moi').then(r => setMe(r.me)).catch(() => {})]).then(() => view === 'journal' && journal()); }
}
$('h-menu').onclick = () => { if (!sheet.hidden && body.querySelector('.menu')) $('s-close').onclick(); else menu(); };
$('auth').append(boutonEcran(() => refus()));
for (const b of $('nav').querySelectorAll('[data-v]')) b.onclick = () => { sfx.clic(); if (view === b.dataset.v && !sheet.hidden && view !== 'carte') sheet.hidden = true; else go(b.dataset.v); };

const page = chateauPage({ el, act, open, toast, fact: (a, b) => fact(a, b), me: () => me, stage: () => stage, batir, go, liste: () => castlePanel(), pompes: () => $('b-push').onclick(), cible });
/** Le guide : trouver le château le plus facile, pas trop loin, et y voler. */
async function cible() {
  await refreshMap(); const my = map.find(p => p.me), force = TYPES.reduce((n, t) => n + (me.army[t] || 0) * UNITS[t].cost, 0) || 1, loin = p => Math.hypot(p.x - my.x, p.z - my.z), L = map.filter(p => !p.me && !p.ally && !p.fort && !p.besieged && (p.npc || p.rang) && !(p.shieldUntil > now())), facile = L.filter(p => p.npc && p.power < force * .5).sort((a, b) => loin(a) - loin(b))[0] || L.sort((a, b) => b.npc - a.npc || a.power - b.power)[0]; go('carte', facile?.id);
}
const casTabs = k => segs([['chateau', 'Améliorer'], ['journal', 'Journal et classement']], k, v => go('chateau', v === 'journal' ? v : null));
function castlePanel() {
  view = 'chateau'; page.liste([me.menace && el('div', { class: 'box hot' }, el('b', {}, `${me.menace.name} marche sur ton château !`), el('small', {}, `${me.menace.n} soldat${s(me.menace.n)}, adversaire ${RANGS[me.menace.rang].name.toLowerCase()}. Mets tes soldats en défense, ou lève ton bouclier : ${PROTECT_REPS} pompes et il fait demi-tour.`), el('div', { class: 'row' }, el('button', { class: 'sm', onclick: () => go('armee', 'defense') }, 'Préparer ma défense')))], [
    me.guests.length > 0 && el('div', { class: 'box' }, el('b', {}, 'Renforts de tes amis'), ...me.guests.map(g => el('small', {}, `${g.name} : ${TYPES.filter(t => g.n[t]).map(t => low(t, g.n[t])).join(', ')}`))),
    el('h3', {}, 'Le reste'), el('button', { class: 'sm', onclick: invite }, 'Placer mes soldats'), el('button', { class: 'sm', onclick: () => go('chateau', 'journal') }, 'Journal et classement'), el('div', { class: 'facts' }, fact(`${hommes(me.army)}/${me.cap}`, 'soldats'), fact(count(defenders(me.defense)) + me.guests.reduce((n, g) => n + count(g.n), 0), 'en défense'), fact(me.glory, 'gloire')),
    el('button', { class: 'sm flagbtn', onclick: () => flagPanel() }, flagCanvas(me.flag, 60, 45), 'Changer mon drapeau'),
    el('div', { class: 'row' }, el('button', { class: 'sm', onclick: e => { setMute(!isMute()); e.target.textContent = isMute() ? 'Remettre le son' : 'Couper le son'; } }, isMute() ? 'Remettre le son' : 'Couper le son'), el('button', { class: 'sm', onclick: e => { setMusique(sansMusique()); e.target.textContent = sansMusique() ? 'Remettre la musique' : 'Couper la musique'; } }, sansMusique() ? 'Remettre la musique' : 'Couper la musique'), el('button', { class: 'sm', onclick: credits }, 'Crédits'), el('button', { class: 'sm', onclick: () => film() }, 'Revoir la vidéo'), el('button', { class: 'sm', onclick: comptePanel }, 'Mon compte'))]);
}
const fact = (a, b) => el('div', {}, el('b', {}, a), el('span', {}, b));

/** Le compte : changer de mot de passe, ou se déconnecter. */
let compte = { mdp: true };
const voirPasse = (champ, b) => { b.onclick = () => { const v = champ.type === 'password'; champ.type = v ? 'text' : 'password'; b.textContent = v ? 'Cacher' : 'Voir'; b.setAttribute('aria-pressed', v); champ.focus(); }; return b; };
function comptePanel() {
  sfx.clic(); const champ = el('input', { type: 'password', id: 'c-pass', name: 'password', autocomplete: 'new-password', autocapitalize: 'none', spellcheck: false, maxLength: 100, minLength: PASSE_MIN, required: true }), sans = !compte.mdp;
  open(false, el('h2', {}, 'Mon compte'), el('div', { class: 'box' }, el('b', {}, me.name), el('small', {}, sans ? 'Ton compte n’a pas encore de mot de passe. Choisis-en un pour ne jamais perdre ton château.' : DEMO ? 'Cette version se joue seul : ton compte est gardé dans ce navigateur, sur cet appareil.' : 'Sur un autre appareil, ouvre le jeu, touche « J’ai déjà un compte », puis écris ton pseudo et ton mot de passe.')),
    el('form', { class: 'compte', onsubmit: async e => { e.preventDefault(); const r = await act('motdepasse', { pass: champ.value }, 'Mot de passe enregistré.'); if (r) { compte = r.compte; comptePanel(); } } },
      el('input', { type: 'text', name: 'username', autocomplete: 'username', value: me.name, hidden: true, readOnly: true }), el('label', { htmlFor: 'c-pass' }, sans ? 'Mot de passe' : 'Nouveau mot de passe'), el('div', { class: 'passe' }, champ, voirPasse(champ, el('button', { type: 'button' }, 'Voir'))), el('p', { class: 'note' }, `${PASSE_MIN} caractères au minimum.${sans || DEMO ? '' : ' Tes autres appareils seront déconnectés.'}`), el('button', { class: 'main' }, sans ? 'Enregistrer' : 'Changer mon mot de passe')),
    el('div', { class: 'row' }, el('button', { class: 'sm', onclick: sortir }, 'Me déconnecter'), el('button', { class: 'sm', onclick: menu }, 'Retour')));
}
/** Le menu, en haut à droite : grand écran, son, compte, déconnexion. */
function menu() {
  sfx.clic(); lacher(); page.fin(); const iPhone = !DEMO && /iPhone|iPod/.test(navigator.userAgent) && !navigator.standalone, L = (t, f, p) => el('button', { class: 'sm', onclick: f, ...p }, t);
  open(true, el('h2', {}, 'Menu'), el('div', { class: 'menu' },
    peutGrand() && (() => { const b = L(estGrand() ? 'Quitter le grand écran' : 'Grand écran', async () => { if (!await grandEcran()) refus(); }); b.dataset.grand = ''; return b; })(),
    L(isMute() ? 'Remettre le son' : 'Couper le son', e => { setMute(!isMute()); e.target.textContent = isMute() ? 'Remettre le son' : 'Couper le son'; }), L(sansMusique() ? 'Remettre la musique' : 'Couper la musique', e => { setMusique(sansMusique()); e.target.textContent = sansMusique() ? 'Remettre la musique' : 'Couper la musique'; }),
    L('Revoir la vidéo', () => film()), L('Mon compte', comptePanel), L('Me déconnecter', sortir, { class: 'sm dehors' })),
    !peutGrand() && !navigator.standalone && el('p', { class: 'note' }, iPhone ? 'Grand écran sur iPhone : touche Partager, puis « Sur l’écran d’accueil ». Ouvre ensuite le jeu avec sa nouvelle icône.' : 'Le grand écran ne marche pas dans ce navigateur.'));
}
const refus = () => toast('Ton navigateur refuse le grand écran ici.', 'bad');
/** Se déconnecter : on rassure d'abord, et on ne laisse jamais partir quelqu'un qui n'a pas de mot de passe. */
function sortir() {
  if (!compte.mdp) { comptePanel(); return toast('Choisis d’abord un mot de passe : sans lui, tu ne pourrais plus revenir dans ton château.', 'bad'); }
  sfx.clic(); const nom = me.name; open(true, el('h2', {}, 'Te déconnecter ?'), el('p', {}, `Ton château et ton armée restent gardés. Pour revenir, il te faudra ton pseudo « ${nom} » et ton mot de passe.`),
    el('div', { class: 'row' }, el('button', { class: 'main', onclick: async e => { e.target.disabled = true; if (!await act('sortie', {})) { e.target.disabled = false; return; } api.stop(); fresh = false; $('toasts').replaceChildren(); $('f-in').value = ''; login(); $('a-name').value = nom; $('a-pass').value = ''; $('a-err').textContent = ''; } }, 'Me déconnecter'), el('button', { class: 'sm', onclick: menu }, 'Rester')));
}

/** La vidéo « comment jouer » : après la création du compte, et quand on veut dans la page du château. */
function film() {
  const f = $('film'), v = $('v-film'), ok = $('v-ok'); $('v-err').textContent = ''; ok.textContent = 'Passer la vidéo'; const u = 'art/comment-jouer.mp4'; if (!v.src) { v.src = window.REMPARTS_SEUL?.(u) || u; v.poster = window.REMPARTS_SEUL?.('art/comment-jouer.webp') || 'art/comment-jouer.webp'; }
  f.hidden = false; v.muted = isMute(); v.currentTime = 0; ok.focus({ preventScroll: true }); musique(null); ambiance(null); v.play().catch(() => {});   // refusé par le navigateur : le bouton de lecture reste affiché
  return new Promise(fin => { const ferme = () => { v.pause(); f.hidden = true; removeEventListener('keydown', echap); fin(); }, echap = e => { if (e.key === 'Escape') ferme(); }; addEventListener('keydown', echap); ok.onclick = ferme; v.onended = () => { ok.textContent = 'À moi de jouer !'; }; v.onplay = () => { ok.textContent = 'Passer la vidéo'; }; v.onerror = () => { $('v-err').textContent = 'La vidéo ne se lance pas ici. Tu peux jouer : les missions t’expliquent tout.'; ok.textContent = 'Jouer'; }; });
}

const credits = () => open(false, el('h2', {}, 'Crédits'), ...[
  ['Soldats', 'Corps : MakeHuman (CC0). Mouvements : base de capture de l’université Carnegie Mellon, mocap.cs.cmu.edu, financée par la NSF (EIA-0196217). Uniformes et armes créés pour le jeu.'],
  ['Chevaux, arbres, herbes et sols', '0 A.D., Wildfire Games, licence CC BY-SA 3.0, modifiés pour le jeu.'],
  ['Pierre, bois, roche et ciel', 'Poly Haven et ambientCG (CC0).'], ['Musique', 'Canon de Johann Pachelbel (vers 1680) et La Folia, un air du XVIIe siècle. Domaine public, joués par le jeu.'], ['Emblèmes des drapeaux', 'game-icons.net, licence CC BY 3.0 : Lorc, Delapouite et d’autres auteurs.'],
  ['Outils', 'three.js, MediaPipe, polices IM Fell et Alegreya Sans.']].map(([a, b]) => el('div', { class: 'box' }, el('b', {}, a), el('small', {}, b))), el('button', { class: 'main', onclick: castlePanel }, 'Retour'));

// ---------- Drapeau ----------
/** Choix du motif, des couleurs et de l'emblème ; `draw` est rappelé à chaque changement. */
function flagEdit(f, draw, dice) {
  const name = o => Object.keys(o), any = o => { const k = name(o); return k[Math.random() * k.length | 0]; }, set = (k, v) => { sfx.clic(); f[k] = v; draw(); };
  const thumbs = (keys, k, names) => el('div', { class: 'grid' }, ...keys.map(v => { const c = el('canvas', { width: 80, height: 60 }); drawFlag(c.getContext('2d'), k === 'p' ? { ...f, p: v, c: 'rien' } : { ...f, p: 'plein', [k]: v }, 80, 60); return el('button', { type: 'button', class: 'th' + (f[k] === v ? ' on' : ''), title: names[v], ariaLabel: names[v], onclick: () => set(k, v) }, c); }));
  const swatch = (k, label) => el('div', { class: 'sw' }, el('span', {}, label), el('div', {}, ...name(TINTS).map(v => el('button', { type: 'button', class: f[k] === v ? 'on' : '', style: 'background:' + TINTS[v][1], title: TINTS[v][0], ariaLabel: `${label} : ${TINTS[v][0]}`, onclick: () => set(k, v) }))));
  const luck = () => { f.p = any(PATTERNS); f.a = any(TINTS); do f.b = any(TINTS); while (f.b === f.a); f.c = any(CHARGES); do f.t = any(TINTS); while (f.t === f.a); draw(); };
  const out = [dice && el('button', { type: 'button', class: 'sm', onclick: luck }, 'Au hasard'), el('h3', {}, 'Motif'), thumbs(name(PATTERNS), 'p', PATTERNS), swatch('a', 'Fond'), swatch('b', 'Motif'), el('h3', {}, 'Emblème'), thumbs(name(CHARGES), 'c', CHARGES), swatch('t', 'Emblème')]; out.luck = luck; return out;
}
function flagPanel() {
  const f = { ...me.flag }; let color = me.color, tm; const big = el('canvas', { width: 480, height: 360, class: 'bigflag' });
  const live = () => { drawFlag(big.getContext('2d'), f, 480, 360); clearTimeout(tm); tm = setTimeout(() => { if (stage instanceof HomeScene && view === 'chateau') stage.set({ ...me, flag: { ...f }, color }); }, 120); };
  const draw = () => { live(); const E = flagEdit(f, draw); open(false, el('h2', {}, 'Ton drapeau'), el('p', { class: 'note' }, 'Il flotte sur ton château, sur la grande carte et au-dessus de tes troupes.'), big,
    el('div', { class: 'row' }, el('button', { class: 'main', onclick: async () => { clearTimeout(tm); if (await act('drapeau', { flag: f, color }, 'Ton nouveau drapeau est hissé !')) castlePanel(); } }, 'Hisser ce drapeau'), el('button', { class: 'sm', onclick: E.luck }, 'Au hasard'), el('button', { class: 'sm', onclick: () => { clearTimeout(tm); if (stage instanceof HomeScene) stage.set(me); castlePanel(); } }, 'Annuler')),
    ...E,
    el('h3', {}, 'Uniformes'), el('div', { class: 'sw' }, el('span', {}, 'Couleur des habits de tes soldats'), el('div', {}, ...COLORS.map(v => el('button', { class: color === v ? 'on' : '', style: 'background:' + v, ariaLabel: 'Uniforme ' + v, onclick: () => { sfx.clic(); color = v; draw(); } }))))); };
  draw();
}

// ---------- Portraits 3D, dessinés un par un pour ne jamais bloquer l'image ----------
const faces = new Map(), queue = []; let booth = null; const PW = 240, PH = 300;
function snap(type, arm, color, flag) {
  const cam = new THREE.PerspectiveCamera(28, PW / PH, .1, 50), u = UNITS[type]; booth ??= (() => { const sc = new THREE.Scene(); sc.environment = environment(); sc.environmentIntensity = 1.1; const l = new THREE.DirectionalLight('#ffe6c4', 4); l.position.set(-2.4, 3, 3.4); const k = new THREE.DirectionalLight('#bcd4ff', 1.6); k.position.set(3, 2, -3); sc.add(l, k); return { sc, T: new Troops(sc, 3) }; })();
  const { sc, T } = booth, [d, y, h, yaw] = u.belier ? [12.6, 3.4, 1.35, .5] : u.big ? [7, 1.7, .5, .75] : u.mount ? [7.6, 1.9, 1.3, .8] : [4.2, 1.35, .98, .28]; cam.position.set(0, y, d); cam.lookAt(0, h, 0); cam.updateMatrixWorld(); T.view(cam, PH * 3); for (const t of [.9, 1]) { T.begin(t); T.draw(type, arm, 0, 0, 0, yaw, team(color, flag), { id: 1, t, run: 0, speed: 0, atk: 9, cd: 9, aim: false, dead: -1 }); T.end(); }
  const rt = new THREE.WebGLRenderTarget(PW, PH, { samples: 4, colorSpace: THREE.SRGBColorSpace }), px = new Uint8Array(PW * PH * 4), a = R.getClearAlpha(); R.setClearAlpha(0); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, PW, PH, px); R.setRenderTarget(null); R.setClearAlpha(a); rt.dispose();
  const f = el('canvas', { width: PW, height: PH }), g = f.getContext('2d'), im = g.createImageData(PW, PH), w = PW * 4; for (let y = 0; y < PH; y++) im.data.set(px.subarray((PH - 1 - y) * w, (PH - y) * w), y * w); g.putImageData(im, 0, 0); return f;
}
function portrait(type, arm = armOf(type, me.arms?.[type])) {
  const cv = el('canvas', { width: PW, height: PH }), key = [type, arm, me.color, type === 'tambour' ? JSON.stringify(me.flag) : ''].join(), put = f => cv.getContext('2d').drawImage(f, 0, 0), have = faces.get(key); if (have) { put(have); return cv; }
  const c = me.color, fl = me.flag; queue.push(() => { let f = faces.get(key); if (!f) { f = snap(type, arm, c, fl); if (faces.size > 80) faces.clear(); faces.set(key, f); } put(f); }); return cv;
}

// ---------- Armée ----------
/** Le dessin d'une échelle posée contre un mur, à côté des portraits. */
function dessinEchelle() {
  const c = el('canvas', { width: PW, height: PH }), g = c.getContext('2d'), P = (k, s) => [78 + 62 * k + s * (25 - 4 * k), 285 - 262 * k]; g.fillStyle = '#6f675a'; g.fillRect(142, 40, 98, 260); for (let y = 0; y < 9; y++) for (let x = 0; x < 3; x++) { g.fillStyle = ['#7d7567', '#8a8172', '#746c5f'][(x * 2 + y) % 3]; g.fillRect(144 + x * 40 - (y % 2) * 18, 42 + y * 29, 37, 26); } g.clearRect(100, 40, 42, 260); for (const x of [142, 186, 230]) { g.fillStyle = '#857c6d'; g.fillRect(x, 16, 26, 26); }
  g.lineCap = 'round'; const L = (a, b, w, k) => { g.lineWidth = w; g.strokeStyle = k; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }; for (let i = 1; i < 13; i++) { L(P(i / 13, -1), P(i / 13, 1), 7, '#4a3521'); L(P(i / 13, -1), P(i / 13, 1), 4, '#b98f5c'); } for (const q of [-1, 1]) { L(P(0, q), P(1, q), 13, '#4a3521'); L(P(0, q), P(1, q), 8, '#a27a4b'); } return c;
}
const eDispo = () => Math.max(0, (me.echelles || 0) - (me.echellesOut || 0));
const achatEchelles = async n => { const r = await act('echelles', { n }, n > 1 ? `${n} échelles de plus !` : 'Une échelle de plus !'); if (r) sfx.piece(); return r; };
/** Les échelles s'achètent comme des soldats, mais ne mangent pas de pain. */
function carteEchelles() {
  const n = me.echelles || 0, max = Math.min(ECHELLE.max - n, Math.floor(me.pts / ECHELLE.cost)), b = (k, t) => el('button', { class: 'buy', disabled: k < 1 || k > max, onclick: async () => { if (await achatEchelles(k)) armyPanel(); } }, t);
  return el('div', { class: 'unit' }, dessinEchelle(), el('div', { class: 'info' }, el('header', {}, el('b', {}, 'Échelle'), el('span', {}, `Tu en as ${n}`)), el('p', {}, 'Tes hommes à pied grimpent par-dessus le mur, sans passer par la porte. Tu la gardes d’une bataille à l’autre, sauf si toute ton armée tombe.')),
    el('div', { class: 'row' }, b(1, n >= ECHELLE.max ? 'Tu en as le maximum' : me.pts < ECHELLE.cost ? `Il te manque ${ECHELLE.cost - me.pts} pompe${s(ECHELLE.cost - me.pts)}` : `Acheter 1 : ${ECHELLE.cost} pompes`), max >= 3 && b(3, `Acheter 3 : ${ECHELLE.cost * 3}`)));
}
const CORPS = { 'Infanterie': ['soldat', 'garde', 'sapeur', 'tambour'], 'Tireurs': ['mousquetaire', 'tireur', 'grenadier'], 'Cavalerie': ['cavalier', 'dragon'], 'Artillerie': ['canon', 'mortier'], 'Siège': ['belier'] };
let tab = 'recruter', corps = 'Infanterie'; const ouvert = new Set(), look = {}; // arme regardée, pas encore choisie
const segs = (list, cur, set) => el('div', { class: 'seg' }, ...list.map(([k, n]) => el('button', { class: cur === k ? 'on' : '', onclick: () => { sfx.clic(); set(k); body.scrollTop = 0; } }, n)));
function armyPanel() {
  if (tab === 'siege') { tab = 'recruter'; corps = 'Siège'; }
  const seg = segs([['recruter', 'Recruter'], ['defense', 'Placer ma défense']], tab, k => { tab = k; armyPanel(); }); if (tab === 'defense') return defensePanel(seg); const cap = me.cap, tot = hommes(me.army);
  open(false, el('h2', {}, 'Ton armée'), seg, el('p', { class: 'note' }, `${tot} soldat${s(tot)} sur ${cap}. ${me.pts} pompe${s(me.pts)} à dépenser.`), tot >= cap && corps !== 'Siège' && el('div', { class: 'box' }, el('b', {}, me.pain <= me.logis ? 'Plus assez de pain !' : 'Ton château est plein !'), el('small', {}, me.pain <= me.logis ? `Ta boulangerie nourrit ${me.pain} soldats.${me.pain === me.logis ? ' Ton château est plein aussi.' : ' Agrandis-la pour en recruter plus.'}` : 'Il n’y a plus de lits. Agrandis ton château pour loger plus de soldats.'), me.pain < me.logis && me.four < FOUR_MAX ? el('button', { class: 'sm', disabled: me.pts < FOURS[me.four + 1].cost, onclick: async () => { if (await act('four', {}, `Du pain pour ${FOURS[me.four + 1].pain} soldats !`)) { sfx.piece(); armyPanel(); } } }, `Agrandir le four : ${FOURS[me.four + 1].cost} pompes`) : el('button', { class: 'sm', onclick: () => go('chateau') }, 'Voir mon château')), segs(Object.keys(CORPS).map(k => [k, k]), corps, k => { corps = k; armyPanel(); }), corps === 'Siège' && el('p', { class: 'note' }, 'Pour entrer dans un château fermé, il te faut une échelle pour passer par-dessus le mur, ou un bélier pour casser la porte.'), corps === 'Siège' && carteEchelles(), ...CORPS[corps].map(t => {
    const u = UNITS[t], l = me.train[t] || 1, tc = TRAIN_COST[l], mine = armOf(t, me.arms?.[t]), arm = look[t] || mine, A = ARMS[t][arm], own = !A.cost || me.owned.includes(`${t}.${arm}`), st = statsOf(t, arm), max = Math.min(u.belier ? MAX_BELIERS - (me.army.belier || 0) : cap - tot, Math.floor(me.pts / u.cost)), m = 1 + .15 * (l - 1), num = v => String(Math.round(v * 10) / 10).replace('.', ',');
    const buy = (n, txt) => el('button', { class: 'buy', disabled: n < 1 || n > max, title: tot + n > cap && !u.belier ? 'Plus de place ou plus de pain' : `${n * u.cost} pompes`, onclick: async () => { if (await act('recruter', { type: t, n })) { sfx.recrue(); armyPanel(); } } }, txt);
    const plus = ouvert.has(t); return el('div', { class: 'unit' }, portrait(t, arm), el('div', { class: 'info' }, el('header', {}, el('b', {}, u.name), el('span', {}, `Tu en as ${me.army[t] || 0}`)), el('p', {}, u.desc), plus && el('dl', {}, ...[['Vie', num(st.hp * m)], ['Dégâts', num(st.dmg * m)], ['Portée', `${num(st.range)} m`], ['Vitesse', num(st.speed)]].flatMap(([a, b]) => [el('div', {}, el('dt', {}, a), el('dd', {}, b))]))),
      el('div', { class: 'row' }, buy(1, me.pts < u.cost ? `Il te manque ${u.cost - me.pts} pompe${s(u.cost - me.pts)}` : max < 1 ? (u.belier ? 'Tu en as le maximum' : 'Plus de place') : `${u.belier ? 'Acheter' : 'Recruter'} 1 : ${u.cost} pompes`), max >= 5 && buy(5, `Recruter 5 : ${u.cost * 5}`), max > 1 && max !== 5 && buy(max, `+ ${max}`)), el('button', { class: 'sm', ariaExpanded: plus, onclick: () => { sfx.clic(); plus ? ouvert.delete(t) : ouvert.add(t); armyPanel(); } }, plus ? 'Cacher les armes' : 'Armes et entraînement'),
      plus && el('div', { class: 'arms' }, ...Object.entries(ARMS[t]).map(([k, q]) => { const o = !q.cost || me.owned.includes(`${t}.${k}`); return el('button', { class: (k === arm ? 'on' : '') + (k === mine ? ' eq' : ''), ariaPressed: k === arm, onclick: () => { sfx.clic(); look[t] = k; armyPanel(); } }, el('b', {}, q.name), el('small', {}, k === mine ? 'Équipée' : o ? 'À toi' : `${q.cost} pompes`)); })),
      plus && el('p', { class: 'note' }, A.desc), plus && arm !== mine && el('button', { class: 'main', disabled: !own && me.pts < A.cost, onclick: async () => { if (await act('armer', { type: t, arme: arm }, `${u.plural} : ${A.name.toLowerCase()}, prêts !`)) { delete look[t]; sfx.piece(); armyPanel(); } } }, own ? 'Prendre cette arme' : me.pts < A.cost ? `Il te manque ${A.cost - me.pts} pompe${s(A.cost - me.pts)}` : `Acheter pour tous : ${A.cost} pompes`),
      plus && el('div', { class: 'row' }, el('button', { class: 'sm', disabled: l >= 5 || me.pts < tc, title: '+15 % de force et de vie pour tous', onclick: async () => { if (await act('entrainer', { type: t }, `${u.plural} : ${TRAIN_NAMES[l + 1]} !`)) armyPanel(); } }, l >= 5 ? 'Niveau max' : `Entraîner tous : ${tc} pompes`)), plus && el('p', { class: 'note' }, `Entraînement ${l} sur 5 : ${TRAIN_NAMES[l].toLowerCase()}. Chaque niveau donne 15 % de force et de vie.`)); }));
}
const low = (t, n) => `${n} ${(n > 1 ? UNITS[t].plural : UNITS[t].name).toLowerCase()}`;
/** On ferme le panneau pour bien voir la cour, et on explique le geste. */
function invite() { sfx.clic(); if (!count(me.army)) return toast('Tu n’as pas encore de soldats.'); if (!(stage instanceof HomeScene) || stage.fort) homeStage('chateau'); sheet.hidden = true; toast('Touche un de tes soldats, puis touche l’endroit où il doit aller.'); }
let combien = 1;
const lacher = () => { if (stage instanceof HomeScene) stage.pris = null; };
/** Un soldat touché dans la cour (m), ou l'endroit où envoyer ceux qui sont choisis (e). */
function placer(m, e) {
  if (!me || chantier || stage.fort) return; if (m) { $('toasts').replaceChildren(); stage.choisir(m.type, m.x, m.z, combien); return placerPanel(); }
  const q = stage.pris, S = stage.sim, u = UNITS[q.t]; if (u.belier) return toast('Un bélier ne sert qu’à attaquer : il reste devant le château.');
  if (e.non) return toast(e.non === 'porte' ? 'Personne ne peut rester sous la porte. Touche juste devant ou juste derrière.' : 'Cette tour a déjà son guetteur. Touche un mur à côté.');
  const post = e.mur ? 'rempart' : solLibre(S, e.x, e.z) && posteDe(S, e.x, e.z); if (!post) return toast(S.G.dansFosse(e.x, e.z) ? 'Pas dans le fossé !' : S.G.inside(e.x, e.z) || S.G.bord(e.x, e.z) <= DEVANT ? 'Il y a déjà quelque chose ici. Touche à côté.' : 'C’est trop loin de tes murs.');
  if (POSTS[post].ban.includes(q.t)) return toast(`${u.plural} : impossible de monter sur un mur.`);
  const moi = stage.lesPris(), refs = moi.map(o => ({ post: o.post, pk: o.pk })), L = places(S, q.t, moi.length, e.x, e.z, e.mur, stage.men.filter(o => !moi.includes(o) && !o.drill && !!o.high === !!e.mur).map(o => [o.x, o.z])); if (!L.length) return toast('Il n’y a plus de place ici.');
  if (L.length < moi.length) toast(`Il n’y a de la place que pour ${L.length} ici.`); bouge(deplace(me.defense, q.t, refs.slice(0, L.length), { post, L }), { post, L }, e.x, e.z);
}
async function bouge(def, vers, x, z) { if (!def) return; const old = me, t = stage.pris.t; me = { ...me, defense: def }; sfx.ordre(); stage.envoie(me, vers, x, z); placerPanel(); if (!await act('defense', { defense: def })) { if (me?.defense === def) { me = old; stage.set?.(me); } } else if (stage instanceof HomeScene && stage.pris?.t === t && !sheet.hidden && view === 'placer') placerPanel(); }
function placerPanel() {
  const q = stage.pris; if (!q) { sheet.hidden = true; return; } view = 'placer'; const u = UNITS[q.t], met = n => { const p = stage.pris; if (!p) return; combien = p.n = Math.max(1, Math.min(p.max, n)); placerPanel(); }, L = stage.lesPris(), def = L.filter(m => m.post).length;
  open(true, el('h2', {}, low(q.t, q.n)), el('p', { class: 'note' }, u.belier ? 'Un bélier ne sert qu’à attaquer.' : `Touche l’endroit où ${q.n > 1 ? 'ils doivent' : 'il doit'} aller : la cour${POSTS.rempart.ban.includes(q.t) ? '' : ', le haut d’un mur'} ou devant la porte.`),
    q.max > 1 && el('div', { class: 'qui' }, ...[['−', q.n - 1, 'Un de moins'], null, ['+', q.n + 1, 'Un de plus'], ...[5, 10].filter(n => n < q.max).map(n => [n, n]), [`Tous (${q.max})`, q.max]].map(b => b ? el('button', { class: 'sm' + (b[1] === q.n ? ' on' : ''), ariaLabel: b[2] || null, disabled: b[1] < 1 || b[1] > q.max, onclick: () => { sfx.clic(); met(b[1]); } }, b[0]) : el('strong', {}, q.n))),
    el('small', {}, def ? def < q.n ? `${def} sur ${q.n} en défense, les autres sont libres.` : def > 1 ? 'En défense : ils ne partent pas à l’attaque.' : 'En défense : il ne part pas à l’attaque.' : q.n > 1 ? 'Libres. Une fois placés, ils défendent ton château.' : 'Libre. Une fois placé, il défend ton château.'),
    el('div', { class: 'row' }, def > 0 && el('button', { class: 'sm', onclick: () => { const p = stage.pris; if (p) bouge(deplace(me.defense, p.t, stage.lesPris().map(m => ({ post: m.post, pk: m.pk })), null), null, p.x, p.z); } }, q.n > 1 ? 'Rendre libres' : 'Rendre libre'), el('button', { class: 'sm', onclick: () => { sfx.clic(); lacher(); sheet.hidden = true; } }, 'Terminé')));
}
function defensePanel(seg) {
  const d = clone(me.defense); let q; const free = t => (me.army[t] || 0) - (me.away[t] || 0) - POST_KEYS.reduce((n, p) => n + (d[p][t] || 0), 0);
  const save = () => { clearTimeout(q); q = setTimeout(async () => { if (!await act('defense', { defense: d })) armyPanel(); }, 350); };
  const auto = () => { delete d.pos; for (const p of POST_KEYS) d[p] = {}; for (const t of TYPES) { const n = (me.army[t] || 0) - (me.away[t] || 0); if (!(n > 0) || UNITS[t].belier) continue; if (/mousquetaire|tireur|grenadier|canon/.test(t)) d.rempart[t] = n; else if (/tambour|mortier|dragon/.test(t)) d.donjon[t] = n; else { d.porte[t] = Math.ceil(n * .7); if (n - d.porte[t]) d.donjon[t] = n - d.porte[t]; } } draw(); save(); };
  const draw = () => { const have = TYPES.filter(t => me.army[t] && !POST_KEYS.every(p => POSTS[p].ban.includes(t))), res = have.filter(t => free(t) > 0);
    open(false, el('h2', {}, 'Ta défense'), seg, el('div', { class: 'box' }, el('b', {}, 'Libres pour attaquer'), el('small', {}, res.length ? [...res, ...(free('belier') > 0 ? ['belier'] : [])].map(t => low(t, free(t))).join(', ') : 'Personne. Retire des défenseurs pour pouvoir attaquer.'), count(me.away) > 0 && el('small', {}, `En route ou chez tes amis : ${TYPES.filter(t => me.away[t]).map(t => low(t, me.away[t])).join(', ')}.`)), el('div', { class: 'row' }, el('button', { class: 'sm', onclick: auto }, 'Tout le monde en défense'), el('button', { class: 'sm', onclick: () => { delete d.pos; for (const p of POST_KEYS) d[p] = {}; draw(); save(); } }, 'Tout libérer')),
      el('div', { class: 'box' }, el('b', {}, 'Choisir l’endroit exact'), el('small', {}, 'Touche un soldat dans ton château, choisis combien, puis touche un endroit : la cour, le haut d’un mur ou devant la porte.'), el('button', { class: 'main', onclick: invite }, 'Placer mes soldats')),
      ...POST_KEYS.map(p => el('div', { class: 'box' }, el('h3', {}, POSTS[p].name), el('small', {}, POSTS[p].desc), ...have.filter(t => !POSTS[p].ban.includes(t)).map(t => step(UNITS[t].plural, d[p][t] || 0, (d[p][t] || 0) + free(t), v => { d[p][t] = v; save(); }, draw))))); };
  draw();
}
/** Réglage d'un nombre : curseur à glisser, et − / + pour être précis. `set` change la valeur, `done` redessine le panneau. */
function step(name, v, max, set, done) {
  const b = el('b', {}, v), r = el('input', { type: 'range', min: 0, max, value: v, disabled: !max, ariaLabel: name, oninput: () => { b.textContent = r.value; }, onchange: () => { set(+r.value); done(); } }), go = d => () => { sfx.clic(); set(v + d); done(); };
  return el('div', { class: 'step' }, el('span', {}, name), b, el('div', {}, el('button', { ariaLabel: `Moins de ${name}`, disabled: v <= 0, onclick: go(-1) }, '−'), r, el('button', { ariaLabel: `Plus de ${name}`, disabled: v >= max, onclick: go(1) }, '+')));
}

function journal() {
  const rank = map.filter(p => !p.npc).sort((a, b) => b.glory - a.glory || b.total - a.total).slice(0, 30), ago = t => { const m = Math.round((now() - t) / 60e3); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
  open(false, el('h2', {}, 'Journal de guerre'), casTabs('journal'), el('div', { class: 'facts' }, fact(me.total, 'pompes en tout'), fact(me.best || 0, 'record d’une séance'), fact(me.glory, 'gloire')),
    ...(me.log.length ? me.log.map(e => e.k === 'cadeau' ? el('div', { class: 'log ok' }, el('b', {}, `${e.who} t’a protégé 20 minutes`), el('small', {}, ago(e.at))) :
      el('div', { class: 'log ' + (e.win ? 'ok' : 'ko') }, el('b', {}, e.k === 'renfort' ? (e.win ? `Tes renforts ont sauvé ${e.who}` : `${e.who} est tombé malgré tes renforts`) : e.k === 'attaque' ? (e.win ? (e.team ? `Ton clan a pris ${e.who}` : `Tu as pris ${e.who}`) : `${e.who} ${e.team ? 'a résisté au clan' : 't’a résisté'}`) : (e.win ?  `Tu as repoussé ${e.who}` : `${e.who} a pris ton château`)), el('small', {}, `${ago(e.at)}, ${e.dead} soldat${s(e.dead)} perdu${s(e.dead)}${e.loot ? `, ${e.loot} pompe${s(e.loot)} pillée${s(e.loot)}` : ''}`), e.b && el('button', { class: 'sm', onclick: async () => { const r = await act('revoir', { id: e.b }); if (r) battle(r.battle); } }, 'Revoir'))) : [el('p', { class: 'note' }, 'Aucune bataille pour le moment. Ouvre la carte et choisis un fort de brigands pour t’entraîner.')]),
    clans.length > 0 && el('h3', {}, 'Les clans'), el('div', {}, ...clans.slice(0, 15).map((c, i) => el('div', { class: 'rank' + (c.id === clan.view?.clan?.id ? ' me' : '') }, el('span', {}, i + 1), el('span', {}, flagCanvas(c.flag, 40, 30), c.name), el('span', {}, `${c.glory} gloire`), el('span', {}, `${c.n} membre${s(c.n)}`)))),
    el('h3', {}, 'Les joueurs'), el('div', {}, ...rank.map((p, i) => el('div', { class: 'rank' + (p.me ? ' me' : '') }, el('span', {}, i + 1), el('span', {}, flagCanvas(p.flag, 40, 30), p.name), el('span', {}, `${p.glory} gloire`), el('span', {}, p.rang ? 'ordinateur' : `${p.total} pompes`)))));
}

// ---------- Carte ----------
const infos = () => ({ menace: me?.menace, clans, rallies: clan.view?.clan?.rallies || [] });
async function refreshMap() { try { const r = await api.call('carte'); map = r.map; clans = r.clans; joueurs(); if (stage instanceof MapScene) stage.set(map, infos()); if (target) { const m = map.find(p => p.id === target.id); if (m && stage instanceof MapScene && !groups && !sheet.hidden) pick(m); } } catch (e) { if (e.status === 401) login(); else toast(e.message, 'bad'); } }
let groups = null;
// Chercher un joueur par son pseudo : la caméra vole jusqu'à son château.
const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function suggest() {
  const q = plain($('f-in').value), L = $('f-list'), all = map.filter(p => !p.me), hit = q ? all.filter(p => plain(p.name).includes(q)).sort((a, b) => plain(b.name).startsWith(q) - plain(a.name).startsWith(q) || a.npc - b.npc || b.friend - a.friend || b.glory - a.glory).slice(0, 7) : all.filter(p => p.friend).sort((a, b) => a.name.localeCompare(b.name));
  L.replaceChildren(...(!q ? [el('small', {}, hit.length ? 'Tes amis' : 'Tape le pseudo d’un ami. Tu pourras l’ajouter à ta liste depuis son château.')] : hit.length ? [] : [el('small', {}, `Personne ne s’appelle « ${$('f-in').value.trim()} » ici.`)]), ...hit.map(p => el('button', { type: 'button', onclick: () => fly(p) }, flagCanvas(p.flag, 44, 33), el('span', {}, el('b', {}, p.name), el('small', {}, p.fort ? 'Forteresse de clan' : p.npc ? 'Fort de brigands' : `${p.rang ? `${RANGS[p.rang].name}, ` : ''}${CASTLES[p.castle].name}, ${p.glory} de gloire`)), p.ally ? el('em', {}, 'Clan') : p.friend && el('em', {}, 'Ami')))); L.hidden = false; return hit;
}
const flyTo = id => { const m = map.find(p => p.id === id); if (m) fly(m); };
function fly(p) { $('f-in').blur(); $('f-in').value = ''; $('f-list').hidden = true; if (!(stage instanceof MapScene)) return; const m = stage.show(p.id); if (m) { sfx.vole(); pick(m, true); } }
$('f-in').oninput = $('f-in').onfocus = suggest; $('find').onsubmit = e => { e.preventDefault(); const h = suggest(); if (h.length && $('f-in').value.trim()) fly(h[0]); };
/** Les vrais joueurs, en ligne d'abord : on touche un nom, la caméra vole chez lui. */
function joueurs() {
  const L = map.filter(p => !p.npc && (DEMO ? p.me : !p.bot)).sort((a, b) => !!b.me - !!a.me || b.on - a.on || b.friend - a.friend || a.name.localeCompare(b.name)), B = $('joueurs'), max = innerWidth < 700 ? 4 : 8, k = JSON.stringify([max, L.map(p => [p.id, p.name, p.on, p.flag])]); B.hidden = false; if (B.k === k) return; B.k = k;
  B.replaceChildren(...L.slice(0, max).map(p => el('button', { type: 'button', class: (p.on ? 'on' : '') + (p.me ? ' moi' : ''), title: p.on ? 'En ligne' : 'Absent', onclick: () => flyTo(p.id) }, el('i', {}), el('span', {}, p.me ? `${p.name} (toi)` : p.name))), ...(L.length > max ? [el('small', {}, `et ${L.length - max} autre${s(L.length - max)}`)] : []));
}
addEventListener('pointerdown', e => { if (!$('find').contains(e.target)) { $('f-list').hidden = true; } });

function pick(m, flown) {
  groups = null; target = m; if (!m) { sheet.hidden = true; return; } if (m.me) { open(true, el('h2', {}, 'Ton château'), el('p', {}, 'Les châteaux sous un dôme doré sont protégés. Les autres peuvent être attaqués.'), el('button', { class: 'main', onclick: () => go('chateau') }, 'Rentrer au château')); return; }
  if (stage instanceof MapScene && !flown) stage.rig.go(m.x, m.z);
  const safe = m.shieldUntil > now(), mine = count(me.army) - count(defenders(me.defense)) - count(me.away), ratioP = m.power / Math.max(1, TYPES.reduce((n, t) => n + Math.max(0, (me.army[t] || 0)) * UNITS[t].cost, 0)), C = clan.view?.clan, own = m.clan && clans.find(c => c.id === m.clan), rally = C?.rallies.find(r => r.target === m.id), live = C?.lives.find(l => m.besieged && l.defName === m.name);
  const kind = m.rang ? `${RANGS[m.rang].desc} Joué par l’ordinateur, il attaque parfois. ${m.glory} de gloire.` : m.bot ? `Joué par l’ordinateur, pour la démo. ${own ? `Clan ${own.name}. ` : ''}${m.glory} de gloire.` : m.fort ? `La forteresse ${m.ally ? 'de ton clan' : 'du clan ' + own?.name}.` : m.npc ? (own ? `Un fort conquis par ${m.ally ? 'ton clan' : own.name}.` : `Un repaire de brigands. Bon butin, et personne ne se fâchera.${C ? ' Ton clan peut le conquérir.' : ''}`) : `${own ? `Clan ${own.name}. ` : ''}${m.total} pompe${s(m.total)} en tout, ${m.glory} de gloire.`;
  open(true, el('h2', { class: 'withflag' }, flagCanvas(m.flag, 72, 54), m.name), el('p', { class: 'note' }, kind), el('div', { class: 'facts' }, fact(m.fort ? m.castle - 5 : m.castle, CASTLES[m.castle].name), fact(m.garrison, 'défenseurs'), m.ally ? fact(m.besieged ? 'Siège' : safe ? 'Protégé' : 'Ouvert', 'en ce moment') : fact(ratioP < .5 ? 'Facile' : ratioP < .95 ? 'Serré' : ratioP < 1.7 ? 'Risqué' : 'Folie', 'pour toute ton armée')),
    safe && !m.ally && el('div', { class: 'box' }, el('b', {}, m.fort ? 'En paix' : m.npc ? 'En ruines' : 'Protégé'), el('small', {}, m.fort ? `Elle se relève encore ${clock(m.shieldUntil - now())}.` : m.npc ? `Les brigands reviennent dans ${clock(m.shieldUntil - now())}.` : `Son fort est protégé encore ${clock(m.shieldUntil - now())}.`)), m.besieged && el('div', { class: 'box hot' }, el('b', {}, 'Assiégé en ce moment'), live && el('button', { class: 'main', onclick: () => watch(live.id) }, live.mine ? 'Rejoindre la bataille' : 'Regarder en direct')),
    m.ally && (m.fort || !m.npc) && el('button', { class: 'main', disabled: m.besieged, onclick: () => { go('clan'); clan.aid(m.id); } }, 'Envoyer des renforts'),
    !m.ally && C && el('button', { class: 'main', disabled: safe || m.besieged, onclick: () => prepare(m, rally ? { id: rally.id, mine: rally.mine, by: rally.by } : 'appel') }, rally ? (rally.mine ? 'Changer mes troupes' : 'Rejoindre l’assaut du clan') : 'Appeler le clan à l’assaut'),
    !m.ally && el('button', { class: C ? 'sm' : 'main', disabled: safe || m.besieged, onclick: () => prepare(m) }, C ? 'Attaquer seul' : 'Préparer l’attaque'), !m.ally && !safe && mine <= 0 && el('p', { class: 'note' }, 'Tous tes soldats sont en défense : tu pourras en libérer à l’étape suivante.'),
    el('div', { class: 'row' }, C && C.rank > 0 && !m.npc && !m.rang && !m.clan && el('button', { class: 'sm hot', onclick: async () => { const r = await act('clan-inviter', { id: m.id }, `${m.name} est invité dans ton clan.`); if (r) clan.take(r); } }, 'Inviter dans mon clan'), C && el('button', { class: 'sm', onclick: () => act('clan-parler', { txt: '', lieu: m.id }, 'Ton clan voit ce château.') }, 'Montrer au clan'),
      !m.npc && !m.rang && el('button', { class: 'sm', onclick: async () => { if (await act('ami', { id: m.id, on: !m.friend }, m.friend ? `${m.name} n’est plus dans ta liste.` : `${m.name} est dans ta liste d’amis.`)) { m.friend = !m.friend; pick(m, true); refreshMap(); } } }, m.friend ? 'Retirer de mes amis' : 'Ajouter à mes amis'),
      !m.npc && !m.rang && !safe && !m.besieged && el('button', { class: 'sm', disabled: me.pts < PROTECT_REPS, onclick: async () => { await act('proteger', { id: m.id }, `Tu protèges ${m.name} pour 20 minutes. +2 gloire.`); refreshMap(); } }, `Protéger : ${PROTECT_REPS} pompes`)));
}
/** mode : rien = j'attaque seul ; 'appel' = je lance un assaut du clan ; { id, mine } = je rejoins (ou je change) un assaut. */
function prepare(m, mode) {
  const team = !!mode, join = mode?.id ? mode : null, maxG = team ? CLAN.groups : 6, pledge = {}, pris = { e: 0 }; if (join?.mine) { const p = clan.view?.clan?.rallies.find(r => r.id === join.id)?.parts.find(p => p.id === me.id); Object.assign(pledge, p?.n); pris.e = p?.e || 0; }
  const def = clone(me.defense), names = ['I', 'II', 'III', 'IV', 'V', 'VI']; groups = [];
  const home = t => POST_KEYS.reduce((n, p) => n + (def[p][t] || 0), 0), out = t => groups.reduce((n, g) => n + (g.n[t] || 0), 0), away = t => (me.away[t] || 0) - (pledge[t] || 0), free = t => (me.army[t] || 0) - home(t) - out(t) - away(t), have = TYPES.filter(t => me.army[t]);
  // Un bataillon par métier : infanterie, tireurs, artillerie, cavalerie
  // Où sont ses portes ? (sur un château dessiné, elles peuvent être n'importe où)
  const cotes = new Set((m.plan?.portes || [[0, 1]]).map(([i, j]) => Math.abs(i) > Math.abs(j + 2) ? (i > 0 ? 'est' : 'ouest') : j + 2 > 0 ? 'sud' : 'nord')), devant = cotes.has('sud') ? 'sud' : [...cotes][0], COTE = { sud: 'Côté sud', ouest: 'Côté ouest', est: 'Côté est', nord: 'Côté nord' }, nomme = k => COTE[k] + (cotes.has(k) ? ' (porte)' : '');
  // Échelles : on les prend toutes, sauf si le joueur en décide autrement
  let ech = null; const eMax = () => eDispo() + (join?.mine ? pris.e || 0 : 0), pieds = g => TYPES.reduce((n, t) => n + (aPied(t) ? g.n[t] || 0 : 0), 0), porteurs = () => groups.reduce((n, g) => n + pieds(g), 0), eN = () => Math.min(ech ?? eMax(), eMax(), porteurs());
  const donne = G => { let r = eN(); const L = G.map(({ side, n }) => ({ side, n })); for (const g of L.filter(pieds).sort((a, b) => (b.n.soldat || 0) + (b.n.garde || 0) - (a.n.soldat || 0) - (a.n.garde || 0))) { if (!r) break; g.e = Math.min(r, pieds(g)); r -= g.e; } return L; };
  let ferme = true; try { if (m.plan) ferme = !verifier(m.plan, m.castle).ouvert; } catch { /* plan inconnu : on le croit fermé */ }
  /** De quoi entrer : prévient avant de partir, et permet d'acheter tout de suite. */
  const entree = () => {
    const e = eN(), b = out('belier'), trou = have.some(t => out(t) && perceMur(statsOf(t, armOf(t, me.arms?.[t])))), manque = ferme && !e && !b, achat = (t, prix, f) => el('button', { class: 'sm', disabled: me.pts < prix, onclick: async x => { x.target.disabled = true; await f(); draw(); } }, `${t} : ${prix} pompes`);
    return el('div', { class: 'box' + (manque ? ' alerte' : '') }, el('b', {}, !ferme ? 'Il y a un trou dans ses murs : tu peux entrer !' : manque ? 'Tes soldats ne pourront pas entrer !' : 'Pour entrer dans le château'),
      el('small', {}, manque ? (trou ? 'Tu n’as ni échelle ni bélier. Tes canons peuvent trouer un mur, mais c’est long.' : 'La porte est fermée. Il te faut une échelle pour monter au mur, ou un bélier pour casser la porte.') : [b && `${b} bélier${s(b)} pour casser la porte`, e && `${e} échelle${s(e)} pour passer par-dessus le mur`].filter(Boolean).join(', ') || 'Pas besoin d’échelle ni de bélier.'),
      eMax() > 0 && step('Échelles', e, Math.min(eMax(), porteurs()), v => { ech = v; }, draw), ferme && el('div', { class: 'row' }, (me.echelles || 0) < ECHELLE.max && achat('Acheter une échelle', ECHELLE.cost, async () => { if (await achatEchelles(1)) ech = null; }), !me.army.belier && achat('Acheter un bélier', UNITS.belier.cost, async () => { if (await act('recruter', { type: 'belier', n: 1 }, 'Ton bélier est prêt !')) { sfx.piece(); have.push('belier'); if (groups.length < maxG) groups.push({ side: devant, n: { belier: 1 } }); else groups[0].n.belier = 1; } })));
  };
  const job = t => UNITS[t].belier ? 4 : UNITS[t].mount ? 3 : UNITS[t].big ? 2 : UNITS[t].ranged ? 1 : 0, sent = () => { const by = [{}, {}, {}, {}, {}]; for (const t of have) if (out(t) + free(t) > 0) by[job(t)][t] = out(t) + free(t); if (team) { Object.assign(by[0], by[3], by[4]); by[3] = {}; by[4] = {}; } groups = by.filter(n => count(n)).map(n => ({ side: devant, n })); if (!groups.length) groups = [{ side: devant, n: {} }]; }; sent();
  const draw = () => { const tot = have.reduce((n, t) => n + out(t), 0), stay = have.reduce((n, t) => n + home(t) + free(t), 0);
    open(false, el('h2', {}, team ? `À l’assaut : ${m.name}` : `Attaquer ${m.name}`), el('p', { class: 'note' }, team ? 'Choisis les soldats que tu amènes, en 3 bataillons au maximum. Pendant la bataille, chacun commande les siens en même temps.' : 'Répartis tes soldats en bataillons. Chacun recevra ses propres ordres pendant la bataille.'),
      el('div', { class: 'box' }, el('b', {}, `${tot} à l’attaque, ${stay} à la maison`), el('small', {}, stay ? 'Restent en défense : ' + have.filter(t => home(t) + free(t)).map(t => low(t, home(t) + free(t))).join(', ') + '.' : 'Attention : ton château sera vide, sans aucune défense !'),
        have.some(t => home(t)) && el('div', { class: 'row' }, el('button', { class: tot * 3 > stay ? 'sm' : 'main', onclick: () => { for (const p of POST_KEYS) def[p] = {}; sent(); draw(); } }, 'Emmener tout le monde'))), tot > 0 && entree(),
      ...groups.map((g, i) => el('div', { class: 'bat', style: '--g:' + GCOL[i] }, el('header', {}, el('h3', {}, `Bataillon ${names[i]}`), (() => { const q = el('select', { ariaLabel: 'Point de départ', onchange: e => { g.side = e.target.value; } }, ...Object.keys(SIDES).map(k => el('option', { value: k }, nomme(k)))); q.value = g.side; return q; })()),
        ...have.filter(t => g.all || g.n[t] || !count(g.n)).map(t => step(UNITS[t].plural, g.n[t] || 0, (g.n[t] || 0) + free(t) + home(t), v => { g.n[t] = v; for (const p of ['donjon', 'porte', 'rempart']) while (free(t) < 0 && def[p][t] > 0) def[p][t]--; }, draw)), !g.all && count(g.n) > 0 && have.some(t => !g.n[t]) && el('button', { class: 'sm', onclick: () => { g.all = 1; draw(); } }, 'Ajouter d’autres soldats'))),
      groups.length < maxG && el('button', { class: 'sm', onclick: () => { groups.push({ side: devant === 'ouest' ? 'sud' : 'ouest', n: {} }); draw(); body.scrollTop = 1e6; } }, 'Ajouter un bataillon'),
      el('button', { class: 'main', disabled: !tot, onclick: async e => { e.target.disabled = true; wake(); const G = donne(groups.filter(g => count(g.n))); if (JSON.stringify(def) !== JSON.stringify(me.defense)) { if (join?.mine && await act('assaut-quitter', { id: join.id }) == null) return draw(); if (join?.mine) join.mine = false; if (!await act('defense', { defense: def })) return draw(); }
        if (team) { const r = await act(join ? 'assaut-rejoindre' : 'assaut', { id: join ? join.id : m.id, groups: G }, join ? 'Tes troupes sont prêtes !' : 'Ton clan est appelé à l’assaut !'); if (r) { clan.take(r); sfx.tambour(); go('clan', 'assaut'); } else e.target.disabled = false; return; }
        const r = await act('attaquer', { id: m.id, groups: G }); if (r) { groups = null; if (r.battle.live) { sfx.tambour(); together(r.battle); toast(`${m.name} est là : ce château est défendu en direct !`); } else battle(r.battle); } else { groups = null; refreshMap(); } } }, !tot ? 'Choisis d’abord des soldats' : team ? (join ? 'Rejoindre l’assaut' : 'Appeler le clan') : 'Marcher sur le château')); };
  draw();
}

// ---------- Bataille ----------
/** Assaut commun : rejoindre ou regarder en direct. */
async function watch(id) {
  if (stage instanceof BattleScene) { if (stage.co && stage.b.id === id) return; if (!stage.co) return toast('Finis d’abord ta bataille.', 'bad'); } if (!$('work').hidden) return toast('Termine tes pompes pour rejoindre la bataille.');
  if (watch.busy) return; watch.busy = true; const r = await act('direct', { id }); watch.busy = false; if (r) r.battle.res ? battle(r.battle) : together(r.battle);
}
function together(b) {
  $('toasts').replaceChildren(); tickMenace(); sheet.hidden = true; target = null; $('hud').hidden = $('nav').hidden = $('find').hidden = true; const from = view === 'journal' ? 'chateau' : view, id = b.id; let over = false; const shift = b.live.now - Date.now();
  const leave = sub => { over = true; $('battle').hidden = true; $('hud').hidden = $('nav').hidden = false; stage.free(); stage = null; go(from, sub); };
  const resync = async () => { try { const r = await api.call('direct', { id }); if (over) return; if (r.battle.res) finish(); else st.onState(r.battle); } catch (e) { if (e.net && !over) setTimeout(resync, 1500); } };
  let ending = false; const finish = async () => { if (ending || over) return; ending = true; for (let i = 0; i < 40 && !over; i++) { try { const r = await api.call('revoir', { id }); if (r.battle.res) { await new Promise(q => setTimeout(q, 1200)); if (over) return; api.call('moi').then(r => setMe(r.me)).catch(() => {}); if (b.camp === 'D') return bilan(b, r.battle.res, () => leave()); if (b.mine) return result(b, r.battle.res, () => leave()); toast(r.battle.res.win ? `${b.defName} est tombé.` : `${b.defName} a tenu bon !`, 'good'); return leave(); } } catch {} await new Promise(q => setTimeout(q, 500)); } if (!over) leave(); };
  const st = new BattleScene(R, b, $('battle'), { portrait, now: () => Date.now() + shift, send: async list => { for (let i = 0; i < 3; i++) try { return await api.call('direct-ordres', { id, list }); } catch (e) { if (!e.net) return toast(e.message, 'bad'); await new Promise(q => setTimeout(q, 400)); } }, signal: (k, x, z) => api.call('direct-signal', { id, k, x, z }).catch(() => {}), resync, end: finish, quit: () => { if (ending) return; api.call('direct-quitter', { id }).catch(() => {}); leave(); } });
  st.finish = finish; setStage(st); window.__battle = st;
}
function battle(b) {
  sheet.hidden = true; target = null; $('hud').hidden = $('nav').hidden = $('find').hidden = true; const from = view === 'journal' ? 'chateau' : view, back = view === 'journal' ? 'journal' : null; let chain = Promise.resolve(); const pending = [];
  // Les ordres partent au serveur dans l'ordre ; en cas de coupure on réessaie.
  const send = (list, done) => chain = chain.then(async () => { pending.push(...list); for (let i = 0; ; i++) { try { const l = pending.slice(); const r = await api.call('ordres', { id: b.id, list: l, done }); pending.splice(0, l.length); return r; } catch (e) { if (!e.net || (!done && i > 1) || i > 20) { if (done) throw e; return; } await new Promise(r => setTimeout(r, 1200)); } } });
  const leave = () => { $('battle').hidden = true; $('hud').hidden = $('nav').hidden = false; stage.free(); stage = null; go(from, back); };
  setStage(new BattleScene(R, b, $('battle'), { portrait, flush: l => send(l, false), end: async (over, rest) => {
    if (!b.mine || b.res) return leave(); let r; try { r = await send(rest || [], true); } catch (e) { toast(e.message, 'bad'); return leave(); } if (r.me) setMe(r.me); result(b, r.res, leave); } })); window.__battle = stage;
}
/** Le héros de la bataille, avec son portrait. */
function heros() { const h = stage?.heros?.(); return h && el('div', { class: 'box heros' }, portrait(h.type), el('div', {}, el('small', {}, 'Le héros du jour'), el('b', {}, h.nom), el('small', {}, `${UNITS[h.type].name}, ${h.n} ennemis à terre${h.vivant ? '' : '. Il est tombé avec honneur.'}`))); }
/** Fin d'un siège que j'ai défendu moi-même. */
function bilan(b, r, leave) {
  const ok = !r.win, dit = o => { const t = TYPES.filter(t => o?.[t]); return t.length ? t.map(t => low(t, o[t])).join(', ') : 'aucun'; }; ok ? sfx.victoire() : sfx.defaite();
  const o = el('div', { id: 'over' }, el('div', {}, el('h2', {}, ok ? 'Château sauvé !' : 'Château pris'), el('p', {}, ok ? { repli: `${b.attName} a pris la fuite devant ta garnison.`, temps: `${b.attName} n’a pas réussi à entrer avant la nuit.` }[r.why] || `Tu as repoussé ${b.attName} jusqu’au dernier homme.` : `${b.attName} a pillé ton trésor. Tes murs seront réparés, et ton château est protégé un moment.`),
    el('div', { class: 'facts' }, fact(ok ? 'Intact' : `−${r.loot}`, ok ? 'trésor' : 'pompes pillées'), fact((r.gD > 0 ? '+' : '') + r.gD, 'gloire'), fact(count(r.A.dead) + count(r.A.hurt), 'ennemis à terre')), heros(), el('div', { class: 'box' }, el('small', {}, `Soldats perdus : ${dit(r.D.dead)}.`), el('small', {}, `Blessés qui reviennent : ${dit(r.D.hurt)}.`)), el('button', { class: 'main', onclick: () => { o.remove(); leave(); } }, 'Continuer'))); document.body.append(o); o.querySelector('.main').focus();
}
function result(b, r, leave) {
  const my = r.parts?.find(p => p.id === me.id); if (my) r = { ...r, loot: my.loot, gA: my.gA, A: my.A, join: my.join, team: r.parts, all: r.loot };
  r.win ? sfx.victoire() : sfx.defaite(); const line = (o, one, many) => { const t = TYPES.filter(t => o[t]); return t.length ? t.map(t => `${o[t]} ${o[t] > 1 ? UNITS[t].plural.toLowerCase() : UNITS[t].name.toLowerCase()}`).join(', ') : 'aucun'; };
  const o = el('div', { id: 'over' }, el('div', {}, el('h2', {}, r.win ? 'Victoire !' : 'Défaite'), el('p', {}, r.win ? `${/^Fort/.test(b.defName) ? b.defName : "Le château de " + b.defName} est tombé.` : { repli: 'Tu as sauvé les survivants. Reviens plus fort.', temps: 'La nuit est tombée avant la prise du château.' }[r.why] || `La garnison de ${b.defName} a tenu bon.`),
    el('div', { class: 'facts' }, fact('+' + r.loot, 'pompes pillées'), fact((r.gA > 0 ? '+' : '') + r.gA, 'gloire'), fact(count(r.D.dead) + count(r.D.hurt), 'ennemis à terre')), heros(), el('div', { class: 'box' }, el('small', {}, `Soldats perdus : ${line(r.A.dead)}.`), el('small', {}, `Blessés qui reviennent : ${line(r.A.hurt)}.`), r.join > 0 && el('small', { class: 'ok' }, `${r.join} soldat${s(r.join)} libéré${s(r.join)} rejoi${r.join > 1 ? 'gnent' : 'nt'} ton armée !`), r.held && el('small', { class: 'ok' }, 'Le drapeau de ton clan flotte sur ce fort pour 24 heures !'), r.stars > 0 && el('small', { class: 'ok' }, `${r.win ? '+' : 'L’ennemi gagne '}${r.stars} point${s(r.stars)} dans la guerre des clans.`)), r.team?.length > 1 && el('div', { class: 'box' }, el('b', {}, 'Vos exploits'), ...r.team.map(p => el('small', {}, `${p.name} : ${p.loot} pompe${s(p.loot)}, ${p.gA > 0 ? '+' : ''}${p.gA} gloire, ${count(p.A.dead)} soldat${s(count(p.A.dead))} perdu${s(count(p.A.dead))}`))), el('button', { class: 'main', onclick: () => { o.remove(); leave(); } }, 'Continuer'))); document.body.append(o); o.querySelector('.main').focus();
}

// ---------- Séance de pompes ----------
let work = null; const ui = { video: $('w-video'), canvas: $('w-canvas'), hint: $('w-hint'), count: $('w-count'), gauge: $('w-gauge') };
const shieldTxt = () => { const on = me.shieldUntil - now(); const n = me.block.until > now() ? me.block.n : 0; $('w-shield').textContent = on > 0 && !n ? `Fort protégé ${clock(on)}` : `Encore ${PROTECT_REPS - n} pour ${on > 0 ? 'prolonger la protection' : 'protéger ton fort'}`; };
$('b-push').onclick = () => { wake(); document.body.classList.add('sport'); $('work').hidden = false; $('w-prep').hidden = false; $('w-err').textContent = ''; $('w-start').disabled = false; $('w-touch').hidden = !DEMO; $('w-end').textContent = 'Retour'; $('w-count').textContent = '0'; ui.hint.textContent = ''; $('w-shield').textContent = ''; };
$('h-shield').onclick = () => $('b-push').onclick();
async function begin(touch) {
  wake(); $('w-start').disabled = true; $('w-err').textContent = ''; const w = work = new Workout(ui, async reps => { let r; try { r = await api.call('pompes', { reps }); } catch (e) { if (!/séance/.test(e.message)) throw e; await api.call('seance'); throw Object.assign(e, { net: true }); } setMe(r.me); shieldTxt(); if (r.shielded) toast('Ton fort est protégé pendant 20 minutes.', 'good'); });
  try { await api.call('seance'); $('w-prep').hidden = true; $('w-end').textContent = 'Terminer'; shieldTxt(); if (touch) w.startTouch(document.querySelector('.stage')); else await w.start(); }
  catch (e) { await w.stop(); if (work === w) work = null; $('w-prep').hidden = false; $('w-start').disabled = false; $('w-end').textContent = 'Retour'; $('w-err').textContent = e.message; if (e.status === 401) { $('work').hidden = true; login(); } }
}
$('w-start').onclick = () => begin(false); $('w-touch').onclick = () => begin(true);
$('w-end').onclick = async () => { const w = work; work = null; $('work').hidden = true; document.body.classList.remove('sport'); if (w) { await w.stop(); if (w.n) toast(`Bravo ! ${w.n} pompe${s(w.n)} gagnée${s(w.n)}.`, 'good'); } if (view === 'armee') armyPanel(); if (view === 'chateau' && !sheet.hidden) page.ouvert() ? page.encore() : castlePanel(); if (view === 'journal') journal(); if (view === 'clan' && !sheet.hidden) clan.show(); };

// ---------- Clan ----------
const clan = clanPage({ el, act, open, segs, step, fact, clock, now, toast, flagEdit, prepare: (id, r) => { const m = map.find(p => p.id === id), f = m ? Promise.resolve() : refreshMap(); f.then(() => { const q = map.find(p => p.id === id); if (q) prepare(q, { id: r.id, mine: r.mine, by: r.by }); }); }, watch: id => watch(id), low: (t, n) => low(t, n), me: () => me, body, call: (n, b) => api.call(n, b), isOpen: () => view === 'clan' && !sheet.hidden && !groups,
  nav: (v, sub) => go(v, sub), stage: v => { if (view === v && !(stage instanceof BattleScene)) homeStage(v); }, fly: id => { go('carte', id); }, changed: v => { if (view === 'clan' && !(stage instanceof BattleScene)) homeStage('clan'); if (stage instanceof MapScene) stage.set(map, infos()); } });

// ---------- Entrée ----------
let fresh = true;
const SHOW = { name: '', color: '#1f479b', flag: { p: 'semis', a: 'azur', b: 'or', c: 'rien', t: 'or' }, arms: {}, castle: 3, plan: (() => { const P = MODELES.octogone.f(TAILLE[3] / PAS, 'p'); P.fosse = 3; return garnir(P, 3, ['boulangerie', 'moulin', 'chapelle', 'maison', 'maison', 'forge', 'mare', 'fontaine', 'poulailler', 'pommier', 'nichoir', 'potager', 'niche', 'nichoir', 'charrette', 'feu', 'rosier'], 4); })(), army: { soldat: 34, mousquetaire: 34, garde: 6, cavalier: 7, dragon: 4, canon: 2, tambour: 2 }, train: {}, defense: { rempart: { mousquetaire: 16 }, porte: { soldat: 8, garde: 2 }, donjon: { tambour: 1 } } };
function login() {
  chantier?.stop(); page.fin(); me = null; page.guide(); $('menace').hidden = $('hud').hidden = $('nav').hidden = sheet.hidden = $('find').hidden = true; $('auth').hidden = false; if (!(stage instanceof HomeScene) || stage.me !== SHOW) setStage(new HomeScene(R, SHOW, { show: true })); form();
}
function form() {
  $('a-ok').textContent = fresh ? 'Créer mon compte' : 'Me connecter'; $('a-swap').textContent = fresh ? 'J’ai déjà un compte' : 'Je suis nouveau'; $('a-pass').autocomplete = fresh ? 'new-password' : 'current-password'; $('a-pass').minLength = fresh ? PASSE_MIN : 0;
  $('a-sub').textContent = !fresh ? 'Content de te revoir ! Ton château t’attend.' : DEMO ? 'Version solo : crée ton compte sur cet appareil et joue contre l’ordinateur.' : 'Crée ton compte et retrouve tes amis sur la carte.';
  $('a-note').textContent = fresh ? `${PASSE_MIN} caractères au minimum. Retiens-le bien : il te redonne ton château${DEMO ? '' : ' sur tous tes appareils'}.` : DEMO ? '' : 'Oublié ? Sur un appareil où tu es encore connecté, va dans Château, puis « Mon compte ».'; $('a-note').hidden = !$('a-note').textContent; verifie();
}
// Pendant qu'on écrit, on dit tout de suite si le pseudo est libre, et on en propose d'autres s'il est pris.
let verif = 0, attente;
function verifie() {
  const n = $('a-name').value.trim(), z = $('a-libre'), moi = ++verif; clearTimeout(attente); z.replaceChildren(); z.className = ''; z.hidden = !fresh; if (!fresh || n.length < 2) return;
  attente = setTimeout(async () => {
    let r; try { r = await api.call('libre', { name: n }); } catch (e) { r = e.net ? null : { mot: e.message }; } if (moi !== verif || !r) return; z.className = r.libre ? 'ok' : 'ko';
    z.replaceChildren(el('span', {}, r.libre ? 'Ce pseudo est libre.' : r.mot || 'Ce pseudo est déjà pris.'), ...(r.idees || []).map(q => el('button', { type: 'button', class: 'sm', onclick: () => { $('a-name').value = q; $('a-name').oninput(); $('a-pass').focus(); } }, q))); framing();
  }, 300);
}
$('a-name').oninput = () => { $('a-err').textContent = ''; verifie(); }; voirPasse($('a-pass'), $('a-voir'));
$('a-swap').onclick = () => { fresh = !fresh; $('a-err').textContent = ''; form(); };
$('a-form').onsubmit = async e => {
  e.preventDefault(); wake(); $('a-ok').disabled = true; $('a-err').textContent = ''; const neuf = fresh;
  try {
    const r = await api.call(neuf ? 'inscription' : 'connexion', { name: $('a-name').value, pass: $('a-pass').value }); $('a-pass').value = ''; if ($('a-pass').type === 'text') $('a-voir').click(); compte = r.compte; enter(r.me); if (!neuf) return;
    await film(); toast('Bienvenue ! Ton château est en rouge. Il est protégé 20 minutes.', 'good'); if (r.note) toast('Le lien du jeu change à chaque lancement : ton pseudo et ton mot de passe te redonnent ton château.');
  } catch (x) { $('a-err').textContent = x.message; if (/déjà pris/.test(x.message)) { verifie(); $('a-name').select(); } } finally { $('a-ok').disabled = false; }
};
function enter(m) {
  $('auth').hidden = true; $('hud').hidden = $('nav').hidden = false; chantier?.stop(); stage?.free(); stage = null; setMe(m); clan.reset(); go('carte'); clan.load(); let q;
  api.listen(e => {
    const co = stage instanceof BattleScene && stage.co && stage.b.id === e.b ? stage : null, inFight = stage instanceof BattleScene;
    if (e.t === 'ordre') co?.onOrder(e.i, e.o); if (e.t === 'la') co?.onParts(e.parts); if (e.t === 'signal') co?.onSignal(e); if (e.t === 'fin') setTimeout(() => co?.finish(), 600);
    if (e.t === 'ouvert') api.call('moi').then(r => { if (!me) return; setMe(r.me); if (r.me.live && !(stage instanceof BattleScene)) watch(r.me.attacking); }).catch(() => {});
    if (e.t === 'clan') clan.refresh(); if (e.t === 'mot') clan.word(e.m);
    if (e.t === 'assaut') { sfx.tambour(); if (e.parts.includes(me?.id) && !inFight && $('work').hidden && $('over') == null) watch(e.b); else if (!inFight) toast(e.msg, 'good', $('work').hidden && [e.parts.includes(me?.id) ? 'Rejoindre' : 'Regarder', () => watch(e.b)]); }
    if (e.t === 'alerte') { if (!(co?.camp === 'D' || inFight && stage.camp === 'D' && !e.bat)) toast(e.msg, e.good ? 'good' : 'bad', !inFight && $('work').hidden && (e.def ? ['Défendre', () => { wake(); watch(e.bat); }] : e.bat ? ['Regarder', () => watch(e.bat)] : e.clan && view !== 'clan' ? ['Voir', () => go('clan')] : null)); if (!e.good) sfx.tambour(); if (e.clan) clan.refresh(); api.call('moi').then(r => me && setMe(r.me)).catch(() => {}); }
    if (e.t === 'carte') { if (e.qui && e.qui.id !== me?.id && !DEMO && !inFight && $('work').hidden) { sfx.arrivee(); toast(`${e.qui.name} arrive sur la carte !`, 'good', ['Voir', () => go('carte', e.qui.id)]); } if ((view === 'carte' || view === 'journal') && !inFight) { clearTimeout(q); q = setTimeout(refreshMap, 400); } if (stage instanceof BattleScene && stage.co && e.again) stage.hooks.resync(); }
  });
  // Page fermée en pleine bataille : on la termine avec les ordres déjà donnés.
  if (m.attacking && m.live) watch(m.attacking); else if (m.attacking) api.call('ordres', { id: m.attacking, list: [], done: true }).then(r => { setMe(r.me); const e = r.me.log[0]; toast(`Ta bataille s’est finie sans toi : ${r.res.win ? 'victoire' : 'défaite'} contre ${e.who}. Tu peux la revoir dans le journal.`, r.res.win ? 'good' : 'bad'); }).catch(() => {});
  if (!compte.mdp) toast('Choisis un mot de passe pour ne jamais perdre ton château.', '', ['Choisir', comptePanel]);
}
const part = [0, 0], bar = i => v => { part[i] = v; $('b-bar').style.transform = `scaleX(${part[0] * .6 + part[1] * .4})`; };
try { await Promise.all([loadDecor(bar(0)), loadTroops(bar(1))]); } catch { $('b-txt').textContent = 'Le jeu n’a pas pu se charger. Vérifie ta connexion et recharge la page.'; throw new Error('chargement impossible'); }
$('b-txt').textContent = 'La garnison prend position…'; await new Promise(r => setTimeout(r, 30)); requestAnimationFrame(frame);
try { const r = await api.call('moi'); compte = r.compte; enter(r.me); } catch (e) { login(); if (e.net) $('a-err').textContent = e.message; }
$('boot').style.opacity = 0; setTimeout(() => $('boot').remove(), 500); window.__ready = true; window.__stage = () => stage;
