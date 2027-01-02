// slopes.js: slope arrows (whole hole, near the target, along a putt) and drop-offs beside greens.
// Slope arrows only near the target: 30 yds around it in Hole view, 10 yds in Green view, where the green is read every 2.5 yds.
// On the green: arrows either side of the path the putt is expected to take, about one row a pace.
function pathSlopes(pts, ppy) {
  const o = [],
    s = Math.max(1, 13 / ppy),
    G = greenPoly();
  let need = s * 0.5;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      L = dist(a, b),
      h = bear(a, b);
    let t = need;
    for (; t <= L; t += s)
      for (const x of [-1.7, -0.7, 0.7, 1.7]) {
        const p = move(a, h, t, x * s);
        if (!inside(p, G)) continue;
        const f = fall(p, 0.75),
          q = Math.tan(f[1] * DEG) * 100;
        if (q >= 0.5) o.push([p, f[0], q < 2 ? 0 : q < 4 ? 1 : 2, 1]);
      }
    need = t - L;
  }
  return o;
}
// Drop-offs: how far the ground falls within 10 yds of the edge, all the way round. Sand and water already show, and so does the fairway in front.
let dpKey = "",
  dpVal = [];
function drops() {
  const key = [COURSE.id, S.hole, green()].join(); // a moved green middle changes the green's outline
  if (key === dpKey) return dpVal;
  dpKey = key;
  dpVal = [];
  const G = rim(greenPoly());
  if (!G || !patch()) return dpVal;
  const bad = COURSE.feat,
    c = green(),
    A = axis(),
    per = [];
  for (let i = 0; i < G.length; i++) {
    const a = G[i],
      b = G[(i + 1) % G.length],
      L = dist(a, b),
      n = Math.max(1, Math.round(L));
    for (let k = 0; k < n; k++) per.push(move(a, bear(a, b), (L * k) / n, 0));
  }
  const N = per.length;
  if (N < 20) return dpVal;
  const out = per.map((p, i) => {
    const a = per[(i + N - 4) % N],
      b = per[(i + 4) % N],
      h = bear(a, b) + 90;
    return inside(move(p, h, 1.5, 0), G) ? h + 180 : h;
  });
  const m = per.map((p, i) => {
    const e = elev(p),
      z = [];
    for (let d = 1; d <= 10; d++) {
      const q = move(p, out[i], d, 0);
      if (!surveyed(q) || bad.water.some((f) => inside(q, f)) || bad.bunker.some((f) => inside(q, f))) break;
      z.push((e - elev(q)) * 3.281);
    }
    const t = Math.max(0, ...z);
    if (t < DROP) return null;
    const toe = z.findIndex((v) => v >= t * 0.88) + 1,
      f = ((((bear(c, p) - A) % 360) + 540) % 360) - 180;
    if (Math.abs(f) > 120 && bad.fairway.some((g) => inside(move(p, out[i], 7, 0), g))) return null;
    return { p, h: out[i], ft: t, toe, f };
  });
  for (let i = 0; i < N; i++)
    if (!m[i] && m[(i + N - 1) % N] && (m[(i + 1) % N] || m[(i + 2) % N])) {
      const a = m[(i + N - 1) % N];
      m[i] = { ...a, p: per[i], h: out[i] };
    }
  let s = m.findIndex((x) => !x);
  if (s < 0) s = 0;
  let run = [];
  for (let k = 1; k <= N; k++) {
    const x = m[(s + k) % N];
    if (x && k < N) run.push(x);
    else {
      if (run.length >= 5) {
        const w = run.reduce((a, b) => (b.ft > a.ft ? b : a)),
          tt = run.map((x) => x.toe);
        run = run.map((x, i) => {
          const z = tt.slice(Math.max(0, i - 2), i + 3);
          return { ...x, toe: z.reduce((a, b) => a + b, 0) / z.length };
        });
        dpVal.push({
          q: run,
          w,
          ft: w.ft,
          side: (() => {
            const sd = (f) => (Math.abs(f) <= 45 ? "back" : Math.abs(f) >= 135 ? "front" : f > 0 ? "right" : "left"),
              c = {};
            for (const x of run) c[sd(x.f)] = (c[sd(x.f)] || 0) + 1;
            return Object.keys(c).filter((k) => c[k] >= 4 || c[k] >= run.length * 0.5);
          })(),
        });
      }
      run = [];
    }
  }
  return dpVal;
}
// The answer is kept while the target, the framing and the hole stay put, so a GPS tick does not read the ground again.
let nearMemo = null;
function nearSlopes(z, t, b, px) {
  const G = greenPoly(),
    g = green(),
    key = [z, t[0], t[1], b, px, S.hole].join(),
    m = nearMemo;
  if (m && m.key === key && m.course === COURSE && m.G === G && m.g === g) return m.list;
  const list = readNearSlopes(z, t, b, px);
  nearMemo = { key, course: COURSE, G, g, list };
  return list;
}
function readNearSlopes(z, t, b, px) {
  const o = [],
    G = greenPoly(),
    R = z === "green" ? 10 : 30,
    bad = COURSE.feat,
    add = (p, k, lo) => {
      if (!surveyed(p) || dist(p, t) > R || bad.bunker.some((q) => inside(p, q)) || bad.water.some((q) => inside(p, q)))
        return;
      const on = !!G && inside(p, G),
        f = fall(p, k);
      if (on) {
        const q = Math.tan(f[1] * DEG) * 100;
        if (q >= lo) o.push([p, f[0], q < 2 ? 0 : q < 4 ? 1 : 2, z === "green" ? 1 : 0]);
      } else o.push(groundMark(p, f));
    };
  if (z === "green" && G) {
    const s = fineStep(px),
      A = axis(),
      W = spanOf(G, green(), A),
      c = move(green(), A, (W[0] + W[1]) / 2, (W[2] + W[3]) / 2),
      n = Math.ceil(32 / s);
    for (let i = -n; i < n; i++)
      for (let j = -n; j < n; j++) {
        const p = move(c, A, (i + 0.5) * s, (j + 0.5) * s);
        if (dist(p, t) <= R && (inside(p, G) || s > 4 || (i + j) % 2 === 0)) add(p, s / 2, 1);
      }
  } else {
    const s = Math.max(8, 15 / px),
      n = Math.ceil(R / s);
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) add(move(t, b, (i + 0.5) * s, (j + 0.5) * s), 2.5, 3);
  }
  return o;
}
// Both views use one rule for the ground: 2 degrees or more is an arrow (the same limit as the lie on the card), less is a dot.
// So a dot means nearly flat, and an empty spot means sand, water or no survey.
const STEEP = 2;
const groundMark = (p, f) => [p, f[0], f[1] < STEEP ? -1 : f[1] < 5 ? 0 : f[1] < 8 ? 1 : 2, 0];
// Average tilt of a w-yard square, so an arrow in the whole-hole view speaks for all the ground around it, not one 5-yard spot.
function fallOver(p, b, w) {
  let n = 0,
    e = 0;
  for (const [y, x] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const [h, d] = fall(move(p, b, (y * w) / 4, (x * w) / 4)),
      t = Math.tan(d * DEG) / 5;
    n += t * Math.cos(h * DEG);
    e += t * Math.sin(h * DEG);
  }
  return [Math.atan2(e, n) / DEG, Math.atan(Math.hypot(n, e)) / DEG];
}
const fineStep = (px) => (2.5 * px >= 9 ? 2.5 : 5); // px = pixels per yard
let slKey = "",
  slVal = [];
