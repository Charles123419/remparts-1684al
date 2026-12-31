"""Armes de 1684. Prise de la main droite à l'origine, pointe/bouche vers +Z, dessous/tranchant vers -Y. Mètres."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from formes import *; import math
R = Matrix.Rotation; Tr = lambda x, y, z: Matrix.Translation((x, y, z)); rad = math.radians; Id = Matrix()
def ovale(a, b, n=8): return [(math.cos(i / n * 6.28319) * a, math.sin(i / n * 6.28319) * b) for i in range(n)]
def hampe(p, z0, z1, r=.0165, m='bois', n=7, talon=True):
    tube(p, [(0, 0, z0), (0, 0, (z0 + z1) / 2), (0, 0, z1)], [r, r * 1.05, r * .85], n, m)
    if talon: tour(p, n, 'acier', [(.003, z0 - .05), (r * 1.15, z0 + .01), (r * 1.15, z0 + .07)])
def douille(p, z, r=.02): tour(p, 8, 'acier', [(r * .95, z - .13), (r * 1.1, z - .02), (r * .8, z + .02), (r * .5, z + .05)]); [boite(p, .006, .012, .30, Tr(s * r * .85, 0, z - .24), 'acier') for s in (-1, 1)]
def pique(): p = Piece(); hampe(p, -.95, 3.05, .0175); douille(p, 3.08); lame(p, .24, .045, .014, Tr(0, 0, 3.10), 'acier', .75, n=6); return p
def hallebarde():
    p = Piece(); hampe(p, -.95, 1.02); douille(p, 1.05); lame(p, .42, .036, .014, Tr(0, 0, 1.06), 'acier', .6, n=6)
    plaque(p, [(-.02, .0), (-.06, .02), (-.20, .10), (-.235, .03), (-.24, -.06), (-.205, -.13), (-.07, -.06), (-.02, -.05)], .008, Tr(0, 0, 1.02) @ R(rad(90), 4, 'Z'), 'acier'); plaque(p, [(.02, .0), (.07, .015), (.17, -.045), (.07, -.045), (.02, -.05)], .008, Tr(0, 0, 1.03) @ R(rad(90), 4, 'Z'), 'acier')
    for k in range(10): a = k / 10 * 6.28; tube(p, [(math.cos(a) * .018, math.sin(a) * .018, .95), (math.cos(a) * .034, math.sin(a) * .034, .85)], [.008, .010], 4, 'plume')
    return p
def pertuisane():
    p = Piece(); hampe(p, -.95, 1.02); douille(p, 1.05); lame(p, .50, .085, .014, Tr(0, 0, 1.08), 'acier', .8, n=8)
    for s in (-1, 1): plaque(p, [(0, 0), (.05 * s, .015), (.115 * s, .085), (.10 * s, .02), (.05 * s, -.03), (0, -.035)][::s], .009, Tr(0, 0, 1.10) @ R(rad(90), 4, 'Z'), 'laiton')
    boule(p, .02, (0, 0, 1.06), 'laiton', 8, 5)
    for k in range(12): a = k / 12 * 6.28; tube(p, [(math.cos(a) * .018, math.sin(a) * .018, .98), (math.cos(a) * .042, math.sin(a) * .042, .84)], [.008, .011], 4, 'galon')
    return p
def lance():
    p = Piece(); tube(p, [(0, 0, -.95), (0, 0, -.35), (0, 0, .2), (0, 0, 1.95)], [.017, .021, .021, .013], 8, 'bois'); tour(p, 12, 'acier', [(.020, .10), (.062, .125), (.030, .17), (.020, .21)]); lame(p, .24, .042, .014, Tr(0, 0, 1.94), 'acier', .75, n=5)
    V = []; n = 6
    for i in range(n + 1):
        for s in (.075, -.075): V.append((.018 * math.sin(i * 1.3), .012 + .052 * i, 1.80 - .012 * i + s * (1 - .55 * i / n)))
    p.add(V, [[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(n)], 'drap_fin'); return p
def poignee(p, panier=False):
    tube(p, [(0, 0, -.052), (0, 0, 0), (0, 0, .055)], [.0125, .015, .0125], 8, 'cuir_fonce'); boule(p, .020, (0, 0, -.074), 'laiton', 8, 6); tour(p, 14, 'laiton', [(.010, .048), (.034, .052), (.045, .062), (.040, .070), (.010, .070)], sy=1.35)
    tube(p, [(0, .085, .056), (0, .04, .062), (0, -.04, .062), (0, -.072, .055)], [.008, .0055, .0055, .006], 6, 'laiton'); tube(p, [(0, -.064, .056), (0, -.072, .01), (0, -.05, -.045), (0, -.012, -.072)], .005, 6, 'laiton')
    if panier:
        for x in (-.034, .034): tube(p, [(x * .7, -.045, .058), (x, -.062, .01), (x * .6, -.036, -.045)], .0045, 5, 'laiton')
def epee(): p = Piece(); poignee(p); lame(p, .86, .034, .010, Tr(0, 0, .068), 'acier', .12, n=6); return p
def sabre(): p = Piece(); poignee(p, True); lame(p, .88, .040, .010, Tr(0, 0, .068), 'acier', .14, courbe=.085, n=10, dos=True); return p
def rondache():
    p = Piece(); tour(p, 24, 'drap_fin', [(.29, -.012), (.24, .022), (.14, .050), (.055, .062)], cap=False, axe='z'); tour(p, 24, 'acier', [(.288, -.020), (.302, -.012), (.298, .0), (.280, .006)], cap=False); tour(p, 14, 'laiton', [(.07, .056), (.058, .078), (.028, .098), (.001, .104)]); tour(p, 24, 'bois', [(.05, .045), (.14, .036), (.24, .010), (.288, -.018)], cap=False)
    for i in range(12): a = i / 12 * 6.283; boule(p, .010, (math.cos(a) * .262, math.sin(a) * .262, .006), 'laiton', 6, 4)
    p.move(Tr(0, 0, .035)); tube(p, [(-.07, 0, .03), (0, 0, 0), (.07, 0, .03)], .010, 5, 'cuir'); return p
def espadon():
    p = Piece(); tube(p, [(0, 0, -.30), (0, 0, -.1), (0, 0, .10)], [.013, .017, .015], 8, 'cuir_fonce'); boule(p, .028, (0, 0, -.325), 'laiton', 8, 6); tube(p, [(0, .19, .13), (0, .08, .112), (0, -.08, .112), (0, -.19, .13)], [.012, .009, .009, .012], 6, 'acier'); lame(p, 1.22, .050, .013, Tr(0, 0, .11), 'acier', .10, n=8)
    for s in (-1, 1): plaque(p, [(0, 0), (.055 * s, .02), (0, .05)][::s], .008, Tr(0, 0, .27) @ R(rad(90), 4, 'Z'), 'acier')
    return p
def hache():
    p = Piece(); tube(p, [(0, .0, -.42), (0, .008, -.1), (0, 0, .30), (0, -.004, .50)], [.018, .016, .017, .018], 8, 'bois', sx=.75); boite(p, .034, .075, .085, Tr(0, 0, .45), 'acier', .006)
    P0 = [(-.03, .04), (-.09, .055), (-.17, .115), (-.195, .03), (-.19, -.07), (-.155, -.125), (-.09, -.045), (-.03, -.04)]; plaque(p, P0, .014, Tr(0, 0, .45) @ R(rad(90), 4, 'Z'), 'acier'); return p
def masse():
    p = Piece(); tube(p, [(0, 0, -.42), (0, 0, .42)], .018, 8, 'bois', sx=.8); T = Tr(0, 0, .46) @ R(rad(90), 4, 'X'); q = Piece(); tour(q, 8, 'acier', [(.052, -.13), (.062, -.12), (.055, -.04), (.055, .04), (.062, .12), (.052, .13)]); p.join(q, T); return p
def fut(p, L, long=True, m='bois'):
    """Crosse et fût d'arme à feu ; L = longueur du canon."""
    P0 = [(0, .072, -.40), (0, .066, -.36), (0, .040, -.20), (0, .010, -.05), (0, -.004, .04), (0, -.002, .14)]; r = [.055, .058, .042, .024, .023, .026]; tube(p, P0, r, 8, m, sx=.42, up=Vector((0, -1, 0))) if False else None
    V, F = [], []
    sec = [(-.405, .030, .058, .015), (-.36, .030, .062, .018), (-.22, .018, .046, .017), (-.08, .004, .025, .016), (.0, -.002, .021, .0165), (.08, .0, .026, .020), (.20, .004, .024, .020)] + ([(L * .55 + .1, .006, .018, .016), (L * .92, .008, .014, .014)] if long else [(L * .5, .006, .018, .016)])
    for z, y, h, w in sec: V += [(x * w, -y * 1 + yy * h, z) for x, yy in ovale(1, 1, 8)]
    n = len(sec); F = [[i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j] for i in range(n - 1) for j in range(8)] + [list(range(8))[::-1], [(n - 1) * 8 + j for j in range(8)]]; p.add(V, F, m)
    boite(p, .034, .118, .010, Tr(0, -.030, -.408), 'laiton', .003)
