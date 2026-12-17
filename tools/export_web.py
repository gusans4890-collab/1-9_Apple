"""Blender -> web.  Run:  blender -b CircularCampus_v8_rc.blend --python tools/export_web.py
Writes assets/campus.glb (static model, Draco), assets/instances.bin + instances.json (trees, houses, cars, panels)
and assets/ground.bin (walking height and blocked cells)."""
import bpy, os, sys, json, math, collections
import numpy as np
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")
SRC = r"C:\Users\M\Desktop\CircularCampus"; sys.path.insert(0, SRC)
import circular_campus_v8_rc as m
v = m.v; sc = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get()

# ---- materials: one plain colour each, glass transparent
simple = {}
def mat(old):
    n = old.name if old else "none"
    if n not in simple:
        q = bpy.data.materials.new("W_" + n); q.use_nodes = True; b = next(x for x in q.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
        c = old.diffuse_color if old else (.6, .6, .6, 1); b.inputs["Base Color"].default_value = (*c[:3], 1); b.inputs["Roughness"].default_value = .9
        if old and old.node_tree:
            o = next((x for x in old.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
            if o: b.inputs["Roughness"].default_value = o.inputs["Roughness"].default_value; b.inputs["Metallic"].default_value = o.inputs["Metallic"].default_value
        simple[n] = q
    return simple[n]

# ---- static meshes, merged per zone
def zone(o):
    c = o.original.users_collection[0].name if o.original.users_collection else ""
    if c.startswith("20_"): return "inner"
    if c[:2] in ("01", "02", "03", "04", "05", "06", "07", "08", "09", "10"): return "ring"
    if o.name in ("Terrain", "Neighbour_Buildings", "Houses") or o.name.startswith(("Roads_", "Road_Mark")): return "town"
    return "yard" if c.startswith("11") else "site"
Z = collections.defaultdict(lambda: ([], [], [], {}))
inst = collections.defaultdict(list); protos = {}
for i in dg.object_instances:
    o = i.object
    if o.type != 'MESH' or o.name.startswith("Gate_Arm_") or (i.is_instance and i.parent and i.parent.name == "Cars_Moving"): continue       # these move: js/traffic.js
    if i.is_instance:
        a = i.matrix_world; s = a.to_scale(); e = a.to_euler(); inst[(i.parent.name if i.parent else "", o.name)].append((*a.translation, e.z, *s)); protos.setdefault(o.name, o.original); continue
    if i.instance_object is None and any(q.type == 'NODES' for q in o.modifiers): continue
    me = o.to_mesh(); me.calc_loop_triangles(); n = len(me.vertices)
    if not me.loop_triangles: o.to_mesh_clear(); continue
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); w = np.array(i.matrix_world); co = co @ w[:3, :3].T + w[:3, 3]
    t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("vertices", t); mi = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get("material_index", mi)
    V, F, I, M = Z[zone(o)]; b = sum(len(q) for q in V); names = [x.name if x else "none" for x in o.data.materials] or ["none"]
    lut = np.array([M.setdefault(k, len(M)) for k in names]); V.append(co); F.append(t.reshape(-1, 3) + b); I.append(lut[np.clip(mi, 0, len(names) - 1)]); o.to_mesh_clear()
made = []
def build(name, co, tri, mi, mats):
    me = bpy.data.meshes.new(name); me.vertices.add(len(co)); me.vertices.foreach_set("co", co.ravel()); k = len(tri); me.loops.add(k * 3); me.loops.foreach_set("vertex_index", tri.ravel()); me.polygons.add(k)
    me.polygons.foreach_set("loop_start", np.arange(0, k * 3, 3)); me.polygons.foreach_set("material_index", mi); [me.materials.append(q) for q in mats]; me.update(calc_edges=True); me.validate(); me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=.55)
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); made.append(o); return o
for z, (V, F, I, M) in Z.items(): build("Z_" + z, np.concatenate(V), np.concatenate(F), np.concatenate(I), [mat(bpy.data.materials.get(k)) for k in M]); print("WEB zone", z, sum(len(q) for q in F))
for n, o in protos.items():
    me = o.data.copy(); 
    for k, q in enumerate(o.data.materials): me.materials[k] = mat(q)
    q = bpy.data.objects.new("P_" + n, me); sc.collection.objects.link(q); made.append(q)
# ---- instances
rows, idx = [], []
for (p, n), L in inst.items(): idx.append(dict(set=p, proto="P_" + n.replace(".", "_"), start=sum(len(q) for q in rows), count=len(L))); rows.append(np.array(L, np.float32))
np.concatenate(rows).astype("<f4").tofile(os.path.join(OUT, "instances.bin")); json.dump(idx, open(os.path.join(OUT, "instances.json"), "w"))
print("WEB instances", sum(len(q) for q in rows), [(q["set"], q["proto"], q["count"]) for q in idx])
# ---- walking ground: height in cm, blocked flag
X, Y, S = (-500, 440), (-900, 330), 2.0; nx, ny = int((X[1] - X[0]) / S) + 1, int((Y[1] - Y[0]) / S) + 1
H = np.array([[m.road_h(X[0] + i * S, Y[0] + j * S) * 100 for i in range(nx)] for j in range(ny)], np.int16); B = np.zeros((ny, nx), np.uint8)
gx, gy = np.meshgrid(X[0] + np.arange(nx) * S, Y[0] + np.arange(ny) * S)
for b in m.D["buildings"]:
    p = b["p"]; c = m.centroid(p)
    if not (X[0] < c[0] < X[1] and Y[0] < c[1] < Y[1]) or m.area(p) > 60000 or (b["n"] or "") == "Apple Stage": continue
    k = np.zeros(gx.shape, bool)
    for a, q in zip(p, p[1:] + p[:1]):
        if a[1] != q[1]: k ^= ((a[1] > gy) != (q[1] > gy)) & (gx < (q[0] - a[0]) * (gy - a[1]) / (q[1] - a[1]) + a[0])
    B[k] = 1
r = np.hypot(gx, gy); B[(r > 170) & (r < 229)] = 1; B[np.hypot(gx - m.THEATRE[0], gy - m.THEATRE[1]) < 21] = 1
with open(os.path.join(OUT, "ground.bin"), "wb") as f: f.write(H.astype("<i2").tobytes()); f.write(B.tobytes())
json.dump(dict(x0=X[0], y0=Y[0], step=S, nx=nx, ny=ny), open(os.path.join(OUT, "ground.json"), "w"))
v.build_materials(); m.step4_ring.protos(m); print("WEB interior", m.step4_ring.website(m, os.path.join(OUT, "interior.json")))
# ---- GLB
bpy.ops.object.select_all(action='DESELECT')
for o in made: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "campus.glb"), use_selection=True, export_format='GLB', export_apply=False, export_texcoords=False, export_normals=True, export_yup=True, export_animations=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=16, export_draco_normal_quantization=8)
print("WEB done", {f: os.path.getsize(os.path.join(OUT, f)) // 1024 for f in os.listdir(OUT)})
