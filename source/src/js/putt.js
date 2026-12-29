// putt.js: the line and pace of a putt, and what happens if it is hit too firm.
// A putt, worked out backward from the hole: the ball drops with enough left to go 18 inches past, and every step back adds the friction and
// slope it fought. Turning the arrival direction until the path runs through the ball gives the start direction and speed.
function putt(p, h) {
  const g = 9.81,
    Y = 0.9144,
    mu = (1.829 * 1.829) / (2 * g * stimp() * 0.3048),
    D = dist(p, h) * Y,
    b0 = bear(h, p),
    past = 0.4572,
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
      vx += ((mu * g * vx) / v - ((g * 5) / 7) * sx) * dt;
      vy += ((mu * g * vy) / v - ((g * 5) / 7) * sy) * dt;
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
  const off = D * (r.vx / r.vy),
    plays = ((r.v * r.v) / (2 * mu * g) - past) / 0.3048;
  return {
    ...base,
    plays,
    off: off / 0.0254,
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