def canon_fusil(p, L, r0=.0145, r1=.0105, m='acier'): tour(p, 10, m, [(r0 * 1.1, .09), (r0, .30), (r1, L - .02), (r1 * 1.22, L - .012), (r1 * 1.22, L), (r1 * .6, L), (r1 * .6, L - .03)], cap=False); p.V[-70:] = [(x, y + .024, z) for x, y, z in p.V[-70:]]
def detente(p): tube(p, [(0, -.018, .115), (0, -.052, .095), (0, -.056, .06), (0, -.044, .025), (0, -.016, .01)], [.004] * 5, 5, 'laiton', sx=1.8); tube(p, [(0, -.018, .07), (0, -.044, .062)], .003, 4, 'acier')
def platine_silex(p): boite(p, .007, .034, .135, Tr(.022, .008, .10), 'acier', .002); tube(p, [(.029, .012, .075), (.031, .040, .066), (.031, .052, .088)], [.008, .007, .009], 6, 'acier'); boite(p, .012, .010, .016, Tr(.031, .055, .100), 'pierre', .002); boite(p, .012, .034, .007, Tr(.031, .044, .128) @ R(rad(-20), 4, 'X'), 'acier'); boite(p, .018, .010, .026, Tr(.031, .020, .122), 'acier', .002)
def platine_meche(p): boite(p, .007, .032, .150, Tr(.022, .006, .10), 'acier', .002); tube(p, [(.030, .010, .145), (.032, .046, .150), (.032, .054, .118)], [.006, .005, .006], 6, 'acier'); boite(p, .018, .010, .026, Tr(.031, .020, .092), 'acier', .002); tube(p, [(.032, .052, .125), (.034, .062, .105), (.045, .03, .16), (.04, -.05, .20), (.03, -.11, .13), (.028, -.10, .02), (.026, -.05, -.03)], .0042, 5, 'corde'); boule(p, .006, (.0325, .056, .110), 'braise', 5, 4)
def capucines(p, L, zs):
    for z in zs: tour(p, 9, 'laiton', [(.021, z - .012), (.0225, z), (.021, z + .012)], cap=False, sx=.9); p.V[-27:] = [(x, y + .008, q) for x, y, q in p.V[-27:]]
    tube(p, [(0, -.010, .30), (0, -.008, L * .98)], .0042, 5, 'bois')
