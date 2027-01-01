// Deux façons de jouer : en ligne (serveur partagé) ou démo solo (tout dans le navigateur).
export const DEMO = !!window.REMPARTS_DEMO;

class Online {
  // L'hébergement gratuit compte les heures : une page où il se passe quelque chose garde le serveur éveillé, une page oubliée le laisse dormir.
  constructor() {
    this.on = () => {}; this.vu = Date.now(); this.dort = null; const la = () => { this.vu = Date.now(); if (this.dort && !document.hidden) { const on = this.dort; this.dort = null; this.listen(on, true); } };
    for (const e of ['pointerdown', 'keydown', 'wheel', 'visibilitychange']) globalThis.addEventListener?.(e, la, { capture: true, passive: true });
    setInterval(() => { if (!this.flux) return; if (Date.now() - this.vu > (document.hidden ? 4 : 12) * 60e3) { this.dort = this.flux.on; this.stop(); } else if (Date.now() - (this.ping || 0) > 4 * 60e3) { this.ping = Date.now(); fetch('/sante').catch(() => {}); } }, 20e3).unref?.();
  }
  async call(name, body = {}) {
    if (/^(pompes|seance|ordres|direct-ordres)$/.test(name)) this.vu = Date.now();
    let r; try { r = await fetch('/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' }); } catch { throw Object.assign(new Error('Pas de connexion au serveur.'), { net: true }); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Le serveur ne répond pas bien.'), { status: r.status, net: r.status >= 500 }); return j;
  }
  listen(on, encore = false) {
    this.stop(); this.dort = null; const moi = this.flux = { on }; let first = !encore, es;
    const ouvert = () => { if (!first) { on({ t: 'carte', again: true }); on({ t: 'clan' }); } on({ t: 'ouvert' }); first = false; };
    // Certains réseaux gardent les messages du direct pour eux : sans « bonjour » au bout de 5 secondes, on passe à la relève.
    const w = setTimeout(() => { es.close(); this.releve(moi, on, ouvert); }, 5000);
    es = this.es = new EventSource('/api/direct'); es.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'bonjour') { clearTimeout(w); ouvert(); } else on(m); }; moi.fin = () => { clearTimeout(w); clearTimeout(moi.re); es.close(); };
    es.onerror = () => { if (es.readyState === 2 && this.flux === moi) { clearTimeout(w); moi.re = setTimeout(() => this.flux === moi && this.listen(on, true), 3000); } };   // refusé pendant un redémarrage : on revient
  }
  /** Demande les nouvelles en boucle : chaque réponse arrive dès qu'il se passe quelque chose. */
  async releve(moi, on, ouvert) {
    let f = '', n = 0;
    while (this.flux === moi) try {
      const r = await this.call('suite', { f, n }); if (this.flux !== moi) return; if (r.f !== f) { f = r.f; n = 0; ouvert(); }
      for (const [k, m] of r.m) if (k > n) { n = k; try { on(m); } catch (e) { console.error(e); } }
    } catch (e) { if (e.status === 401) return; await new Promise(q => setTimeout(q, 2000)); }
  }
  stop() { this.flux?.fin(); this.flux = null; }
}
// En solo, le mot de passe ne quitte pas l'appareil : on n'en garde qu'une empreinte.
const hexa = u => [...new Uint8Array(u)].map(x => x.toString(16).padStart(2, '0')).join('');
async function scelle(pass, salt = hexa(crypto.getRandomValues(new Uint8Array(16)))) {
  const C = globalThis.crypto.subtle, e = new TextEncoder(); if (!C) return { salt, hash: '' };   // vieux navigateur : pas d'empreinte possible, le mot de passe n'est pas vérifié
  return { salt, hash: hexa(await C.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode(salt), iterations: 120000 }, await C.importKey('raw', e.encode(pass), 'PBKDF2', false, ['deriveBits']), 256)) };
}
class Solo {
  async init() {
    const { Game, GameError } = await import('../shared/engine.js'), { actions } = await import('../shared/actions.js'), { Bots } = await import('../shared/bots.js'); let data = {}; try { data = JSON.parse(localStorage.getItem('remparts-demo') || '{}'); } catch {}
    this.data = data; this.C = await import('../shared/comptes.js'); this.comptes = {}; for (const k in data) if (k.startsWith('a:')) this.comptes[k.slice(2)] = data[k]; let q; const keep = () => { try { localStorage.setItem('remparts-demo', JSON.stringify(data)); } catch {} }; addEventListener('pagehide', keep); const save = (k, v) => { if (v === null) delete data[k]; else data[k] = v; clearTimeout(q); q = setTimeout(keep, 300); };
    this.g = new Game({ data, save, bots: { every: [6, 11], notice: 2, first: 4 }, emit: (w, m) => { if (w === null || w === this.id) setTimeout(() => this.on?.(m), 0); } }); this.g.online = this.g.present = id => id === this.id; this.live = () => { this.bots = new Bots(this.g, this.id); }; this.A = actions(this.g); this.E = GameError; this.save = save;
    // Une partie commencée avant les mots de passe s'ouvre toute seule ; ensuite, c'est le compte connecté qui compte.
    const moi = data['s:moi']?.id ?? (Object.keys(this.comptes).length ? null : Object.values(this.g.p).find(p => !p.npc && !p.bot)?.id); if (this.g.p[moi]) { this.id = moi; this.live(); } setInterval(() => { this.g.tick(); this.bots?.tick(); }, 100);
  }
  async call(name, b = {}) {
    if (!this.g) await this.init(); const g = this.g, id = this.id; g.sweep();
    const { checkPseudo, checkPasse, nameKey, pris, idees, PRIS, FAUX } = this.C, rate = m => { throw new this.E(m); }, libre = k => !pris(k, this.comptes, g.p), fiche = () => ({ me: g.viewMe(this.id), compte: { mdp: Object.values(this.comptes).some(c => c.id === this.id) } });
    const range = async (k, id, pass) => this.save('a:' + k, this.comptes[k] = { id, ...await scelle(pass) }), entre = id => { this.id = id; this.save('s:moi', { id }); this.live(); return JSON.parse(JSON.stringify(fiche())); };
    if (name === 'libre') { const n = checkPseudo(b.name); return libre(nameKey(n)) ? { libre: true } : { libre: false, idees: idees(n, libre) }; }
    if (name === 'inscription') { const n = checkPseudo(b.name), k = nameKey(n); if (!libre(k)) rate(PRIS); const m = checkPasse(b.pass, n), p = g.addPlayer(n); await range(k, p.id, m); return entre(p.id); }
    if (name === 'connexion') { const k = nameKey(String(b.name || '')), c = Object.hasOwn(this.comptes, k) && this.comptes[k]; if (!c || !g.p[c.id] || (await scelle(String(b.pass || '').normalize('NFKC'), c.salt)).hash !== c.hash) rate(FAUX); return entre(c.id); }
    if (!id) throw Object.assign(new Error('Choisis un pseudo.'), { status: 401 }); g.voir(id);
    if (name === 'motdepasse') { await range(Object.keys(this.comptes).find(k => this.comptes[k].id === id) || nameKey(g.p[id].name), id, checkPasse(b.pass, g.p[id].name)); this.save('s:moi', { id }); return JSON.parse(JSON.stringify(fiche())); }
    if (name === 'sortie') { this.id = this.bots = null; this.save('s:moi', { id: null }); return {}; } if (name === 'moi') return JSON.parse(JSON.stringify(fiche()));
    return JSON.parse(JSON.stringify(this.A[name](id, b)));
  }
  listen(on) { this.on = on; }
  stop() {}
}
export const api = DEMO ? new Solo() : new Online();
