// La musique du jeu, jouée par le navigateur (aucun fichier) : deux airs du XVIIe siècle, libres de droits.
// Au château et sur la carte : le Canon de Pachelbel (vers 1680). À la bataille et pendant les pompes : La Folia.
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = n => 12 * (+n.at(-1) + 1) + N[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0), hz = n => 440 * 2 ** ((midi(n) - 69) / 12);
/** « F#5:2 E5 » : note:durée en temps ; sans durée, la même que la note d'avant ; « -:1 » = silence. */
function lis(txt, at = 0) { let d = 1; const o = []; for (const w of txt.trim().split(/\s+/)) { const [n, q] = w.split(':'); if (q) d = +q; if (n !== '-') o.push([at, d, n]); at += d; } return o; }

// ---------- Les instruments ----------
function env(g, t, a, v, d, r) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, d - r)); g.gain.linearRampToValueAtTime(.0001, t + Math.max(a, d - r) + r); }
const osc = (ac, type, f, t, end, to, det = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; };
const VOIX = {
  clavecin(ac, to, f, t, d, v) { const g = ac.createGain(), h = ac.createBiquadFilter(), l = Math.min(2.2, .7 + 180 / f); h.type = 'lowpass'; h.frequency.setValueAtTime(Math.min(9000, f * 14), t); h.frequency.exponentialRampToValueAtTime(Math.max(500, f * 3), t + l); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + l); h.connect(g).connect(to); osc(ac, 'sawtooth', f, t, t + l, h); osc(ac, 'square', f * 2, t, t + l * .6, h, 3); },
  flute(ac, to, f, t, d, v) { const g = ac.createGain(); env(g, t, .06, v, d * .97, .1); g.connect(to); const end = t + d + .1, o = osc(ac, 'triangle', f, t, end, g), w = ac.createGain(); w.gain.setValueAtTime(0, t); w.gain.linearRampToValueAtTime(f * .006, t + Math.min(.6, d)); w.connect(o.frequency); osc(ac, 'sine', 5.1, t, end, w); const q = ac.createGain(); q.gain.value = .18; q.connect(g); osc(ac, 'sine', f * 2, t, end, q); },
  cordes(ac, to, f, t, d, v) { const g = ac.createGain(), l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = Math.min(3200, f * 5 + 250); l.Q.value = .4; env(g, t, Math.min(.16, d * .3), v, d, Math.min(.2, d * .3)); l.connect(g).connect(to); for (const c of [-6, 5]) osc(ac, 'sawtooth', f, t, t + d + .1, l, c); },
  cuivre(ac, to, f, t, d, v) { const g = ac.createGain(), l = ac.createBiquadFilter(); l.type = 'lowpass'; l.Q.value = 1.2; l.frequency.setValueAtTime(f * 1.5, t); l.frequency.linearRampToValueAtTime(f * 6, t + .07); l.frequency.linearRampToValueAtTime(f * 3, t + d); env(g, t, .035, v, d * .92, .07); l.connect(g).connect(to); for (const c of [-4, 4]) osc(ac, 'sawtooth', f, t, t + d + .1, l, c); }
};
function peau(ac, to, bruit, t, v, grave) { const g = ac.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + (grave ? .34 : .16)); g.connect(to); const o = osc(ac, 'sine', grave ? 118 : 205, t, t + .36, g); o.frequency.exponentialRampToValueAtTime(grave ? 54 : 130, t + .14); const s = ac.createBufferSource(), b = ac.createBiquadFilter(), n = ac.createGain(); s.buffer = bruit; b.type = 'bandpass'; b.frequency.value = grave ? 380 : 2300; b.Q.value = .7; n.gain.setValueAtTime(v * (grave ? .4 : .7), t); n.gain.exponentialRampToValueAtTime(.001, t + (grave ? .08 : .13)); s.connect(b).connect(n).connect(to); s.start(t, (t * 7.3) % .7, .16); }

