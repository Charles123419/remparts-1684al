"""Emballe tout pour le jeu : public/art/troupes.json + troupes.bin + textures webp."""
import numpy as np, json, os, sys; from PIL import Image
O = os.environ['OUT']; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'art'); os.makedirs(D, exist_ok=True); PS = 4.2
G = np.load(O + '/gestes.npz'); H = np.load(O + '/pieces_cheval.npz'); buf = {k: [] for k in 'PNUBWI'}; vo = io = 0; pieces = {}
def ajoute(nom, l, r):
    global vo, io; P, N, U, W, I = (r[k] for k in 'PNUWI'); b = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, b, 1); w /= w.sum(1, keepdims=True); wq = np.round(w * 255).astype(int); wq[:, 0] += 255 - wq.sum(1); n = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); assert np.abs(P).max() < PS, (nom, np.abs(P).max())
    # ordre des sommets selon l'usage : compresse mieux, s'affiche plus vite
    _, first = np.unique(I.ravel(), return_index=True); order = I.ravel()[np.sort(first)]; mp = np.full(len(P), 0); mp[order] = np.arange(len(order)); I = mp[I]; P, U, b, wq, n = (x[order] for x in (P, U, b, wq, n))
    buf['P'].append(np.round(P / PS * 32767).astype('<i2')); buf['N'].append(np.hstack([np.round(n * 127), np.zeros((len(n), 1))]).astype('i1')); buf['U'].append(np.round(np.clip(U, 0, 1) * 65535).astype('<u2')); buf['B'].append(b.astype('u1')); buf['W'].append(wq.astype('u1')); buf['I'].append(I.astype('<u2').ravel()); pieces.setdefault(nom, {})[l] = [vo, len(P), io, I.size]; vo += len(P); io += I.size
for f in ('hommes', 'tetes', 'cheval', 'engins'):
    Z = np.load(f'{O}/pieces_{f}.npz')
    for k in Z.files:
        if k.endswith('|I'): n, l, _ = k.split('|'); ajoute(n, int(l), {q: Z[f'{n}|{l}|{q}'] for q in 'PNUWI'})
sec = {}; out = b''
def met(n, a): global out; out += b'\0' * (-len(out) % 4); sec[n] = [len(out), a.size]; out += a.tobytes()
for k in 'PNUBWI': met(k, np.concatenate(buf[k]))
for n, Z in (('h', G), ('c', H)): met(n + 'Q', np.round(Z['Q'] * 32767).astype('<i2')); met(n + 'P', np.round(np.clip(Z['P'], -7.9, 7.9) * 4096).astype('<i2'))
c = np.load(O + '/corps_mur.npz')
json.dump(dict(echelle=PS, sections=sec, pieces=pieces, h=dict(os=[*c['bones'].tolist(), 'arme', 'arme2'], joints=np.round(c['J'], 4).tolist(), parent=[int(x) for x in c['parent']], clips=json.loads(str(G['meta']))), c=dict(os=H['os'].tolist(), clips=json.loads(str(H['meta'])), siege=np.round(H['siege'], 4).tolist())), open(D + '/troupes.json', 'w'), separators=(',', ':')); open(D + '/troupes.bin', 'wb').write(out)
if 'gestes' in sys.argv: print('gestes', len(out) // 1024, 'Ko'); sys.exit()   # seulement les formes et les gestes
def tex(src, dst, q, alpha=None, size=None):
    im = Image.open(f'{O}/{src}.png')
    if alpha: im = im.convert('RGBA'); a = im.split()[3].point(alpha); im.putalpha(a)
    else: im = im.convert('RGB')
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(f'{D}/{dst}.webp', quality=q, method=6, exact=True, alpha_quality=80); print(dst, os.path.getsize(f'{D}/{dst}.webp') // 1024, 'Ko')
for n in ('hommes', 'engins'): tex(n + '_c', n + '_c', 84, lambda v: 128 + v // 2)
tex('tetes_c', 'tetes_c', 86, lambda v: v // 2); tex('cheval_c', 'cheval_c', 84, lambda v: v)
for n in ('hommes', 'engins', 'cheval'): tex(n + '_o', n + '_o', 72, size=(1024, 512) if n == 'cheval' else None); tex(n + '_n', n + '_n', 84)
print('géométrie', len(out) // 1024, 'Ko', 'sommets', vo, 'triangles', io // 3)
