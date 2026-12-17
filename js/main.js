// 화면 조작: 돌려 보기, 360도 둘러보기, 걸어 다니기
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { VIEWS } from "./views.js";
import { loadWorld, toWorld } from "./world.js";

const $ = id => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const renderer = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .82;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
$("stage").append(renderer.domElement); const cv = renderer.domElement;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .3, 14000), orbit = new OrbitControls(cam, cv);
Object.assign(orbit, { enableDamping: true, dampingFactor: .07, maxPolarAngle: 1.5, minDistance: 25, maxDistance: 2200, autoRotateSpeed: .35, enabled: false });

let W, mode = "orbit", cur = null, yaw = 0, pitch = 0, fov = 68, spin = !calm, fly = null, feet = 0;
const keys = new Set(), pos = new T.Vector3(), last = new T.Vector3(1e9, 0, 0), dir = new T.Vector3();
const hint = (t, ms = 3800) => { $("hint").textContent = t; $("hint").classList.add("show"); clearTimeout(hint.t); hint.t = setTimeout(() => $("hint").classList.remove("show"), ms); };
const press = (id, on) => $(id).setAttribute("aria-pressed", on);
const eye = v => toWorld(v.at[0], v.at[1], (v.floor ?? W.ground(...v.at)) + (v.h ?? 1.7));
const target = v => toWorld(v.to[0], v.to[1], (v.floor ?? W.ground(...v.to)) + 2.2);

function settle() {                                              // 도착한 자리에 맞춰 그림자와 나무를 다시 계산
  if (mode === "orbit") { const d = cam.position.distanceTo(orbit.target); W.shadowAt(orbit.target, Math.min(720, Math.max(160, d * .8))); }
  else W.shadowAt(cam.position, 170);
  W.detail(cam.position, mode === "look" ? 7 : 0); last.copy(cam.position);
}
function go(v, instant) {
  walk(false); cur = v; feet = v.floor ?? null;
  const p1 = v.mode === "orbit" ? toWorld(...v.from) : eye(v), t1 = v.mode === "orbit" ? toWorld(...v.at) : target(v);
  const t0 = mode === "orbit" ? orbit.target.clone() : cam.position.clone().addScaledVector(cam.getWorldDirection(dir), 60);
  orbit.enabled = false; fly = { p0: cam.position.clone(), t0, p1, t1, v, t: instant || calm ? 1 : 0, f0: cam.fov, f1: v.mode === "orbit" ? 50 : 68, up: Math.min(160, cam.position.distanceTo(p1) * .22) };
  $("place").textContent = v.name; document.title = v.name + " | Apple Park 360"; history.replaceState(null, "", "#" + v.id);
  for (const b of $("views").children) b.setAttribute("aria-current", b.dataset.id === v.id);
}
function arrive(v) {
  mode = v.mode; cam.fov = fov = mode === "orbit" ? 50 : 68; cam.updateProjectionMatrix();
  if (mode === "orbit") { orbit.target.copy(fly.t1); orbit.enabled = true; orbit.autoRotate = spin; orbit.update(); }
  else { pos.copy(fly.p1); const d = fly.t1.clone().sub(fly.p1).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y); }
  fly = null; settle(); hint(mode === "orbit" ? "드래그해서 돌려 보고, 휠로 가까이 가세요" : "드래그하면 360도로 둘러볼 수 있어요");
}
function walk(on) {
  if (on && mode === "orbit") {                                  // 공중에서 켜면 가장 가까운 지상 시점에서 시작
    const near = VIEWS.filter(v => v.mode === "look" && !v.h && v.floor == null).sort((a, b) => toWorld(...a.at).distanceTo(orbit.target) - toWorld(...b.at).distanceTo(orbit.target))[0];
    go(near, true); step(0);
  }
  if (on && feet == null) feet = W.ground(pos.x, -pos.z);
  mode = on ? "walk" : mode === "walk" ? "look" : mode; press("walk", on); keys.clear();
  if (on) { orbit.enabled = false; setSpin(false); hint("W A S D 또는 방향키로 걷고, Shift로 달려요", 5200); }
}
function setSpin(on) { spin = on; press("spin", on); orbit.autoRotate = on; }

