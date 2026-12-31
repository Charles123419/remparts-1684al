// L'écran « Construire » : on attrape les murs et on les pousse, on accroche des morceaux dehors, on dessine au doigt.
// Tout reste calé sur des piquets espacés de 3 mètres.
import { THREE } from './gfx.js';
import { PAS, LAND, TAILLE, DIRS, MURS, PORTES, TOURS, FOSSES, DECOS, DEHORS, MODELES, AJOUTS, MAX_PORTES, KEEP, edges, runs, prix, metres, segd, murOk, porteOk, tourOk, decoOk, verifier, garnir, batiments, Terrain, cote, dehorsDe, pousser, elargir, ajouter, facades, enceinte, etendue, range } from '../shared/plan.js';
import { sfx } from './audio.js';

const DIR8 = [...DIRS.map(([x, z], d) => [x, z, d, 0]), ...DIRS.map(([x, z], d) => [-x, -z, d, 1])], s = n => n > 1 ? 's' : '', clone = o => JSON.parse(JSON.stringify(o));
const nb = v => String(Math.round(v * 10) / 10).replace('.', ',');
const OUTILS = [
  ['main', 'Modifier', 'pousser et déplacer'], ['plus', 'Agrandir', 'dedans et dehors'], ['mur', 'Mur', 'à dessiner'], ['tour', 'Tours', 'et tourelles'], ['porte', 'Portes', 'petites et grandes'],
  ['fosse', 'Fossé', 'à creuser'], ['deco', 'Décors', 'maisons, champs…'], ['gomme', 'Gomme', 'rend les matériaux'], ['modeles', 'Modèles', 'châteaux tout prêts']];
const BASE = ['main', 'plus', 'tour', 'deco']; let tous = false;
const AIDE = {
  main: 'Touche un mur, une tour ou une maison. Glisse à côté pour bouger la vue.', plus: 'Choisis comment ton château grandit.', mur: 'Pose ton doigt sur un piquet et glisse : tu choisis la longueur.', tour: 'Touche un piquet pour poser une tour. Elle tire sur les ennemis.',
  porte: 'Touche le milieu d’un mur pour y mettre une porte.', fosse: 'Le fossé fait tout le tour de tes murs et ralentit les attaquants.', deco: 'Choisis un décor, puis touche le sol, dans la cour ou dehors. Glisse un décor pour le déplacer.', gomme: 'Touche ou glisse sur ce que tu veux enlever. Tu récupères les matériaux.', modeles: 'Un modèle remplace tes murs. Tes décors restent.'
};
const COUR = Object.keys(DECOS).filter(k => !DECOS[k].un && !DEHORS.includes(k));
const FLECHE = '<svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="M20 3 31 15H24V25H31L20 37 9 25H16V15H9Z" fill="currentColor"/></svg>';