def mousquet(): p = Piece(); fut(p, 1.18); canon_fusil(p, 1.20, .0175, .0125); detente(p); platine_meche(p); capucines(p, 1.18, (.42, .78)); return p
def fusil(baio=False):
    p = Piece(); fut(p, 1.10); canon_fusil(p, 1.13); detente(p); platine_silex(p); capucines(p, 1.10, (.40, .72, 1.0))
    if baio: tour(p, 8, 'acier', [(.0145, 1.05), (.0155, 1.06), (.0155, 1.12), (.0145, 1.13)]); p.V[-32:] = [(x, y + .024, z) for x, y, z in p.V[-32:]]; tube(p, [(0, .024, 1.09), (.026, .022, 1.115), (.032, .022, 1.16)], [.006, .006, .007], 5, 'acier'); lame(p, .40, .026, .012, Tr(.032, .022, 1.15), 'acier', .35, n=5)
    return p
def carabine(): p = Piece(); fut(p, .92); canon_fusil(p, .94, .0185, .0165); detente(p); platine_silex(p); capucines(p, .92, (.40, .70)); boite(p, .006, .022, .012, Tr(0, .046, .24), 'acier'); boite(p, .003, .012, .006, Tr(0, .048, .91), 'laiton'); boite(p, .004, .045, .11, Tr(.030, -.030, -.28), 'laiton', .001); return p
def fusil_rempart(): p = Piece(); fut(p, 1.42); canon_fusil(p, 1.46, .023, .0185); detente(p); platine_silex(p); capucines(p, 1.42, (.45, .85, 1.2)); tube(p, [(0, -.005, .62), (0, -.06, .62), (0, -.13, .60)], [.010, .010, .006], 6, 'acier'); return p
def mousqueton(): p = Piece(); fut(p, .70); canon_fusil(p, .74, .0155, .0125); detente(p); platine_silex(p); capucines(p, .70, (.36, .58)); tube(p, [(-.028, .01, .06), (-.034, .01, .20)], .004, 5, 'acier'); return p
def pistolet():
    p = Piece(); sec = [(-.175, .072, .022, .021), (-.150, .064, .024, .022), (-.09, .040, .019, .016), (-.03, .010, .018, .015), (.03, .0, .020, .016), (.10, .0, .020, .016), (.30, .002, .014, .013)]; V = []
    for z, y, h, w in sec: V += [(x * w, -y + yy * h, z) for x, yy in ovale(1, 1, 8)]
    n = len(sec); p.add(V, [[i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j] for i in range(n - 1) for j in range(8)] + [list(range(8))[::-1], [(n - 1) * 8 + j for j in range(8)]], 'bois'); boule(p, .024, (0, -.074, -.180), 'laiton', 8, 6, (1, 1, .8)); q = Piece(); canon_fusil(q, .37, .0145, .0115); detente(q); platine_silex(q); p.join(q, Tr(0, -.002, -.03)); return p
