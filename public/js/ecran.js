// Le grand écran : le jeu prend tout l'écran de l'appareil. Touche F, bouton en haut, ou menu ; Échap pour en sortir.
const D = document, actif = () => D.fullscreenElement || D.webkitFullscreenElement || null;
/** L'iPhone ne sait pas le faire pour un jeu ; un cadre fermé (certains sites) peut aussi l'interdire. */
export const peutGrand = () => !!(D.fullscreenEnabled ?? D.webkitFullscreenEnabled), estGrand = () => !!actif();
export async function grandEcran() {
  const r = D.documentElement;
  try { if (actif()) await (D.exitFullscreen || D.webkitExitFullscreen).call(D); else await (r.requestFullscreen || r.webkitRequestFullscreen).call(r, { navigationUI: 'hide' }); return true; } catch { return false; }
}
const DEHORS = 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', DEDANS = 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5';
/** Un petit bouton carré, toujours à jour (même quand on sort avec Échap). `rate` : ce qu'on fait si l'appareil refuse. */
export function boutonEcran(rate, classe = 'sm ecran') {
  const b = D.createElement('button'); b.type = 'button'; b.className = classe; b.hidden = !peutGrand(); b.onclick = async () => { if (!await grandEcran()) rate?.(); }; habille(b); return b;
}
function habille(b) { const t = estGrand() ? 'Quitter le grand écran' : 'Grand écran'; b.title = t + ' (touche F)'; b.setAttribute('aria-label', t); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${estGrand() ? DEDANS : DEHORS}"/></svg>`; }
const suit = () => { for (const b of D.querySelectorAll('.ecran')) habille(b); for (const b of D.querySelectorAll('[data-grand]')) b.textContent = estGrand() ? 'Quitter le grand écran' : 'Grand écran'; };
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) D.addEventListener(e, suit);
addEventListener('keydown', e => { if (e.key?.toLowerCase() === 'f' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input,select,textarea') && peutGrand()) grandEcran(); });
