// smart.js: the smarter target. Every shot is a spread, not a line, so this finds the spot to aim at that leaves the fewest strokes
// on average, allowing for short-siding, sand, water, drop-offs, three-putts and the usual miss short.
const SM = {
    cell: 1.5, // yards between points of the strokes map
    half: 75, // yards covered either side of the pin
    wide: 1.15, // he spreads the ball a little more on the course than on the launch monitor
    fat: 0.15, // share of shots struck poorly
    fatShort: 0.1, // and how far short they finish, as a share of the distance
    gain: 0.04, // strokes it must save before it is worth showing
    move: 3, // and yards it must be from the pin
  },
  // strokes to hole out for a player around a 10 handicap. Judgment built on published strokes-gained tables, not his own rounds
  ROUGH = [[0, 2.2], [3, 2.25], [10, 2.45], [20, 2.62], [30, 2.72], [50, 2.85], [100, 3.05], [150, 3.3]],
  GAUSS = [[-2.2, 0.03], [-1.4, 0.11], [-0.7, 0.21], [0, 0.3], [0.7, 0.21], [1.4, 0.11], [2.2, 0.03]];
// What a ball at p costs from here on, and why: [strokes, sand, water, short side, long putt]
function costAt(p, h, G) {
  const d = dist(p, h);
  if (inside(p, G)) {
    const up = (elev(p) - elev(h)) * YD, // yards above the hole: downhill putts are harder to leave close
      tilt = d > 2 ? Math.max(-0.05, Math.min(0.15, (up / d) * 3)) : 0,
      s = curve(PUTTS, d * 3) + tilt;
    return [s, 0, 0, 0, Math.max(0, s - 2)];
  }
  const at = (k) => BOX.some((b) => b[0] === k && inside(p, b[1]));
  if (at("water")) return [1 + curve(ROUGH, Math.max(25, d + 10)), 1, 1, 0, 0].map((x, i) => (i === 1 ? 0 : x));
  // green to work with: from the edge to the pin, on the line he would chip on
  const b = bear(p, h);
  let e = 0;
  while (e < d && !inside(move(p, b, e, 0), G)) e += 1.5;
  const tight = Math.max(0, 10 - (d - e)) * 0.035,
    deep = patch() && d < 45 && (elev(green()) - elev(p)) * 3.281 > DROP ? 0.1 : 0,
    sand = at("bunker") ? 0.35 : 0;
  return [curve(ROUGH, d) + tight + deep + sand, sand, 0, tight + deep, 0];
}
let smMap = {},
  smMemo = {};
function strokesMap(h) {
  const key = [COURSE.id, S.hole, h].join();
  if (smMap.key === key) return smMap;
  const N = Math.round((2 * SM.half) / SM.cell) + 1,
    G = greenPoly(),
    V = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) V.push(costAt(move(h, 0, j * SM.cell - SM.half, i * SM.cell - SM.half), h, G));
  return (smMap = { key, N, V });
}
function smartTarget(r) {
  const h = flag(),
    G = greenPoly();
  if (S.tour || putting || mid || !G || !r.pat || r.dg > 235 || dist(r.p, h) < 40 || inside(r.p, G)) return null;
  const key = [COURSE.id, S.hole, h, r.p.map((x) => x.toFixed(5)), S.bias, wx.at, S.bag, S.wedges].join("|");
  if (smMemo.key !== key) {
    // the club for the pin itself sets the spread, so the answer doesn't change when he takes it
    const t0 = target;
    target = null;
    const q = t0 || r.own ? solve(true, true) : r;
    target = t0;
    smMemo = { key, v: q.c && q.pat && q.kind === "green" ? findSmart(q, h, G) : null };
  }
  const v = smMemo.v;
  return v && { ...v, on: !!target && dist(target, v.p) < 0.5 };
}
function findSmart(r, h, G) {
  const M = strokesMap(h),
    D = dist(r.p, h),
    b = bear(r.p, h),
    sa = Math.sin(b * DEG),
    ca = Math.cos(b * DEG),
    f = r.pat,
    L11 = Math.sqrt(f.vv) * r.k * SM.wide,
    L21 = (f.vs / Math.sqrt(f.vv)) * r.k * SM.wide,
    L22 = Math.sqrt(Math.max(f.ss - f.vs ** 2 / f.vv, 0.01)) * r.k * SM.wide,
    look = (y, x) => {
      // y yards past the pin, x yards right of it, seen from the ball
      const i = Math.round((y * sa + x * ca + SM.half) / SM.cell),
        j = Math.round((y * ca - x * sa + SM.half) / SM.cell);
      return M.V[Math.max(0, Math.min(M.N - 1, j)) * M.N + Math.max(0, Math.min(M.N - 1, i))];
    },
    value = (y, x) => {
      const S0 = [0, 0, 0, 0, 0];
      for (const [u, wu] of GAUSS)
        for (const [w, ww] of GAUSS) {
          const long = L11 * u,
            side = L21 * u + L22 * w,
            a = look(y + long, x + side),
            c = look(y - SM.fatShort * D + 1.4 * long, x + 1.4 * side),
            k = wu * ww;
          for (let i = 0; i < 5; i++) S0[i] += k * ((1 - SM.fat) * a[i] + SM.fat * c[i]);
        }
      return S0;
    };
  const at0 = value(0, 0);
  let best = [at0[0], 0, 0];
  for (let y = -16; y <= 16; y += 2)
    for (let x = -18; x <= 18; x += 2) {
      if (!inside(move(h, b, y, x), G)) continue;
      const s = value(y, x)[0] + Math.hypot(x, y) * 1e-4;
      if (s < best[0]) best = [s, y, x];
    }
  const [s, y, x] = best,
    gain = at0[0] - s;
  if (gain < SM.gain || Math.hypot(x, y) < SM.move) return null;
  const v = value(y, x),
    why = [[at0[2] - v[2], "less water"], [at0[1] - v[1], "less sand"], [at0[3] - v[3], "avoids the short side"], [at0[4] - v[4], "shorter putts"]].sort((a, c) => c[0] - a[0])[0];
  return { p: move(h, b, y, x), y, x, gain, why: why[0] > 0.01 ? why[1] : "safer miss" };
}
function smartUI(r) {
  const q = mode === "target" && !r.short ? r.smart : null;
  setHidden($("smt"), !q);
  if (!q) return;
  const t = [Math.abs(q.x) >= 1 && `${n(Math.abs(q.x))} ${q.x > 0 ? "right" : "left"}`, Math.abs(q.y) >= 1 && `${n(Math.abs(q.y))} ${q.y > 0 ? "long" : "short"}`].filter(Boolean).join(", ");
  setText("smtt", q.on ? "Smart target on" : `Smart target: ${t}`);
  setText("smts", q.on ? "Tap to go back to the pin" : `${q.why[0].toUpperCase() + q.why.slice(1)}. Tap to use it`);
  $("smt").classList.toggle("on", q.on);
  $("smt").classList.toggle("g", zoom === "green");
}
$("smt").onclick = () => {
  const q = last && last.smart;
  if (!q) return;
  target = q.on ? null : q.p;
  sel = null;
  render();
};
