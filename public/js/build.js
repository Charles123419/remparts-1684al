// L'écran « Construire » : on dessine son château au doigt ou à la souris, sur des piquets espacés de 3 mètres.
import { THREE } from './gfx.js';
import { PAS, LAND, DIRS, MURS, PORTES, TOURS, FOSSES, DECOS, MODELES, KEEP, edges, runs, prix, metres, segd, murOk, porteOk, tourOk, decoOk, verifier, garnir, batiments, Terrain } from '../shared/plan.js';
import { sfx } from './audio.js';

const DIR8 = [...DIRS.map(([x, z], d) => [x, z, d, 0]), ...DIRS.map(([x, z], d) => [-x, -z, d, 1])], s = n => n > 1 ? 's' : '', clone = o => JSON.parse(JSON.stringify(o));
const nb = v => String(Math.round(v * 10) / 10).replace('.', ',');
const OUTILS = [
  ['vue', 'Déplacer la vue'], ['mb', 'Mur en bois', '1 pompe pour 6 m'], ['mp', 'Mur en pierre', '1 pompe pour 3 m'], ['tb', 'Tourelle de garde', `${TOURS.b.prix} pompes`], ['tp', 'Tour en pierre', `${TOURS.p.prix} pompes`],
  ['pb', 'Porte en bois', `${PORTES.b.prix} pompes`], ['pp', 'Grande porte', `${PORTES.p.prix} pompes`], ['fosse', 'Fossé', 'à creuser'], ['deco', 'Décors', 'maisons, animaux…'], ['gomme', 'Gomme', 'rend les matériaux'], ['modeles', 'Modèles', 'châteaux tout prêts']];
const AIDE = {
  vue: 'Glisse pour bouger, deux doigts (ou la molette) pour zoomer.', mb: 'Pose ton doigt sur un piquet et glisse : tu choisis la longueur.', mp: 'Pose ton doigt sur un piquet et glisse : tu choisis la longueur.', tb: 'Touche un piquet pour poser une tourelle. Elle tire sur les ennemis.', tp: 'Touche un piquet pour poser une tour en pierre : solide, et elle tire fort.',
  pb: 'Touche le milieu d’un mur pour y mettre une porte.', pp: 'Touche le milieu d’un mur pour y mettre une grande porte.', fosse: 'Le fossé fait tout le tour de tes murs et ralentit les attaquants.', deco: 'Choisis un décor, puis touche la cour. Glisse un décor déjà posé pour le déplacer.', gomme: 'Touche ou glisse sur ce que tu veux enlever. Tu récupères les matériaux.', modeles: 'Un modèle remplace tes murs. Tes décors restent.'
};

