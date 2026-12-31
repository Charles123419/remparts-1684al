import test from 'node:test';
import assert from 'node:assert/strict';
import { PushupCounter, angleAt } from '../public/js/pushup.js';

// Squelette simplifié : a = angle du coude, plank = allongé ou debout
function body(a, { plank = true, vis = 1, hands = true } = {}) {
  const w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: vis })), r = a / 2 * Math.PI / 180, L = 2 * .28 * Math.sin(r), out = .28 * Math.cos(r);
  for (const [sh, el, wr, hip, z] of [[11, 13, 15, 23, .18], [12, 14, 16, 24, -.18]]) { const set = (i, x, y) => Object.assign(w[i], { x, y, z }); if (plank) { set(sh, 0, -L); set(el, out, -L / 2); set(wr, 0, hands ? 0 : -2 * L); set(hip, .5, -L * .7); } else { set(sh, 0, -1.4); set(el, out, -1.4 + L / 2); set(wr, 0, -1.4 + L); set(hip, 0, -.9); } }
  return w;
}
const run = (c, seq, t0 = 0, o) => { let t = t0, s; for (const a of seq) { const b = body(a, o); s = c.update(b, b, t); t += 40; } return { t, s }; };
const move = (n, ms, lo = 70, hi = 168) => Array.from({ length: n * Math.round(ms / 40) }, (_, i) => hi - (hi - lo) * (.5 - .5 * Math.cos(i / Math.round(ms / 40) * 2 * Math.PI))), up = Array(12).fill(168);

test('angle du coude', () => { assert.equal(Math.round(angleAt({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })), 90); });
test('compte 10 vraies pompes', () => { const c = new PushupCounter(); run(c, [...up, ...move(10, 1600), ...up]); assert.equal(c.count, 10); });
test('les demi-pompes ne comptent pas', () => { const c = new PushupCounter(); run(c, [...up, ...move(6, 1400, 125), ...up]); assert.equal(c.count, 0); });
test('plier les bras debout ne compte pas', () => { const c = new PushupCounter(); run(c, [...up, ...move(6, 1400), ...up], 0, { plank: false }); assert.equal(c.count, 0); });
test('mains en l’air ou bras cachés : rien', () => { for (const o of [{ hands: false }, { vis: .2 }]) { const c = new PushupCounter(); run(c, [...up, ...move(4, 1400), ...up], 0, o); assert.equal(c.count, 0); } });
test('tremblements autour du haut : rien', () => { const c = new PushupCounter(); run(c, Array.from({ length: 300 }, (_, i) => 145 + (i % 2 ? 12 : -12))); assert.equal(c.count, 0); });
test('personne à l’écran : ne plante pas', () => { const c = new PushupCounter(); assert.equal(c.update(undefined, undefined, 0).why, 'absent'); });
