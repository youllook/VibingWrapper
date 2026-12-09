"""海岸長板下坡 — 遠景（天、雲、海、海灣、小鎮、山）的 Blender 場景與算圖。
blender -b --factory-startup -P far_scene.py -- --work <資料夾> --pass A|B|test [--start 1 --end 420 --step 1] [--res 1600x900]
  A：陸地＋海（核可圖投影當底色，太陽、雲影、海面反光與浪是算的），不含雲。
  B：只有體積雲，透明背景。
  test：兩者一起算一格（看樣子與量時間）。
座標：three (x, y, z) → Blender (x, −z, y)。鏡頭照 themes/skate-coast 鎖定的那一顆，視角放大 8%（切片的底圖本來就多留 8%）。"""
import bpy, bmesh, sys, os, math, time
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda k, d=None: argv[argv.index('--' + k) + 1] if '--' + k in argv else d
WORK, PASS = opt('work'), opt('pass', 'test')
START, END, STEP = int(opt('start', 1)), int(opt('end', 1)), int(opt('step', 1))
RX, RY = map(int, opt('res', '1600x900').split('x'))
FPS = int(opt('fps', 24))
R, G, SL, VERGE, TH0, TH1 = 110.0, 0.09, -95.0, 7.0, -0.5, 2.6
MARGIN = 1.08
B = lambda x, y, z: Vector((x, -z, y))

# ── 跟 scene.js 同一套地形公式 ──
def hash2(x, y):
    s = np.sin(x * 127.1 + y * 311.7) * 43758.5453
    return s - np.floor(s)
sm = lambda t: t * t * (3 - 2 * t)
smooth = lambda a, b, x: sm(np.clip((x - a) / (b - a), 0, 1))
def noise(x, y):
    xi, yi = np.floor(x), np.floor(y); fx, fy = sm(x - xi), sm(y - yi)
    a, b, c, d = hash2(xi, yi), hash2(xi + 1, yi), hash2(xi, yi + 1), hash2(xi + 1, yi + 1)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
fbm = lambda x, y: noise(x, y) * 0.55 + noise(x * 2.1 + 9, y * 2.1 + 4) * 0.3 + noise(x * 4.3 + 2, y * 4.3 + 7) * 0.15
KEY = [[-112, 700], [-112, -120], [-80, -300], [-10, -420], [-17, -747], [-104, -1029], [-302, -1247], [-560, -1400],
       [-760, -1385], [-800, -1470], [-640, -1570], [-620, -1900], [-800, -2600], [-1150, -3700], [-1800, -6200]]
def coast():
    pts = []
    for i in range(len(KEY) - 1):
        p0, p1, p2, p3 = KEY[max(0, i - 1)], KEY[i], KEY[i + 1], KEY[min(len(KEY) - 1, i + 2)]
        for k in range(8):
            t = k / 8; t2 = t * t; t3 = t2 * t
            pts.append([0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3) for j in (0, 1)])
    pts.append(KEY[-1]); return np.array(pts)
COAST = coast()
def inland(x, z):
    best = np.full(x.shape, 1e18); side = np.ones(x.shape)
    for i in range(len(COAST) - 1):
        ax, az = COAST[i]; bx, bz = COAST[i + 1]; dx, dz = bx - ax, bz - az
        t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        px, pz = x - ax - dx * t, z - az - dz * t; d = px * px + pz * pz
        m = d < best; best = np.where(m, d, best); side = np.where(m, np.where(dx * pz - dz * px > 0, 1.0, -1.0), side)
    return np.sqrt(best) * side
def farY(x, z):
    d = inland(x, z)
    beach = np.minimum(d, 45) * 0.04; plain = np.maximum(0, d - 45) * 0.07 / (1 + d / 2500)
    mtn = smooth(180, 1500, d) * (120 + 330 * fbm(x / 1100, z / 1100)) + smooth(60, 500, d) * 40 * fbm(x / 260 + 3, z / 260)
    rho = np.hypot(x - R, z); th = np.clip(np.arctan2(-z, R - x), TH0, TH1)
    home = -G * R * th + np.where(rho > R + VERGE, -(rho - R - VERGE) * 0.95, 40 * smooth(R, 0, rho))
    land = np.maximum(SL + 0.5 + beach + plain + mtn, np.minimum(home, SL + 0.5 + d * 1.2))
    return np.where(d <= 0, SL - 3 + np.maximum(d, -60) * 0.05, land), d

