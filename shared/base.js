// Petites vérifications partagées par tout le moteur du monde.
import { UNITS, TYPES } from './rules.js';
export class GameError extends Error {}
export const no = m => { throw new GameError(m); };
export const int = (v, max = 999) => Number.isInteger(v) && v >= 0 && v <= max ? v : no('Nombre invalide.');
export const type = t => Object.hasOwn(UNITS, t) ? t : no('Ce soldat n’existe pas.');
/** Garde seulement des nombres de soldats valables : { soldat: 3, … } */
export const troop = (n, max = 300) => { const o = {}; for (const t of TYPES) { const k = int(n?.[t] ?? 0, max); if (k) o[t] = k; } return o; };
export const s = n => n > 1 ? 's' : '';
export const plain = t => String(t).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
