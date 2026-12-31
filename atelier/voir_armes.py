import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from armes import *; import voir_equip as VE; from apercu import *
VE.COUL.update(pierre=(.3, .27, .22), braise=(1, .25, .05), fonte=(.05, .05, .055), bronze=(.45, .27, .09), bois_peint=(.25, .05, .035)); reset(); light(); t = 0
for i, (n, f) in enumerate(ARMES.items()): p = f(); t += len(p.F); print(n, len(p.F), end=' '); VE.montre(p, Tr(i * .30, 0, 1.0) @ R(rad(-55), 4, 'Z'))
for i, (n, f) in enumerate(ENGINS.items()): p = f(); print(n, len(p.F), end=' '); VE.montre(p, Tr([1.2, 3.6, 5.2, 6.1][i], -1.2, -1.9) @ R(rad(55), 4, 'Z'))
cam((3.5, -11, 1.6), (3.5, 0, 1.0), 40, (1900, 1300)); shoot(os.environ['OUT'] + '/v1.png', 16)