# ── 場景 ──
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = RX, RY, 100
sc.render.fps = FPS; sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.compression = 30
sc.render.film_transparent = False
cy = sc.cycles; cy.use_denoising = True; cy.volume_bounces = 0; cy.max_bounces = 5; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for t in ('CUDA',):
        try:
            pr.compute_device_type = t; pr.get_devices()
            if any(d.type == t for d in pr.devices): break
        except Exception: pass
    for d in pr.devices: d.use = d.type != 'CPU'
    cy.device = 'GPU'; print('GPU', pr.compute_device_type, [d.name for d in pr.devices if d.use])
except Exception as e: print('GPU 設定失敗，用 CPU', e)
col = sc.collection
def add_mesh(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); ob = bpy.data.objects.new(name, me); col.objects.link(ob); return ob
def grid(name, x0, x1, z0, z1, nx, nz, yfn):
    xs, zs = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(z0, z1, nz + 1)); x, z = xs.ravel(), zs.ravel(); y, extra = yfn(x, z)
    v = np.stack([x, -z, y], 1); i = np.arange(nx * nz); a = i + i // nx
    f = np.stack([a, a + 1, a + nx + 2, a + nx + 1], 1)
    ob = add_mesh(name, v.tolist(), f.tolist())
    for p in ob.data.polygons: p.use_smooth = True
    return ob, extra

# 鏡頭
cam_d = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_d); col.objects.link(cam); sc.camera = cam
th = -4.8 / R; rho = R + 0.1
cam.location = B(R - rho * math.cos(th), -G * R * th + 1.8, -rho * math.sin(th))
yaw, pit = math.radians(12) + 4.8 / R, math.radians(-9)
fwd = B(-math.sin(yaw) * math.cos(pit), math.sin(pit), -math.cos(yaw) * math.cos(pit))
cam.rotation_euler = fwd.to_track_quat('-Z', 'Y').to_euler()
cam_d.sensor_fit = 'VERTICAL'; cam_d.angle_y = 2 * math.atan(MARGIN * math.tan(math.radians(25))); cam_d.clip_start = 0.5; cam_d.clip_end = 60000

SUN_DIR = B(0.55, 0.78, 0.38).normalized()
sun_d = bpy.data.lights.new('sun', 'SUN'); sun = bpy.data.objects.new('sun', sun_d); col.objects.link(sun)
sun.rotation_euler = SUN_DIR.to_track_quat('Z', 'Y').to_euler(); sun_d.energy = 3.6; sun_d.color = (1.0, 0.95, 0.84); sun_d.angle = math.radians(1.5)

def nt_of(idblock):
    try: idblock.use_nodes = True
    except Exception: pass
    nt = idblock.node_tree; nt.nodes.clear(); return nt
class N:
    """少打字的節點小工具。"""
    def __init__(s, nt): s.nt = nt
    def new(s, t, **kw):
        n = s.nt.nodes.new(t)
        for k, v in kw.items():
            if hasattr(n, k): setattr(n, k, v)
            else: n.inputs[k].default_value = v
        return n
    def link(s, a, b): s.nt.links.new(a, b)
    def math(s, op, a, b=None, c=None):
        if op == 'SMOOTHSTEP':
            n = s.nt.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'
            for k, v in (('From Min', a), ('From Max', b), ('Value', c)):
                if isinstance(v, (int, float)): n.inputs[k].default_value = v
                else: s.link(v, n.inputs[k])
            return n.outputs[0]
        n = s.nt.nodes.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: s.link(v, n.inputs[i])
        return n.outputs[0]

def paint_tex(n, path):
    """核可圖用畫面座標貼上去（這顆鏡頭多了 8% 視角，所以先縮回來）。"""
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping')
    pass   # 這顆鏡頭的視角就是底圖板子的範圍（板子放大 1.08，鏡頭視角也放大 1.08），所以畫面座標直接對圖
    n.link(tc.outputs['Window'], mp.inputs[0])
    im = n.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(path, check_existing=True); im.extension = 'EXTEND'; n.link(mp.outputs[0], im.inputs[0]); return im.outputs[0]
