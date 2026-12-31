import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from apercu import *; import numpy as np, bpy; from dae import lire; from PIL import Image
A = os.environ['ASSETS'] + '/arb/'; O = os.environ['OUT']; reset(); light(); x = 0
def tex(n):
    im = Image.open(A + 'textures/skins/gaia/' + n).convert('RGBA'); f = f'{O}/tx_{n}.png'; im.save(f); m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree.nodes; K = m.node_tree.links; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f); t.image.alpha_mode = 'CHANNEL_PACKED'; b = N['Principled BSDF']; K.new(t.outputs[0], b.inputs[0]); g = N.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .4; K.new(t.outputs[1], g.inputs[0]); K.new(g.outputs[0], b.inputs['Alpha']); return m
L = [[('euro_birch_01', 'birch_tree_02.png')], [('deciduous_10', 'birch_tree_02.png')], [('fir_tree_tall_1', 'tree_fir_tall_1.png')], [('fir_tree_small_2', 'tree_fir_tall_1.png')], [('pine_black_1_live', 'blackpine.png')], [('lombardy_poplar_01', 'poplar_01.png')], [('poplar_01', 'poplar_01.png')], [('tree_oak_large_a', 'trunk_deciduous_b.dds'), ('tree_oak_large_top_a', 'tree_euro_beech_a.dds')], [('tree_oak_new_a', 'tree_dead.dds'), ('tree_oak_new_top_a', 'tree_oak_a.dds')], [('tree_oak_new_a', 'tree_dead.dds'), ('tree_oak_new_top_c', 'tree_oak_b.dds')], [('maple_a', 'maple_tree_a.png')], [('grass_la_tall_a', 'forest_grass_temp_01.png')], [('grass_la_tall_b', 'grass_field_temperate.dds')], [('cross_large_tall', 'grass_field_lush_tall.dds')], [('bush_tempe_la_a_1', 'bush_tempe_la_a.dds')]]
for k, g in enumerate(L):
    for m, t in g:
        try: d = lire(A + f'meshes/gaia/{m}.dae')
        except Exception as e: print(m, repr(e)); continue
        V = d['V'].copy(); root = [i for i in d['order']]; print(m, len(d['F']), V.min(0).round(1), V.max(0).round(1), 'loc', {d['sid'][i]: d['loc'][i][:3].round(2).tolist() for i in root[:3]})
        M = np.eye(4)
        for i in root:
            if d['sid'][i].lower().startswith(m[:6].lower()) or len(root) == 1: M = d['loc'][i]; break
        V = V @ M[:3, :3].T + M[:3, 3]; o = mesh(m, V + np.array([(k % 8) * 14, (k // 8) * -22, 0]), d['F'], d['T'][[i for f in d['FT'] for i in f]]); o.data.materials.clear(); o.data.materials.append(tex(t))
bpy.ops.mesh.primitive_plane_add(size=400); cam((49, -90, 28), (49, -8, 5), 32, (1500, 700)); shoot(O + '/v.png', 10)
