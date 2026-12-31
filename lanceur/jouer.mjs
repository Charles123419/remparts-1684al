// Le jeu à la maison : démarre le serveur sur cet ordinateur, puis crée un lien internet pour les amis.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server/index.js';
import { outil } from './outil.mjs';

const ICI = dirname(fileURLToPath(import.meta.url)), RACINE = join(ICI, '..'), OUTILS = join(RACINE, 'outils');
const dis = t => console.log('  ' + t), etat = { etat: 'prepare', lien: null, info: 'Je prépare le lien…' };
const change = (e, info, lien = null) => { Object.assign(etat, { etat: e, info, lien }); };
const attend = ms => new Promise(r => setTimeout(r, ms));
const ouvre = url => { if (process.env.REMPARTS_SANS_NAVIGATEUR) return; const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; spawn(c, a, { stdio: 'ignore' }).on('error', () => {}); };

let enfant = null, fini = false;
/** Garde un lien ouvert : s'il se coupe, on en refait un. */
async function tunnel(port) {
  for (let essai = 0; !fini; essai++) {
    try {
      const exe = process.env.REMPARTS_TUNNEL || await outil(OUTILS, t => { change('prepare', t); }, dis), vide = join(OUTILS, 'vide.yml'); mkdirSync(OUTILS, { recursive: true }); writeFileSync(vide, ''); change('prepare', 'Je crée le lien…');
      await new Promise(ok => {
        let lien = null, tout = ''; enfant = spawn(exe, ['tunnel', '--config', vide, '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
        const lis = b => {
          tout = (tout + b).slice(-6000); lien ??= /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(tout)?.[0] || null;
          if (lien && etat.lien !== lien && /Registered tunnel connection/.test(tout)) { essai = 0; change('pret', 'Le lien marche !', lien); console.log(`\n  LE LIEN POUR TES AMIS :\n\n      ${lien}\n\n  Il marche tant que cette fenêtre reste ouverte.\n`); }
        };
        enfant.stdout.on('data', lis); enfant.stderr.on('data', lis); enfant.on('error', e => { dis(e.message); ok(); }); enfant.on('exit', () => ok());
      });
    } catch (e) { dis('Souci avec le lien : ' + e.message); }
    if (fini) return; change('coupe', 'Le lien est coupé. Vérifie ton internet, je réessaie tout seul…'); dis('Le lien est coupé, je réessaie…'); await attend(Math.min(60, 4 * 2 ** Math.min(essai, 4)) * 1000);
  }
}

console.log('\n  REMPARTS 1684\n  -------------\n'); process.env.TRUST_PROXY = '1';
let port = +process.env.PORT || 1684, s;
const pris = async p => { try { return (await (await fetch(`http://127.0.0.1:${p}/sante`, { signal: AbortSignal.timeout(1500) })).json()).jeu === 'remparts-1684'; } catch { return false; } };
if (await pris(port)) { dis('Le jeu est déjà lancé dans une autre fenêtre.'); ouvre(`http://localhost:${port}/partage`); await attend(1500); process.exit(0); }
s = await createServer({ url: '', file: join(RACINE, 'data', 'jeu.db'), secure: false, partage: { page: readFileSync(join(ICI, 'partage.html'), 'utf8'), etat: () => etat } });
for (let i = 0; ; i++) try { await new Promise((ok, ko) => { s.server.once('error', ko); s.server.listen(port, '127.0.0.1', () => { s.server.off('error', ko); ok(); }); }); break; } catch (e) { if (i > 20) throw e; port++; }
const ici = `http://localhost:${port}`; dis(`Le jeu tourne sur cet ordinateur : ${ici}`); dis('Garde cette fenêtre ouverte pendant que vous jouez. Pour tout arrêter, ferme-la.\n'); ouvre(ici + '/partage');
const arrete = async () => { if (fini) return; fini = true; enfant?.kill(); await s.stop(); process.exit(0); };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, arrete);
tunnel(port);
