"""Pasang rangka Pak Juned pada model patung, lalu tulis GLB ringan untuk game.

Jalankan: blender -b --factory-startup -P scripts/rig-juned.py -- masukan.glb public/pak-juned.glb
Masukan boleh .blend hasil penyederhanaan supaya percobaan berikutnya cepat.
Satuan meter, depan +z, kiri karakter +x, sama dengan src/world/character.ts.
"""
import json, math, os, struct, sys, tempfile
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.kdtree import KDTree

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
SCALE, SHIFT, FACES = 1.573, 0.03, 56000
smooth = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (v - a) / (b - a))))

# ---------- Sendi di pose patungnya ----------
BONES = [('root', None, (0, 0, 0)), ('hip', 'root', (0, 0.86, 0)), ('chest', 'hip', (0, 1.06, 0)), ('neck', 'chest', (0, 1.36, 0)), ('head', 'neck', (0, 1.44, 0))]
for s, k in (('L', 1), ('R', -1)):
    BONES += [(f'bahu_{s}', 'chest', (0.07 * k, 1.31, -0.02)), (f'lengan_atas_{s}', f'bahu_{s}', (0.225 * k, 1.29, -0.03)), (f'lengan_bawah_{s}', f'lengan_atas_{s}', (0.318 * k, 1.02, -0.055)),
              (f'tangan_{s}', f'lengan_bawah_{s}', (0.347 * k, 0.83, 0.0)), (f'jempol_1_{s}', f'tangan_{s}', (0.3 * k, 0.775, 0.045)), (f'jempol_2_{s}', f'jempol_1_{s}', (0.28 * k, 0.735, 0.05))]
    for f, a, b in (('telunjuk', (0.335, 0.712, 0.062), (0.315, 0.672, 0.062)), ('tengah', (0.352, 0.708, 0.033), (0.335, 0.665, 0.033)), ('manis', (0.368, 0.712, -0.008), (0.352, 0.672, -0.008))):
        BONES += [(f'{f}_1_{s}', f'tangan_{s}', (a[0] * k, a[1], a[2])), (f'{f}_2_{s}', f'{f}_1_{s}', (b[0] * k, b[1], b[2]))]
    BONES += [(f'paha_{s}', 'hip', (0.1 * k, 0.84, 0)), (f'betis_{s}', f'paha_{s}', (0.145 * k, 0.47, -0.01)), (f'kaki_{s}', f'betis_{s}', (0.18 * k, 0.09, -0.03))]
ID = {b[0]: i for i, b in enumerate(BONES)}
AT = {b[0]: Vector(b[2]) for b in BONES}
PARENT = {b[0]: b[1] for b in BONES}

# Di game, rotasi nol berarti lengan lurus ke bawah. Patungnya membuka lengan, jadi tiap tulang lengan punya putaran di pose patung.
# SPREAD menyisakan sedikit bukaan supaya tangan tidak menembus perut dan sarung.
SPREAD = 0.1
turn = {n: Quaternion() for n in ID}
for s, k in (('L', 1), ('R', -1)):
    down = Vector((math.sin(SPREAD) * k, -math.cos(SPREAD), 0))
    U, F, H = f'lengan_atas_{s}', f'lengan_bawah_{s}', f'tangan_{s}'
    turn[U] = down.rotation_difference(AT[F] - AT[U])
    turn[F] = down.rotation_difference(AT[H] - AT[F])
    turn[H] = turn[F].copy()
    # Jari patung sudah melengkung alami, setara lengkung 0,25 di pose istirahat game.
    z = lambda a: Quaternion((0, 0, 1), a)
    turn[f'jempol_1_{s}'] = turn[H].copy(); turn[f'jempol_2_{s}'] = turn[H].copy()
    for f in ('telunjuk', 'tengah', 'manis'):
        turn[f'{f}_1_{s}'] = turn[H] @ z(-0.25 * k); turn[f'{f}_2_{s}'] = turn[f'{f}_1_{s}'] @ z(-0.275 * k)
local = {n: (turn[PARENT[n]].inverted() @ (AT[n] - AT[PARENT[n]]) if PARENT[n] else Vector()) for n in ID}
inverse = [(Matrix.Translation(AT[n]) @ turn[n].to_matrix().to_4x4()).inverted() for n in ID]

# ---------- Mesh ----------
if SRC.endswith('.blend'):
    bpy.ops.wm.open_mainfile(filepath=SRC)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)
ob = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
def apply(kind, **kw):
    m = ob.modifiers.new(kind, kind)
    for a, v in kw.items(): setattr(m, a, v)
    bpy.ops.object.modifier_apply(modifier=m.name)
