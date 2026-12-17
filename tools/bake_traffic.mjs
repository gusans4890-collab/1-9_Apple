// 사이트와 같은 자동차 움직임을 Blender에서 재생할 수 있게 기록.  실행: node tools/bake_traffic.mjs
import { readFileSync, writeFileSync } from "node:fs";
const here = new URL("..", import.meta.url), src = readFileSync(new URL("js/traffic.js", here), "utf8");
const { Traffic } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const N = 520, F = 960, FPS = 24, T = new Traffic(JSON.parse(readFileSync(new URL("assets/traffic.json", here))), N), A = T.arms.length, out = new Float32Array(F * (N * 4 + A));
for (let i = 0; i < 30 * 60; i++) T.step(1 / 60);
for (let f = 0, o = 0; f < F; f++) {
  for (let i = 0; i < 2; i++) T.step(1 / FPS / 2);
  for (const c of T.cars) { out[o++] = c.x; out[o++] = c.y; out[o++] = c.off ? -50 : c.z; out[o++] = c.yaw; }
  for (const a of T.arms) out[o++] = a.open;
}
writeFileSync("C:/Users/M/Desktop/CircularCampus/traffic_bake.bin", Buffer.from(out.buffer)); console.log("baked", F, "frames", N, "cars", A, "arms");
