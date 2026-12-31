// Le petit programme (cloudflared, de Cloudflare) qui relie cet ordinateur à une adresse internet.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const V = '2026.12.2', D = `https://github.com/cloudflare/cloudflared/releases/download/${V}/`;
const TUNNEL = {
  'win32-x64': ['cloudflared-windows-amd64.exe', '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'], 'win32-arm64': ['cloudflared-windows-amd64.exe', '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'],
  'darwin-arm64': ['cloudflared-darwin-arm64.tgz', '9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3'], 'darwin-x64': ['cloudflared-darwin-amd64.tgz', 'f64432dc7b116f78f70853900cc2bb2fd8bc2d9b38acd704b23dcdce2cacfa97'],
  'linux-x64': ['cloudflared-linux-amd64', '758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2']
};

/** Télécharge une seule fois le petit programme qui fabrique le lien, et vérifie que c'est exactement le bon fichier. */
export async function outil(OUTILS, info = () => {}, dis = () => {}) {
  const T = TUNNEL[`${process.platform}-${process.arch}`]; if (!T) throw new Error('Cet ordinateur ne sait pas créer de lien.');
  const exe = join(OUTILS, `tunnel-${V}${process.platform === 'win32' ? '.exe' : ''}`); if (existsSync(exe)) return exe;
  mkdirSync(OUTILS, { recursive: true }); dis('Première fois : je télécharge l’outil du lien (environ 50 Mo)…');
  const r = await fetch(D + T[0]); if (!r.ok) throw new Error('Téléchargement impossible (' + r.status + ').');
  const total = +r.headers.get('content-length') || 0, L = []; let n = 0; for await (const c of r.body) { L.push(c); n += c.length; if (total) info(`Je télécharge l’outil du lien : ${Math.floor(n / total * 100)} %`); }
  const buf = Buffer.concat(L); if (createHash('sha256').update(buf).digest('hex') !== T[1]) throw new Error('Le fichier téléchargé est abîmé.');
  const tmp = join(OUTILS, T[0] + '.tmp'); writeFileSync(tmp, buf);
  if (T[0].endsWith('.tgz')) { if (spawnSync('tar', ['-xzf', tmp, '-C', OUTILS]).status) throw new Error('Impossible d’ouvrir l’outil du lien.'); rmSync(tmp); renameSync(join(OUTILS, 'cloudflared'), exe); } else renameSync(tmp, exe);
  if (process.platform !== 'win32') chmodSync(exe, 0o755); return exe;
}