def land_mask(n):
    """畫面上哪裡是陸地，看核可圖的遮罩，不看白模（白模的海岸線跟畫的對不準）。"""
    o = paint_tex(n, os.path.join(WORK, 'mask.png')); o.node.image.colorspace_settings.name = 'Non-Color'
    sp = n.new('ShaderNodeSeparateColor'); n.link(o, sp.inputs[0]); return sp.outputs['Red']
def masked(n, shader_out, other_out=None):
    mx = n.new('ShaderNodeMixShader'); n.link(land_mask(n), mx.inputs[0])
    if other_out is None: other_out = n.new('ShaderNodeBsdfTransparent').outputs[0]
    n.link(other_out, mx.inputs[1]); n.link(shader_out, mx.inputs[2]); return mx.outputs[0]

world = bpy.data.worlds.new('w'); sc.world = world; wn = N(nt_of(world))
bg = wn.new('ShaderNodeBackground'); bg.inputs[0].default_value = (0.36, 0.48, 0.80, 1); bg.inputs[1].default_value = 1.0
bg2 = wn.new('ShaderNodeBackground'); bg2.inputs[0].default_value = (0.05, 0.20, 0.60, 1); bg2.inputs[1].default_value = 1.0
bg3 = wn.new('ShaderNodeBackground'); wn.link(paint_tex(wn, os.path.join(WORK, 'sky_grad.png')), bg3.inputs[0])
lp = wn.new('ShaderNodeLightPath'); wm = wn.new('ShaderNodeMixShader'); wn.link(lp.outputs['Is Glossy Ray'], wm.inputs[0]); wn.link(bg.outputs[0], wm.inputs[1]); wn.link(bg2.outputs[0], wm.inputs[2])
wm2 = wn.new('ShaderNodeMixShader'); wn.link(lp.outputs['Is Camera Ray'], wm2.inputs[0]); wn.link(wm.outputs[0], wm2.inputs[1]); wn.link(bg3.outputs[0], wm2.inputs[2])
wn.link(wm2.outputs[0], wn.new('ShaderNodeOutputWorld').inputs[0])

TIME = []   # (函式) 每格呼叫一次，把跟時間有關的節點數值設好
def mnoise(n, vec, scale, detail, vel, wrate, stretch=(1, 1, 1)):
    """會動的雜訊：整片往 vel 漂，同時自己慢慢變形（第四維）。"""
    mp = n.new('ShaderNodeMapping'); n.link(vec, mp.inputs[0]); mp.inputs['Scale'].default_value = stretch
    nz = n.new('ShaderNodeTexNoise'); nz.noise_dimensions = '4D'; nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = detail
    n.link(mp.outputs[0], nz.inputs['Vector'])
    TIME.append(lambda t, mp=mp, nz=nz: (setattr(mp.inputs['Location'], 'default_value', (vel[0] * t * stretch[0], vel[1] * t * stretch[1], 0)), setattr(nz.inputs['W'], 'default_value', t * wrate)))
    return nz.outputs[0]
CLOUD_H = 1300.0
def cloud_shadow(n, pos):
    """雲影：頭頂 1300 m 有一層看不見的雲（雜訊），從地表這一點沿太陽方向往上找它 → 影子會照著山的起伏披下來。回傳 0（晴）～1（影子裡）。"""
    sp = n.new('ShaderNodeSeparateXYZ'); n.link(pos, sp.inputs[0])
    k = n.math('DIVIDE', n.math('SUBTRACT', CLOUD_H, sp.outputs['Z']), SUN_DIR.z)
    sc_ = n.new('ShaderNodeVectorMath'); sc_.operation = 'SCALE'; sc_.inputs[0].default_value = SUN_DIR[:]; n.link(k, sc_.inputs['Scale'])
    ad = n.new('ShaderNodeVectorMath'); ad.operation = 'ADD'; n.link(pos, ad.inputs[0]); n.link(sc_.outputs[0], ad.inputs[1])
    return n.math('SMOOTHSTEP', 0.57, 0.66, mnoise(n, ad.outputs[0], 1 / 800, 3, (-26, 10), 0.02))