/** opts = { el, me, stage, toast, valider(plan) → vrai si c'est payé, fini() } */
export function construire({ el, me, stage, toast, valider, fini }) {
  const castle = me.castle, n = LAND[castle] / PAS, root = el('div', { id: 'build' }), pile = [], old = prix(me.plan), base0 = JSON.stringify(me.plan);
  let P = clone(me.plan), outil = 'main', decor = 'ble', coin = 'dehors', choisi = -1, sel = null, ajout = null, tout = true, haut = false, pend = null, trait = null, sur = false, mat = 'p', matP = 'p', avis = '', ferme = true, T = null, tm;
  const rig = stage.rig, avant = { orbit: rig.orbit, lim: rig.lim, spin: rig.spin, y: rig.y, pmax: rig.pmax, max: rig.max, floor: rig.floor, tap: rig.tap, ...rig.g };
  // ---------- Le sol quadrillé ----------
  const L = (n * PAS + 13) * 2, cv = document.createElement('canvas'), Q = cv.width = cv.height = Math.min(innerWidth, innerHeight) < 600 ? 1280 : 2048, g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(L, L).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); sol.material.userData.own = true; sol.position.y = .14; sol.renderOrder = 2;
  const ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthTest: false, depthWrite: false, toneMapped: false })); ghost.material.userData.own = true; ghost.visible = false; ghost.renderOrder = 5;
  const lueur = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: .34, depthWrite: false, toneMapped: false })); lueur.material.userData.own = true; lueur.visible = false; lueur.renderOrder = 4; stage.scene.add(sol, ghost, lueur);
  const X = x => (x / L + .5) * Q, U = v => v / L * Q;
  const T0 = new Terrain(batiments(P, castle), P), peins = () => {
    g.clearRect(0, 0, Q, Q); T = new Terrain(batiments(P, castle), P); ferme = T.ferme; const e = Q / 1024;
    { const w = U(1.5) + .6; g.fillStyle = 'rgba(128,102,70,.62)'; for (let x = -n * PAS; x < n * PAS; x += 1.5) for (let z = -n * PAS; z < n * PAS; z += 1.5) if (T.inside(x + .75, z + .75) && !T0.inside(x + .75, z + .75)) g.fillRect(X(x), X(z), w, w); }   // la terre battue des nouvelles cours
    if (P.fosse) { const c = .75, w = U(c) + .6; g.fillStyle = P.fosse === 3 ? 'rgba(52,122,158,.85)' : `rgba(74,52,32,${.5 + P.fosse * .14})`; for (let x = -L / 2; x < L / 2; x += c) for (let z = -L / 2; z < L / 2; z += c) { const d = T.bord(x + c / 2, z + c / 2); if (d > 4.6 && d < 9.8 && !T.pont(x + c / 2, z + c / 2, 2.4)) g.fillRect(X(x), X(z), w, w); } }
    // le bord du domaine : une corde tendue entre des piquets, et le dehors un peu plus sombre
    const b0 = X(-n * PAS - .6), b1 = X(n * PAS + .6); g.fillStyle = 'rgba(24,14,8,.34)'; g.fillRect(0, 0, Q, b0); g.fillRect(0, b1, Q, Q - b1); g.fillRect(0, b0, b0, b1 - b0); g.fillRect(b1, b0, Q - b1, b1 - b0); g.strokeStyle = 'rgba(255,236,190,.95)'; g.lineWidth = 3 * e; g.strokeRect(b0, b0, b1 - b0, b1 - b0); g.fillStyle = '#ffe9b8'; for (let i = -n; i <= n; i += 2) for (const [a, b] of [[i * PAS, -n * PAS - .6], [i * PAS, n * PAS + .6], [-n * PAS - .6, i * PAS], [n * PAS + .6, i * PAS]]) { g.beginPath(); g.arc(X(a), X(b), 5 * e, 0, 7); g.fill(); }
    if (/mur|tour/.test(outil)) for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { if (Math.hypot(i * PAS - KEEP.x, j * PAS - KEEP.z) < 7.9 || Math.hypot(i * PAS, j * PAS - 1) < 3.9) continue; g.fillStyle = 'rgba(255,250,225,.95)'; g.beginPath(); g.arc(X(i * PAS), X(j * PAS), 4.6 * e, 0, 7); g.fill(); g.lineWidth = 1.6 * e; g.strokeStyle = 'rgba(40,20,10,.7)'; g.stroke(); }
    P.deco.forEach((o, q) => { const bad = conflit(q), r = DECOS[o[0]].r; if (!bad && q !== choisi && outil !== 'deco') return; g.beginPath(); g.arc(X(o[1] * 1.5), X(o[2] * 1.5), U(r), 0, 7); g.fillStyle = bad ? 'rgba(226,40,50,.5)' : q === choisi ? 'rgba(255,226,130,.55)' : 'rgba(255,255,255,.14)'; g.fill(); g.lineWidth = 3 * e; g.strokeStyle = bad ? '#ff5560' : q === choisi ? '#ffe28a' : 'rgba(255,255,255,.4)'; g.stroke(); });
    if (pend) { g.beginPath(); g.arc(X(pend[0] * PAS), X(pend[1] * PAS), 13 * e, 0, 7); g.lineWidth = 5 * e; g.strokeStyle = '#ffe28a'; g.stroke(); } tex.needsUpdate = true;
  };
  const conflit = q => { const o = P.deco[q]; return decoOk(P, o[0], o[1], o[2], castle, q, undefined, P.fosse ? T : null); };

  // ---------- Écran ----------
  const reperes = el('div', { class: 'reperes' }), vues = el('div', { class: 'c-vues' }, el('button', { class: 'sm', ariaLabel: 'Tourner à gauche', onclick: () => { rig.g.yaw += .7; } }, '↺'), el('button', { class: 'sm', ariaLabel: 'Tourner à droite', onclick: () => { rig.g.yaw -= .7; } }, '↻'), el('button', { class: 'sm', onclick: e => { haut = !haut; e.target.textContent = haut ? 'Vue 3D' : 'Vue d’en haut'; rig.g.pitch = haut ? 1.45 : .72; } }, 'Vue d’en haut')), cout = el('b', {}), note = el('small', {}), etiq = el('div', { class: 'metre', hidden: true }), aide = el('p', { class: 'aide' }), choix = el('div', { class: 'choix' }), barre = el('div', { class: 'outils' }), ok = el('button', { class: 'main', onclick: () => finir() }, 'Construire'), retour = el('button', { class: 'sm', onclick: () => annule() }, 'Défaire'), quitte = el('button', { class: 'sm', onclick: () => { if (!sur && change()) { sur = true; quitte.textContent = 'Tout abandonner ?'; setTimeout(() => { sur = false; quitte.textContent = 'Sortir'; }, 3500); return; } stop(); } }, 'Sortir');
  let lu = false; try { lu = !!localStorage.getItem('remparts-chantier'); localStorage.setItem('remparts-chantier', '1'); } catch {} if (!lu) { const b = el('div', { class: 'c-debut' }, el('h2', {}, 'Ton chantier'), el('ol', {}, el('li', {}, 'Touche un mur, puis tire la flèche jaune : le château s’agrandit.'), el('li', {}, 'Ou choisis un outil en bas : agrandir, tours, décors.'), el('li', {}, 'Le prix s’affiche en haut. Rien n’est payé tant que tu n’appuies pas sur « Construire ».')), el('button', { class: 'main', onclick: () => b.remove() }, 'Compris')); root.append(b); }
  root.append(el('div', { class: 'c-top' }, el('div', { class: 'c-prix' }, cout, note), retour, quitte, ok), vues, reperes, etiq, el('div', { class: 'c-bas' }, aide, choix, barre)); document.body.append(root);
  const change = () => JSON.stringify(P) !== base0, reste = () => prix(P) - old - (me.stock || 0);
  const ecrit = () => {
    const d = reste(), rien = !change(); cout.textContent = rien ? 'Ton château, comme tu veux' : d > 0 ? `${d} pompe${s(d)} à payer` : 'Rien à payer'; root.classList.toggle('cher', d > me.pts && !rien);
    note.textContent = d > me.pts && !rien ? `Tu as ${me.pts} pompe${s(me.pts)} : il en manque ${d - me.pts}.` : !ferme ? 'Il y a un trou dans tes murs !' : rien ? `Tu as ${me.pts} pompe${s(me.pts)}${me.stock ? ` et ${me.stock} de matériaux` : ''}.` : d < 0 ? `Il te restera ${-d} de matériaux.` : `${metres(P)} mètres de murs, ${P.tours.length} tour${s(P.tours.length)}, ${P.deco.length} décor${s(P.deco.length)}.`;
    ok.disabled = rien || d > me.pts; retour.disabled = !pile.length; aide.textContent = avis || (sel?.t === 'mur' ? 'Attrape la flèche et tire : le château s’agrandit !' : sel ? 'Glisse pour déplacer, ou choisis une action.' : outil === 'plus' && ajout ? 'Touche un « + » : c’est là que ça se construit.' : AIDE[outil]); aide.classList.toggle('non', !!avis);
  };
  const dis = (m, bien) => { avis = m; root.classList.toggle('bien', !!bien); clearTimeout(tm); tm = setTimeout(() => { avis = ''; ecrit(); }, 3800); ecrit(); };
  const chip = (on, a, b, f, off) => el('button', { class: on ? 'on' : '', ariaPressed: !!on, disabled: !!off, onclick: f }, el('b', {}, a), b && el('small', {}, b));
  const diff = p => { const d = prix(p) - prix(P); return d > 0 ? `${d} pompe${s(d)}` : d < 0 ? `rend ${-d}` : 'gratuit'; };
  const bm = (v, f) => [chip(v === 'b', 'En bois', 'pas cher', () => { f('b'); dessine(); poseReperes(); }), chip(v === 'p', 'En pierre', 'solide', () => { f('p'); dessine(); poseReperes(); })];
  /** Les actions possibles sur ce qu'on a touché. */
  const actions = () => {
    const fin = chip(false, 'Terminé', '', () => lache());
    if (sel.t === 'mur') { const E = edges(P), L = bouts(sel.c), m = E.get(L[0]), autre = L.every(e => E.get(e) === m) && m === 'p' ? 'b' : 'p', q = clone(P); for (const e of L) E.set(e, autre); q.murs = runs(E);
      return [chip(false, autre === 'p' ? 'Refaire en pierre' : 'Refaire en bois', diff(q), () => { fait(p => { p.murs = q.murs; }, 1); sfx.mur(); }), chip(false, 'Porte ici', `${PORTES[m === 'p' ? 'p' : 'b'].prix} pompes`, () => poserPorte(sel.p, m === 'p' ? 'p' : 'b')), chip(false, 'Tour ici', `${TOURS[m === 'p' ? 'p' : 'b'].prix} pompes`, () => poserTour(sel.p, m === 'p' ? 'p' : 'b')), chip(false, tout ? 'Juste ce morceau' : 'Tout le côté', '', () => { tout = !tout; choisirMur(sel.e, sel.p); }), chip(false, 'Enlever ce mur', '', () => { const F = edges(P); for (const e of L) F.delete(e); sel = null; fait(p => { avecMurs(p, F); portes(p); }); sfx.mur(); }), fin]; }
    if (sel.t === 'deco') return [chip(false, 'Tourner', '', () => fait(p => { p.deco[sel.i][3] = (p.deco[sel.i][3] + 1) % 4; }, 1)), P.deco[sel.i][0] !== 'boulangerie' && chip(false, 'Enlever', '', () => { const i = sel.i; sel = null; choisi = -1; fait(p => { p.deco.splice(i, 1); }); }), fin].filter(Boolean);
    const N = sel.t === 'tour' ? 'tours' : 'portes', w = sel.t === 'tour' ? 2 : 3, o = P[N][sel.i], K = sel.t === 'tour' ? TOURS : PORTES, a = o[w] === 'p' ? 'b' : 'p'; return [chip(false, `Changer : ${K[a].name.toLowerCase()}`, `${K[a].prix} pompes`, () => { fait(p => { p[N][sel.i][w] = a; }, 1); sfx.mur(); }), chip(false, 'Enlever', '', () => { const i = sel.i; sel = null; fait(p => { p[N].splice(i, 1); }); sfx.mur(); }), fin];
  };
  const dessine = () => {
    barre.replaceChildren(...OUTILS.filter(([k]) => tous || BASE.includes(k) || k === outil).map(([k, a, b]) => chip(outil === k, a, b, () => prends(k))), chip(false, tous ? 'Moins' : 'Autres', tous ? 'garder l’essentiel' : 'mur, porte, fossé…', () => { sfx.clic(); tous = !tous; peins(); }));
    choix.replaceChildren(...(sel ? actions()
      : outil === 'plus' ? [...bm(mat, v => { mat = v; }), (() => { const r = elargir(P, castle); return chip(false, 'Tout élargir', r.err ? 'domaine plein' : `${diff(r.plan)}, 3 m de chaque côté`, () => { fait(p => Object.assign(p, r.plan)); sfx.mur(); recule(); }, !!r.err); })(), ...Object.entries(AJOUTS).map(([k, a]) => chip(ajout === k, a.name, a.desc, () => { ajout = ajout === k ? null : k; sfx.clic(); dessine(); poseReperes(); if (ajout) recule(); })), (() => { const r = enceinte(P, castle, mat); return chip(false, 'Grande enceinte', r.err ? 'domaine trop petit' : `${diff(r.plan)}, un mur tout autour`, () => { fait(p => Object.assign(p, r.plan)); sfx.mur(); recule(); }, !!r.err); })()]
      : outil === 'mur' ? bm(mat, v => { mat = v; }) : outil === 'tour' ? ['b', 'p'].map(k => chip(matP === k, TOURS[k].name, `${TOURS[k].prix} pompes`, () => { matP = k; dessine(); })) : outil === 'porte' ? ['b', 'p'].map(k => chip(matP === k, PORTES[k].name, `${PORTES[k].prix} pompes`, () => { matP = k; dessine(); }))
      : outil === 'fosse' ? FOSSES.map((f, i) => chip(P.fosse === i, f.name, i ? `${f.prix} pompes, ennemis ${Math.round((1 - f.slow) * 100)} % plus lents` : 'gratuit', () => { if (P.fosse !== i) { fait(p => { p.fosse = i; range(p, castle); }); sfx.froisse(); } }))
      : outil === 'modeles' ? [...bm(mat, v => { mat = v; }), ...Object.entries(MODELES).filter(([, m]) => !m.min || TAILLE[castle] / PAS >= m.min).map(([k, m]) => { const q = modele(k), d = q ? prix(q) - old - (me.stock || 0) : 0; return chip(false, m.name, q ? (d > 0 ? `${d} pompe${s(d)}. ` : 'Gratuit. ') + m.desc : 'pas ici', () => { fait(p => Object.assign(p, q)); sfx.mur(); }, !q); }), chip(false, 'Terrain vide', 'pour tout dessiner toi-même', () => fait(p => { p.murs = []; p.portes = []; p.tours = []; }))]
      : outil === 'deco' ? [chip(coin === 'dehors', 'Campagne', 'dehors', () => { coin = 'dehors'; decor = 'ble'; dessine(); }), chip(coin === 'cour', 'Cour', 'dedans', () => { coin = 'cour'; decor = 'nichoir'; dessine(); }), ...(coin === 'dehors' ? DEHORS : COUR).map(k => chip(decor === k, DECOS[k].name, `${DECOS[k].prix} pompe${s(DECOS[k].prix)}`, () => { decor = k; sfx.clic(); dessine(); }))] : []));
    choix.hidden = !choix.children.length; const vers = (B, c) => { if (c) B.scrollLeft = Math.max(0, c.offsetLeft - B.clientWidth / 2 + c.offsetWidth / 2); }; vers(barre, barre.querySelector('.on')); if (outil === 'deco' && !sel) vers(choix, [...choix.children].slice(2).find(c => c.classList.contains('on'))); if (outil === 'plus') vers(choix, [...choix.children].slice(2).find(c => c.classList.contains('on'))); ecrit(); cadre();
  };
  const cadre = () => stage.inset(0, root.lastChild.offsetHeight + (innerWidth <= 700 ? -90 : -40));
  const prends = k => { sfx.clic(); outil = k; choisi = -1; sel = null; ajout = null; pend = null; avis = ''; rig.trait = /fosse|modeles|plus/.test(k) ? null : main; peins(); dessine(); poseReperes(); };

  // ---------- Changer le plan ----------
  /** f modifie une copie ; garde = 1 pour ne pas perdre le décor choisi. */
  const fait = (f, garde) => { const p = clone(P); f(p); pile.push(P); if (pile.length > 80) pile.shift(); P = p; if (!garde) { choisi = -1; sel = null; } montre(); };
  const montre = () => { stage.montre(P); peins(); dessine(); poseReperes(); };
  const annule = () => { if (!pile.length) return; P = pile.pop(); choisi = -1; sel = null; pend = null; sfx.clic(); montre(); };
  const avecMurs = (p, E) => { p.murs = runs(E); return p; };
  /** Les portes qui ne tiennent plus dans un mur droit disparaissent. */
  const portes = p => { const a = p.portes.length; for (const o of [...p.portes]) { const d = porteOk({ ...p, portes: p.portes.filter(q => q !== o) }, o[0], o[1]); if (typeof d === 'string') p.portes.splice(p.portes.indexOf(o), 1); else o[2] = d; } return a - p.portes.length; };
  const modele = k => { try { const q = MODELES[k].f(TAILLE[castle] / PAS, mat), p = { murs: q.murs, portes: q.portes, tours: q.tours, fosse: P.fosse, deco: [] }, re = []; for (const o of P.deco) decoOk(p, o[0], o[1], o[2], castle, -1, undefined, P.fosse ? new Terrain(batiments(p, castle), p) : null) ? re.push(o[0]) : p.deco.push([...o]); re.sort((a, b) => DECOS[b].r - DECOS[a].r); garnir(p, castle, re, 5); return verifier(p, castle).plan || null; } catch { return null; } };

  // ---------- Toucher, pousser, accrocher ----------
  const bouts = c => Array.from({ length: c.n }, (_, k) => `${c.i + DIRS[c.d][0] * k},${c.j + DIRS[c.d][1] * k},${c.d}`), NV = [[0, 1], [1, -1], [1, 0], [1, 1]];
  const lache = () => { sel = null; choisi = -1; peins(); dessine(); poseReperes(); };
  const choisirMur = (e, p) => { const c = cote(P, e, !tout), dir = dehorsDe(c, T); sel = { t: 'mur', e, c, p, dir: dir || (NV[c.d][0] * c.i * PAS + NV[c.d][1] * (c.j * PAS + 6) >= 0 ? NV[c.d] : NV[c.d].map(v => -v)) }; dessine(); poseReperes(); };
  const poserPorte = (p, m) => { if (P.portes.length >= MAX_PORTES) return dis(`${MAX_PORTES} portes, c’est le maximum.`); let dir; const c = proche(p, 5, (i, j) => { const d = porteOk(P, i, j); if (typeof d === 'string') return d; dir = d; return null; }); if (c.err) return dis(c.err); fait(p => { p.portes.push([c.i, c.j, dir, m]); }); poussiere(c.i * PAS, c.j * PAS); m === 'p' ? sfx.mur() : sfx.scie(); };
  const poserTour = (p, m) => { const c = proche(p, 3.4, (i, j) => tourOk(P, i, j, castle)); if (c.err) return dis(c.err); fait(p => { p.tours.push([c.i, c.j, m]); }); poussiere(c.i * PAS, c.j * PAS); m === 'p' ? sfx.mur() : sfx.scie(); };
  /** Ce qu'il y a sous le doigt, dans la vraie vue 3D. */
  const vise = (x, y) => {
    const r = stage.rayon(x, y), o = r.origin, d = r.direction; let best = null, bt = 1e9; const a = h => { const t = (h - o.y) / d.y; return t > 0 ? [o.x + d.x * t, o.z + d.z * t, t] : null; }, prend = (t, v) => { if (t < bt) { bt = t; best = v; } };
    for (let h = 8; h >= 0; h -= .8) { const q = a(h); if (!q) continue; P.tours.forEach((o, i) => { if (h < (o[2] === 'p' ? 8.1 : 7) && Math.hypot(o[0] * PAS - q[0], o[1] * PAS - q[1]) < 2.5) prend(q[2], { t: 'tour', i }); }); P.portes.forEach((o, i) => { if (h < 6 && Math.hypot(o[0] * PAS - q[0], o[1] * PAS - q[1]) < 2.5) prend(q[2] - .5, { t: 'porte', i }); }); P.deco.forEach((o, i) => { if (h < 3.4 && Math.hypot(o[1] * 1.5 - q[0], o[2] * 1.5 - q[1]) < DECOS[o[0]].r) prend(q[2] - (h > 0 ? 0 : .3), { t: 'deco', i }); });
      for (const [e, m] of edges(P)) { if (h > (m === 'p' ? 5.8 : 3.8)) continue; const [i, j, D] = e.split(',').map(Number); if (segd(q[0], q[1], [i * PAS, j * PAS, (i + DIRS[D][0]) * PAS, (j + DIRS[D][1]) * PAS]) < 1.25) prend(q[2], { t: 'mur', e, p: { x: q[0], z: q[1] } }); } }
    return best;
  };
  const choisir = v => { if (!v) { if (sel) lache(); return; } sfx.clic(); if (v.t === 'mur') return choisirMur(v.e, v.p); sel = v; choisi = v.t === 'deco' ? v.i : -1; peins(); dessine(); poseReperes(); };
  /** Les boutons posés dans la scène : la flèche pour pousser, les « + » pour accrocher un morceau. */
  let R3 = []; const repere = (x, y, z, node) => { reperes.append(node); R3.push({ x, y, z, node }); };
  const poseReperes = () => {
    reperes.replaceChildren(); R3 = []; lueur.visible = false;
    if (sel?.t === 'mur') { const { c, dir } = sel, [x, z] = DIRS[c.d], l = Math.hypot(...dir), mx = (c.i + x * c.n / 2) * PAS, mz = (c.j + z * c.n / 2) * PAS, m = edges(P).get(bouts(c)[0]), h = m === 'p' ? 6 : 4; lueur.visible = true; lueur.position.set(mx, h / 2, mz); lueur.scale.set(c.n * PAS * Math.hypot(x, z) + .3, h, 2.2); lueur.rotation.y = -Math.atan2(z, x);
      const b = el('button', { class: 'tire', ariaLabel: 'Pousser ce mur' }); b.innerHTML = FLECHE; tirer(b, c, dir); repere(mx + dir[0] / l * 3.4, 1.4, mz + dir[1] / l * 3.4, b); R3[0].axe = [dir[0] / l, dir[1] / l]; }
    else if (sel) { const o = P[sel.t === 'tour' ? 'tours' : sel.t === 'porte' ? 'portes' : 'deco'][sel.i], k = sel.t === 'deco' ? 1.5 : PAS, a = sel.t === 'deco' ? 1 : 0, r = sel.t === 'deco' ? DECOS[o[0]].r * 2 : 6, h = sel.t === 'deco' ? 4 : 9; lueur.visible = true; lueur.position.set(o[a] * k, h / 2, o[a + 1] * k); lueur.rotation.y = 0; lueur.scale.set(r, h, r); }
    if (outil === 'plus' && ajout) { let nb = 0; const vu = new Set(); for (const f of facades(P, castle, T)) { const c0 = cote(P, `${f.c.i},${f.c.j},${f.c.d}`), id = `${c0.i},${c0.j},${c0.d}`, dir = dehorsDe(c0, T); if (vu.has(id) || !dir) continue; vu.add(id); const [x, z] = DIRS[c0.d], L = AJOUTS[ajout].porte ? P.portes.map(o => x ? (o[0] - c0.i) / x : (o[1] - c0.j) / z).map((q, k) => [q, P.portes[k]]).filter(([q, o]) => q >= 2 && q <= c0.n - 2 && o[2] === c0.d && o[0] === c0.i + x * q && o[1] === c0.j + z * q).map(([q]) => { const w = Math.min(q, c0.n - q); return { ...c0, i: c0.i + x * (q - w), j: c0.j + z * (q - w), n: w * 2 }; }) : c0.n >= 14 ? [0, 1].map(h => { const w = c0.n >> 1; return { ...c0, i: c0.i + x * w * h, j: c0.j + z * w * h, n: w }; }) : [c0];
        for (const c of L) { const r = ajouter(P, ajout, c, dir, mat, castle, T); if (r.err) continue; nb++; repere(r.x, 1, r.z, el('button', { class: 'plus', onclick: () => { const k = ajout; fait(p => Object.assign(p, r.plan)); for (let i = 0; i < 9; i++) poussiere(r.x + (Math.random() - .5) * 14, r.z + (Math.random() - .5) * 14); mat === 'p' ? sfx.mur() : sfx.scie(); rig.go(r.x * .3, r.z * .3, Math.max(rig.g.dist, etendue(P) * (stage.cam.aspect < .8 ? 3.6 : 2.6) + 24)); dis(`${AJOUTS[k].name} : c’est construit ! Tu peux annuler si ça ne te plaît pas.`, 1); } }, el('b', {}, '+'), el('span', {}, diff(r.plan)))); } } if (!nb) dis(ajout === 'barbacane' ? 'Il faut une porte avec de la place devant.' : 'Il n’y a pas assez de place dehors. Monte ton château de niveau pour agrandir ton domaine.'); }
    suis();
  };
  const suis = () => { for (const r of R3) { const v = stage.screen(r.x, r.y, r.z); r.node.style.transform = `translate(${v.x}px,${v.y}px) translate(-50%,-50%)`; r.node.style.visibility = v.ok ? '' : 'hidden'; if (r.axe) { const w = stage.screen(r.x + r.axe[0] * 3, r.y, r.z + r.axe[1] * 3); r.node.firstChild.style.transform = `rotate(${Math.atan2(w.y - v.y, w.x - v.x) + 1.5708}rad)`; } } };
  /** On attrape la flèche : le mur suit le doigt, de piquet en piquet. */
  const tirer = (b, c, dir) => {
    let d0 = null, av = null, k = 0, bon = null; const l = Math.hypot(...dir), val = e => { const p = point(e.clientX, e.clientY); return p ? (p.x * dir[0] + p.z * dir[1]) / l : null; };
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); d0 = val(e); av = P; k = 0; bon = null; b.classList.add('on'); });
    b.addEventListener('pointermove', e => { if (d0 == null) return; const v = val(e); if (v == null) return; let q = Math.max(-20, Math.min(28, Math.round((v - d0) / (PAS * l)))); if (q === k) return; let r; while (q && (r = pousser(av, c, dir, q, castle)).err) q -= Math.sign(q); if (q === k) return; const monte = Math.abs(q) > Math.abs(k); k = q; bon = q ? r.plan : av; P = bon; stage.montre(P); peins(); ecrit(); const [x, z] = DIRS[c.d], mx = (c.i + x * c.n / 2 + dir[0] * k) * PAS, mz = (c.j + z * c.n / 2 + dir[1] * k) * PAS; lueur.position.x = mx; lueur.position.z = mz; R3[0].x = mx + dir[0] / l * 3.4; R3[0].z = mz + dir[1] / l * 3.4; const D = prix(P) - prix(av); etiq.hidden = false; etiq.textContent = `${k > 0 ? '+' : '−'}${nb(Math.abs(k) * PAS * l)} m, ${D > 0 ? `${D} pompe${s(D)}` : D < 0 ? `rend ${-D}` : 'gratuit'}`; const w = stage.screen(R3[0].x, 4.5, R3[0].z); etiq.style.transform = `translate(${Math.max(84, Math.min(innerWidth - 84, w.x))}px,${Math.max(150, w.y)}px) translate(-50%,-100%)`; sfx.toc(); if (monte) poussiere(mx, mz); });
    const fin = e => { if (d0 == null) return; d0 = null; b.classList.remove('on'); etiq.hidden = true; if (!k) return; const neuf = bon; P = av; if (e.type === 'pointercancel') return montre(); const e2 = `${c.i + dir[0] * k},${c.j + dir[1] * k},${c.d}`, perdu = av.tours.length + av.portes.length - neuf.tours.length - neuf.portes.length; fait(p => Object.assign(p, neuf), 1); sfx.mur(); choisirMur(edges(P).has(e2) ? e2 : [...edges(P).keys()][0], { x: 0, z: 0 }); sel.p = { x: (sel.c.i + DIRS[sel.c.d][0] * sel.c.n / 2) * PAS, z: (sel.c.j + DIRS[sel.c.d][1] * sel.c.n / 2) * PAS }; if (perdu > 0) dis('Une tour ou une porte ne tenait plus : elle est redevenue des matériaux.'); };
    b.addEventListener('pointerup', fin); b.addEventListener('pointercancel', fin);
  };
  const recule = () => rig.go(0, 0, Math.max(rig.g.dist, etendue(P) * (stage.cam.aspect < .8 ? 3.9 : 2.7) + 32));

  // ---------- Au doigt ----------
  const point = (x, y) => { const r = stage.rayon(x, y), k = -r.origin.y / r.direction.y; return k > 0 ? { x: r.origin.x + r.direction.x * k, z: r.origin.z + r.direction.z * k } : null; };
  const piquet = p => [Math.max(-n, Math.min(n, Math.round(p.x / PAS))), Math.max(-n, Math.min(n, Math.round(p.z / PAS)))];
  /** De A vers le doigt, en ligne droite ou en diagonale, sans dépasser ce qui est permis. */
  const ligne = (A, p) => { const dx = p.x / PAS - A[0], dz = p.z / PAS - A[1], a = Math.hypot(dx, dz); if (a < .6) return { n: 0 }; let b = null, bv = -1; for (const D of DIR8) { const v = (dx * D[0] + dz * D[1]) / Math.hypot(D[0], D[1]); if (v > bv) { bv = v; b = D; } } const l = Math.hypot(b[0], b[1]), want = Math.max(1, Math.round(bv / l)); let k = 0, err = null; for (; k < want; k++) { const i = A[0] + b[0] * (k + b[3]), j = A[1] + b[1] * (k + b[3]); if ((err = murOk(b[3] ? i : A[0] + b[0] * k, b[3] ? j : A[1] + b[1] * k, b[2], castle))) break; } return { n: k, d: b[2], dir: b, m: k * l * PAS, err }; };
  const pose = (A, q, m) => { const p = clone(P), E = edges(p); for (let k = 0; k < q.n; k++) { const b = q.dir; E.set(`${A[0] + b[0] * (k + b[3])},${A[1] + b[1] * (k + b[3])},${q.d}`, m); } avecMurs(p, E); return p; };
  const fantome = (A, q, m) => {
    if (!q.n) { ghost.visible = false; etiq.hidden = true; return; } const b = q.dir, x = (A[0] + b[0] * q.n / 2) * PAS, z = (A[1] + b[1] * q.n / 2) * PAS, h = m === 'p' ? 4.6 : 3.4, d = prix(pose(A, q, m)) - prix(P); ghost.visible = true; ghost.position.set(x, h / 2, z); ghost.scale.set(q.m, h, .9); ghost.rotation.y = -Math.atan2(b[1], b[0]); ghost.material.color.set(q.err ? '#ff8a5a' : m === 'p' ? '#dfe6f2' : '#e6b274');
    etiq.hidden = false; etiq.textContent = `${nb(q.m)} m, ${d > 0 ? `${d} pompe${s(d)}` : d < 0 ? `${-d} rendue${s(-d)}` : 'gratuit'}`; const v = stage.screen(x, h + 1.4, z); etiq.style.transform = `translate(${Math.max(84, Math.min(innerWidth - 84, v.x))}px,${Math.max(150, v.y)}px) translate(-50%,-100%)`;
  };
  const proche = (p, r, test) => { const [ci, cj] = [p.x / PAS, p.z / PAS]; const C = []; for (let i = Math.floor(ci) - 1; i <= ci + 2; i++) for (let j = Math.floor(cj) - 1; j <= cj + 2; j++) { const d = Math.hypot(i - ci, j - cj) * PAS; if (d < r) C.push([d, i, j]); } C.sort((a, b) => a[0] - b[0]); let err = null; for (const [, i, j] of C) { const e = test(i, j); if (!e) return { i, j }; err ??= e; } return { err: err || 'Pas ici.' }; };
  const surDeco = p => { let b = -1, bd = 0; P.deco.forEach((o, q) => { const d = DECOS[o[0]].r + .3 - Math.hypot(o[1] * 1.5 - p.x, o[2] * 1.5 - p.z); if (d > bd) { bd = d; b = q; } }); return b; };
  const poussiere = (x, z, c = '#c9b79a') => { stage.vie?.puffAt([x, .6, z], 12, c, 1.3); };
  /** L'orientation la plus naturelle : la façade vers le drapeau. */
  const face = (x, z) => Math.abs(x) > Math.abs(z - 1) ? (x > 0 ? 3 : 1) : z > 1 ? 2 : 0;
  const cherche = (p, k, skip) => { const ci = Math.round(p.x / 1.5), cj = Math.round(p.z / 1.5), C = []; for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) C.push([Math.hypot(i * 1.5 - p.x, j * 1.5 - p.z), i, j]); C.sort((a, b) => a[0] - b[0]); let err = null; for (const [d, i, j] of C) { if (d > 2.6) break; const e = decoOk(P, k, i, j, castle, skip, undefined, P.fosse ? T : null); if (!e) return { i, j }; err ??= e; } return { err }; };
  const efface = p => {
    const q = surDeco(p), no = o => Math.hypot(o[0] * PAS - p.x, o[1] * PAS - p.z), t = P.tours.findIndex(o => no(o) < 2.2), g = P.portes.findIndex(o => no(o) < 2.4); if (q >= 0) { if (P.deco[q][0] === 'boulangerie') return dis('Ta boulangerie doit rester, mais tu peux la déplacer avec « Décors ».'); poussiere(p.x, p.z); fait(p => { p.deco.splice(q, 1); }); return sfx.toc(); } if (t >= 0) { fait(p => { p.tours.splice(t, 1); }); poussiere(p.x, p.z); return sfx.mur(); } if (g >= 0) { fait(p => { p.portes.splice(g, 1); }); poussiere(p.x, p.z); return sfx.mur(); }
    const E = edges(P); let best = null, bd = 1.7; for (const k of E.keys()) { const [i, j, d] = k.split(',').map(Number), v = segd(p.x, p.z, [i * PAS, j * PAS, (i + DIRS[d][0]) * PAS, (j + DIRS[d][1]) * PAS]); if (v < bd) { bd = v; best = k; } } if (!best) return; E.delete(best); fait(p => { avecMurs(p, E); portes(p); }); poussiere(p.x, p.z); sfx.mur();
  };
  const main = {
    /** Faut-il garder ce geste (vrai), ou le laisser bouger la vue ? */
    prend(x, y) { if (outil === 'main' || outil === 'deco') { const v = vise(x, y); return !!v && v.t === 'deco' && (outil === 'deco' || sel?.t === 'deco' && sel.i === v.i); } return outil === 'mur' || outil === 'gomme'; },
    down(x, y) { const p = point(x, y); trait = null; if (!p) return; if (outil === 'mur') { const A = pend || piquet(p); trait = { A, x, y }; if (!pend) { pend = A; peins(); trait.neuf = 1; } main.move(x, y); } else if (outil === 'gomme') { trait = { g: 1, av: P }; efface(p); } else { const v = vise(x, y); trait = { q: v?.t === 'deco' ? v.i : -1, x, y, bouge: 0 }; } },
    move(x, y) {
      if (!trait) return; const p = point(x, y); if (!p) return; if (trait.A) { trait.l = ligne(trait.A, p); fantome(trait.A, trait.l, mat); } else if (trait.g) efface(p);
      else { if (Math.hypot(x - trait.x, y - trait.y) > 9) trait.bouge = 1; if (trait.q >= 0 && trait.bouge) { const o = P.deco[trait.q], r = DECOS[o[0]].r, c = cherche(p, o[0], trait.q); trait.c = c; const a = c.err ? [p.x, p.z] : [c.i * 1.5, c.j * 1.5]; ghost.visible = true; ghost.position.set(a[0], 1, a[1]); ghost.rotation.y = 0; ghost.scale.set(r * 1.7, 2, r * 1.7); ghost.material.color.set(c.err ? '#ff5560' : '#ffe28a'); } }
    },
    up(x, y) {
      const t = trait, p = point(x, y); trait = null; ghost.visible = false; etiq.hidden = true; if (!t || !p) return;
      if (t.A) { if (!t.l?.n) { if (t.l?.err) { pend = null; peins(); return dis(t.l.err); } if (!t.neuf) { pend = null; peins(); } else dis('Maintenant, touche le piquet où le mur doit finir.'); return; } const q = pose(t.A, t.l, mat), cp = clone(q); pend = null; if (portes(cp)) { peins(); return dis('Ce mur bloquerait une porte.'); } fait(p => { p.murs = q.murs; }); const b = t.l.dir; for (let k = 0; k <= t.l.n; k += 2) poussiere((t.A[0] + b[0] * k) * PAS, (t.A[1] + b[1] * k) * PAS); mat === 'p' ? sfx.mur() : sfx.scie(); if (t.l.err) dis(t.l.err); return; }
      if (t.g || t.q < 0) return; if (!t.bouge) return choisir({ t: 'deco', i: t.q }); if (!t.c || t.c.err) return dis(t.c?.err || 'Pas ici.'); fait(p => { const o = p.deco[t.q]; o[1] = t.c.i; o[2] = t.c.j; }, 1); poussiere(t.c.i * 1.5, t.c.j * 1.5); sfx.toc();
    },
    /** Un simple toucher. */
    tap(x, y) {
      const p = point(x, y); if (!p || /fosse|modeles|plus/.test(outil)) return; if (outil === 'main') return choisir(vise(x, y)); const T3 = outil === 'tour';
      if (outil === 'deco') { if (sel) return lache(); const c = cherche(p, decor, -1); if (c.err) return dis(c.err); fait(p => { p.deco.push([decor, c.i, c.j, T.inside(c.i * 1.5, c.j * 1.5) ? face(c.i * 1.5, c.j * 1.5) : (face(c.i * 1.5, c.j * 1.5) + 2) % 4]); }); poussiere(c.i * 1.5, c.j * 1.5); return sfx.toc(); }
      const v = vise(x, y), nom = T3 ? 'tours' : 'portes', w = T3 ? 2 : 3; if (v?.t === outil && P[nom][v.i]) { if (P[nom][v.i][w] === matP) return dis(T3 ? 'Il y a déjà une tour ici.' : 'Il y a déjà une porte ici.'); fait(p => { p[nom][v.i][w] = matP; }); poussiere(p.x, p.z); return sfx.mur(); } const q = v?.p || p; T3 ? poserTour(q, matP) : poserPorte(q, matP);
    },
    annule() { trait = null; ghost.visible = false; etiq.hidden = true; if (pend) { pend = null; peins(); } }
  };
  const finir = async () => {
    const bad = P.deco.findIndex((o, q) => conflit(q)); if (bad >= 0) { prends('main'); choisir({ t: 'deco', i: bad }); return dis(`${DECOS[P.deco[bad][0]].name} : ${conflit(bad).toLowerCase()} Glisse ce décor ailleurs.`); }
    const v = verifier(P, castle); if (v.err) return dis(v.err); ok.disabled = true; if (await valider(v.plan)) stop(); else ecrit();
  };
  const touche = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); annule(); } if (e.key === 'Escape') { if (trait || pend) main.annule(); else if (sel) lache(); else prends('main'); } };
  let vivant = true; const stop = () => { if (!vivant) return; vivant = false; clearTimeout(tm); cancelAnimationFrame(raf); removeEventListener('keydown', touche); removeEventListener('resize', cadre); root.remove(); rig.trait = null; Object.assign(rig, { orbit: avant.orbit, lim: avant.lim, pmax: avant.pmax, max: avant.max, floor: avant.floor, tap: avant.tap }); Object.assign(rig.g, { x: avant.x, z: avant.z, dist: avant.dist, yaw: avant.yaw, pitch: avant.pitch }); rig.y = avant.y; tex.dispose(); for (const o of [sol, ghost, lueur]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } stage.chantier(false); fini(); };
  addEventListener('keydown', touche); addEventListener('resize', cadre);
  stage.chantier(true); const etroit = stage.cam.aspect < .8; Object.assign(rig, { orbit: false, lim: LAND[castle] + 8, spin: 0, y: 0, pmax: 1.45, max: 190, tap: (x, y) => main.tap(x, y) }); rig.go(0, 0, etendue(P) * (etroit ? 3.6 : 2.5) + 20); rig.g.yaw = .45; rig.g.pitch = .72; stage.montre(P); prends('main');
  let raf = 0; const boucle = () => { if (!vivant) return; suis(); raf = requestAnimationFrame(boucle); }; boucle();
  return { stop, get plan() { return P; }, fait, prends, choisir, root };
}