def grenade(r=.044): p = Piece(); boule(p, r, (0, -.01, .03), 'fonte', 10, 8); tour(p, 7, 'bois', [(.012, .03 + r * .9), (.010, .03 + r * 1.25)]); tube(p, [(0, -.0, .03 + r * 1.2), (.004, .01, .03 + r * 1.2 + .025), (.012, .012, .03 + r * 1.2 + .045)], .0035, 5, 'corde'); boule(p, .006, (.012, .012, .03 + r * 1.2 + .047), 'braise', 5, 4); return p
def petard(): p = Piece(); q = Piece(); tour(q, 14, 'bronze', [(.05, 0), (.075, .02), (.082, .10), (.10, .20), (.125, .235), (.125, .25)]); boite(q, .34, .34, .035, Tr(0, 0, .27), 'bois', .004); [boite(q, .34, .03, .010, Tr(0, y, .292), 'acier') for y in (-.12, .12)]; p.join(q, Tr(0, -.10, .02) @ R(rad(90), 4, 'X')); return p
def refouloir(): p = Piece(); hampe(p, -.75, 1.10, .017, talon=False); tour(p, 12, 'bois', [(.02, 1.08), (.052, 1.10), (.052, 1.24), (.045, 1.25)]); tour(p, 12, 'toile', [(.03, -.75), (.050, -.77), (.054, -.90), (.04, -.95)]); return p
def boutefeu(): p = Piece(); hampe(p, -.55, .62, .013); tube(p, [(0, 0, .62), (.05, 0, .70), (.02, 0, .78), (0, 0, .72)], .007, 5, 'acier'); tube(p, [(.02, 0, .74), (-.02, .015, .60), (.02, -.015, .45), (-.018, .015, .30)], .006, 5, 'corde'); boule(p, .009, (.02, 0, .79), 'braise', 6, 4); return p
def baguette(): p = Piece(); tube(p, [(0, 0, -.10), (0, 0, .12), (0, 0, .28)], [.009, .0075, .005], 6, 'bois'); boule(p, .010, (0, 0, .285), 'bois', 6, 5); return p
def hampe_drapeau(): p = Piece(); hampe(p, -.80, 2.05, .017); lame(p, .20, .055, .012, Tr(0, 0, 2.08), 'laiton', .7, n=5); boule(p, .024, (0, 0, 2.06), 'laiton', 8, 5); [tube(p, [(0, 0, 2.02), (.03 * s, .03, 1.85), (.045 * s, .035, 1.62)], [.006, .007, .012], 5, 'galon') for s in (-1, 1)]; return p
# --- artillerie (y = avant : -Y) ---
def roue(r, m='bois_peint', n=12):
    q = Piece(); tour(q, 28, m, [(r - .075, -.035), (r, -.038), (r, .038), (r - .075, .035), (r - .075, -.035)], cap=False); tour(q, 28, 'acier', [(r, -.036), (r + .010, -.034), (r + .010, .034), (r, .036)], cap=False); tour(q, 14, m, [(.055, -.13), (.085, -.06), (.095, 0), (.085, .06), (.06, .13)]); tour(q, 12, 'acier', [(.064, .10), (.068, .135), (.03, .15)])
    for i in range(n): a = i / n * 6.28318; tube(q, [(math.cos(a) * .08, math.sin(a) * .08, .0), (math.cos(a) * (r - .06), math.sin(a) * (r - .06), .012)], [.030, .022], 6, m, sx=.7, up=Vector((0, 0, 1)))
    w = Piece(); w.join(q, R(rad(90), 4, 'Y')); return w