LAND_LIT, LAND_DARK = 0.8, 0.75
def land_shader(n, pos):
    """陸地只輸出「光影」這一張灰階（晴＝0.8，雲影裡變暗）；顏色留給即時畫面拿高解析底圖去乘，細節才不會被影片壓糊。"""
    e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 1, 1, 1)
    n.link(n.math('MULTIPLY', n.math('SUBTRACT', 1, n.math('MULTIPLY', cloud_shadow(n, pos), LAND_DARK)), LAND_LIT), e.inputs[1]); return e.outputs[0]
# 陸地
m_land = bpy.data.materials.new('land'); n = N(nt_of(m_land)); geo = n.new('ShaderNodeNewGeometry')
n.link(masked(n, land_shader(n, geo.outputs['Position'])), n.new('ShaderNodeOutputMaterial').inputs[0])
terr, _ = grid('terrain', -2600, 4200, -6400, 700, 340, 355, farY); terr.data.materials.append(m_land)
# 背板：地形輪廓跟畫的山對不上的地方，後面還有東西墊著
bp = add_mesh('backdrop', [tuple(cam.location + fwd * 30000 + Vector((0, 0, 1)).cross(fwd).normalized() * sx * 60000 + Vector((0, 0, sz * 30000))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)])
bp.data.materials.append(m_land)

# 海
def seaY(x, z):
    return np.full(x.shape, SL), inland(x, z)
