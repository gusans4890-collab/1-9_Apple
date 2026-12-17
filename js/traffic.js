// 움직이는 자동차.  화면과 상관없이 계산만 합니다 (Blender용 애니메이션을 만들 때도 같은 코드를 씁니다).
// 길은 오른쪽 통행이고, 앞차 간격, 신호등, 양보, 차단기를 지킵니다.  좌표는 Blender와 같습니다 (x 동, y 북, z 위).
const LEN = 4.8, GAP = 2.2, BRAKE = 3, ACC = 2.1, GREEN = 11, CLEAR = 2.6;

export class Traffic {
  constructor(data, count, seed = 7) {
    this.E = data.edges; this.arms = data.arms.map(a => ({ at: a, open: 0, want: 0 })); this.time = 0; this.cars = [];
    this.rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    this.into = Array.from({ length: data.nodes }, () => []);
    this.E.forEach((e, j) => {
      const c = [0]; for (let i = 3; i < e.p.length; i += 3) c.push(c[c.length - 1] + Math.hypot(e.p[i] - e.p[i - 3], e.p[i + 1] - e.p[i - 2]));
      e.cum = c; e.end = c[c.length - 1]; e.out = e.end - e.t1; e.bend = [];                                      // bend: 굽은 곳에서 낼 수 있는 속도
      for (let s = 0; s <= e.end + 5; s += 5) { const a = this.head(e, s - 4), b = this.head(e, s + 4), d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); e.bend.push(Math.max(3.5, Math.sqrt(2.4 * 8 / Math.max(d, 1e-3)))); }
      this.into[e.N].push(j); e.row = []; e.last = [];
    });
    this.src = this.E.map((e, j) => [j, e.q && e.L > 14 ? e.n * e.v * (e.y ? 2.2 : 1) : 0]).filter(a => a[1]);
    const all = this.E.map((e, j) => [j, e.out - e.t0 > 8 ? e.L * e.n * (e.y ? 3 : e.v > 20 ? 1.2 : e.v < 9 ? .25 : .8) : 0]).filter(a => a[1]);
    for (let i = 0; i < count; i++) { const c = { id: i, kind: i % 3, pace: .86 + this.rnd() * .26, x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }; this.cars.push(c); for (let k = 0; k < 30 && !this.put(c, this.pick(all), true); k++); if (c.e == null) c.off = 1; }
    this.sort(); for (const c of this.cars) this.place(c);
  }
  pick(list) { let t = 0; for (const a of list) t += a[1]; t *= this.rnd(); for (const a of list) if ((t -= a[1]) <= 0) return a[0]; return list[list.length - 1][0]; }
  at(e, s, out) {
    const c = e.cum; let a = 0, b = c.length - 2; s = Math.max(0, Math.min(e.end, s));
    while (a < b) { const m = a + b + 1 >> 1; c[m] <= s ? a = m : b = m - 1; }
    const t = (s - c[a]) / (c[a + 1] - c[a] || 1), i = a * 3, p = e.p; out[0] = p[i] + (p[i + 3] - p[i]) * t; out[1] = p[i + 1] + (p[i + 4] - p[i + 1]) * t; out[2] = p[i + 2] + (p[i + 5] - p[i + 2]) * t; return out;
  }
  head(e, s) { const a = this.at(e, Math.min(s, e.end - .5) - 1.8, A), x = a[0], y = a[1], b = this.at(e, Math.max(s, .5) + 1.8, A); return Math.atan2(b[1] - y, b[0] - x); }
  lane(e, k) { return e.o - e.w * k; }
  put(c, j, any) {                                                                          // 차를 길 위에 올리기.  앞뒤가 비어 있을 때만
    const e = this.E[j], k = Math.floor(this.rnd() * e.n), s = any ? e.t0 + this.rnd() * Math.max(0, e.out - e.t0 - 2) : e.t0;
    for (const q of this.cars) if (q !== c && q.e === j && q.k === k && Math.abs(q.s - s) < 14) return false;
    Object.assign(c, { e: j, k, s, v: e.v * .7, lat: this.lane(e, k), con: null, wait: 0, hold: 0, gate: 0, off: 0 }); this.plan(c); return true;
  }
  plan(c) {                                                                                 // 다음에 갈 길과 거기에 맞는 차로
    const e = this.E[c.e], L = e.x.map(([j, a]) => [[j, a], Math.exp(-Math.abs(a) * 1.1) * (this.E[j].n + this.E[j].v / 12)]);
    c.nx = L.length ? this.pick(L) : null; c.gate = 0; if (!c.nx) return; const a = c.nx[1]; c.k = Math.min(c.k, e.n - 1); c.kw = a > .6 ? 0 : a < -.6 ? e.n - 1 : c.k;
  }
  sort() { for (const e of this.E) if (e.row.length) e.row.length = 0; for (const c of this.cars) if (!c.off) this.E[c.e].row.push(c); for (const e of this.E) if (e.row.length > 1) e.row.sort((a, b) => b.s - a.s); }
  ahead(j, k, s, me) { let best = null; for (const q of this.E[j].row) { if (q.s <= s) break; if (q.k === k && q !== me) best = q; } return best; }
  green(e) { const t = this.time + e.s * 5.3, p = Math.floor(t / GREEN) % 4; return p === e.h && t % GREEN < GREEN - CLEAR; }
  mustWait(c, e) {                                                                          // 신호나 양보 때문에 교차로 앞에서 서야 하는지
    if (e.s >= 0) return !this.green(e); if (!e.c || e.v > 20) return false;
    for (const j of this.into[e.N]) {
      if (j === c.e) continue; const o = this.E[j];
      for (const q of o.row) if (e.m && !o.m && !q.con && q.v > 1 && (o.out - q.s) / q.v < 3.2) return true;
    }
    for (const q of this.cross[e.N] ?? []) if (q.con && q.from !== c.e && q.con.t < q.con.L * .8) return true;
    return false;
  }
  step(dt) {
    this.time += dt; this.sort(); this.cross = {}; for (const a of this.arms) a.want = 0;
    for (const c of this.cars) if (!c.off && c.con) (this.cross[c.con.N] ??= []).push(c);
    for (const c of this.cars) {
      if (c.off) { this.respawn(c); continue; }
      const e = this.E[c.e]; let vmax = e.v * c.pace, stop = 1e9;
      const safe = (gap, v) => { vmax = Math.min(vmax, Math.max(0, -BRAKE * .7 + Math.sqrt(Math.max(0, BRAKE * BRAKE * .49 + v * v + 2 * BRAKE * gap)))); };
      const lead = this.ahead(c.e, c.k, c.s, c); if (lead) safe(lead.s - c.s - LEN - GAP, lead.v);
      if (c.con) { if (c.con.turn) vmax = Math.min(vmax, c.con.v); }
      else {
        for (const d of [0, 6, 14]) vmax = Math.min(vmax, Math.sqrt((e.bend[Math.round((c.s + d) / 5)] ?? 99) ** 2 + 2 * 2 * d));
        const rest = e.out - c.s; if (c.kw !== c.k && this.rnd() < dt * 1.5) { const k = c.k + Math.sign(c.kw - c.k); if (!e.row.some(q => q !== c && q.k === k && Math.abs(q.s - c.s) < 10)) c.k = k; }
        if (c.nx && rest < 70) {
          const n = this.E[c.nx[0]], a = Math.abs(c.nx[1]), vt = a > .35 ? Math.max(3.6, 8.5 - a * 3) : 99; vmax = Math.min(vmax, Math.sqrt(vt * vt + 2 * 2.2 * Math.max(0, rest)));
          const q = e.last[c.k]; if (q && q !== c && q.con && q.from === c.e) safe(rest + q.con.t - LEN - GAP, q.v);
          const k = this.map(c, e, n); for (let i = n.row.length - 1; i >= 0; i--) if (n.row[i].k === k) { safe(rest + e.t1 + n.row[i].s - LEN - GAP, n.row[i].v); break; }
          if (rest > -.5 && this.mustWait(c, e) && (e.s < 0 || rest > c.v * c.v / 9)) stop = Math.min(stop, rest - 1.2);
        }
        for (let i = c.gate; i < e.g.length; i++) {                                         // 차단기: 잠깐 멈추면 막대가 올라감
          const d = e.g[i][1] - 3.6 - c.s, g = this.arms[e.g[i][0]]; if (d < -14) { c.gate = i + 1; c.hold = 0; continue; }
          if (d < 4) g.want = 1; if (d > -3 && g.open < .9) stop = Math.min(stop, Math.max(0, d)); break;
        }
      }
      if (stop < 1e8) vmax = Math.min(vmax, stop < .3 ? 0 : Math.sqrt(2 * 2.4 * Math.max(0, stop)));
      c.v = Math.max(0, vmax > c.v ? Math.min(vmax, c.v + ACC * dt) : Math.max(vmax, c.v - 7 * dt));
      const d = c.v * dt; c.s += d; c.wait = c.v < .15 ? c.wait + dt : 0;
      if (c.con) { c.con.t += d; if (c.con.t >= c.con.L) { c.con = null; c.lat = this.lane(e, c.k); } }
      else { const to = this.lane(e, c.k); c.lat += Math.max(-1, Math.min(1, to - c.lat)) * Math.min(1, dt * 1.6 * Math.min(1, c.v / 4)); if (c.s >= e.out) this.cross_(c, e); }
      if (c.wait > 75 && !c.off) c.off = 1; if (!c.off) this.place(c);
    }
    for (const a of this.arms) a.open = Math.max(0, Math.min(1, a.open + (a.want ? dt / 1.1 : -dt / 1.6)));
  }
  map(c, e, n) { const a = c.nx[1]; return a > .6 ? Math.min(c.k, n.n - 1) : a < -.6 ? Math.max(0, n.n - e.n + c.k) : Math.min(n.n - 1, n.n > e.n && c.k === e.n - 1 ? n.n - 1 : c.k); }
  cross_(c, e) {                                                                            // 교차로를 부드러운 곡선으로 건너기
    if (!c.nx) { c.off = 1; return; }
    const j = c.nx[0], n = this.E[j], k = this.map(c, e, n), h0 = this.head(e, e.out), h1 = this.head(n, n.t0), p = this.at(e, e.out, []), q = this.at(n, n.t0, []), o = this.lane(n, k);
    p[0] -= Math.sin(h0) * c.lat; p[1] += Math.cos(h0) * c.lat; q[0] -= Math.sin(h1) * o; q[1] += Math.cos(h1) * o;
    const D = Math.hypot(q[0] - p[0], q[1] - p[1]), f = D * .38, B = [p, [p[0] + Math.cos(h0) * f, p[1] + Math.sin(h0) * f], [q[0] - Math.cos(h1) * f, q[1] - Math.sin(h1) * f], q];
    let L = 0, a = p; for (let i = 1; i <= 10; i++) { const b = bez(B, i / 10); L += Math.hypot(b[0] - a[0], b[1] - a[1]); a = b; }
    const over = c.s - e.out, w = Math.abs(c.nx[1]); e.last[c.k] = c; c.from = c.e; c.con = { B, L: Math.max(L, .1), t: over, N: e.N, turn: w > .35, v: Math.max(4, 8.5 - w * 2.4) };
    c.e = j; c.k = k; c.s = n.t0 - L + over; this.plan(c);
  }
  respawn(c) { for (let i = 0; i < 4; i++) { const j = this.pick(this.src); if (!this.E[j].row.some(q => q.s < 22) && this.put(c, j, false)) { this.E[j].row.push(c); this.place(c); return; } } }
  place(c) {
    let z0, z1, h; const x0 = c.x, y0 = c.y;
    if (c.con) { const u = Math.min(1, c.con.t / c.con.L), a = bez(c.con.B, Math.max(0, u - .06)), b = bez(c.con.B, Math.min(1, u + .06)), q = bez(c.con.B, u); c.x = q[0]; c.y = q[1]; c.z = c.con.B[0][2] + (c.con.B[3][2] - c.con.B[0][2]) * u; h = Math.atan2(b[1] - a[1], b[0] - a[0]); c.pitch = 0; }
    else { const e = this.E[c.e]; h = this.head(e, c.s); z0 = this.at(e, c.s - 1.5, A)[2]; z1 = this.at(e, c.s + 1.5, A)[2]; const p = this.at(e, c.s, A); c.x = p[0] - Math.sin(h) * c.lat; c.y = p[1] + Math.cos(h) * c.lat; c.z = (z0 + z1) / 2; c.pitch = Math.atan2(z1 - z0, 3); }
    c.yaw = h;
  }
}
const A = [0, 0, 0];
function bez(B, t) { const s = 1 - t, a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t; return [a * B[0][0] + b * B[1][0] + c * B[2][0] + d * B[3][0], a * B[0][1] + b * B[1][1] + c * B[2][1] + d * B[3][1]]; }
