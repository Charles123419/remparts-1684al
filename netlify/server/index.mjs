// Le serveur du jeu chez Netlify. Le monde vit en mémoire : il faut un seul exemplaire, jamais deux.
import { onShutdown } from '@netlify/server';
import { createServer } from '../../server/index.js';

export const config = { path: ['/api/*', '/sante'], region: 'fra', size: 'small', scale: { max: 1 } };

if (!process.env.NETLIFY_DB_URL && !process.env.DATABASE_URL) throw new Error('Pas de base de données : active « Database » dans le projet Netlify, puis relance la mise en ligne.');
process.env.TRUST_PROXY = '1';
const jeu = await createServer({ secure: process.env.NETLIFY_DEV !== 'true' });
jeu.server.listen(+process.env.PORT || 3000);
onShutdown(() => jeu.stop());