// ---------- Les airs ----------
const CANON = [['D3', 'D4 F#4 A4'], ['A2', 'C#4 E4 A4'], ['B2', 'D4 F#4 B4'], ['F#2', 'C#4 F#4 A4'], ['G2', 'B3 D4 G4'], ['D2', 'A3 D4 F#4'], ['G2', 'B3 D4 G4'], ['A2', 'C#4 E4 A4']];
const CHANT = ['F#5:2 E5 D5 C#5 B4 A4 B4 C#5', 'D5:2 C#5 B4 A4 G4 F#4 G4 E4', 'D4:1 F#4 A4 G4 F#4 D4 F#4 E4 D4 B3 D4 A4 G4 B4 A4 G4', 'F#4:1 D4 E4 C#5 D5 F#5 A5 A4 B4 G4 A4 F#4 D4 D5 D5:1.5 C#5:.5',
  'D5:.5 C#5 D5 D4 C#4 A4 E4 F#4 D4 D5 C#5 B4 C#5 F#5 A5 B5 G5 F#5 E5 G5 F#5 E5 D5 C#5 B4 A4 G4 F#4 E4 G4 F#4 E4'];
/** Un tour = 8 accords de 2 temps. [voix principale, deuxième voix, arpèges ?] */
const TOURS = [[null, null, 1], [0, null, 1], [1, 0, 1], [2, 1, 0], [3, 0, 1], [4, 1, 0], [2, 0, 1], [0, null, 1], [null, null, 1]];
function calme() {
  const L = []; let at = 0; for (const [a, b, arp] of TOURS) {
    CANON.forEach(([bas, ac], i) => { const t = at + i * 2; L.push(['cordes', t, 2, bas, .15]); const h = ac.split(' '); (arp ? [0, 1, 2, 1] : [0, 2]).forEach((k, j, q) => L.push(['clavecin', t + j * 2 / q.length, 1, h[k], .1])); L.push(['clavecin', t, 2, bas, .09]); });
    if (a !== null) for (const [t, d, n] of lis(CHANT[a], at)) L.push(['flute', t, d, n, .17]); if (b !== null) for (const [t, d, n] of lis(CHANT[b], at)) L.push(['cordes', t, d, n, .06]); at += 16;
  } L.push(['cordes', at, 4, 'D2', .15], ['clavecin', at, 4, 'D3', .1], ['clavecin', at + .08, 4, 'F#4', .1], ['clavecin', at + .16, 4, 'A4', .1], ['flute', at, 4, 'D5', .15]); return { L, fin: at + 6, temps: .92, pause: 26 };
}
const FOLIA = [['D', 'F4 A4'], ['A', 'E4 A4'], ['D', 'F4 A4'], ['C', 'E4 G4'], ['F', 'F4 A4'], ['C', 'E4 G4'], ['D', 'F4 A4'], ['A', 'E4 A4'], ['D', 'F4 A4'], ['A', 'E4 A4'], ['D', 'F4 A4'], ['C', 'E4 G4'], ['F', 'F4 A4'], ['C', 'E4 G4'], ['A', 'E4 A4'], ['D', 'F4 A4']];
const AIR = 'D4:1 D4:1.5 E4:.5 C#4:1 C#4:2 D4:1 D4:1.5 E4:.5 E4:1 E4:2 F4:1 F4:1.5 G4:.5 E4:1 E4:2 D4:1 D4:1.5 E4:.5 C#4:1 C#4:2 D4:1 D4:1.5 E4:.5 C#4:1 C#4:2 D4:1 D4:1.5 E4:.5 E4:1 E4:2 F4:1 F4:1.5 G4:.5 E4:1 E4:2 D4:1 C#4:1.5 D4:.5 D4:3';
const VIF = 'D5:.5 A4 F4 A4 D5 E5 C#5 A4 E4 A4 C#5 E5 D5 A4 F4 A4 D5 F5 E5 C5 G4 C5 E5 G5 F5 C5 A4 C5 F5 A5 G5 E5 C5 E5 G5 E5 F5 D5 A4 D5 F5 D5 E5 C#5 A4 C#5 E5 C#5 D5 A4 F4 A4 D5 E5 C#5 A4 E4 A4 C#5 E5 D5 A4 F4 A4 D5 F5 E5 C5 G4 C5 E5 G5 F5 C5 A4 C5 F5 A5 G5 E5 C5 E5 G5 E5 F5 E5 D5 C#5 D5 E5 D5:3';
const haut = (n, k) => n.slice(0, -1) + (+n.at(-1) + k);
function combat() {
  const L = []; let at = 0; for (const tour of [0, 1, 2, 3, 1]) {
    FOLIA.forEach(([bas, ac], i) => { const t = at + i * 3; L.push(['cordes', t, tour ? 1 : 3, bas + 2, .2]); if (tour) L.push(['cordes', t + 1, 1, bas + 2, .14], ['cordes', t + 2, 1, bas + 2, .14]); for (const n of ac.split(' ')) if (tour % 2) for (const j of [0, 1, 1.5, 2]) L.push(['cordes', t + j, .45, n, .05]); else L.push(['cordes', t, 2.9, n, .05]);
      L.push(['grave', t, 0, 0, .5]); if (tour) { L.push(['caisse', t + 1, 0, 0, .22], ['caisse', t + 2, 0, 0, .22]); if (i % 2) for (const j of [1.5, 2.33, 2.66]) L.push(['caisse', t + j, 0, 0, .13]); } if (i % 4 === 3) L.push(['grave', t + 2.5, 0, 0, .35]); });
    for (const [t, d, n] of lis(AIR, at)) if (tour !== 2) { L.push(['cuivre', t, d, n, tour ? .1 : .07]); if (tour === 3) L.push(['cuivre', t, d, haut(n, 1), .055]); } if (tour >= 2) for (const [t, d, n] of lis(VIF, at)) L.push([tour === 2 ? 'clavecin' : 'flute', t, d, n, tour === 2 ? .15 : .1]); at += 48;
  } return { L, fin: at, temps: .46, pause: 0 };
}
const AIRS = { calme, combat }, prets = {};
export const air = k => prets[k] ??= (() => { const A = AIRS[k](); A.L.sort((a, b) => a[1] - b[1]); return A; })();
export function note(ac, to, bruit, [v, , d, n, f], t, temps) { if (v === 'grave' || v === 'caisse') peau(ac, to, bruit, t, f, v === 'grave'); else VOIX[v](ac, to, hz(n), t, d * temps, f); }