if len(ob.data.polygons) > 100000:
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-6); bpy.ops.object.mode_set(mode='OBJECT')
    print('ASLI', len(ob.data.polygons), 'segitiga')
    apply('DECIMATE', ratio=min(1, 260000 / len(ob.data.polygons)), use_collapse_triangulate=True)
me = ob.data
me.transform(Matrix.Scale(SCALE, 4)); me.transform(Matrix.Translation((0, -SHIFT, 0)))
# Arah permukaan yang rapat disimpan, supaya model ringannya tetap terlihat mulus tanpa cuil di pipi dan kumis.
fine = [(v.co.copy(), v.normal.copy()) for v in me.vertices]
fine_tree = KDTree(len(fine))
for i, (p, _) in enumerate(fine): fine_tree.insert(p, i)
fine_tree.balance()
def smooth_normal(v):
    n = Vector()
    for p, i, d in fine_tree.find_n(v.co, 8):
        if fine[i][1].dot(v.normal) > 0.35: n += fine[i][1] / (d + 0.0015)
    return n.normalized() if n.length > 1e-6 else v.normal
# Muka dan tangan dijaga rapat, bagian lain boleh lebih kasar.
g = ob.vertex_groups.new(name='kasar')
for v in me.vertices:
    face = v.co.z > 1.42 and v.co.y < -0.02 and v.co.z < 1.68; hand = abs(v.co.x) > 0.25 and v.co.z < 0.82
    g.add([v.index], 0.12 if face else 0.5 if hand else 1.0, 'REPLACE')
if len(me.polygons) > FACES: apply('DECIMATE', ratio=FACES / len(me.polygons), use_collapse_triangulate=True, vertex_group='kasar', vertex_group_factor=1.0)
ob.vertex_groups.clear(); me = ob.data
for p in me.polygons: p.use_smooth = True

# ---------- Bobot otomatis dari Blender ----------
to_b = lambda p: Vector((p[0], -p[2], p[1]))
arm = bpy.data.objects.new('rangka', bpy.data.armatures.new('rangka')); bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
TAIL = {'hip': AT['chest'], 'chest': AT['neck'], 'neck': AT['head'], 'head': Vector((0, 1.72, 0))}
for s, k in (('L', 1), ('R', -1)):
    TAIL |= {f'bahu_{s}': AT[f'lengan_atas_{s}'], f'lengan_atas_{s}': AT[f'lengan_bawah_{s}'], f'lengan_bawah_{s}': AT[f'tangan_{s}'], f'tangan_{s}': AT[f'tengah_1_{s}'], f'jempol_1_{s}': AT[f'jempol_2_{s}'], f'jempol_2_{s}': Vector((0.268 * k, 0.695, 0.05))}
    for f in ('telunjuk', 'tengah', 'manis'):
        TAIL[f'{f}_1_{s}'] = AT[f'{f}_2_{s}']; TAIL[f'{f}_2_{s}'] = AT[f'{f}_2_{s}'] + Vector((-0.025 * k, -0.045, 0))
for n, t in TAIL.items():
    b = arm.data.edit_bones.new(n); b.head, b.tail = to_b(AT[n]), to_b(t)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
names = {vg.index: vg.name for vg in ob.vertex_groups}
W = [{names[e.group]: e.weight for e in v.groups if e.weight > 1e-4} for v in me.vertices]
P = [(v.co.x, v.co.z, -v.co.y) for v in me.vertices]
print('KOSONG', sum(not w for w in W))

# Warna tiap titik, untuk mengenali sorban merah dan kulit.
img = bpy.data.images['Image_0']; IW, IH = img.size
buf = np.empty(IW * IH * 4, dtype=np.float32); img.pixels.foreach_get(buf); buf = buf.reshape(IH, IW, 4)
uvl = me.uv_layers.active.data; color = [None] * len(P)
for lp in me.loops:
    if color[lp.vertex_index] is None: u, v = uvl[lp.index].uv; color[lp.vertex_index] = buf[int(v % 1 * (IH - 1)), int(u % 1 * (IW - 1)), :3]

near = [[] for _ in P]
for e in me.edges: a, b = e.vertices; near[a].append(b); near[b].append(a)
def pieces(keep):
    seen, out = set(), []
    for i in keep:
        if i in seen: continue
        st, c = [i], []; seen.add(i)
        while st:
            x = st.pop(); c.append(x)
            for y in near[x]:
                if y in keep and y not in seen: seen.add(y); st.append(y)
        out.append(c)
    return out
