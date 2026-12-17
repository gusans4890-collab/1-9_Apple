// 모델, 하늘, 나무를 만드는 부분
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { Sky } from "three/addons/objects/Sky.js";
import { Traffic } from "./traffic.js";
import { makeInside } from "./inside.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const toWorld = (x, y, z = 0) => new T.Vector3(x, z, -y);           // Blender(z 위) → three(y 위)
const EL = 50 * Math.PI / 180, AZ = 200 * Math.PI / 180;
export const SUN = new T.Vector3(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), -Math.cos(AZ) * Math.cos(EL));

// 땅 재질: 위치에 따라 색이 조금씩 달라지고, 면이 각져 보이지 않게 법선을 위로 맞춤
const GROUND = { Meadow: [.045, .34], Lawn: [.08, .22], Courtyard_Lawn: [.1, .16], Woodland_Floor: [.12, .4], Urban_Ground: [.03, .3], Street: [.06, .1], Asphalt: [.07, .12], Freeway_Concrete: [.04, .1], Path: [.3, .16], Deck_Concrete: [.1, .1] };
const NOISE = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;
function groundMaterial(m, [scale, amount]) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;" + NOISE)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float g = n2(vW.xz * ${scale.toFixed(3)}) * .55 + n2(vW.xz * ${(scale * 6).toFixed(3)}) * .3 + n2(vW.xz * 3.1) * .15;
        diffuseColor.rgb *= 1. + (g - .5) * 2. * ${amount.toFixed(3)};`)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nvec3 nUp = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = mix(nUp, normal, step(dot(normal, nUp), .75));");
  };
  m.customProgramCacheKey = () => "ground" + scale + amount;
}

const CROWN = [[4.6, 5.6, .72], [4.0, 5.8, .9], [5.2, 5.2, .6], [2.1, 2.6, .85], [3.3, 7.0, 1.25], [2.2, 7.5, 2.6]];
const LEAF = [0x68742f, 0x78803a, 0x68742f, 0x838d3f, 0x64803a, 0x4b6136];
function lump(r, x, y, z, sq, seed) {
  const g = new T.IcosahedronGeometry(r, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + .16 * Math.sin(a * 2.3 + seed) * Math.cos(b * 2.9 + seed) + .1 * Math.sin(c * 4.1 + seed * 2);
    p.setXYZ(i, a * k + x, b * k * sq + y, c * k + z);
  }
  return g.deleteAttribute("uv");
}
function paint(g, y0, y1, trunk) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = trunk ? .35 : .55 + .55 * Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))); c.set(trunk ? [.5, .38, .3] : [t, t, t * .95], i * 3); }
  g.setAttribute("color", new T.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
function farTree(k, rich) {                                                  // 멀리 보이는 가벼운 나무
  const [r, h, sq] = CROWN[k], parts = [];
  if (sq > 2) { const g = new T.ConeGeometry(r * .95, h * 1.75, 9, 3).toNonIndexed().deleteAttribute("uv"); g.translate(0, h * 1.02, 0); parts.push(g); }
  else if (rich) for (let i = 0; i < 4; i++) { const a = i * 2.4 + k, d = i ? r * .48 : 0; parts.push(lump(r * (i ? .62 : .78), Math.cos(a) * d, h + (i ? (i % 2 ? .18 : -.12) : .1) * r * sq, Math.sin(a) * d, Math.min(1.2, sq + .12), i * 1.7 + k)); }
  else parts.push(lump(r, 0, h, 0, sq, k));
  const crown = paint(mergeGeometries(parts), h - r * sq, h + r * sq), trunk = paint(new T.CylinderGeometry(.04 * r, .07 * r, h, 5, 1, true).toNonIndexed().deleteAttribute("uv").translate(0, h / 2, 0), 0, 1, true);
  return mergeGeometries([crown, trunk]);
}

const C1 = new T.Vector3(1, 1, 1), M2 = new T.Matrix4(), zero0 = new T.Matrix4().makeScale(0, 0, 0), UP = new T.Matrix4().makeTranslation(0, .06, 0), BACK = new T.Matrix4().makeTranslation(-2.3, .72, 0);
export async function loadWorld(scene, renderer, progress) {
  const size = { glb: 4.2e6, bin: 1.7e6, ground: 9e5 }, got = {}, tick = (k, n) => { got[k] = n; progress(Math.min(.97, Object.values(got).reduce((a, b) => a + b, 0) / Object.values(size).reduce((a, b) => a + b, 0))); };
  const buf = async (u, k) => { const r = await fetch(u); if (!r.ok) throw new Error(u + " " + r.status); const b = await r.arrayBuffer(); tick(k, size[k]); return b; };
  const draco = new DRACOLoader().setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/");
  const [glb, bin, list, gr, gi, roads, plan] = await Promise.all([
    new GLTFLoader().setDRACOLoader(draco).loadAsync("assets/campus.glb", e => tick("glb", e.loaded)),
    buf("assets/instances.bin", "bin"), fetch("assets/instances.json").then(r => r.json()), buf("assets/ground.bin", "ground"), fetch("assets/ground.json").then(r => r.json()), fetch("assets/traffic.json").then(r => r.json()), fetch("assets/interior.json").then(r => r.json())]);

  // 하늘과 빛
  const sky = new Sky(); sky.scale.setScalar(9000); const u = sky.material.uniforms;
  u.turbidity.value = 2.2; u.rayleigh.value = 1.1; u.mieCoefficient.value = .003; u.mieDirectionalG.value = .8; u.sunPosition.value.copy(SUN);
  const envScene = new T.Scene(); envScene.add(sky.clone()); const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(envScene, 0, 1, 20000).texture; scene.environmentIntensity = .42; scene.add(sky);
  scene.fog = new T.Fog(0xc3d3df, 900, 5200); const hemi = new T.HemisphereLight(0xdfeaf5, 0x6f6a4a, .55); scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff1dc, 3.3); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0006; sun.shadow.normalBias = .25; scene.add(sun, sun.target);

  // 모델
  const proto = {}, seen = new Set(), root = new T.Group(); root.name = "campus"; scene.add(root);
  const inner = new T.Group(), facade = [], rooms = makeInside(plan); inner.name = "interior"; scene.add(inner);
  for (const o of [...glb.scene.children]) (o.name.startsWith("P_") ? (proto[o.name] = o) : (o.name.startsWith("Z_inner") ? inner : root).add(o));
  const tune = m => {
    if (seen.has(m)) return; seen.add(m); const n = m.name.replace(/^W_M8?_/, ""); m.side = T.DoubleSide;
    if (GROUND[n]) groundMaterial(m, GROUND[n]);
    if (/Light_Strip/.test(n)) m.emissive = new T.Color(0xffedd2), m.emissiveIntensity = 1.6;
    if (/Interior_Glass/.test(n)) Object.assign(m, { transparent: true, opacity: .13, roughness: .05, metalness: .2, depthWrite: false }), m.color.set(0xcfe0e4);
    if (/Terrazzo_Floor/.test(n)) m.roughness = .16;
    if (/Glass_LowIron/.test(n)) facade.push(m);
    if (/Glass_LowIron|Pavilion_Glass/.test(n)) Object.assign(m, { transparent: true, opacity: .42, roughness: .06, metalness: .55, depthWrite: false, side: T.DoubleSide }), m.color.set(0x7fa0b4);
    if (/Canopy/.test(n)) m.roughness = .45;
    if (/PV|Skylight_Glass|Ring_Roof/.test(n)) m.roughness = .38, m.metalness = .25;
    if (/Pond|Creek|Pool/.test(n)) m.roughness = .08, m.metalness = .1;
    if (/Marking|Yellow|Bike/.test(n)) m.polygonOffset = true, m.polygonOffsetFactor = -1;
  };
  root.traverse(o => { if (o.isMesh) { tune(o.material); o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
  inner.traverse(o => { if (o.isMesh) { tune(o.material); o.receiveShadow = true; } });
  Object.values(proto).forEach(p => p.traverse(o => o.isMesh && tune(o.material)));

  // 반복 배치: 기둥, 태양광 패널, 집, 자동차, 나무
  const A = new Float32Array(bin), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), M = new T.Matrix4(), trees = [], C = new T.Color();
  const matrix = i => M.compose(toWorld(A[i], A[i + 1], A[i + 2]), q.setFromAxisAngle(up, A[i + 3]), new T.Vector3(A[i + 4], A[i + 6], A[i + 5]));
  const leaf = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, envMapIntensity: .5 });
  for (const s of list) {
    const tree = /Proto_T(\d)/.exec(s.proto);
    if (tree) { for (let k = 0; k < s.count; k++) trees.push({ i: (s.start + k) * 7, v: +tree[1] }); continue; }
    const p = proto[s.proto]; if (!p) { console.warn("원형 없음", s.proto); continue; }
    p.updateMatrixWorld(true);
    p.traverse(o => {
      if (!o.isMesh) return; const im = new T.InstancedMesh(o.geometry, o.material, s.count);
      for (let k = 0; k < s.count; k++) { im.setMatrixAt(k, matrix((s.start + k) * 7)); if (/Car_Paint/.test(o.material.name)) im.setColorAt(k, C.set([0xf4f4f2, 0x23262b, 0x8f959b, 0x2f4f86, 0x8e2323, 0xd9dadb][(k * 7 + (k >> 3)) % 6])); }
      if (/Car_Paint/.test(o.material.name)) o.material.color.set(0xffffff);
      const into = s.set.startsWith("Int_"); im.castShadow = !into && !/PV_Module/.test(s.proto); im.receiveShadow = true; im.computeBoundingSphere(); (into ? inner : root).add(im);
    });
  }
  const groups = {};
  for (const t of trees) { const x = A[t.i], y = A[t.i + 1], rich = x > -540 && x < 480 && y > -940 && y < 360; (groups[t.v + (rich ? "r" : "f")] ??= []).push(t); }
  for (const [k, L] of Object.entries(groups)) {
    const im = new T.InstancedMesh(farTree(+k[0], k[1] === "r"), leaf, L.length);
    L.forEach((t, j) => { t.mesh = im; t.j = j; im.setMatrixAt(j, matrix(t.i)); const r = Math.abs(Math.sin(t.i * 12.9898) * 43758.5) % 1; im.setColorAt(j, C.set(LEAF[t.v]).multiplyScalar(.78 + r * .5)); });
    im.castShadow = k[1] === "r"; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im);
  }
  // 가까운 나무만 잎이 있는 자세한 모양으로 바꿔 보여주기
  const NEAR = 160, near = {}, zero = new T.Matrix4().makeScale(0, 0, 0); let swapped = [];
  for (let v = 0; v < 6; v++) { const p = proto["P_Proto_T" + v]; if (!p) continue; near[v] = []; p.traverse(o => { if (o.isMesh) { o.material.side = T.DoubleSide; const im = new T.InstancedMesh(o.geometry, o.material, NEAR); im.count = 0; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; root.add(im); near[v].push(im); } }); }
  function detail(pos, clear = 0, R = 75) {                                   // clear: 이 거리 안의 나무는 시야를 가리므로 숨김
    const x = pos.x, y = -pos.z, dirty = new Set();
    for (const t of swapped) { t.mesh.setMatrixAt(t.j, matrix(t.i)); dirty.add(t.mesh); } swapped = [];
    const n = [0, 0, 0, 0, 0, 0];
    if (pos.y < 90) for (const t of trees) {
      if (Math.abs(A[t.i] - x) > R || Math.abs(A[t.i + 1] - y) > R || !near[t.v] || n[t.v] >= NEAR) continue;
      if (Math.hypot(A[t.i] - x, A[t.i + 1] - y) > clear) { matrix(t.i); for (const im of near[t.v]) im.setMatrixAt(n[t.v], M); n[t.v]++; } t.mesh.setMatrixAt(t.j, zero); dirty.add(t.mesh); swapped.push(t);
    }
    for (const v in near) for (const im of near[v]) { im.count = n[v]; im.instanceMatrix.needsUpdate = true; }
    for (const im of dirty) im.instanceMatrix.needsUpdate = true;
  }
  // 움직이는 자동차와 차단기 (traffic.js가 위치를 계산)
  const traffic = new Traffic(roads, 520), PAINT = [0xf4f4f2, 0x23262b, 0x8f959b, 0x2f4f86, 0x8e2323, 0xd9dadb], fleet = [[], [], []], slot = traffic.cars.map(c => Math.floor(c.id / 3)), eu = new T.Euler(0, 0, 0, "YZX");
  for (let v = 0; v < 3; v++) proto["P_Proto_Car_" + v].traverse(o => {
    if (!o.isMesh) return; const paint = /Car_Paint/.test(o.material.name), im = new T.InstancedMesh(o.geometry, o.material, Math.ceil(520 / 3)); im.frustumCulled = false; im.receiveShadow = true; im.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (paint) { o.material.color.set(0xffffff); for (let k = 0; k < im.count; k++) im.setColorAt(k, C.set(PAINT[(k * 7 + v * 2 + (k >> 2)) % 6])); } root.add(im); fleet[v].push(im);
  });
  const lamps = new T.InstancedMesh(new T.BoxGeometry(.06, .16, 1.5), new T.MeshBasicMaterial({ color: 0xffffff }), 520); lamps.frustumCulled = false; root.add(lamps); const RED = new T.Color(0x3a0606), STOP = new T.Color(0xff2a1a);
  const blob = new T.InstancedMesh(new T.PlaneGeometry(5.1, 2.3).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 520); blob.frustumCulled = false; root.add(blob);
  const ARM = new T.BoxGeometry(.08, .12, .58), arms = traffic.arms.map(a => { const [x, y, z, r] = a.at, g = new T.Group(); g.position.copy(toWorld(x - Math.sin(r) * 1.75, y + Math.cos(r) * 1.75, z + .94)); g.rotation.order = "YXZ"; g.rotation.y = r;
    for (let k = 0; k < 6; k++) { const b = new T.Mesh(ARM, new T.MeshStandardMaterial({ color: k % 2 ? 0xb81414 : 0xf2f2f0, roughness: .5 })); b.position.z = .25 + .58 * k; g.add(b); } root.add(g); return g; });
  function drive(dt) {
    traffic.step(dt);
    traffic.cars.forEach((c, i) => {
      eu.set(0, c.yaw, c.pitch); q.setFromEuler(eu); M.compose(toWorld(c.x, c.y, c.z), q, C1); if (c.off) M.copy(zero0);
      for (const im of fleet[c.kind]) im.setMatrixAt(slot[i], M);
      blob.setMatrixAt(i, M2.multiplyMatrices(M, UP)); lamps.setMatrixAt(i, M2.multiplyMatrices(M, BACK)); const on = c.was !== undefined && (c.v < c.was - .01 || c.v < .3); c.was = c.v; if (on !== c.lit) { c.lit = on; lamps.setColorAt(i, on ? STOP : RED); lamps.instanceColor.needsUpdate = true; }
    });
    for (const f of fleet) for (const im of f) im.instanceMatrix.needsUpdate = true; blob.instanceMatrix.needsUpdate = lamps.instanceMatrix.needsUpdate = true;
    traffic.arms.forEach((a, i) => { arms[i].rotation.x = -a.open * 1.48; });
  }
  // 걷는 바닥
  const nc = gi.nx * gi.ny, H = new Int16Array(gr, 0, nc), B = new Uint8Array(gr, nc * 2, nc);
  const ground = (x, y) => {
    const a = Math.min(gi.nx - 1.001, Math.max(0, (x - gi.x0) / gi.step)), b = Math.min(gi.ny - 1.001, Math.max(0, (y - gi.y0) / gi.step)), i = a | 0, j = b | 0, f = a - i, g = b - j, k = j * gi.nx + i;
    return ((H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + gi.nx] * (1 - f) + H[k + gi.nx + 1] * f) * g) / 100 + .4;
  };
  const blocked = (x, y) => { const i = Math.round((x - gi.x0) / gi.step), j = Math.round((y - gi.y0) / gi.step); return i < 1 || j < 1 || i >= gi.nx - 1 || j >= gi.ny - 1 || B[j * gi.nx + i] === 1; };
  function light(pos) {                                                       // 건물 안에서는 천장 조명과 바닥 반사광만큼 밝게
    const r = Math.hypot(pos.x, pos.z), on = r > 172.5 && r < 228 && pos.y < 17; inner.visible = on || pos.length() < 520; if (on === light.on) return; light.on = on;
    hemi.intensity = on ? 2.5 : .55; hemi.color.set(on ? 0xfff6e8 : 0xdfeaf5); hemi.groundColor.set(on ? 0xcfc8bc : 0x6f6a4a); for (const m of facade) m.opacity = on ? .12 : .42;
  }
  function shadowAt(c, r) {
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN, 900); const s = sun.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 100; s.far = 1800; s.updateProjectionMatrix(); sun.shadow.normalBias = r > 250 ? .5 : .12; renderer.shadowMap.needsUpdate = true;
  }
  return { ground, blocked, rooms, light, detail, shadowAt, drive, traffic, root };
}
