"""Road network for the moving cars.  Run:  blender -b --factory-startup --python tools/export_traffic.py
Writes assets/traffic.json: one-way lanes cut at every junction, with lights, gates and the links between them.
Map data (c) OpenStreetMap contributors, ODbL."""
import sys, os, json, math, collections
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "traffic.json")
sys.path.insert(0, r"C:\Users\M\Desktop\CircularCampus")
import circular_campus_v8_rc as m, step2_roads as s2
D, R = m.D, 1650
SPEED = dict(motorway=29, trunk=24, primary=15, secondary=15, tertiary=13, motorway_link=15, trunk_link=15, primary_link=10, secondary_link=9, residential=8, unclassified=11, service=7)
RANK = dict(motorway=9, trunk=8, motorway_link=7, trunk_link=7, primary=6, secondary=5, primary_link=5, secondary_link=5, tertiary=4, unclassified=3, residential=2, service=1)
core = set(s2.chosen(m)); key = lambda q: (round(q[0], 1), round(q[1], 1))
def use(i, l):
    k = l["k"]
    if k not in SPEED or l.get("i") in s2.BRIDGE - s2.DECK: return False
    if k == "service" and (i not in core and l.get("i") not in s2.DECK or l["s"] in ("parking_aisle", "driveway", "drive-through")): return False
    return True
lines = []
for i, l in enumerate(D["lines"]):
    if not use(i, l): continue
    run = []                                                       # keep what is in range and not under the ring building
    for q in (m.resample(l["p"], 3.0) if any(m.R0 - 6 < math.hypot(*q) < m.R1 + 6 for q in l["p"]) else l["p"]) + [None]:
        if q is None or math.hypot(*q) > R or 177 < math.hypot(*q) < 232:
            if len(run) > 1: lines.append((i, l, run))
            run = []
        else: run.append(tuple(q))
deg = collections.Counter(); ends = collections.Counter()
for i, l, p in lines:
    for j, q in enumerate(p): deg[key(q)] += 1 if j in (0, len(p) - 1) else 2
sig = [b["p"][0] for b in D["barriers"] if b["k"] == "traffic_signals"]; cl = []      # lights of one crossing work together
for s in sig:
    c = next((c for c in cl if any(math.dist(s, q) < 42 for q in c)), None)
    (c.append(s) if c else cl.append([s]))
def cluster(q, r=30):
    b = min(((math.dist(q, s), k) for k, c in enumerate(cl) for s in c), default=(9e9, -1)); return b[1] if b[0] < r else -1
lifts = [b["p"][0] for b in D["barriers"] if b["k"] == "lift_gate"]
E = []
for i, l, p in lines:
    cut = [0] + [j for j in range(1, len(p) - 1) if deg[key(p[j])] > 2] + [len(p) - 1]
    t = s2.TAGS.get(l.get("i"), {}); f, b, *_ = s2.lanes_of(m, l); W = m.width(l); k = l["k"]; fw = k.startswith(("motorway", "trunk")); rev = t.get("oneway") == "-1"
    if "lanes" not in t and l["l"]: n = int(l["l"]); b = 0 if t.get("oneway") == "yes" or fw else n // 2; f = max(1, n - b)
    if t.get("oneway") == "yes" or rev or fw: f, b = f + b, 0
    n = f + b
    if fw or (k in ("primary", "secondary") and i not in core): lw, left = 3.6, n * 1.8
    else:
        bike = 1.6 if k in ("secondary", "tertiary") and "cycleway" in str(t) else 0; lw = (W - bike - .8) / n; left = W / 2 - .4
    dk = l.get("i") in s2.DECK; off = .45 if i in core or dk else (.25 if fw else .35) + (.25 if l["b"] else 0)
    z = lambda x, y: (m.site_h(x, y) + s2.deck_h(x, y) if dk else m.road_h(x, y)) + off
    for a, c in zip(cut, cut[1:]):
        g = [p[a]]
        for q in m.resample(p[a:c + 1], 6.0)[1:]:
            if math.dist(q, g[-1]) > .3: g.append(tuple(q))
        if len(g) < 2: continue
        for path, cn, o0 in (((g[::-1] if rev else g), f, left - lw * b), (g[::-1], b, left - lw * f)):
            if not cn: continue
            d = [0.0]
            for u, w in zip(path, path[1:]): d.append(d[-1] + math.dist(u, w))
            gt = []
            for x in lifts:
                h = min(((math.hypot(u[0] + (w[0] - u[0]) * r / 8 - x[0], u[1] + (w[1] - u[1]) * r / 8 - x[1]), d[q] + (d[q + 1] - d[q]) * r / 8) for q, (u, w) in enumerate(zip(path, path[1:])) for r in range(9)))
                if h[0] < 1.5: gt.append([lifts.index(x), round(h[1], 1)])
            E.append(dict(p=path, A=key(path[0]), B=key(path[-1]), L=d[-1], n=cn, o=round(o0 - lw / 2, 2), w=round(lw, 2), v=SPEED[k] * (.75 if i in core and k != "service" else 1), r=RANK[k], g=gt, z=[round(z(*q), 2) for q in path], W=W, i=l.get("i"), k=k, near=i in core))