// ---------- Le chef d'orchestre ----------
/** jouer(k) change d'air en douceur ; null = silence. */
export function orchestre(ac, sortie, bruit) {
  let k = null, A, g, i = 0, t0 = 0;
  const lance = q => { if (g) { const o = g; o.gain.cancelScheduledValues(ac.currentTime); o.gain.setTargetAtTime(0, ac.currentTime, .5); setTimeout(() => o.disconnect(), 4000); g = null; } k = q; if (!q) return; A = air(q); g = ac.createGain(); g.gain.value = 1; g.connect(sortie); i = 0; t0 = ac.currentTime + (q === 'calme' ? 1.2 : .3); };
  setInterval(() => { if (!k || ac.state !== 'running') return; const now = ac.currentTime; if (i < A.L.length && t0 + A.L[i][1] * A.temps < now - 1) { t0 = now + .2 - A.L[i][1] * A.temps; }   // la page était en veille : on reprend où on en était
    while (i < A.L.length && t0 + A.L[i][1] * A.temps < now + .6) { const e = A.L[i++]; note(ac, g, bruit, e, Math.max(now, t0 + e[1] * A.temps), A.temps); } if (i >= A.L.length && now > t0 + A.fin * A.temps - .6) { i = 0; t0 += A.fin * A.temps + A.pause; } }, 200);
  return { jouer: q => { if (q !== k) lance(q); } };
}
