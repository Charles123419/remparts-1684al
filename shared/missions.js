// Le guide : une mission après l'autre, pour apprendre à jouer. p = la fiche du joueur.
import { START, CASTLES, FOURS, UNITS, ECHELLE, count, hommes } from './rules.js';
import { depart, prix } from './plan.js';

const DEPART = prix(depart()), HOMMES = count(START.army);
export const MISSIONS = [
  { k: 'pompes', titre: 'Fais 5 pompes', texte: 'Une pompe rapporte une pièce. C’est avec elles que tu paies tout.', bouton: 'Faire des pompes', but: p => [Math.min(5, p.total || 0), 5], ok: p => (p.total || 0) >= 5 },
  { k: 'chateau', titre: 'Améliore ton château', texte: 'Choisis une amélioration, regarde le résultat, puis construis.', bouton: 'Choisir', ok: p => p.castle > 1 || !!p.plan && prix(p.plan) > DEPART },
  { k: 'four', titre: 'Agrandis ta boulangerie', texte: 'Plus de pain, c’est plus de soldats dans ton château.', bouton: 'Voir le four', prix: FOURS[2].cost, ok: p => p.four >= 2 },
  { k: 'recruter', titre: 'Recrute un soldat', texte: 'Le soldat est le moins cher pour commencer.', bouton: 'Recruter', prix: UNITS.soldat.cost, ok: p => hommes(p.army) > HOMMES || p.log.some(e => e.k === 'attaque') },
  { k: 'echelle', titre: 'Achète une échelle', texte: 'Sans échelle ni bélier, tes soldats restent bloqués devant les murs.', bouton: 'Voir les échelles', prix: ECHELLE.cost, ok: p => (p.echelles || 0) > 0 || (p.army.belier || 0) > 0 || p.glory > 0 || p.log.some(e => e.k === 'attaque') },
  { k: 'attaquer', titre: 'Attaque un fort de brigands', texte: 'Emmène tous tes soldats. Si tu gagnes, tu prends leurs pompes.', bouton: 'Trouver un fort', ok: p => p.glory > 0 || p.log.some(e => e.k === 'attaque') },
  { k: 'niveau', titre: `Passe au niveau 2 : ${CASTLES[2].name}`, texte: 'Un domaine plus grand, plus de soldats et des murs plus solides.', bouton: 'Voir', prix: CASTLES[2].cost, ok: p => p.castle >= 2 }
];
/** Avance tant que les missions sont faites ; on ne revient jamais en arrière. Renvoie le numéro de la mission en cours. */
export function avance(p) { let n = p.guide || 0; while (n < MISSIONS.length && MISSIONS[n].ok(p)) n++; return n; }
