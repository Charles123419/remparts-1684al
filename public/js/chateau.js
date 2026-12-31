// La page « Ton château » : une ligne par amélioration, on voit le résultat en 3D avant de payer. Et le guide des missions.
import { AJOUTS, MAX_TOURS, LAND } from '../shared/plan.js';
import { PARTIES, ameliorer, morceau, reste, change } from '../shared/ameliorer.js';
import { MISSIONS } from '../shared/missions.js';
import { CASTLES, CASTLE_MAX, FOURS, FOUR_MAX } from '../shared/rules.js';
import { sfx } from './audio.js';

const s = n => n > 1 ? 's' : '', pompes = n => `${n} pompe${s(n)}`;
const DESSIN = {
  niveau: 'M4 30V12h4v4h4v-4h4v4h4v-4h4v18h-8v-7a4 4 0 0 0-8 0v7zM14 11V3l8 3-7 3v2z',
  murs: 'M3 8h12v6H3zM17 8h12v6H17zM3 16h6v6H3zM11 16h10v6H11zM23 16h6v6h-6zM3 24h12v6H3zM17 24h12v6H17z',
  tours: 'M8 30 9.5 14H7V4h4v3h3V4h4v3h3V4h4v10h-2.500L24 30zM14 18v6h4v-6z',
  porte: 'M4 30V14a12 11 0 0 1 24 0v16h-5V14a7 6.500 0 0 0-14 0v16zM11 30V14h2v16zM15 30V11h2v19zM19 30V14h2v16z',
  fosse: 'M2 9c5-5 9 4 14 0s9 4 14 0v5c-5 4-9-4-14 0S7 9 2 14zM2 18c5-5 9 4 14 0s9 4 14 0v5c-5 4-9-4-14 0s-9-5-14 0z',
  cour: 'M3 3h9v4H9.500l5 5-2.500 2.500-5-5V12H3zM29 29h-9v-4h2.500l-5-5 2.500-2.500 5 5V20h4zM29 3v9h-4V9.500l-5 5-2.500-2.500 5-5H20V3zM3 29v-9h4v2.500l5-5 2.500 2.500-5 5H12v4z',
  four: 'M16 6c8 0 14 4 14 9 0 3-2 4-3 4v8H5v-8c-1 0-3-1-3-4 0-5 6-9 14-9zM10 11l3 5 2-1-3-5zM17 11l3 5 2-1-3-5z'
};
const icone = k => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); g.setAttribute('viewBox', '0 0 32 32'); g.setAttribute('aria-hidden', 'true'); p.setAttribute('d', DESSIN[k] || DESSIN.cour); p.setAttribute('fill', 'currentColor'); g.append(p); return g; };

