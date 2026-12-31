// Deux façons de jouer : en ligne (serveur partagé) ou démo solo (tout dans le navigateur).
export const DEMO = !!window.REMPARTS_DEMO;

class Online {
  constructor() { this.on = () => {}; }
  async call(name, body = {}) {
    let r; try { r = await fetch('/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' }); } catch { throw Object.assign(new Error('Pas de connexion au serveur.'), { net: true }); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Le serveur ne répond pas bien.'), { status: r.status, net: r.status >= 500 }); return j;
  }
  listen(on) { this.es?.close(); this.es = new EventSource('/api/direct'); let first = true; this.es.onmessage = e => on(JSON.parse(e.data)); this.es.onopen = () => { if (!first) { on({ t: 'carte', again: true }); on({ t: 'clan' }); } on({ t: 'ouvert' }); first = false; }; }
  stop() { this.es?.close(); }
}
class Solo {
  async init() {
    const { Game, GameError } = await import('../shared/engine.js'), { actions } = await import('../shared/actions.js'), { Bots } = await import('../shared/bots.js'); let data = {}; try { data = JSON.parse(localStorage.getItem('remparts-demo') || '{}'); } catch {}
    this.data = data; let q; const keep = () => { try { localStorage.setItem('remparts-demo', JSON.stringify(data)); } catch {} }; addEventListener('pagehide', keep); const save = (k, v) => { if (v === null) delete data[k]; else data[k] = v; clearTimeout(q); q = setTimeout(keep, 300); };
    this.g = new Game({ data, save, bots: { every: [6, 11], notice: 2, first: 4 }, emit: (w, m) => { if (w === null || w === this.id) setTimeout(() => this.on?.(m), 0); } }); this.g.online = id => id === this.id; this.live = () => { this.bots = new Bots(this.g, this.id); }; this.A = actions(this.g); this.E = GameError; this.id = Object.values(this.g.p).find(p => !p.npc && !p.bot)?.id; if (this.id) this.live(); setInterval(() => { this.g.tick(); this.bots?.tick(); }, 100);
  }
  async call(name, b = {}) {
    if (!this.g) await this.init(); const g = this.g, id = this.id; g.sweep();
    if (name === 'inscription' || name === 'connexion') { if (!this.id) { this.id = g.addPlayer(String(b.name || '').trim().slice(0, 18) || 'Capitaine').id; this.live(); } return { me: g.viewMe(this.id) }; }
    if (!id) throw Object.assign(new Error('Choisis un pseudo.'), { status: 401 });
    return JSON.parse(JSON.stringify(name === 'sortie' ? {} : this.A[name](id, b)));
  }
  listen(on) { this.on = on; }
  stop() {}
}
export const api = DEMO ? new Solo() : new Online();