def tube_canon(L=2.0, s=1.0, m='bronze'):
    q = Piece(); P0 = [(.001, -.20), (.045, -.19), (.050, -.155), (.030, -.13), (.10, -.10), (.155, -.07), (.170, -.05), (.170, -.01), (.150, 0), (.146, .40), (.158, .42), (.158, .46), (.136, .48), (.128, .95), (.140, .97), (.140, 1.0), (.120, 1.02), (.100, L - .16), (.118, L - .13), (.112, L - .10), (.128, L - .02), (.122, L), (.062, L), (.060, L - .22), (.001, L - .23)]; tour(q, 24, m, [(r * s, z) for r, z in P0], cap=False)
    tube(q, [(-.24 * s, 0, .78), (.24 * s, 0, .78)], .050 * s, 10, m)
    for x in (-.05, .05): tube(q, [(x, .12 * s, .66), (x, .20 * s, .72), (x, .20 * s, .84), (x, .12 * s, .90)], [.018, .014, .014, .018], 6, m)
    boite(q, .13, .010, .16, Tr(0, .150 * s, .22), 'laiton', .003); return q
def canon():
    p = Piece(); h = .98; t = tube_canon(); p.join(t, Tr(0, .74, h + .02) @ R(rad(86), 4, 'X'))
    for s in (-1, 1): # flasques
        V = []; L = [(-.45, .74, 1.02), (-.05, .70, 1.10), (.25, .66, 1.06), (.60, .52, .90), (1.4, .20, .50), (2.05, .06, .30), (2.2, .10, .24)]
        for y, z0, z1 in L: x0 = s * (.215 if y < .6 else .215 - .08 * (y - .6) / 1.6); V += [(x0, y, z0), (x0 + s * .075, y, z0), (x0 + s * .075, y, z1), (x0, y, z1)]
        n = len(L); F = [[i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j][::s] for i in range(n - 1) for j in range(4)] + [[3, 2, 1, 0][::s], [n * 4 - 4 + j for j in range(4)][::s]]; p.add(V, F, 'bois_peint'); w = roue(.66); p.join(w, Tr(s * .62, 0, .66)); [boite(p, .010, .05, .30, Tr(s * .295, y, z) @ R(rad(a), 4, 'X'), 'acier') for y, z, a in ((-.2, .9, 8), (.2, .87, 0), (.75, .66, -20), (1.5, .32, -15))]
    tube(p, [(-.78, 0, .66), (.78, 0, .66)], .050, 8, 'bois_peint'); [boite(p, .40, .10, .10, Tr(0, y, z), 'bois_peint') for y, z in ((-.35, .80), (.45, .74), (1.3, .33), (2.05, .17))]; boite(p, .20, .34, .08, Tr(0, .62, .86) @ R(rad(-8), 4, 'X'), 'bois'); return p