start = collections.defaultdict(list); node = collections.defaultdict(list)
for j, e in enumerate(E): start[e["A"]].append(j); node[e["A"]].append(j); node[e["B"]].append(j)
ang = lambda a, b: math.atan2(b[1] - a[1], b[0] - a[0]); wrap = lambda a: math.atan2(math.sin(a), math.cos(a))
N = {k: j for j, k in enumerate(node)}; out = []; dirs = lambda k: {tuple(sorted((E[j]["A"], E[j]["B"]))) for j in node[k]}
for j, e in enumerate(E):
    h = ang(e["p"][-2], e["p"][-1]); nx = []
    for q in start[e["B"]]:
        if E[q]["B"] == e["A"] and E[q]["i"] == e["i"]: continue
        t = wrap(ang(*E[q]["p"][:2]) - h)
        if abs(t) < 2.3: nx.append([q, round(t, 2)])
    cross = len(dirs(e["B"])) > 2; c, a = cluster(e["B"]), cluster(e["A"])
    sg = c if cross and c >= 0 and (a != c or e["L"] > 70) and e["r"] < 7 else -1
    top = max((E[q]["r"] for q in node[e["B"]]), default=0)
    half = lambda k: max([0] + [E[q]["W"] / 2 for q in node[k] if E[q]["i"] != e["i"]]) if len(dirs(k)) > 2 else 2
    out.append(dict(p=[round(v, 2) for q, zz in zip(e["p"], e["z"]) for v in (*q, zz)], L=round(e["L"], 2), n=e["n"], o=e["o"], w=e["w"], v=round(e["v"], 1), g=e["g"], x=nx, N=N[e["B"]], c=int(cross), s=sg,
        h=int(((h + math.pi * 2 + math.pi / 4) % (2 * math.pi)) // (math.pi / 2)), m=int(cross and sg < 0 and c < 0 and e["r"] < top), t0=round(min(half(e["A"]), e["L"] * .4), 1), t1=round(min(half(e["B"]) + (2 if sg >= 0 else 0), e["L"] * .4), 1),
        q=int(not any(E[q]["B"] == e["A"] for q in range(len(E)) if q != j and E[q]["A"] != e["B"])), y=int(e["near"])))
arms = []
for x in lifts:
    q = min(((math.hypot((a[0] + b[0]) / 2 - x[0], (a[1] + b[1]) / 2 - x[1]), ang(a, b)) for i, l, p in lines for a, b in zip(m.resample(p, 2), m.resample(p, 2)[1:]) if math.dist(a, x) < 40), default=(0, 0)); arms.append([round(x[0], 2), round(x[1], 2), round(m.road_h(*x) + .4, 2), round(q[1], 3)])
json.dump(dict(edges=out, nodes=len(N), lights=len(cl), arms=arms), open(OUT, "w"), separators=(",", ":"))
print("TRAFFIC edges", len(out), "lanes km", round(sum(e["L"] * e["n"] for e in out) / 1000, 1), "sources", sum(e["q"] for e in out), "sinks", sum(not e["x"] for e in out), "lit", sum(e["s"] >= 0 for e in out), "gates", sum(len(e["g"]) for e in out), "yield", sum(e["m"] for e in out), "size", os.path.getsize(OUT) // 1024)