# Di bawah ujung lengan baju, lengan terpisah dari badan, jadi bobotnya tidak boleh bercampur.
is_arm = lambda n: n[:-2].rstrip('_12') in ('lengan_atas', 'lengan_bawah', 'tangan', 'jempol', 'telunjuk', 'tengah', 'manis')
CUT = 1.02; side = {}
for c in pieces({i for i, p in enumerate(P) if p[1] < CUT}):
    x = sum(P[i][0] for i in c) / len(c); top = max(P[i][1] for i in c); low = min(P[i][1] for i in c)
    kind = ('L' if x > 0 else 'R') if abs(x) > 0.24 and low > 0.5 else 'badan'
    if len(c) > 40: print('POTONG', len(c), round(x, 3), round(low, 2), round(top, 2), kind)
    for i in c: side[i] = kind
scarf = {i for i, c in enumerate(color) if c[0] > 0.12 and c[0] > c[1] * 1.9 and c[2] > c[1] * 0.9 and P[i][1] > 1.0}
# Garis putih di sorban ikut dihitung sorban kalau sebagian besar tetangganya sorban, lalu tepinya dilebarkan satu titik.
for _ in range(6): scarf |= {i for i in range(len(P)) if i not in scarf and P[i][1] > 1.0 and sum(j in scarf for j in near[i]) >= 0.5 * len(near[i])}
scarf |= {j for i in scarf for j in near[i] if 1.02 < P[j][1] < 1.46}
print('SORBAN', len(scarf))
# Baju di balik sorban ikut diam bersama sorbannya, supaya tidak menembus saat lengan terangkat.
scarf_tree = KDTree(len(scarf))
for i in scarf: scarf_tree.insert(P[i], i)
scarf_tree.balance()
hold = {i: 1 - smooth(scarf_tree.find(p)[2], 0.02, 0.075) for i, p in enumerate(P) if i not in scarf and 0.98 < p[1] < 1.44}
def held():
    for i, k in hold.items():
        if k <= 0 or side.get(i) in ('L', 'R'): continue
        w = {n: v * (1 - k) for n, v in W[i].items()}; w['chest'] = w.get('chest', 0) + k * sum(W[i].values()); W[i] = w
for i, (x, y, z) in enumerate(P):
    w = W[i]; k = side.get(i)
    if k in ('L', 'R'):
        w = {n: v for n, v in w.items() if is_arm(n) and n.endswith(k)} or {f'tangan_{k}' if y < 0.83 else f'lengan_bawah_{k}': 1.0}
    else:
        if k == 'badan': w = {n: v for n, v in w.items() if n in ('hip', 'chest')} or {'hip': 1.0}
        if y < 0.92:
            # Sarung dan ujung baju mengikuti kedua kaki, sama seperti sarung yang lama.
            left, up, knee = smooth(x, -0.12, 0.12), smooth(y, 0.72, 0.92), smooth(y, 0.36, 0.58); t = sum(w.values())
            w = {n: v / t * up for n, v in w.items()}
            for s, q in (('L', left), ('R', 1 - left)):
                foot = 1 - smooth(y, 0.075, 0.125)
                for n, v in ((f'paha_{s}', q * knee), (f'betis_{s}', q * (1 - knee) * (1 - foot)), (f'kaki_{s}', q * (1 - knee) * foot)): w[n] = w.get(n, 0) + v * (1 - up)
        elif i in scarf: w = {'chest': 1.0}
        elif y > 1.4:
            h = smooth(y, 1.41, 1.46); w = {'head': h, 'neck': (1 - h) * 0.5, 'chest': (1 - h) * 0.5}
    W[i] = w
# Haluskan sambungan bahu dan leher.
for _ in range(6):
    old = [dict(w) for w in W]
    for i, (x, y, z) in enumerate(P):
        if not (1.02 < y < 1.46) or i in scarf: continue
        m = {}
        for j in near[i]:
            for n, v in old[j].items(): m[n] = m.get(n, 0) + v
        t = sum(m.values()) or 1
        W[i] = {n: old[i].get(n, 0) * 0.5 + m.get(n, 0) / t * 0.5 for n in {*old[i], *m}} if m else old[i]

held()

# ---------- Tulis GLB ----------
index, pos, nor, uv, jo, we, tri = {}, [], [], [], [], [], []
normals = [smooth_normal(v) for v in me.vertices]
# Lengan di dalam lengan baju hampir menempel di kain dan menembusnya saat lengan mengayun. Bagian itu gelap di tekstur
# karena tidak pernah terkena cahaya, jadi dikenali dari situ, lalu dikempiskan ke arah sumbu lengan.
lum = lambda c: c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
texel = lambda t: buf[int(t[1] % 1 * (IH - 1)), int(t[0] % 1 * (IW - 1)), :3]
inner = set()
for p in me.polygons:
    vs = [me.loops[l].vertex_index for l in p.loop_indices]; x, y, z = (sum(P[v][a] for v in vs) / 3 for a in range(3))
    if abs(x) < 0.25 or not 1.06 < y < 1.25 or any(v in scarf for v in vs): continue
    ts = [uvl[l].uv for l in p.loop_indices]; mid = (sum(t[0] for t in ts) / 3, sum(t[1] for t in ts) / 3)
    if sum(lum(texel(t)) for t in (*ts, mid)) / 4 < 0.4: inner.update(v for v in vs if P[v][1] > 1.08)