def mortier():
    p = Piece(); q = Piece(); tour(q, 24, 'bronze', [(.001, -.10), (.12, -.08), (.17, -.02), (.18, .06), (.17, .14), (.20, .18), (.235, .26), (.235, .30), (.215, .34), (.215, .52), (.24, .55), (.25, .60), (.25, .64), (.235, .66), (.165, .66), (.16, .30), (.001, .20)], cap=False); tube(q, [(-.36, 0, .02), (.36, 0, .02)], .062, 10, 'bronze'); [tube(q, [(x, .20, .30), (x, .28, .34), (x, .28, .46), (x, .21, .50)], .018, 6, 'bronze') for x in (-.05, .05)]; p.join(q, Tr(0, .02, .46) @ R(rad(32), 4, 'X'))
    for s in (-1, 1): plaque(p, [(-.62, .06), (.62, .06), (.62, .22), (.36, .30), (.16, .50), (-.16, .50), (-.36, .34), (-.62, .24)], .14, Tr(s * .33, 0, 0) @ R(rad(90), 4, 'Z'), 'bois_peint'); [boite(p, .152, .06, .05, Tr(s * .33, y, .30), 'acier') for y in (-.42, .42)]
    [boite(p, .54, .14, .16, Tr(0, y, .15), 'bois_peint') for y in (-.45, .45)]; boite(p, 1.1, 1.5, .07, Tr(0, 0, .035), 'bois'); return p
def boulets(r=.062):
    p = Piece(); L = [(x * 2 * r + y * r, y * 1.732 * r, r) for y in range(3) for x in range(3 - y)] + [(x * 2 * r + y * r + r, y * 1.732 * r + .577 * r, r + 1.633 * r) for y in range(2) for x in range(2 - y)] + [(2 * r, 2 * .577 * r, r + 2 * 1.633 * r)]; [boule(p, r, c, 'fonte', 10, 7) for c in L]; return p
def baril(): p = Piece(); tour(p, 16, 'bois', [(.13, 0), (.155, .10), (.165, .22), (.155, .34), (.13, .44), (.115, .43)]); [tour(p, 16, 'acier', [(r, z), (r + .006, z + .003), (r + .006, z + .028), (r, z + .031)], cap=False) for r, z in ((.142, .045), (.160, .125), (.160, .29), (.142, .365))]; return p
ARMES = dict(pique=pique, hallebarde=hallebarde, epee=epee, rondache=rondache, mousquet=mousquet, fusil=fusil, baionnette=lambda: fusil(True), grenade=grenade, bombe_main=lambda: grenade(.062), sabre=sabre, pistolet=pistolet, lance=lance, mousqueton=mousqueton, pertuisane=pertuisane, espadon=espadon, carabine=carabine, rempart=fusil_rempart, hache=hache, petard=petard, masse=masse, refouloir=refouloir, boutefeu=boutefeu, baguette=baguette, hampe=hampe_drapeau)
ENGINS = dict(canon=canon, mortier=mortier, boulets=boulets, baril=baril)