sea, shore = grid('sea', -3400, 1400, -4200, 900, 400, 425, seaY)
at = sea.data.attributes.new('shore', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.clip(-shore, 0, 2000).astype(np.float32))
far_sea = add_mesh('sea_far', [(-60000, -900, SL - 0.5), (60000, -900, SL - 0.5), (60000, 60000, SL - 0.5), (-60000, 60000, SL - 0.5)], [(0, 1, 2, 3)])
at = far_sea.data.attributes.new('shore', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.full(4, 2000, np.float32))
m_sea = bpy.data.materials.new('sea'); n = N(nt_of(m_sea))
paint = paint_tex(n, os.path.join(WORK, 'sea_paint.png'))
geo = n.new('ShaderNodeNewGeometry'); P = geo.outputs['Position']
moving_noise = lambda scale, detail, vel, wrate, stretch=(1, 1, 1): mnoise(n, P, scale, detail, vel, wrate, stretch)
# 浪的凹凸：湧浪（大、慢）＋風浪（小、快），往岸邊推
h = n.math('ADD', moving_noise(1 / 55, 2, (-2.5, 1.5), 0.10), n.math('MULTIPLY', moving_noise(1 / 9, 3, (-1.2, 0.8), 0.35), 0.35))
bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.55; bump.inputs['Distance'].default_value = 3.0; n.link(h, bump.inputs['Height'])
# 底色：核可圖的海色（自己發亮，不再被打一次光）× 橫向的明暗水紋 × 雲影
streak = n.math('ADD', n.math('MULTIPLY', moving_noise(1 / 14, 3, (-1.5, 0.9), 0.30, (0.22, 1, 1)), 0.34), n.math('MULTIPLY', moving_noise(1 / 60, 2, (-2.5, 1.5), 0.10, (0.3, 1, 1)), 0.22))
shade = n.math('MULTIPLY', n.math('ADD', 0.72, n.math('MULTIPLY', streak, 1.6)), n.math('SUBTRACT', 1, n.math('MULTIPLY', cloud_shadow(n, P), 0.38)))
base = n.new('ShaderNodeEmission'); n.link(paint, base.inputs[0]); n.link(shade, base.inputs[1])
gl = n.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.16; gl.inputs[0].default_value = (1, 1, 1, 1); n.link(bump.outputs[0], gl.inputs['Normal'])
lw = n.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.22; n.link(bump.outputs[0], lw.inputs['Normal'])
mix = n.new('ShaderNodeMixShader'); n.link(n.math('ADD', n.math('MULTIPLY', lw.outputs['Fresnel'], 0.16), 0.02), mix.inputs[0]); n.link(base.outputs[0], mix.inputs[1]); n.link(gl.outputs[0], mix.inputs[2])
# 浪線：沿「離岸距離」的等距線，一道一道往岸上推；最後一道在沙灘上來回
sh = n.new('ShaderNodeAttribute'); sh.attribute_name = 'shore'; S = sh.outputs['Fac']
brk = moving_noise(1 / 70, 2, (0, 0), 0.05)
ph = n.new('ShaderNodeValue'); TIME.append(lambda t: setattr(ph.outputs[0], 'default_value', t * 2 * math.pi / 3.2))
lam = n.math('ADD', 26, n.math('MULTIPLY', S, 0.10))                                   # 浪與浪的間距：岸邊 26 m，往外越來越寬
tph = n.new('ShaderNodeValue'); TIME.append(lambda t: setattr(tph.outputs[0], 'default_value', t / 6.0))      # 每 6 秒一道浪上岸
phase = n.math('ADD', n.math('ADD', n.math('DIVIDE', S, lam), tph.outputs[0]), n.math('MULTIPLY', brk, 1.6))
crest = n.math('SMOOTHSTEP', 0.72, 0.94, n.math('SINE', n.math('MULTIPLY', phase, 2 * math.pi)))
sxyz = n.new('ShaderNodeSeparateXYZ'); n.link(P, sxyz.inputs[0])
bay = n.math('SMOOTHSTEP', 520, 900, sxyz.outputs['Y'])                                   # 只有海灣那一段有浪線；腳下崖邊是深水
near = n.math('MULTIPLY', n.math('SUBTRACT', 1, n.math('SMOOTHSTEP', 40, 300, S)), bay)
torn = n.math('SMOOTHSTEP', 0.30, 0.55, moving_noise(1 / 14, 2, (-1, 0.6), 0.2))                # 浪線不是整條，一段一段
swash = n.math('MULTIPLY', n.math('MULTIPLY', n.math('SUBTRACT', 1, n.math('SMOOTHSTEP', 1, n.math('ADD', 8, n.math('MULTIPLY', n.math('SINE', ph.outputs[0]), 5)), S)), 0.9), bay)
caps = n.math('MULTIPLY', n.math('SMOOTHSTEP', 0.70, 0.78, moving_noise(1 / 26, 4, (-3.5, 2.0), 0.25)), n.math('SMOOTHSTEP', 250, 900, S))   # 外海零星白頭浪
foam = n.math('MINIMUM', 1, n.math('ADD', n.math('ADD', n.math('MULTIPLY', n.math('MULTIPLY', crest, near), torn), swash), n.math('MULTIPLY', caps, 0.35)))
# 海面閃光：太陽在背後，真的反光到不了鏡頭，用會閃的橫向亮點補（一片一片出現，不是滿海都有）
spark = n.math('MULTIPLY', n.math('SMOOTHSTEP', 0.66, 0.70, moving_noise(1 / 3, 2, (-0.8, 0.5), 1.6, (0.3, 1, 1))), n.math('SMOOTHSTEP', 0.36, 0.52, moving_noise(1 / 160, 2, (-2, 1), 0.06)))
foam = n.math('MAXIMUM', foam, spark)
em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = (0.97, 0.99, 1.0, 1); em.inputs[1].default_value = 1.0
mix2 = n.new('ShaderNodeMixShader'); n.link(foam, mix2.inputs[0]); n.link(mix.outputs[0], mix2.inputs[1]); n.link(em.outputs[0], mix2.inputs[2])
n.link(masked(n, land_shader(n, P), mix2.outputs[0]), n.new('ShaderNodeOutputMaterial').inputs[0])
sea.data.materials.append(m_sea); far_sea.data.materials.append(m_sea)

