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
class Solo {
  async init() {
    const { Game, GameError } = await import('../shared/engine.js'), { actions } = await import('../shared/actions.js'), { Bots } = await import('../shared/bots.js'); let data = {}; try { data = JSON.parse(localStorage.getItem('remparts-demo') || '{}'); } catch {}
    this.data = data; let q; const keep = () => { try { localStorage.setItem('remparts-demo', JSON.stringify(data)); } catch {} }; addEventListener('pagehide', keep); const save = (k, v) => { if (v === null) delete data[k]; else data[k] = v; clearTimeout(q); q = setTimeout(keep, 300); };
    this.g = new Game({ data, save, bots: { every: [6, 11], notice: 2, first: 4 }, emit: (w, m) => { if (w === null || w === this.id) setTimeout(() => this.on?.(m), 0); } }); this.g.online = this.g.present = id => id === this.id; this.live = () => { this.bots = new Bots(this.g, this.id); }; this.A = actions(this.g); this.E = GameError; this.id = Object.values(this.g.p).find(p => !p.npc && !p.bot)?.id; if (this.id) this.live(); setInterval(() => { this.g.tick(); this.bots?.tick(); }, 100);
  }
  async call(name, b = {}) {
    if (!this.g) await this.init(); const g = this.g, id = this.id; g.sweep();
    if (name === 'inscription' || name === 'connexion') { if (!this.id) { this.id = g.addPlayer(String(b.name || '').trim().slice(0, 18) || 'Capitaine').id; this.live(); } return { me: g.viewMe(this.id) }; }
    if (!id) throw Object.assign(new Error('Choisis un pseudo.'), { status: 401 }); g.voir(id);
    return JSON.parse(JSON.stringify(name === 'sortie' ? {} : this.A[name](id, b)));
  }
  listen(on) { this.on = on; }
  stop() {}
}
export const api = DEMO ? new Solo() : new Online();
