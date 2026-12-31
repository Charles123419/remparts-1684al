"""Matières du décor (pierre de taille, moellons, ardoise, tuile, bois, crépi, sols) et ciel, à partir de photos libres (CC0) et des sols de 0 A.D. (CC-BY-SA 3.0)."""
import numpy as np, os, sys; from PIL import Image; from scipy.ndimage import gaussian_filter as G, map_coordinates
A = os.environ['ASSETS']; O = os.environ['OUT']; E = A + '/n_enviropacks/package/asset/'; T = A + '/oad/binaries/data/mods/public/art/textures/terrain/types/temperate/'; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'art'); N = 1024; rng = np.random.default_rng(8)
def im(f, s=N): return np.asarray(Image.open(f).convert('RGB').resize((s, s), Image.LANCZOS), 'f4') / 255
def save(n, a, q=82): Image.fromarray((a.clip(0, 1) * 255 + .5).astype('u1')).save(f'{D}/{n}.webp', quality=q, method=6); print(n, os.path.getsize(f'{D}/{n}.webp') // 1024, 'Ko')
def bruit(s, seed=0): r = np.random.default_rng(seed); x = G(r.standard_normal((N, N)), s, mode='wrap'); return x / x.std()
def normale(h, k): dx = np.roll(h, 1, 1) - np.roll(h, -1, 1); dy = np.roll(h, 1, 0) - np.roll(h, -1, 0); n = np.stack([dx * k, -dy * k, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def pack(nom, c, h, k, rug, ao, nplus=None, qn=80):
    n = normale(h, k)
    if nplus is not None: n[..., :2] += (nplus[..., :2] * 2 - 1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save(nom + '_c', c); save(nom + '_n', n * .5 + .5, qn); save(nom + '_o', np.stack([ao, rug, np.zeros_like(ao)], -1), 60)
gris = lambda c: c.mean(-1, keepdims=True); wob = lambda s, a, sd: np.stack([bruit(s, sd) * a, bruit(s, sd + 1) * a])
def blocs(rangs, larg, joint, ech, seed, arrondi=5, warp=1.6, decale=None):
    """Appareil de blocs : renvoie numéro de bloc, distance au joint, position locale."""
    r = np.random.default_rng(seed); hs = r.uniform(*rangs, 60); k = max(1, int(round(N / (np.mean(rangs))))); hs = hs[:k] / hs[:k].sum() * N; y0 = np.concatenate([[0], np.cumsum(hs)]); yy, xx = np.mgrid[0:N, 0:N].astype('f4'); w = wob(9, warp, seed + 50) + wob(2.5, warp * .35, seed + 60); X, Y = (xx + w[0]) % N, (yy + w[1]) % N; idn = np.zeros((N, N), int); d = np.zeros((N, N), 'f4'); u = np.zeros((N, N), 'f4'); v = np.zeros((N, N), 'f4'); c = 0; row = np.clip(np.searchsorted(y0, Y, 'right') - 1, 0, k - 1)
    for j in range(k):
        m = max(2, int(round(N / np.mean(larg)))); ws = r.uniform(*larg, m); ws = ws / ws.sum() * N; x0 = np.concatenate([[0], np.cumsum(ws)]); sh = decale[j % len(decale)] * ws.mean() if decale else r.uniform(0, N); s = row == j; xs = (X[s] + sh) % N; q = np.clip(np.searchsorted(x0, xs, 'right') - 1, 0, m - 1); idn[s] = c + q; dx = np.minimum(xs - x0[q], x0[q + 1] - xs); dy = np.minimum(Y[s] - y0[j], y0[j + 1] - Y[s]); d[s] = np.where((dx < arrondi) & (dy < arrondi), arrondi - np.hypot(arrondi - dx, arrondi - dy), np.minimum(dx, dy)); u[s] = (xs - x0[q]) / ws[q]; v[s] = (Y[s] - y0[j]) / hs[j]; c += m
    return idn, d, u, v, c
def tire(src, idn, c, seed): # chaque bloc est taillé dans un endroit différent de la roche
    r = np.random.default_rng(seed); ox, oy = r.integers(0, N, c), r.integers(0, N, c); yy, xx = np.mgrid[0:N, 0:N]; return src[(yy + oy[idn]) % N, (xx + ox[idn]) % N]
ro, gr, mo = im(E + 'rock_05_2k_jpg/rock_05_diff_2k.jpg'), im(E + 'sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg'), im(E + 'mossy_rock_2k_jpg/mossy_rock_diff_2k.jpg'); nr, ng = im(E + 'rock_05_2k_jpg/rock_05_nor_2k.jpg'), im(E + 'sandstone_cracks_2k_jpg/sandstone_cracks_nor_2k.jpg')
def norm(c): g = gris(c); return g / G(g[..., 0], 60, mode='wrap')[..., None]
def pierre(nom, rangs, larg, teinte, var, seed, joint=2.6, mousse=.5, rugo=1., arr=5):
    idn, d, u, v, c = blocs(rangs, larg, joint, 1, seed, arr); r = np.random.default_rng(seed + 9); ton = 1 + var * r.standard_normal(c)[idn]; chaud = r.standard_normal(c)[idn] * .02
    src = .55 * norm(gr) + .45 * norm(ro); s = tire(src, idn, c, seed)[..., 0]; nn = tire(.5 * nr + .5 * ng, idn, c, seed); m = np.clip((d - joint * .5) / joint, 0, 1); col = np.array(teinte)[None, None] * (s ** 1.25 * ton)[..., None]; col = col * np.stack([1 + chaud, np.ones_like(chaud), 1 - chaud * 1.4], -1)
    bord = np.clip(d / 11, 0, 1); col *= (.86 + .14 * bord)[..., None]; mort = np.array([.60, .545, .455]) * (.80 + .10 * bruit(1.2, seed + 3) * .6 + .06 * bruit(8, 4))[..., None]; col = mort * .82 * (1 - m[..., None]) + col * m[..., None]
    b = bruit(38, seed + 5) * .6 + bruit(12, seed + 6) * .4; col *= (1 + .055 * b)[..., None]; cou = G(np.random.default_rng(seed).standard_normal((N, N)), (60, 2.2), mode='wrap'); cou /= cou.std(); col *= (1 - .10 * np.clip(cou - .6, 0, 2))[..., None]
    ms = np.clip((bruit(16, seed + 7) + .55 * bruit(4, seed + 8) - 1.75) * 1.3, 0, 1)[..., None] * mousse * np.clip(1.3 - m, .55, 1)[..., None]; col = col * (1 - ms) + mo * np.array([.95, .95, .75]) * ms
    pente = r.standard_normal((2, c)); h = m * (1.0 + .20 * (pente[0][idn] * (u - .5) + pente[1][idn] * (v - .5))) + .22 * np.clip(d / 14, 0, 1) + .10 * (s - 1) * rugo; ao = np.clip(1 - 1.5 * np.clip(G(h, 5, mode='wrap') - h, 0, 1), .25, 1); pack(nom, col, h, 2.6, .93 - .05 * (s - 1), ao, .5 + (nn - .5) * .75)
if len(sys.argv) < 2 or 'p' in sys.argv[1]:
    pierre('taille', (62, 96), (110, 230), (.735, .68, .575), .07, 3); pierre('moellon', (26, 66), (38, 130), (.60, .54, .44), .15, 11, 3.6, .85, 1.6, 9)
if len(sys.argv) < 2 or 't' in sys.argv[1]:
    # ardoise et tuile plate : 4 m de large, rangs qui se recouvrent
    for nom, base, rn, lw, var, seed in (('ardoise', (.262, .275, .298), 40, 58, .13, 21), ('tuile', (.445, .255, .175), 40, 46, .17, 31)):
        idn, d, u, v, c = blocs((rn, rn), (lw * .93, lw * 1.07), 1.5, 1, seed, 2, .7, decale=[0, .5]); r = np.random.default_rng(seed); s = tire(norm(ro) * .6 + norm(gr) * .4, idn, c, seed)[..., 0]; ton = 1 + var * r.standard_normal(c)[idn]; h = v * 1.15 + .35 * r.random(c)[idn] * v; bas = v > .955; h = np.where(bas, h * .4, h); col = np.array(base)[None, None] * (s ** .8 * ton)[..., None]; hu = r.standard_normal(c)[idn] * .05; col *= np.stack([1 + hu, np.ones_like(hu), 1 - hu], -1); col *= np.clip(.42 + d / 4, 0, 1)[..., None]; col *= (.72 + .28 * np.clip(v * 5, 0, 1))[..., None]
        ms = np.clip((bruit(20, seed) + .6 * bruit(5, seed + 1) - 1.5), 0, 1)[..., None] * .55; col = col * (1 - ms) + mo * .8 * ms; pack(nom, col, h, 2.0, np.full((N, N), .62 if nom == 'ardoise' else .86), np.clip(.45 + d / 5, 0, 1), None, 74)
if len(sys.argv) < 2 or 'b' in sys.argv[1]:
    P = E + 'brown_planks_04_2k_jpg/brown_planks_04_'; c = im(P + 'diff_2k.jpg'); c = c * .35 + gris(c) * .65; c = (c / c.mean() * np.array([.33, .262, .195])) * 1.0; save('bois_c', c); save('bois_n', im(P + 'nor_2k.jpg'), 78); a, r = im(P + 'ao_2k.jpg')[..., 0], im(P + 'rough_2k.jpg')[..., 0]; save('bois_o', np.stack([a, r * .3 + .65, a * 0], -1), 60)
    s = norm(gr)[..., 0]; b = bruit(30, 2) * .5 + bruit(7, 3) * .3; cr = np.array([.74, .665, .53]) * (s ** 1.6 * (1 + .06 * b))[..., None]; save('crepi_c', cr, 78); save('crepi_n', .5 + (ng - .5) * np.array([1.3, 1.3, 1]), 74)
if len(sys.argv) < 2 or 's' in sys.argv[1]:
    def egal(c, k=.8): m = G(c, (70, 70, 0), mode='wrap'); return c / (m * k + c.mean((0, 1)) * (1 - k)) * c.mean((0, 1))   # efface les grandes taches qui trahissent la répétition
    he = egal(im(T + 'grass_01.png')) * .6 + egal(im(T + 'grass_05.png')) * .4; l = gris(he); he = he * .72 + l * .28; he = he * np.array([1.02, .93, .80]); save('herbe_c', he, 84); save('herbe_n', im(T + 'grass_02_norm.png'), 76)
    te = egal(im(E + 'forrest_ground_03_2k_jpg/forrest_ground_03_diff_2k.jpg')) * .5 + egal(im(T + 'mud_01.png')) * .5; save('terre_c', te * np.array([1.0, .95, .86]), 82); save('terre_n', im(T + 'mud_01_norm.png') * .5 + im(E + 'forrest_ground_03_2k_jpg/forrest_ground_03_nor_2k.jpg') * .5, 76)
    pa = egal(im(T + 'paving_003.png'), .5); save('pave_c', pa * np.array([1.05, 1.0, .90]), 82); save('pave_n', im(T + 'paving_003_norm.png'), 76); save('roche_c', im(T + 'cliff_01.png') * .6 + ro * .4, 78)
if len(sys.argv) < 2 or 'c' in sys.argv[1]:
    a = np.load(O + '/winter_lake_01_2k.hdr.npy'); H = 1024; k = int(H * .5); a = a[:k + 6]; y, x = np.unravel_index(np.argmax(G(a.mean(-1), 6)), a.shape[:2]); print('soleil u', x / 2048, 'élévation', 90 - y / H * 180); e = a / np.median(a[:, :, 1]) * .40; e = e * np.array([1.06, 1.0, .94]); lum = e.mean(-1, keepdims=True); e = lum + (e - lum) * 1.35; e = e * 1.30 / (1 + np.clip(e, 0, None) * .42); el = 90 - np.arange(len(e)) / H * 180; br = np.array([.80, .755, .66]); f = np.clip((el - 1.5) / 9, 0, 1)[:, None, None]; f = f * f * (3 - 2 * f); e = e * f + br * (1 - f) * np.clip(lum / lum[-40:].mean(), .85, 1.25) ** .5; e = np.where(np.isfinite(e), e, .8); save('ciel', e[:512].clip(0, 1) ** (1 / 2.2), 86)
