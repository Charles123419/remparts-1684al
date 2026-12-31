// Sauvegarde : PostgreSQL si DATABASE_URL existe (hébergement), sinon un fichier SQLite local.
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';

/** L'adresse collée peut traîner des guillemets, des espaces ou « psql » devant : on ne garde que l'adresse. */
export const adresse = t => { const s = (t || '').trim(); if (!s) return ''; const u = /postgres(?:ql)?:\/\/[^\s'"]+/.exec(s)?.[0]; if (!u) throw new Error('DATABASE_URL n’est pas une adresse PostgreSQL : elle doit commencer par postgresql://'); return u; };

// Le monde entier vit dans la mémoire d'un seul programme. Quand l'hébergeur en démarre un nouveau avant d'arrêter l'ancien,
// le nouveau prend le relais : l'ancien enregistre ce qu'il lui reste, puis n'écrit plus jamais.
const RELAIS = 'm:maitre', BAT = 2000, VIVANT = 12000;

export async function openStore({ url = process.env.DATABASE_URL || process.env.NETLIFY_DB_URL, file = process.env.DB_FILE || 'data/jeu.db' } = {}) {
  url = adresse(url);
  let readAll, write, close, veille = null, fini = false, perdu = () => {};
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 3 });
    pool.on('error', e => console.error('PostgreSQL :', e.message));
    await pool.query('CREATE TABLE IF NOT EXISTS kv (k text PRIMARY KEY, v jsonb NOT NULL)');
    const moi = randomUUID(), prend = () => pool.query('INSERT INTO kv VALUES ($1, jsonb_build_object(\'id\', $2::text, \'t\', extract(epoch from now()))) ON CONFLICT (k) DO UPDATE SET v=excluded.v', [RELAIS, moi]);
    const avant = (await pool.query('SELECT extract(epoch from now()) - (v->>\'t\')::float8 AS age FROM kv WHERE k=$1', [RELAIS])).rows[0]; await prend(); if (avant && avant.age * 1000 < VIVANT) await new Promise(r => setTimeout(r, BAT + 1500));
    veille = setInterval(async () => {
      try { const r = await pool.query('UPDATE kv SET v=jsonb_set(v, \'{t}\', to_jsonb(extract(epoch from now()))) WHERE k=$1 AND v->>\'id\'=$2', [RELAIS, moi]); if (r.rowCount || fini) return; clearInterval(veille); await flush(); fini = true; dirty.clear(); console.log('Un autre serveur a pris le relais.'); perdu(); }
      catch (e) { console.error('Relais :', e.message); }
    }, BAT); veille.unref();
    readAll = async () => Object.fromEntries((await pool.query('SELECT k, v FROM kv')).rows.map(r => [r.k, r.v]));
    write = async (k, v) => v === null ? pool.query('DELETE FROM kv WHERE k=$1', [k]) : pool.query('INSERT INTO kv VALUES ($1,$2) ON CONFLICT (k) DO UPDATE SET v=$2', [k, v]);
    close = async () => { clearInterval(veille); await pool.query('DELETE FROM kv WHERE k=$1 AND v->>\'id\'=$2', [RELAIS, moi]).catch(() => {}); await pool.end(); };
  } else {
    const { DatabaseSync } = await import('node:sqlite');
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    const db = new DatabaseSync(file); db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    const up = db.prepare('INSERT INTO kv VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v'), del = db.prepare('DELETE FROM kv WHERE k=?');
    readAll = async () => Object.fromEntries(db.prepare('SELECT k, v FROM kv').all().map(r => [r.k, JSON.parse(r.v)]));
    write = async (k, v) => { v === null ? del.run(k) : up.run(k, v); };
    close = async () => db.close();
  }
  // On regroupe les écritures : seule la dernière version de chaque fiche est enregistrée.
  const dirty = new Map(); let busy = null, timer = null;
  const flush = () => busy ??= (async () => {
    try {
      while (dirty.size) { const [k, v] = dirty.entries().next().value; const s = v === null ? null : JSON.stringify(v); await write(k, s); if (dirty.get(k) === v) dirty.delete(k); }
    } catch (e) { console.error('Sauvegarde impossible, nouvel essai :', e.message); timer = setTimeout(() => { timer = null; flush(); }, 3000); }
    finally { busy = null; }
  })();
  return {
    readAll,
    /** f est appelée si un autre programme prend le relais. */
    surRelais(f) { perdu = f; if (fini) f(); },
    save(k, v) { if (fini) return; dirty.set(k, v); timer ??= setTimeout(() => { timer = null; flush(); }, 200); },
    async close() { clearTimeout(timer); for (let i = 0; dirty.size && i < 5; i++) await flush(); await close(); }
  };
}