export function chateauPage(o) {
  const { el, act, open, fact, toast } = o, me = () => o.me(); let vu = null;
  /** Toutes les améliorations possibles aujourd'hui, avec leur prix. */
  const four = () => { const m = me(), n = m.four < FOUR_MAX && FOURS[m.four + 1]; return { k: 'four', nom: 'Boulangerie', etat: `Elle nourrit ${m.pain} soldats`, fait: m.four, sur: FOUR_MAX, ...(n ? { action: 'Agrandir la boulangerie', gain: 'Plus de pain, donc plus de soldats.', prix: n.cost, apres: `Elle nourrira ${n.pain} soldats`, note: Math.min(n.pain, m.logis) <= m.cap && 'Ton château n’a plus assez de lits : pense aussi à passer au niveau suivant.' } : { fini: true }) }; };
  const niveau = () => { const m = me(), c = CASTLES[m.castle], n = m.castle < CASTLE_MAX && CASTLES[m.castle + 1]; return { k: 'niveau', nom: `Niveau ${m.castle} : ${c.name}`, etat: n ? `Ensuite : ${n.name}` : 'Même Vauban est jaloux', fait: m.castle, sur: CASTLE_MAX, ...(n ? { action: `Passer au niveau ${m.castle + 1}`, gain: `Ton château devient : ${n.name}.`, prix: n.cost, faits: [['Lits pour tes soldats', c.cap, n.cap], ['Tours au maximum', MAX_TOURS[m.castle], MAX_TOURS[m.castle + 1]], ['Domaine à construire', `${LAND[m.castle] * 2} m`, `${LAND[m.castle + 1] * 2} m`], ['Solidité des murs', c.wall, n.wall]] } : { fini: true }) }; };
  const partie = k => { if (k === 'four') return four(); if (k === 'niveau') return niveau(); const m = me(), a = AJOUTS[k] ? morceau(m.plan, m.castle, k) : ameliorer(m.plan, m.castle, k); if (a.plan) { a.prix = reste(a.plan, m.plan, m.stock); a.brut = a.prix + m.stock > 0 ? reste(a.plan, m.plan, 0) : 0; if (!AJOUTS[k]) a.apres = ameliorer(a.plan, m.castle, k).etat; } return a; };
  const etiquette = a => a.fini && !a.plus ? ['Terminé', 'fait'] : a.fini || a.bloque ? (me().castle < CASTLE_MAX && (a.plus || AJOUTS[a.k]) ? [`Niveau ${me().castle + 1}`, 'non'] : [a.fini ? 'Terminé' : 'Bloqué', 'non']) : a.prix === 0 ? ['Gratuit', 'offert'] : [pompes(a.prix), a.prix > me().pts ? 'cher' : ''];
  const points = a => a.sur > 0 && a.sur <= 12 && el('span', { class: 'pips', ariaHidden: 'true' }, ...Array.from({ length: a.sur }, (_, i) => el('i', { class: i < a.fait ? 'on' : '' })));
  function ligne(a, vise) {
    const [t, c] = etiquette(a), mort = a.fini && !a.plus;
    return el('button', { class: 'amel' + (vise ? ' vise' : '') + (a.k === 'niveau' ? ' niveau' : ''), id: a.k === 'four' ? 'four' : '', disabled: mort, onclick: () => { sfx.clic(); if (a.bloque || a.plus) return toast(a.bloque || (me().castle < CASTLE_MAX ? 'Passe d’abord au niveau suivant.' : 'Tu as atteint le maximum.')); voir(a.k); } }, icone(a.k), el('span', { class: 'amel-t' }, el('b', {}, a.nom), points(a), el('small', {}, a.etat)), el('em', { class: c }, t));
  }
  function liste(entete, bas) {
    fin(); const m = me(), A = [niveau(), ...PARTIES.map(partie), four()], peut = a => a.prix != null && !a.fini && a.prix <= m.pts, conseil = MISSIONS[m.guide || 0]?.k, vise = conseil === 'four' ? 'four' : conseil === 'niveau' ? 'niveau' : (A.slice(1).find(peut) || {}).k;
    open(true, el('h2', {}, 'Ton château'), ...entete, el('p', { class: 'note' }, 'Touche une amélioration : tu vois le résultat avant de payer.', m.stock > 0 && el('span', {}, ' Tu as ', el('b', {}, m.stock), ` matériau${m.stock > 1 ? 'x' : ''} offert${s(m.stock)}.`)),
      el('div', { class: 'amels' }, ...A.map(a => ligne(a, a.k === vise))),
      el('h3', {}, 'Ajouter un morceau'), el('div', { class: 'morceaux' }, ...Object.keys(AJOUTS).map(k => { const a = partie(k), [t, c] = etiquette(a); return el('button', { onclick: () => { sfx.clic(); a.bloque ? toast(a.bloque) : voir(k); } }, el('b', {}, a.nom), el('small', {}, a.gain), el('em', { class: c }, t)); })),
      el('h3', {}, 'Tout dessiner toi-même'), el('p', { class: 'note' }, 'Tu pousses les murs, tu places chaque tour et chaque maison où tu veux.'), el('button', { class: 'sm', onclick: o.batir }, 'Ouvrir le chantier'), ...bas);
  }
  /** On montre le résultat dans la 3D, sans rien payer. */
  function voir(k) {
    const m = me(); if (m.besieged) return toast('Impossible pendant un siège !', 'bad'); const a = partie(k); if (a.bloque || a.fini) return a.bloque && toast(a.bloque); vu = { ...(a.plan && { plan: a.plan }), ...(k === 'niveau' && { castle: m.castle + 1 }) }; const st = o.stage(); document.body.classList.add('apercu');
    if (a.plan || k === 'niveau') { st.set({ ...m, ...vu }); if (a.plan) st.marque(change(m.plan, a.plan), k !== 'cour'); } else if (k === 'four') { const b = m.plan?.deco.find(d => d[0] === 'boulangerie'); if (b) st.marque([{ x: b[1] * 1.5, z: b[2] * 1.5, l: 5, p: 5, a: 0, h: 5 }], true); }
    const manque = a.prix - m.pts, r = (x, y, z) => el('div', {}, el('span', {}, x), el('b', {}, y), el('i', { ariaLabel: 'devient' }, '→'), el('b', { class: 'ok' }, z));
    open(true, el('h2', {}, a.action), el('p', {}, a.gain), a.faits ? el('div', { class: 'avap quatre' }, ...a.faits.map(f => r(...f))) : a.apres && el('div', { class: 'avap' }, el('span', {}, 'Maintenant'), el('b', {}, a.etat), el('span', {}, 'Après'), el('b', { class: 'ok' }, a.apres)), a.note && el('p', { class: 'note' }, a.note),
      a.brut > a.prix && el('p', { class: 'note' }, a.prix ? `Ça vaut ${pompes(a.brut)}, mais tes matériaux offerts en paient ${a.brut - a.prix}.` : `Rien à payer : tes matériaux offerts suffisent (${a.brut} sur ${m.stock}).`),
      manque > 0 && el('p', { class: 'manque' }, `Il te manque ${pompes(manque)}. Tu en as ${m.pts}, il en faut ${a.prix}.`),
      el('div', { class: 'row' }, manque > 0 ? el('button', { class: 'main', onclick: o.pompes }, 'Faire des pompes') : el('button', { class: 'main', onclick: async e => { e.target.disabled = true; if (await act(a.plan ? 'batir' : k === 'four' ? 'four' : 'agrandir', a.plan ? { plan: a.plan } : {}, k === 'niveau' ? `Ton château devient : ${CASTLES[me().castle + 1].name}.` : 'C’est construit !')) { vu = null; document.body.classList.remove('apercu'); st.marque?.(null); sfx.victoire(); o.liste(); } else e.target.disabled = false; } }, a.prix ? `Construire : ${pompes(a.prix)}` : 'Construire : gratuit'), el('button', { class: 'sm', onclick: () => { sfx.clic(); o.liste(); } }, 'Retour')));
    voir.k = k;
  }
  /** On quitte l'aperçu : le vrai château revient. */
  function fin() { if (!vu) return; vu = null; document.body.classList.remove('apercu'); const st = o.stage(); if (st?.marque) { st.marque(null); if (me() && !st.fort) st.set(me()); } }

  // ---------- Le guide ----------
  const G = document.getElementById('guide'); let plie = false, avant = null;
  const FAIRE = { pompes: o.pompes, chateau: () => o.go('chateau'), four: () => { o.go('chateau'); voir('four'); }, recruter: () => o.go('armee', 'recruter'), echelle: () => o.go('armee', 'siege'), attaquer: o.cible, niveau: () => { o.go('chateau'); voir('niveau'); } };
  function guide() {
    const m = me(), n = m?.guide || 0; if (!m) { G.hidden = true; avant = null; return; } if (avant !== null && n > avant) { toast(n >= MISSIONS.length ? 'Tu sais tout faire, capitaine ! À toi de jouer.' : 'Mission réussie !', 'good'); sfx.piece(); plie = false; } avant = n;
    const M = MISSIONS[n], c = m.castle < CASTLE_MAX && CASTLES[m.castle + 1]; if (!M && !c) { G.hidden = true; return; } G.hidden = false; G.classList.toggle('plie', plie || !M);
    const B = M ? (M.prix ? [Math.min(m.pts, M.prix), M.prix] : M.but?.(m)) : [Math.min(m.pts, c.cost), c.cost], court = M?.prix && m.pts < M.prix, jauge = B && el('div', { class: 'jauge' }, el('i', { style: `width:${B[0] / B[1] * 100}%` }), el('span', {}, `${B[0]} / ${pompes(B[1])}`));
    if (!M) return G.replaceChildren(el('button', { class: 'but', onclick: () => { sfx.clic(); FAIRE.niveau(); } }, el('small', {}, 'Prochain but'), el('b', {}, c.name), jauge)); if (plie) return G.replaceChildren(el('button', { class: 'but', onclick: () => { sfx.clic(); plie = false; guide(); } }, el('small', {}, `Mission ${n + 1} sur ${MISSIONS.length}`), el('b', {}, M.titre)));
    G.replaceChildren(el('small', {}, `Mission ${n + 1} sur ${MISSIONS.length}`), el('button', { class: 'g-x', ariaLabel: 'Réduire la mission', onclick: () => { sfx.clic(); plie = true; guide(); } }, '–'), el('b', {}, M.titre), el('p', {}, M.texte), jauge || '', el('button', { class: 'main', onclick: () => { sfx.clic(); court ? o.pompes() : FAIRE[M.k](); } }, court ? `Faire ${pompes(M.prix - m.pts)}` : M.bouton));
  }
  return { liste, voir, fin, guide, avec: m => vu ? { ...m, ...vu } : m, ouvert: () => !!vu, encore: () => vu && voir(voir.k) };
}
