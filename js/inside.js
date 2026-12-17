// 링 건물 안 걷기: 4개 층 바닥, 계단, 유리문, 벽, 기둥 (치수는 assets/interior.json)
const dif = (a, b) => { const d = (a - b) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };
export function makeInside(D) {
  const { ri, ro, si, so } = D, PAD = .25, RC = (ri + ro) / 2;
  const box = (x, y, cx, cy, t, L, W) => { const c = Math.cos(t), s = Math.sin(t), dx = x - cx, dy = y - cy; return Math.abs(dx * c + dy * s) < L / 2 + PAD && Math.abs(dy * c - dx * s) < W / 2 + PAD; };
  const door = (side, a, z) => z < 1 && D.doors.some(d => d[0] === side && Math.abs(dif(a, d[1])) < d[2] - PAD / ri);
  const hole = (r, a) => {                                                    // 아트리움: 위층 바닥이 없는 곳 (유리 쪽 다리는 제외)
    for (const [side, list, inb] of [["In", D.ina, r < si], ["Out", D.outa, r > so]]) if (inb) for (const [c, h] of list) if (Math.abs(dif(a, c)) < h) { const b = D.br[side]; return !(D.bridges.some(q => q[0] === side && Math.abs(dif(c, q[1])) < .01) && r > b[0] + .15 && r < b[1] - .15); }
    return false;
  };
  const within = (x, y) => { const r = Math.hypot(x, y); return r > ri && r < ro; };
  function floorOf(z) { let k = 0; for (let i = 1; i < 4; i++) if (z > D.z[i] - 1) k = i; return k; }
  function stand(x, y, z) {                                                   // 설 수 있으면 바닥 높이, 막혀 있으면 null
    const r = Math.hypot(x, y), a = Math.atan2(y, x);
    for (const [side, R] of [["In", ri], ["Out", ro]]) if (Math.abs(r - R) < .3) return door(side, a, z) ? D.z[0] : null;
    if (!within(x, y)) return undefined;                                      // 건물 밖
    let best = null; const take = h => { if (Math.abs(h - z) < .6 && (best === null || h > best)) best = h; };
    for (const [cx, cy, t] of D.stairs) {
      const c = Math.cos(t), s = Math.sin(t), dx = x - cx, dy = y - cy, u = dx * c + dy * s, w = dy * c - dx * s; if (w < -.1 || w > 2.2 || Math.abs(u) > 5.5) continue;
      for (let k = 0; k < 3; k++) take(k * 4 + (u < -3.6 ? 0 : u > 3.6 ? 4 : w > .3 ? (u + 3.6) / 7.2 * 4 : -99));
    }
    for (let k = 0; k < 4; k++) if (!k || !hole(r, a)) take(D.z[k]);
    if (best === null) return null;
    const k = D.z.findIndex(q => Math.abs(q - best) < .05); if (k < 0) return best;
    for (const c of D.cores) if (Math.abs(dif(a, c)) < .08 && box(x, y, RC * Math.cos(c), RC * Math.sin(c), c + Math.PI / 2, 18, 12)) return null;
    for (const [cx, cy, t] of D.cols) if (Math.abs(cx - x) < 2 && Math.abs(cy - y) < 2 && box(x, y, cx, cy, t, .62, .95)) return null;
    for (const [list, r0, r1, lo, hi] of [[D.ina, ri + 4.7, si, 1.4, 1.6], [D.outa, so, ro - 4.7, 1.4, 1.6]]) if (r > r0 && r < r1) for (const [c, h] of list) if (Math.abs(Math.abs(dif(a, c)) - h) * r < .3 && (k > 0 || r < r0 + lo + PAD || r > r1 - hi - PAD)) return null;
    if (!k) { for (const [cx, cy, t] of D.counters) if (box(x, y, cx, cy, t, 6.4, 1.2)) return null; if (Math.abs(Math.abs(dif(a, D.cafe[0])) - D.cafe[1]) * r < .3 && (r > 177.9 && r < 192.1 || r > 208.4 && r < 222.6)) return null; }
    for (const [cx, cy, t, p] of D.rooms[k]) {
      if (Math.abs(cx - x) > 18 || Math.abs(cy - y) > 18) continue; const c = Math.cos(t), s = Math.sin(t), dx = x - cx, dy = y - cy, u = dx * c + dy * s, w = dy * c - dx * s;
      for (const q of D.solid[p]) if (box(u, w, q[0], q[1], q[4], q[2], q[3])) return null;
    }
    return best;
  }
  return { stand, within, floorOf, z: D.z };
}