// 360도 둘러보기: 드래그, 휠로 확대, 화살표 키
const ptr = new Map(); let pinch = 0;
cv.addEventListener("pointerdown", e => { if (mode === "orbit" || fly) return; cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); setSpin(false); });
cv.addEventListener("pointermove", e => {
  const a = ptr.get(e.pointerId); if (!a) return; const s = cam.fov / innerHeight * Math.PI / 180;
  if (ptr.size === 1) { yaw += (e.clientX - a[0]) * s * 1.25; pitch = Math.max(-1.45, Math.min(1.45, pitch + (e.clientY - a[1]) * s * 1.25)); }
  ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 2) { const [p, q] = [...ptr.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinch) zoom((pinch - d) * .12); pinch = d; }
});
for (const n of ["pointerup", "pointercancel"]) cv.addEventListener(n, e => { ptr.delete(e.pointerId); pinch = 0; });
const zoom = d => { fov = Math.max(22, Math.min(88, fov + d)); };
cv.addEventListener("wheel", e => { if (mode === "orbit") return; e.preventDefault(); zoom(Math.sign(e.deltaY) * 4); }, { passive: false });
orbit.addEventListener("start", () => setSpin(false));
const KEY = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", KeyD: "r", ArrowLeft: "l", ArrowRight: "r", ShiftLeft: "run", ShiftRight: "run" };
addEventListener("keydown", e => { const k = KEY[e.code]; if (!k || e.target.closest?.("button") && e.code.startsWith("Arrow")) return; if (mode === "walk" || mode === "look") { keys.add(k); if (k !== "run") setSpin(false); e.preventDefault(); } });
addEventListener("keyup", e => keys.delete(KEY[e.code])); addEventListener("blur", () => keys.clear());

// 버튼과 이름표
const tags = [];
for (const v of VIEWS) {
  const b = document.createElement("button"); b.textContent = v.name; b.dataset.id = v.id; if (v.soon) { b.disabled = true; b.title = "준비 중"; } else b.onclick = () => go(v); $("views").append(b);
  if (!v.soon && v.id !== "aerial") { const l = document.createElement("button"); l.textContent = v.name; l.tabIndex = -1; l.onclick = () => go(v); $("labels").append(l); tags.push({ l, v }); }
}
$("walk").onclick = () => walk(mode !== "walk"); $("spin").onclick = () => setSpin(!spin);
$("tags").onclick = () => press("tags", !$("labels").classList.toggle("off"));
$("full").onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => hint("이 브라우저에서는 전체 화면을 쓸 수 없어요"));
press("spin", spin);

const lv = [1, 2, 3, 4].map(k => { const b = document.createElement("button"); b.textContent = k + "층"; b.onclick = () => lift(k - 1); $("levels").append(b); return b; });
function lift(k) {                                               // 같은 자리에서 다른 층으로.  막힌 자리면 가까운 빈 곳을 찾음
  for (let d = 0; d < 14; d += .7) for (let i = 0; i < 12; i++) { const x = pos.x + Math.cos(i * .524) * d, y = -pos.z + Math.sin(i * .524) * d; if (W.rooms.stand(x, y, W.rooms.z[k]) === W.rooms.z[k]) { feet = W.rooms.z[k]; pos.set(x, feet + 1.7, -y); settle(); return; } }
}
function levels() { const on = mode !== "orbit" && !fly && W.rooms.within(pos.x, -pos.z); $("levels").hidden = !on; if (on) { const k = W.rooms.floorOf(pos.y - 1.7); lv.forEach((b, i) => b.setAttribute("aria-pressed", i === k)); } }
if (matchMedia("(pointer: coarse)").matches) {                   // 휴대폰: 왼쪽 아래 동그라미를 밀어서 걷기
  const s = $("stick"), move = e => { const r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; keys.clear(); if (y < -.12) keys.add("f"); if (y > .12) keys.add("b"); if (x < -.2) keys.add("l"); if (x > .2) keys.add("r"); s.firstElementChild.style.transform = `translate(${x * 60}px, ${y * 60}px)`; };
  s.hidden = false; s.onpointerdown = e => { s.setPointerCapture(e.pointerId); if (mode !== "walk") walk(true); move(e); }; s.onpointermove = e => { if (e.buttons) move(e); }; s.onpointerup = s.onpointercancel = () => { keys.clear(); s.firstElementChild.style.transform = ""; };
}