/** opts = { el, me, stage, toast, valider(plan) → vrai si c'est payé, fini() } */
export function construire({ el, me, stage, toast, valider, fini }) {
  const castle = me.castle, n = LAND[castle] / PAS, root = el('div', { id: 'build' }), pile = [], old = prix(me.plan), base0 = JSON.stringify(me.plan);
  let P = clone(me.plan), outil = 'vue', decor = 'nichoir', choisi = -1, pend = null, trait = null, sur = false, mat = 'p', avis = '', ferme = true, tm;
  const rig = stage.rig, avant = { orbit: rig.orbit, lim: rig.lim, spin: rig.spin, y: rig.y, pmax: rig.pmax, ...rig.g };
  // ---------- Le sol quadrillé ----------
  const L = (n * PAS + 13) * 2, cv = document.createElement('canvas'), Q = cv.width = cv.height = 1024, g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(L, L).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); sol.material.userData.own = true; sol.position.y = .14; sol.renderOrder = 2;
  const ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthTest: false, depthWrite: false, toneMapped: false })); ghost.material.userData.own = true; ghost.visible = false; ghost.renderOrder = 5; stage.scene.add(sol, ghost);
  const X = x => (x / L + .5) * Q, U = v => v / L * Q;
  const peins = () => {
    g.clearRect(0, 0, Q, Q); const B = batiments(P, castle), T = new Terrain(B, P); ferme = T.ferme;
    if (P.fosse) { const c = .75, w = U(c) + .6; g.fillStyle = P.fosse === 3 ? 'rgba(52,122,158,.85)' : `rgba(74,52,32,${.5 + P.fosse * .14})`; for (let x = -L / 2; x < L / 2; x += c) for (let z = -L / 2; z < L / 2; z += c) { const d = T.bord(x + c / 2, z + c / 2); if (d > 4.6 && d < 9.8 && !T.pont(x + c / 2, z + c / 2, 2.4)) g.fillRect(X(x), X(z), w, w); } }
    g.strokeStyle = 'rgba(255,240,205,.8)'; g.lineWidth = 3; g.setLineDash([14, 10]); g.strokeRect(X(-n * PAS), X(-n * PAS), U(n * PAS * 2), U(n * PAS * 2)); g.setLineDash([]);
    const mur = /^m|^t/.test(outil); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const no = Math.hypot(i * PAS - KEEP.x, j * PAS - KEEP.z) < 7.9 || Math.hypot(i * PAS, j * PAS - 1) < 3.9; if (no) continue; g.fillStyle = mur ? 'rgba(255,250,225,.98)' : 'rgba(255,250,225,.45)'; g.beginPath(); g.arc(X(i * PAS), X(j * PAS), mur ? 6.5 : 3.6, 0, 7); g.fill(); if (mur) { g.lineWidth = 2; g.strokeStyle = 'rgba(40,20,10,.75)'; g.stroke(); } }
    P.deco.forEach((o, q) => { const bad = conflit(q), r = DECOS[o[0]].r; if (!bad && q !== choisi && outil !== 'deco') return; g.beginPath(); g.arc(X(o[1] * 1.5), X(o[2] * 1.5), U(r), 0, 7); g.fillStyle = bad ? 'rgba(226,40,50,.5)' : q === choisi ? 'rgba(255,226,130,.55)' : 'rgba(255,255,255,.14)'; g.fill(); g.lineWidth = 3; g.strokeStyle = bad ? '#ff5560' : q === choisi ? '#ffe28a' : 'rgba(255,255,255,.4)'; g.stroke(); });
    if (pend) { g.beginPath(); g.arc(X(pend[0] * PAS), X(pend[1] * PAS), 15, 0, 7); g.lineWidth = 6; g.strokeStyle = '#ffe28a'; g.stroke(); } tex.needsUpdate = true;
  };
  const conflit = q => { const o = P.deco[q]; return decoOk(P, o[0], o[1], o[2], castle, q); };

  // ---------- Écran ----------
  const cout = el('b', {}), note = el('small', {}), etiq = el('div', { class: 'metre', hidden: true }), aide = el('p', { class: 'aide' }), choix = el('div', { class: 'choix' }), barre = el('div', { class: 'outils' }), ok = el('button', { class: 'main', onclick: () => finir() }, 'Valider'), retour = el('button', { class: 'sm', onclick: () => annule() }, 'Annuler'), quitte = el('button', { class: 'sm', onclick: () => { if (!sur && change()) { sur = true; quitte.textContent = 'Tout abandonner ?'; setTimeout(() => { sur = false; quitte.textContent = 'Quitter'; }, 3500); return; } stop(); } }, 'Quitter');
  root.append(el('div', { class: 'c-top' }, el('div', { class: 'c-prix' }, cout, note), retour, quitte, ok), etiq, el('div', { class: 'c-bas' }, aide, choix, barre)); document.body.append(root);
  const change = () => JSON.stringify(P) !== base0, reste = () => prix(P) - old - (me.stock || 0);
  const ecrit = () => {
    const d = reste(), rien = !change(); cout.textContent = rien ? 'Dessine ton château' : d > 0 ? `${d} pompe${s(d)} à payer` : 'Rien à payer'; root.classList.toggle('cher', d > me.pts && !rien);
    note.textContent = d > me.pts && !rien ? `Tu as ${me.pts} pompe${s(me.pts)} : il en manque ${d - me.pts}.` : !ferme ? 'Il y a un trou dans tes murs !' : rien ? `Tu as ${me.pts} pompe${s(me.pts)}${me.stock ? ` et ${me.stock} de matériaux` : ''}.` : d < 0 ? `Il te restera ${-d} de matériaux.` : `${metres(P)} mètres de murs, ${P.tours.length} tour${s(P.tours.length)}.`;
    ok.disabled = rien || d > me.pts; retour.disabled = !pile.length; aide.textContent = avis || AIDE[outil]; aide.classList.toggle('non', !!avis);
  };
  const dis = m => { avis = m; clearTimeout(tm); tm = setTimeout(() => { avis = ''; ecrit(); }, 3800); ecrit(); };
  const chip = (on, a, b, f, off) => el('button', { class: on ? 'on' : '', ariaPressed: !!on, disabled: !!off, onclick: f }, el('b', {}, a), b && el('small', {}, b));
  const dessine = () => {
    barre.replaceChildren(...OUTILS.map(([k, a, b]) => chip(outil === k, a, b, () => prends(k))));
    choix.replaceChildren(...(outil === 'fosse' ? FOSSES.map((f, i) => chip(P.fosse === i, f.name, i ? `${f.prix} pompes, ennemis ${Math.round((1 - f.slow) * 100)} % plus lents` : 'gratuit', () => { if (P.fosse !== i) { fait(p => { p.fosse = i; }); sfx.froisse(); } }))
      : outil === 'modeles' ? [chip(mat === 'b', 'En bois', 'pas cher', () => { mat = 'b'; dessine(); }), chip(mat === 'p', 'En pierre', 'solide', () => { mat = 'p'; dessine(); }), ...Object.entries(MODELES).filter(([, m]) => !m.min || n >= m.min).map(([k, m]) => { const q = modele(k), d = q ? prix(q) - old - (me.stock || 0) : 0; return chip(false, m.name, q ? (d > 0 ? `${d} pompe${s(d)}. ` : 'Gratuit. ') + m.desc : 'pas ici', () => { fait(p => Object.assign(p, q)); sfx.mur(); }, !q); }), chip(false, 'Terrain vide', 'pour tout dessiner toi-même', () => fait(p => { p.murs = []; p.portes = []; p.tours = []; }))]
      : outil === 'deco' && choisi >= 0 ? [chip(false, 'Tourner', '', () => fait(p => { p.deco[choisi][3] = (p.deco[choisi][3] + 1) % 4; }, 1)), P.deco[choisi][0] !== 'boulangerie' && chip(false, 'Enlever', '', () => fait(p => { p.deco.splice(choisi, 1); })), chip(false, 'Terminé', '', () => { choisi = -1; dessine(); peins(); })].filter(Boolean)
      : outil === 'deco' ? Object.entries(DECOS).filter(([, d]) => !d.un).map(([k, d]) => chip(decor === k, d.name, `${d.prix} pompe${s(d.prix)}`, () => { decor = k; sfx.clic(); dessine(); })) : []));
    choix.hidden = !choix.children.length; const on = barre.querySelector('.on'); if (on) barre.scrollLeft = Math.max(0, on.offsetLeft - barre.clientWidth / 2 + on.offsetWidth / 2); if (outil === 'deco') { const c = choix.querySelector('.on'); if (c) choix.scrollLeft = Math.max(0, c.offsetLeft - choix.clientWidth / 2 + c.offsetWidth / 2); } ecrit(); cadre();
  };
  const cadre = () => stage.inset(0, root.lastChild.offsetHeight + (innerWidth <= 700 ? -90 : -40));
  const prends = k => { sfx.clic(); outil = k; choisi = -1; pend = null; avis = ''; rig.trait = k === 'vue' || k === 'fosse' || k === 'modeles' ? null : main; peins(); dessine(); };

  // ---------- Changer le plan ----------
  /** f modifie une copie ; garde = 1 pour ne pas perdre le décor choisi. */
  const fait = (f, garde) => { const p = clone(P); f(p); pile.push(P); if (pile.length > 80) pile.shift(); P = p; if (!garde) choisi = -1; montre(); };
  const montre = () => { stage.montre(P); peins(); dessine(); };
  const annule = () => { if (!pile.length) return; P = pile.pop(); choisi = -1; pend = null; sfx.clic(); montre(); };
  const avecMurs = (p, E) => { p.murs = runs(E); return p; };
  /** Les portes qui ne tiennent plus dans un mur droit disparaissent. */
  const portes = p => { const a = p.portes.length; for (const o of [...p.portes]) { const d = porteOk({ ...p, portes: p.portes.filter(q => q !== o) }, o[0], o[1]); if (typeof d === 'string') p.portes.splice(p.portes.indexOf(o), 1); else o[2] = d; } return a - p.portes.length; };
  const modele = k => { try { const q = MODELES[k].f(n, mat), p = { murs: q.murs, portes: q.portes, tours: q.tours, fosse: P.fosse, deco: [] }, re = []; for (const o of P.deco) decoOk(p, o[0], o[1], o[2], castle) ? re.push(o[0]) : p.deco.push([...o]); re.sort((a, b) => DECOS[b].r - DECOS[a].r); garnir(p, castle, re, 5); return verifier(p, castle).plan || null; } catch { return null; } };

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
  const cherche = (p, k, skip) => { const ci = Math.round(p.x / 1.5), cj = Math.round(p.z / 1.5), C = []; for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) C.push([Math.hypot(i * 1.5 - p.x, j * 1.5 - p.z), i, j]); C.sort((a, b) => a[0] - b[0]); let err = null; for (const [d, i, j] of C) { if (d > 2.6) break; const e = decoOk(P, k, i, j, castle, skip); if (!e) return { i, j }; err ??= e; } return { err }; };
  const efface = p => {
    const q = surDeco(p), no = o => Math.hypot(o[0] * PAS - p.x, o[1] * PAS - p.z), t = P.tours.findIndex(o => no(o) < 2.2), g = P.portes.findIndex(o => no(o) < 2.4); if (q >= 0) { if (P.deco[q][0] === 'boulangerie') return dis('Ta boulangerie doit rester, mais tu peux la déplacer avec « Décors ».'); poussiere(p.x, p.z); fait(p => { p.deco.splice(q, 1); }); return sfx.toc(); } if (t >= 0) { fait(p => { p.tours.splice(t, 1); }); poussiere(p.x, p.z); return sfx.mur(); } if (g >= 0) { fait(p => { p.portes.splice(g, 1); }); poussiere(p.x, p.z); return sfx.mur(); }
    const E = edges(P); let best = null, bd = 1.7; for (const k of E.keys()) { const [i, j, d] = k.split(',').map(Number), v = segd(p.x, p.z, [i * PAS, j * PAS, (i + DIRS[d][0]) * PAS, (j + DIRS[d][1]) * PAS]); if (v < bd) { bd = v; best = k; } } if (!best) return; E.delete(best); fait(p => { avecMurs(p, E); portes(p); }); poussiere(p.x, p.z); sfx.mur();
  };
  const main = {
    down(x, y) { const p = point(x, y); trait = null; if (!p) return; if (outil[0] === 'm') { const A = pend || piquet(p); trait = { A, x, y }; if (!pend) { pend = A; peins(); trait.neuf = 1; } main.move(x, y); } else if (outil === 'gomme') { trait = { g: 1, av: P }; efface(p); } else if (outil === 'deco') { const q = surDeco(p); trait = { q, x, y, bouge: 0 }; } else trait = { x, y }; },
    move(x, y) {
      if (!trait) return; const p = point(x, y); if (!p) return; if (trait.A) { trait.l = ligne(trait.A, p); fantome(trait.A, trait.l, outil[1]); } else if (trait.g) efface(p);
      else if (outil === 'deco') { if (Math.hypot(x - trait.x, y - trait.y) > 9) trait.bouge = 1; if (trait.q >= 0 && trait.bouge) { const o = P.deco[trait.q], r = DECOS[o[0]].r, c = cherche(p, o[0], trait.q); trait.c = c; const a = c.err ? [p.x, p.z] : [c.i * 1.5, c.j * 1.5]; ghost.visible = true; ghost.position.set(a[0], 1, a[1]); ghost.rotation.y = 0; ghost.scale.set(r * 1.7, 2, r * 1.7); ghost.material.color.set(c.err ? '#ff5560' : '#ffe28a'); } }
    },
    up(x, y) {
      const t = trait, p = point(x, y); trait = null; ghost.visible = false; etiq.hidden = true; if (!t || !p) return;
      if (t.A) { if (!t.l?.n) { if (t.l?.err) { pend = null; peins(); return dis(t.l.err); } if (!t.neuf) { pend = null; peins(); } else dis('Maintenant, touche le piquet où le mur doit finir.'); return; } const q = pose(t.A, t.l, outil[1]), cp = clone(q); pend = null; if (portes(cp)) { peins(); return dis('Ce mur bloquerait une porte.'); } fait(p => { p.murs = q.murs; }); const b = t.l.dir; for (let k = 0; k <= t.l.n; k += 2) poussiere((t.A[0] + b[0] * k) * PAS, (t.A[1] + b[1] * k) * PAS); outil[1] === 'p' ? sfx.mur() : sfx.scie(); if (t.l.err) dis(t.l.err); return; }
      if (t.g) return; const m = outil[1];
      if (outil === 'deco') {
        if (t.q >= 0) { if (!t.bouge) { choisi = t.q; sfx.clic(); dessine(); peins(); return; } if (!t.c || t.c.err) return dis(t.c?.err || 'Pas ici.'); fait(p => { const o = p.deco[t.q]; o[1] = t.c.i; o[2] = t.c.j; }); poussiere(t.c.i * 1.5, t.c.j * 1.5); return sfx.toc(); }
        if (choisi >= 0) { choisi = -1; dessine(); peins(); return; } const c = cherche(p, decor, -1); if (c.err) return dis(c.err); fait(p => { p.deco.push([decor, c.i, c.j, face(c.i * 1.5, c.j * 1.5)]); }); poussiere(c.i * 1.5, c.j * 1.5); return sfx.toc();
      }
      const T = outil[0] === 't', nom = T ? 'tours' : 'portes', deja = P[nom].findIndex(o => Math.hypot(o[0] * PAS - p.x, o[1] * PAS - p.z) < 2.6); if (deja >= 0) { const w = T ? 2 : 3; if (P[nom][deja][w] === m) return dis(T ? 'Il y a déjà une tour ici.' : 'Il y a déjà une porte ici.'); fait(p => { p[nom][deja][w] = m; }); poussiere(p.x, p.z); return sfx.mur(); }
      if (!T && P.portes.length >= 3) return dis('Trois portes, c’est le maximum.'); let dir; const c = proche(p, T ? 2.6 : 4.4, (i, j) => { if (T) return tourOk(P, i, j, castle); const d = porteOk(P, i, j); if (typeof d === 'string') return d; dir = d; return null; }); if (c.err) return dis(c.err); fait(p => { T ? p.tours.push([c.i, c.j, m]) : p.portes.push([c.i, c.j, dir, m]); }); poussiere(c.i * PAS, c.j * PAS); m === 'p' ? sfx.mur() : sfx.scie();
    },
    annule() { trait = null; ghost.visible = false; etiq.hidden = true; if (pend) { pend = null; peins(); } }
  };
  const finir = async () => {
    const bad = P.deco.findIndex((o, q) => conflit(q)); if (bad >= 0) { choisi = bad; outil = 'deco'; rig.trait = main; dessine(); peins(); return dis(`${DECOS[P.deco[bad][0]].name} : ${conflit(bad).toLowerCase()} Déplace ce décor (en rouge).`); }
    const v = verifier(P, castle); if (v.err) return dis(v.err); ok.disabled = true; if (await valider(v.plan)) stop(); else ecrit();
  };
  const touche = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); annule(); } if (e.key === 'Escape') { if (trait || pend) main.annule(); else prends('vue'); } };
  let vivant = true; const stop = () => { if (!vivant) return; vivant = false; clearTimeout(tm); removeEventListener('keydown', touche); removeEventListener('resize', cadre); root.remove(); rig.trait = null; Object.assign(rig, { orbit: avant.orbit, lim: avant.lim, pmax: avant.pmax }); Object.assign(rig.g, { x: avant.x, z: avant.z, dist: avant.dist, yaw: avant.yaw, pitch: avant.pitch }); rig.y = avant.y; tex.dispose(); for (const o of [sol, ghost]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } stage.chantier(false); fini(); };
  addEventListener('keydown', touche); addEventListener('resize', cadre);
  stage.chantier(true); const etroit = stage.cam.aspect < .8; Object.assign(rig, { orbit: false, lim: LAND[castle] + 8, spin: 0, y: 0, pmax: 1.45 }); rig.go(0, 0, LAND[castle] * (etroit ? 3.7 : 2.5) + 16); rig.g.yaw = 0; rig.g.pitch = 1.18; stage.montre(P); prends('mp');
  return { stop, get plan() { return P; }, fait, prends, root };
}