function slopes(z, b, st) {
  const key = [COURSE.id, S.hole, z, Math.round(b), st, green(), tee().yards[S.hole]].join(); // the tee sets where the hole's line starts
  if (key === slKey) return slVal;
  slKey = key;
  const o = (slVal = []);
  if (!FB.length && !patch()) return o;
  const g = green(),
    pts = path(),
    G = greenPoly(),
    ok = surveyed,
    bad = COURSE.feat;
  const far = z === "green" ? 75 : dist(g, pts[0]) + 60,
    n = Math.ceil(far / st / (z === "green" ? 1 : 0.8)),
    m = z === "green" ? n : Math.ceil(far / 2 / st);
  for (let i = -n; i <= (z === "green" ? n : 2); i++)
    for (let j = -m; j <= m; j++) {
      const p = z === "green" ? move(g, b, i * st, j * st) : move(g, b, i * st * 0.8, (j + 0.5) * st);
      if (
        !ok(p) ||
        (z !== "green" && nearPath(p, pts)[0] > 30) ||
        bad.green.some((q) => inside(p, q)) ||
        bad.bunker.some((q) => inside(p, q)) ||
        bad.water.some((q) => inside(p, q))
      )
        continue;
      o.push(groundMark(p, z === "green" ? fall(p) : fallOver(p, b, st)));
    }
  if (z === "green" && G) {
    const A = axis(),
      W = spanOf(G, g, A),
      c = move(g, A, (W[0] + W[1]) / 2, (W[2] + W[3]) / 2);
    for (let i = -6; i < 6; i++)
      for (let j = -6; j < 6; j++) {
        const p = move(c, A, i * 5 + 2.5, j * 5 + 2.5);
        if (!ok(p) || !inside(p, G)) continue;
        const f = fall(p),
          q = Math.tan(f[1] * DEG) * 100;
        if (q >= 1) o.push([p, f[0], q < 2 ? 0 : q < 4 ? 1 : 2, 1]);
      }
  }
  return o;
}