function drawTags() {
  const boxes = [];
  for (const { l, v } of tags) {
    const p = v.mode === "orbit" ? v.at : [...v.to]; dir.copy(toWorld(p[0], p[1], W.ground(p[0], p[1]) + (v.mode === "orbit" ? 24 : 9))); const d = dir.distanceTo(cam.position); dir.project(cam);
    const x = (dir.x + 1) / 2 * innerWidth, y = (1 - dir.y) / 2 * innerHeight, w = l.offsetWidth || 80;
    let ok = !fly && dir.z < 1 && v !== cur && x > w && x < innerWidth - w && y > 90 && y < innerHeight - 130 && d < (mode === "orbit" ? 2400 : 330);
    if (ok && boxes.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 + 6 && Math.abs(b[1] - y) < 34)) ok = false;
    if (ok) boxes.push([x, y, w]);
    l.style.visibility = ok ? "visible" : "hidden"; l.style.transform = `translate(${x - w / 2}px, ${y - 30}px)`;
  }
}
function step(dt) {
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 2.4); const k = fly.t * fly.t * (3 - 2 * fly.t);
    cam.position.lerpVectors(fly.p0, fly.p1, k); cam.position.y += Math.sin(k * Math.PI) * fly.up; cam.lookAt(dir.lerpVectors(fly.t0, fly.t1, k)); cam.fov = fly.f0 + (fly.f1 - fly.f0) * k; cam.updateProjectionMatrix();
    if (fly.t >= 1) arrive(fly.v); return;
  }
  if (mode === "orbit") { orbit.update(dt); return; }
  if (mode === "look" && spin) yaw -= dt * .07;
  const f = (keys.has("f") ? 1 : 0) - (keys.has("b") ? 1 : 0), s = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0);
  if (mode === "look") { yaw -= s * dt * 1.1; pitch = Math.max(-1.45, Math.min(1.45, pitch + f * dt * .8)); }
  else if (f || s) {
    const v = (keys.has("run") ? 14 : 4.5) * dt / Math.hypot(f, s), dx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * v, dz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * v, free = (x, z) => {                     // 건물 안은 층과 벽을, 밖은 지형과 건물 윤곽을 따름
      const h = W.rooms.stand(x, -z, feet); if (h !== undefined) { if (h !== null) feet = h; return h !== null; }
      const r = Math.hypot(x, z); if (feet > 1.5 && r > 160 && r < 240) return false; if ((r < 169 || r > 230) && W.blocked(x, -z) && !W.blocked(pos.x, -pos.z)) return false; feet = W.ground(x, -z); return true;
    };
    const n = Math.max(1, Math.ceil(v / .18)); for (let i = 0; i < n; i++) { if (free(pos.x + dx / n, pos.z)) pos.x += dx / n; if (free(pos.x, pos.z + dz / n)) pos.z += dz / n; }
  }
  if (mode === "walk") { const y = feet + 1.7; pos.y += (y - pos.y) * Math.min(1, dt * 9); }
  cam.position.copy(pos); cam.rotation.set(pitch, yaw, 0, "YXZ");
  if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 10); cam.updateProjectionMatrix(); }
  if (pos.distanceTo(last) > 22) settle();
}
function resize() { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

try {
  W = await loadWorld(scene, renderer, p => { $("bar").style.width = p * 100 + "%"; $("loadText").textContent = Math.round(p * 100) + "%"; });
  go(VIEWS.find(v => "#" + v.id === location.hash && !v.soon) ?? VIEWS[0], true); $("load").classList.add("done");
  addEventListener("hashchange", () => { const v = VIEWS.find(q => "#" + q.id === location.hash && !q.soon); if (v && v !== cur) go(v); });
  const clock = new T.Clock(); renderer.setAnimationLoop(() => { const dt = Math.min(.1, clock.getDelta()); step(dt); W.light(cam.position); W.drive(dt); levels(); drawTags(); renderer.render(scene, cam); });
  window.app = { W, scene, cam, renderer, VIEWS, go };
} catch (e) { console.error(e); $("loadText").textContent = "모델을 불러오지 못했어요. start.bat으로 실행했는지, 인터넷이 연결돼 있는지 확인해 주세요."; }
