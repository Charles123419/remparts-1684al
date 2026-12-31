"""Matières procédurales (couleur, usure, saleté, relief) + cuisson vers un atlas."""
import bpy
# nom: (couleur, rugosité, métal, relief, échelle du grain /m, variation, usure des arêtes, teinte de l'usure, masque uniforme)
S = lambda *a: tuple(((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 255 / 12.92 for c in a)
M = dict(
 drap=(S(196,192,186), .92, 0, .9, 900, .22, .25, S(225,222,215), 1), drap_fin=(S(200,196,190), .85, 0, .5, 900, .18, .2, S(225,222,215), 1), culotte=(S(92,70,50), .9, 0, .8, 800, .3, .3, S(130,105,80), 0),
 bas=(S(206,198,180), .9, 0, .8, 1100, .16, .1, S(220,214,200), 0), lin=(S(226,220,206), .88, 0, .6, 900, .12, .1, S(240,236,226), 0), dentelle=(S(232,227,214), .88, 0, 1.6, 330, .16, .1, S(245,240,230), 0), toile=(S(150,134,104), .92, 0, 1, 500, .3, .3, S(180,165,135), 0),
 cuir=(S(112,72,42), .55, 0, .7, 260, .4, .7, S(165,120,78), 0), cuir_fonce=(S(62,41,28), .5, 0, .7, 260, .35, .6, S(120,86,58), 0), cuir_noir=(S(38,33,30), .42, 0, .7, 240, .35, .6, S(98,78,62), 0), talon=(S(120,32,24), .5, 0, .4, 200, .3, .8, S(60,45,38), 0), buffle=(S(186,150,98), .75, 0, .8, 300, .28, .4, S(214,184,136), 0),
 laiton=(S(196,152,74), .34, 1, .25, 160, .22, .5, S(236,204,128), 0), acier=(S(150,152,156), .36, 1, .35, 130, .28, .7, S(214,216,220), 0), fonte=(S(44,44,46), .6, .7, .9, 160, .3, .5, S(96,94,92), 0), bronze=(S(150,108,56), .38, 1, .4, 60, .35, .7, S(214,170,96), 0),
 feutre=(S(44,38,34), .95, 0, .9, 700, .3, .5, S(92,80,68), 0), galon=(S(204,162,78), .5, .6, 1.2, 420, .25, .3, S(236,204,130), 0), ruban=(S(205,200,194), .6, 0, .4, 400, .15, .2, S(235,230,225), 1), plume=(S(232,226,212), .9, 0, 1.6, 260, .2, .2, S(250,246,238), 0), fourrure=(S(74,48,30), 1, 0, 2.4, 210, .5, .3, S(120,86,56), 0),
 bois=(S(124,80,46), .5, 0, .7, 90, .45, .6, S(172,126,82), 0), bois_peint=(S(126,44,34), .6, 0, .8, 60, .3, 1.0, S(120,92,66), 0), corde=(S(166,142,100), .95, 0, 1.5, 500, .3, .2, S(190,168,126), 0), peau_tambour=(S(212,196,160), .7, 0, .4, 60, .25, .3, S(170,146,104), 0), pierre=(S(96,86,72), .5, 0, .8, 200, .3, .3, S(140,130,115), 0), braise=(S(255,120,30), .9, 0, .5, 300, .4, 0, S(255,180,60), 0), peau=(S(206,158,128), .55, 0, .4, 500, .06, 0, S(196,150,122), 0))
def materiau(nom, img, boue=0., texture=None):
    c, r, m, rel, ech, var, us, cu, tint = M[nom]; mt = bpy.data.materials.new(nom); mt.use_nodes = True; N = mt.node_tree.nodes; K = mt.node_tree.links; N.clear(); nd = lambda t, **k: [n := N.new(t), [setattr(n, a, b) for a, b in k.items()]][0]
    pos = nd('ShaderNodeNewGeometry'); 
    def math(op, a, b=None, clamp=False):
        n = nd('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: K.new(v, n.inputs[i])
        return n.outputs[0]
    def noise(sc, det=3, scale=(1, 1, 1)):
        mp = nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value = [s * sc for s in scale]; K.new(pos.outputs['Position'], mp.inputs['Vector']); n = nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = det; K.new(mp.outputs[0], n.inputs['Vector']); return n.outputs['Fac']
    def mix(f, a, b, mode='MIX'):
        n = nd('ShaderNodeMix', data_type='RGBA', blend_type=mode); inn = [s for s in n.inputs if s.enabled]
        for s, v in zip(inn, (f, a, b)):
            if isinstance(v, (int, float)): s.default_value = v
            elif isinstance(v, tuple): s.default_value = (*v[:3], 1)
            else: K.new(v, s)
        return [o for o in n.outputs if o.enabled][0]
    wood = nom in ('bois', 'bois_peint'); big = noise(9, 4); mid = noise(45, 4) if not wood else noise(26, 5, (1, 1, .07)); fin = noise(ech, 2) if not wood else noise(190, 3, (1, 1, .04)); rag = noise(120, 4)
    v = math('ADD', math('MULTIPLY', math('SUBTRACT', big, .5), var * 1.6), math('ADD', math('MULTIPLY', math('SUBTRACT', mid, .5), var * 1.7), math('MULTIPLY', math('SUBTRACT', fin, .5), var * .9)))
    col = tuple(c); 
    if texture: t = nd('ShaderNodeTexImage'); t.image = texture; uvn = nd('ShaderNodeUVMap', uv_map='source'); K.new(uvn.outputs[0], t.inputs[0]); col = t.outputs[0]
    f = nd('ShaderNodeCombineColor'); g = math('ADD', 1, v); [K.new(g, f.inputs[i]) for i in range(3)]; col = mix(1., col, f.outputs[0], 'MULTIPLY')
    bv = nd('ShaderNodeBevel', samples=6); bv.inputs['Radius'].default_value = .006; dt = nd('ShaderNodeVectorMath', operation='DOT_PRODUCT'); K.new(bv.outputs[0], dt.inputs[0]); K.new(pos.outputs['Normal'], dt.inputs[1]); edge = math('MULTIPLY', math('SUBTRACT', 1, dt.outputs['Value']), 9, True)
    we = math('MULTIPLY', math('MULTIPLY', edge, math('ADD', math('MULTIPLY', mid, 1.4), .2)), us, True); scr = math('MULTIPLY', math('GREATER_THAN', math('ADD', math('MULTIPLY', rag, .5), math('MULTIPLY', big, .5)), .60), us * .35, True); col = mix(math('ADD', we, scr, True), col, cu)
    ao = nd('ShaderNodeAmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = .025; cr = math('MULTIPLY', math('SUBTRACT', 1, ao.outputs['AO']), .75 if nom != 'peau' else .12, True); col = mix(cr, col, tuple(x * .18 for x in c) if nom != 'peau' else (.25, .10, .07))
    if boue:
        sp = nd('ShaderNodeSeparateXYZ'); K.new(pos.outputs['Position'], sp.inputs[0]); h = math('SUBTRACT', 1, math('DIVIDE', sp.outputs['Z'], boue)); b = math('MULTIPLY', math('MULTIPLY', math('ADD', h, math('MULTIPLY', math('SUBTRACT', mid, .5), 1.2)), 1.0), .62, True); col = mix(b, col, S(98, 80, 60))
    rough = math('ADD', math('ADD', r, math('MULTIPLY', math('SUBTRACT', mid, .5), .30)), math('MULTIPLY', we, -.08 if m else .12)); 
    rust = 0
    if m and nom != 'laiton' and nom != 'galon': ru = math('MULTIPLY', math('SUBTRACT', math('ADD', math('MULTIPLY', rag, .6), math('MULTIPLY', cr, .8)), .42), 2.2, True); ru = math('MULTIPLY', ru, .5); col = mix(ru, col, S(84, 58, 40)); rough = math('ADD', rough, math('MULTIPLY', ru, .5)); met = math('SUBTRACT', m, math('MULTIPLY', ru, .8))
    else: met = math('ADD', 0., m)
    orm = nd('ShaderNodeCombineColor'); orm.inputs[0].default_value = 1; K.new(math('MAXIMUM', rough, .12), orm.inputs[1]); K.new(met, orm.inputs[2])
    tm = nd('ShaderNodeCombineColor'); tv = tint; 
    for i in range(3): (K.new(tv, tm.inputs[i]) if not isinstance(tv, (int, float)) else setattr(tm.inputs[i], 'default_value', tv))
    bm = nd('ShaderNodeBump'); bm.inputs['Strength'].default_value = 1.; bm.inputs['Distance'].default_value = .0006 * rel; K.new(math('ADD', math('MULTIPLY', fin, .5), math('MULTIPLY', mid, 1.3)), bm.inputs['Height']); bs = nd('ShaderNodeBsdfDiffuse'); K.new(bm.outputs[0], bs.inputs['Normal'])
    E = {}
    for k, s in (('col', col), ('orm', orm.outputs[0]), ('tint', tm.outputs[0])): e = nd('ShaderNodeEmission'); K.new(s, e.inputs[0]); E[k] = e
    out = nd('ShaderNodeOutputMaterial'); im = nd('ShaderNodeTexImage'); im.image = img; N.active = im; mt['passes'] = 1
    def passe(k, image): K.new((bs if k in ('nor', 'ao') else E[k]).outputs[0], out.inputs[0]); im.image = image; im.select = True; N.active = im
    return mt, passe