for v in inner:
    x, y, z = P[v]; cx = 0.3 if x > 0 else -0.3
    P[v] = (cx + (x - cx) * 0.7, y, -0.067 + (z + 0.067) * 0.7)
for p in me.polygons:
    for l in p.loop_indices:
        v = me.loops[l].vertex_index; t = uvl[l].uv; n = normals[v]
        key = (v, round(t[0], 5), round(t[1], 5))
        if key not in index:
            index[key] = len(index); pos.append(P[v]); nor.append((n.x, n.z, -n.y)); uv.append((t[0], 1 - t[1]))
            top = sorted(W[v].items(), key=lambda e: -e[1])[:4]; s = sum(e[1] for e in top); top += [('root', 0.0)] * (4 - len(top))
            jo.append([ID[e[0]] for e in top]); we.append([e[1] / s for e in top])
        tri.append(index[key])
print('LENGAN DALAM', len(inner), 'titik')
def picture(name, size, quality):
    im = bpy.data.images[name].copy(); im.scale(size, size)
    path = os.path.join(tempfile.mkdtemp(), 'x.jpg')
    im.file_format = 'JPEG'; im.filepath_raw = path; im.save(quality=quality); return open(path, 'rb').read()
rough = np.empty(IW * IH * 4, dtype=np.float32); bpy.data.images['Image_1'].pixels.foreach_get(rough); print('ORM rata-rata', rough.reshape(-1, 4).mean(0))
skin = [c for i, c in enumerate(color) if 1.5 < P[i][1] < 1.56 and 0.05 < abs(P[i][0]) < 0.09 and P[i][2] > 0.1]; print('KULIT', np.median(np.array(skin), 0), len(skin))
blob, views, acc = bytearray(), [], []
def view(data, target=None):
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)} | ({'target': target} if target else {})); blob.extend(data); return len(views) - 1
def accessor(a, kind, code, target=34962, **kw):
    a = np.asarray(a); acc.append({'bufferView': view(a.tobytes(), target), 'componentType': code, 'count': len(a), 'type': kind} | kw); return len(acc) - 1
P32 = np.asarray(pos, np.float32); assert len(pos) < 65536
attr = {'POSITION': accessor(P32, 'VEC3', 5126, min=P32.min(0).tolist(), max=P32.max(0).tolist()), 'NORMAL': accessor(np.asarray(nor, np.float32), 'VEC3', 5126), 'TEXCOORD_0': accessor(np.asarray(uv, np.float32), 'VEC2', 5126),
        'JOINTS_0': accessor(np.asarray(jo, np.uint8), 'VEC4', 5121), 'WEIGHTS_0': accessor(np.asarray(we, np.float32), 'VEC4', 5126)}
idx = accessor(np.asarray(tri, np.uint16), 'SCALAR', 5123, 34963)
ibm = accessor(np.asarray([[m[r][c] for c in range(4) for r in range(4)] for m in inverse], np.float32), 'MAT4', 5126, None)
images = [{'bufferView': view(picture(n, s, q)), 'mimeType': 'image/jpeg'} for n, s, q in (('Image_0', 2048, 86), ('Image_1', 512, 85), ('Image_2', 1024, 90))]
nodes = [{'name': 'pak-juned', 'children': [1, len(BONES) + 1]}]
for n in ID: nodes.append({'name': n, 'translation': list(local[n])} | ({'children': [ID[c] + 1 for c in ID if PARENT[c] == n]} if any(PARENT[c] == n for c in ID) else {}))
nodes.append({'name': 'badan', 'mesh': 0, 'skin': 0})
doc = {'asset': {'version': '2.0', 'generator': 'scripts/rig-juned.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
       'meshes': [{'name': 'badan', 'primitives': [{'attributes': attr, 'indices': idx, 'material': 0}]}], 'skins': [{'joints': [i + 1 for i in range(len(BONES))], 'inverseBindMatrices': ibm, 'skeleton': 1}],
       'materials': [{'name': 'juned', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 1}, 'metallicFactor': 0}, 'normalTexture': {'index': 2}}],
       'textures': [{'source': i, 'sampler': 0} for i in range(3)], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'images': images, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
while len(blob) % 4: blob.append(0)
doc['buffers'][0]['byteLength'] = len(blob); js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
with open(OUT, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
print('SELESAI', len(pos), 'titik', len(tri) // 3, 'segitiga', os.path.getsize(OUT) // 1024, 'KB')
