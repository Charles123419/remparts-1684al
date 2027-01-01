// Les comptes : un pseudo unique et un mot de passe. Le serveur et la démo solo suivent les mêmes règles.
import { no } from './base.js';

export const PASSE_MIN = 6;
/** Deux pseudos qui se ressemblent (Zoé, zoe, « ZOE ») sont le même pseudo. */
export const nameKey = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const pseudoOk = n => typeof n === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} _.'-]{1,17}$/u.test(n.trim());
export const checkPseudo = n => pseudoOk(n) ? n.trim().replace(/\s+/g, ' ') : no('Le pseudo doit faire 2 à 18 lettres ou chiffres.');
export function checkPasse(pass, name = '') {
  if (typeof pass !== 'string' || pass.length < PASSE_MIN) no(`Le mot de passe doit faire au moins ${PASSE_MIN} caractères.`);
  if (pass.length > 100) no('Ce mot de passe est trop long.'); if (nameKey(pass) === nameKey(name)) no('Le mot de passe ne doit pas être ton pseudo.'); return pass.normalize('NFKC');
}
/** Le pseudo est-il pris, par un compte ou par un château de la carte ? */
export const pris = (k, comptes, joueurs) => Object.hasOwn(comptes, k) || Object.values(joueurs).some(p => nameKey(p.name) === k);
/** Trois pseudos libres qui ressemblent à celui qu'on voulait. */
export function idees(name, libre) {
  const n = name.slice(0, 12).trim(), hasard = () => 2 + Math.floor(Math.random() * 97), L = [];
  for (const q of [`${n} 1684`, `Sire ${n}`, `${n}${hasard()}`, `${n} ${hasard()}`, `Cap ${n}`, `${n}${hasard() * 100 + 7}`]) if (L.length < 3 && q.length <= 18 && !L.includes(q) && libre(nameKey(q))) L.push(q);
  return L;
}
export const PRIS = 'Ce pseudo est déjà pris. Choisis-en un autre.', FAUX = 'Pseudo ou mot de passe incorrect.';