# 雲：位置照白模那一排球（同一個亂數種子）。球併成一團 → 體素重建成一個殼 → 兩層雜訊把表面推成一球一球，雜訊場慢慢穿過去＝雲在翻滾。
# （試過真的體積雲：這張顯卡一格八分鐘，而且打光壓不住，不划算。）
seed = [7]
def rnd():
    seed[0] = (seed[0] * 1664525 + 1013904223) & 0xFFFFFFFF; return seed[0] / 4294967296
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0); ico = bpy.data.meshes.new('ico'); bm.to_mesh(ico); bm.free()
iv = np.array([v.co[:] for v in ico.vertices]); ifc = np.array([p.vertices[:] for p in ico.polygons])
V, F = [], []
for c in range(34):
    az = math.radians(-75 + c * 4.6 + rnd() * 3); dist = 12000 + rnd() * 5000; big = 0.6 + 1.5 * rnd() ** 1.6 + (0.8 if 14 < c < 26 else 0)
    cx, cz = math.sin(az) * dist, -math.cos(az) * dist; base = 230 + rnd() * 200; w = 1000 * big
    for i in range(26):
        u = (rnd() - 0.5) * 2; up = (1 - u * u) * rnd(); r = (190 + 250 * rnd()) * big * (0.6 + 0.6 * up)
        p = B(cx + math.cos(az) * u * w, base + up * 720 * big + r * 0.5, cz + math.sin(az) * u * w + (rnd() - 0.5) * 500)
        vv = iv * np.array([r, r, r * 0.9]) + np.array(p); vv[:, 2] = np.maximum(vv[:, 2], base)      # 雲底壓平
        F.extend((ifc + len(V)).tolist()); V.extend(vv.tolist())
