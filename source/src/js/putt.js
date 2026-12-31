// putt.js: the line and pace of a putt, and what happens if it is hit too firm.
// A putt, worked out backward from the hole: the ball drops with enough left to go a foot past, and every step back adds the friction and
// slope it fought. Turning the arrival direction until the path runs through the ball gives the start direction and speed.
// Where the hole sits on a steep slope a ball that slow cannot hold its line, so the next firmer finish that works is used instead.
function putt(p, h) {
  const first = puttAt(p, h, PAST_FT);
  if (!first.none) return first;
  for (const ft of [1.5, 2.5, 4]) {
    const q = puttAt(p, h, ft);
    if (!q.none) return { ...q, firm: ft };
  }
  return first;
}
function puttAt(p, h, ft) {
  const g = 9.81,
    Y = 0.9144,
    mu = (1.829 * 1.829) / (2 * g * stimp() * 0.3048),
    D = dist(p, h) * Y,
    b0 = bear(h, p),
    past = ft * 0.3048,
    edge = greenPoly(),
    off = !!edge && !inside(p, edge), // putting from the fringe: longer grass slows the ball until it reaches the green
    ve = Math.sqrt(2 * mu * g * past),
    rise = elev(h) - elev(p),
    base = { ft: D / 0.3048, rise: rise * 39.37 };
  if (D < 0.3) return { ...base, plays: base.ft, off: 0, path: [p, h] };
  const go = (th) => {
    let x = 0,
      y = 0,
      vx = ve * Math.sin(th),
      vy = ve * Math.cos(th);
    const dt = 0.03,
      P = [[0, 0]]; // x right, y from the hole toward the ball; v points back along the path
    for (let i = 0; i < 900; i++) {
      const q = move(h, b0, y / Y, x / Y),
        k = 1,
        G = (a, b) => (elev(a) - elev(b)) / (2 * k * Y),
        sx = G(move(q, b0, 0, k), move(q, b0, 0, -k)),
        sy = G(move(q, b0, k, 0), move(q, b0, -k, 0)),
        v = Math.hypot(vx, vy);
      if (v < 0.08) return null;
      const m = off && !inside(q, edge) ? mu / FRINGE : mu;
      vx += ((m * g * vx) / v - ((g * 5) / 7) * sx) * dt;
      vy += ((m * g * vy) / v - ((g * 5) / 7) * sy) * dt;
      const X = x + vx * dt,
        Q = y + vy * dt;
      if (Q >= D) {
        const t = (D - y) / (Q - y);
        P.push([x + (X - x) * t, D]);
        return { e: x + (X - x) * t, v: Math.hypot(vx, vy), vx, vy, P };
      }
      x = X;
      y = Q;
      P.push([x, y]);
      if (y < -1) return null;
    }
    return null;
  };
  let best = null,
    prev = null;
  for (let a = -54; a <= 54; a += 6) {
    const r = go(a * DEG);
    if (r && prev && prev.r.e > 0 !== r.e > 0) {
      const m = Math.abs(a - 3);
      if (!best || m < best.m) best = { m, lo: prev.a, hi: a, s: prev.r.e > 0 };
    }
    prev = r ? { a, r } : null;
  }
  if (!best) return { ...base, quick: rise < 0, none: true };
  let { lo, hi, s } = best,
    r = null;
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2,
      q = go(m * DEG);
    if (!q) break;
    r = q;
    q.e > 0 === s ? (lo = m) : (hi = m);
  }
  if (!r) return { ...base, none: true };
  // the ball leaves along -v; seen from behind the ball looking at the hole, right is minus x
  const aside = D * (r.vx / r.vy),
    plays = (r.v * r.v) / (2 * mu * g) / 0.3048 - PAST_FT; // as a stroke that rolls a foot past on the level
  if (plays < 1) return { ...base, quick: true, none: true };
  return {
    ...base,
    plays,
    off: aside / 0.0254,
    // how far, in inches, the ball swings past the straight line to the hole before it curls back: a simple break never does
    swing: Math.max(0, ...r.P.map((q) => (aside > 0 ? q[0] : -q[0]))) / 0.0254,
    path: r.P.reverse()
      .filter((q, i, A) => i % 6 === 0 || i === A.length - 1)
      .map((q) => move(h, b0, q[1] / Y, q[0] / Y)),
  };
}
// Hit it 2 paces too firm: where does it finish? On the level that is 2 and a half paces past.
function longSide(p, h, q) {
  const path = [],
    aim = bear(p, h) + Math.atan2(q.off / 36, dist(p, h)) / DEG,
    e = release(p, aim, q.plays / 3 + 0.5 + FIRM, path);
  let i = 0,
    m = 1e9;
  path.forEach((x, j) => {
    const d = dist(x, h);
    if (d < m) {
      m = d;
      i = j;
    }
  });
  const G = greenPoly(),
    t = path.slice(i),
    o = t.findIndex((x) => !inside(x, G)),
    past = dist(e, h);
  return past >= 5 || o >= 0 ? { path: o >= 0 ? t.slice(0, o + 3) : t, past, off: o >= 0 } : null;
}
// What to watch for along the way, read off the ball's own path: a double break (the ground tilts one way, then the other) and a
// change between uphill and downhill. Each stretch must be at least a quarter of the putt and tilt LEAN percent or more; less than
// that is beyond what the survey can be trusted for.
function puttNotes(path, D) {
  const N = Math.max(8, Math.round(D * 2)),
    out = [];
  if (D < 2.5 || path.length < 3) return out;
  const L = [0];
  for (let i = 1; i < path.length; i++) L.push(L[i - 1] + dist(path[i - 1], path[i]));
  const at = (s) => {
      let i = 1;
      while (i < L.length - 1 && L[i] < s) i++;
      const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1),
        a = path[i - 1],
        b = path[i];
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    },
    len = L[L.length - 1],
    side = [],
    up = [];
  for (let i = 0; i <= N; i++) {
    const s = (len * i) / N,
      p = at(s),
      b = bear(at(Math.max(0, s - 0.7)), at(Math.min(len, s + 0.7))),
      tilt = (q, r) => ((elev(q) - elev(r)) / (2 / YD)) * 100;
    side.push(tilt(move(p, b, 0, 1), move(p, b, 0, -1))); // + = higher on the right, so the ball goes left
    up.push(tilt(move(p, b, 1, 0), move(p, b, -1, 0)));
  }
  const runs = (A) => {
    const R = [];
    A.forEach((v, i) => {
      const s = v > LEAN ? 1 : v < -LEAN ? -1 : 0,
        l = R[R.length - 1];
      if (!s) return;
      if (l && l.s === s) l.b = i;
      else R.push({ s, a: i, b: i });
    });
    const big = R.filter((q) => q.b - q.a + 1 >= (N + 1) / 4),
      M = [];
    for (const q of big) if (!M.length || M[M.length - 1].s !== q.s) M.push(q);
    return M;
  };
  const S1 = runs(side),
    U = runs(up),
    way = (s) => (s > 0 ? "left" : "right"),
    hill = (s) => (s > 0 ? "uphill" : "downhill");
  if (S1.length > 1) out.push(`Double break: ${S1.map((q) => way(q.s)).join(", then ")}`);
  if (U.length > 1) {
    const rest = 1 - (U[0].b + U[1].a) / 2 / N,
      part = rest < 0.42 ? "the last third" : rest < 0.6 ? "the second half" : "the last two thirds",
      t = `${hill(U[0].s)} first, then ${hill(U[1].s)} for ${part}`;
    out.push(t[0].toUpperCase() + t.slice(1));
  }
  return out;
}