src = add_mesh('cloud_src', V, F)
rm = src.modifiers.new('rm', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = float(opt('voxel', 27)); rm.use_smooth_shade = True
dg = bpy.context.evaluated_depsgraph_get(); cme = bpy.data.meshes.new_from_object(src.evaluated_get(dg), depsgraph=dg)
src.hide_render = True
vol = bpy.data.objects.new('clouds', cme); col.objects.link(vol)
for p in cme.polygons: p.use_smooth = True
print('@@ cloud faces', len(cme.polygons), flush=True)
for nm, scale, strength, vel in (('big', 520, 260, (16, -7, 22)), ('small', 190, 120, (-9, 12, 16)), ('fine', 85, 80, (7, 5, -11)), ('tiny', 42, 34, (-5, 8, 9))):
    tex = bpy.data.textures.new(nm, 'CLOUDS'); tex.noise_scale = scale; tex.noise_depth = 2; tex.noise_basis = 'ORIGINAL_PERLIN'
    emp = bpy.data.objects.new('o_' + nm, None); col.objects.link(emp)
    dm = vol.modifiers.new(nm, 'DISPLACE'); dm.texture = tex; dm.strength = strength; dm.mid_level = 0.45; dm.texture_coords = 'OBJECT'; dm.texture_coords_object = emp
    TIME.append(lambda t, emp=emp, vel=vel: setattr(emp, 'location', (vel[0] * t, vel[1] * t, vel[2] * t)))
if PASS != 'C': TIME.append(lambda t: setattr(vol, 'location', (-10 * t, 0, 0)))             # 整排雲慢慢往左飄
m_c = bpy.data.materials.new('cloud'); n = N(nt_of(m_c)); geo = n.new('ShaderNodeNewGeometry')
# 雲的明暗自己畫（動畫的畫法）：朝「左上前方」的面是白的、背面與雲底是淡藍，凹縫再壓一點藍。
# 真的太陽在鏡頭背後，照實算整朵雲都是正面受光、一片死白，看不出一球一球。
lv = n.new('ShaderNodeVectorMath'); lv.operation = 'DOT_PRODUCT'; n.link(geo.outputs['Normal'], lv.inputs[0]); LIGHT_NODE = lv; lv.inputs[1].default_value = Vector((-0.38, -0.42, 0.82)).normalized()[:]
lit = n.math('SMOOTHSTEP', -0.15, 0.50, lv.outputs['Value'])
ao = n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 420; ao.samples = 8
occ = n.math('SMOOTHSTEP', 0.30, 0.85, ao.outputs['AO'])
k = n.math('MULTIPLY', lit, n.math('ADD', 0.45, n.math('MULTIPLY', occ, 0.55)))
ramp = n.new('ShaderNodeValToRGB'); n.link(k, ramp.inputs[0]); ce_ = ramp.color_ramp.elements
ce_[0].position = 0.0; ce_[0].color = (0.36, 0.52, 0.86, 1); ce_[1].position = 1.0; ce_[1].color = (1.0, 1.0, 1.0, 1)
mid = ramp.color_ramp.elements.new(0.45); mid.color = (0.66, 0.80, 0.98, 1); hi = ramp.color_ramp.elements.new(0.78); hi.color = (0.97, 0.985, 1.0, 1)
ce = n.new('ShaderNodeEmission'); n.link(ramp.outputs[0], ce.inputs[0]); ce.inputs[1].default_value = 1.0
n.link(ce.outputs[0], n.new('ShaderNodeOutputMaterial').inputs[0]); cme.materials.append(m_c)
vol.visible_shadow = True

# 雲單獨一層（--pass C）：環景（經緯）鏡頭、透明背景，只算雲。雲的排列沿方位角每 PANO_A 度重複一次（左右各放一份分身），
# 所以這張長條左右接得起來 → 即時畫面把它沿方位角一直捲，雲就能無限往旁邊飄，不受影片循環長度限制。
PANO_A, PANO_AZC, PANO_EL0, PANO_EL1 = 34 * 4.6, -75 + 34 * 4.6 / 2 - 1.5, -1.5, -1.5 + 400 / 3072 * 34 * 4.6
if PASS == 'C':
    for ob in (terr, bp, sea, far_sea): ob.hide_render = True
    sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'
    from mathutils import Matrix
    for sgn in (-1, 1):                      # 左右各一份真的分身（同一份網格、同樣的變形，整個繞鏡頭轉一個週期；打光方向也跟著轉，明暗才接得起來）
        th_ = -sgn * math.radians(PANO_A); Rz = Matrix.Rotation(th_, 4, 'Z')
        o2 = bpy.data.objects.new('clouds%d' % sgn, cme.copy()); col.objects.link(o2); o2.rotation_euler = (0, 0, th_)
        for dm in vol.modifiers:
            e0 = dm.texture_coords_object; e2 = bpy.data.objects.new(e0.name + str(sgn), None); col.objects.link(e2); e2.rotation_euler = (0, 0, th_)
            d2 = o2.modifiers.new(dm.name, 'DISPLACE'); d2.texture = dm.texture; d2.strength = dm.strength; d2.mid_level = dm.mid_level; d2.texture_coords = 'OBJECT'; d2.texture_coords_object = e2
            TIME.append(lambda t, e0=e0, e2=e2, Rz=Rz: setattr(e2, 'location', (Rz @ Vector(e0.location))[:]))
        m2 = m_c.copy(); o2.data.materials.clear(); o2.data.materials.append(m2)
        for nd in m2.node_tree.nodes:
            if nd.type == 'VECT_MATH' and nd.operation == 'DOT_PRODUCT': nd.inputs[1].default_value = (Rz @ Vector(LIGHT_NODE.inputs[1].default_value))[:]
    azc = math.radians(PANO_AZC); cam.rotation_euler = B(math.sin(azc), 0, -math.cos(azc)).to_track_quat('-Z', 'Y').to_euler()
    cam.location = (0, 0, cam.location.z)
    cam_d.type = 'PANO'; tgt = cam_d if hasattr(cam_d, 'panorama_type') else cam_d.cycles
    tgt.panorama_type = 'EQUIRECTANGULAR'
    tgt.longitude_min, tgt.longitude_max = -math.radians(PANO_A / 2), math.radians(PANO_A / 2)
    tgt.latitude_min, tgt.latitude_max = math.radians(PANO_EL0), math.radians(PANO_EL1)
    sc.render.resolution_x, sc.render.resolution_y = 3072, 400
    print('@@ pano', PANO_A, PANO_AZC, PANO_EL0, PANO_EL1, flush=True)
def set_time(frame):
    t = (frame - 1) / FPS
    for f in TIME: f(t)
def configure(p):
    cy.samples = int(opt('spp', 40))
out = os.path.join(WORK, 'pass' + PASS); os.makedirs(out, exist_ok=True)
configure(PASS)
if opt('save'): bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'far.blend'))
for fr in range(START, END + 1, STEP):
    fp = os.path.join(out, f'{fr:04d}.png')
    if os.path.exists(fp) and not opt('force'): continue
    sc.frame_set(fr); set_time(fr); sc.render.filepath = fp; t0 = time.time()
    bpy.ops.render.render(write_still=True); print(f'@@ frame {fr} {time.time() - t0:.1f}s', flush=True)
