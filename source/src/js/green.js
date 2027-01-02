// green.js: the outline of this hole's green, its middle, front/back yardages and pin-sheet coordinates.
let gpKey = "",
  gpVal = null; // this hole's green. When two holes share one, only the half nearer this hole's middle.
// A bunker in the middle of a green is a gap in it. The outline runs round the green, in to the bunker, round that and back out, so
// inside() says "not green" there and every rule about the green (pins, putts, chips, slopes) follows. rim = the outer edge alone.
function cutGaps() {
  const F = COURSE.feat;
  F.green.forEach((g, i) => {
    if (g.gaps) return;
    const B = F.bunker.filter((b) => b.every((p) => inside(p, g)));
    if (!B.length) return;
    const area = (q) => q.reduce((a, p, j) => a + p[0] * q[(j + 1) % q.length][1] - p[1] * q[(j + 1) % q.length][0], 0),
      gaps = B.map((b) => (area(b) > 0 === area(g) > 0 ? [...b].reverse() : b)),
      G = [...g, g[0], ...gaps.flatMap((b) => [...b, b[0], g[0]])];
    F.green[i] = Object.assign(G, { rim: g, gaps });
  });
}
const rim = (g) => (g && g.rim) || g;
function polyFor(k, mid) {
  const m = mid(k);
  let G = COURSE.feat.green.find((g) => inside(m, rim(g)));
  if (G)
    COURSE.holes.forEach((h, i) => {
      const o = mid(i);
      if (i === k || !inside(o, G)) return;
      const a = xy(m),
        b = xy(o),
        mx = (a[0] + b[0]) / 2,
        my = (a[1] + b[1]) / 2,
        sd = (p) => {
          const q = xy(p);
          return (q[0] - mx) * (a[0] - b[0]) + (q[1] - my) * (a[1] - b[1]);
        },
        R = [];
      G.forEach((p, j) => {
        const q = G[(j + 1) % G.length],
          u = sd(p),
          v = sd(q);
        if (u >= 0) R.push(p);
        if (u >= 0 !== v >= 0) {
          const t = u / (u - v);
          R.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
        }
      });
      if (R.length > 2) G = R;
    });
  return G;
}
function greenPoly() {
  const key = COURSE.id + S.hole + green();
  if (key !== gpKey) {
    gpKey = key;
    gpVal = polyFor(S.hole, (i) => fix()[i] || COURSE.holes[i].green);
  }
  return gpVal;
}
// A green's size along the line of play (a = bearing), measured from point o: [front, back, left edge, right edge] in yards
const spanOf = (G, o, a) => {
  const O = xy(o),
    R = a * DEG,
    Q = G.map((p) => {
      const z = xy(p),
        x = (z[0] - O[0]) * YD,
        y = (z[1] - O[1]) * YD;
      return [x * Math.cos(R) - y * Math.sin(R), x * Math.sin(R) + y * Math.cos(R)];
    }),
    X = Q.map((q) => q[0]),
    Y = Q.map((q) => q[1]);
  return [Math.min(...Y), Math.max(...Y), Math.min(...X), Math.max(...X)];
};
// The middle of a green: halfway front to back and halfway side to side, looking down the line of play
function settle() {
  if (COURSE.set) return;
  const M = COURSE.holes.map((h, i) => {
    const G = polyFor(i, (k) => COURSE.holes[k].green);
    if (!G) return h.green;
    const a = bear(h.path[h.path.length - 2], h.green),
      q = spanOf(G, h.green, a),
      c = move(h.green, a, (q[0] + q[1]) / 2, (q[2] + q[3]) / 2);
    if (!G.gaps || !inside(c, rim(G)) || inside(c, G)) return inside(c, G) ? c : h.green;
    // the middle is sand: step sideways, at the same yardage, to the side with more green, three yards clear of it
    const side = (s) => {
      let x = 0;
      while (x < 40 && !inside(move(c, a, 0, s * x), G)) x += 0.5;
      let w = 0;
      while (w < 40 && inside(move(c, a, 0, s * (x + w)), G)) w += 0.5;
      return { w, p: move(c, a, 0, s * (x + Math.min(3, w / 2))) };
    };
    return [side(-1), side(1)].sort((m, o) => o.w - m.w)[0].p;
  });
  COURSE.holes.forEach((h, i) => {
    h.green = M[i];
    h.path[h.path.length - 1] = M[i];
  });
  COURSE.set = true;
}
function frontBack(p, g) {
  const G = rim(greenPoly());
  if (!G || inside(p, G)) return null;
  const b = bear(p, g),
    d = dist(p, g),
    on = (x) => inside(move(p, b, x, 0), G);
  let f = d,
    k = d;
  while (f > 0 && on(f - 1)) f--;
  while (k < d + 80 && on(k + 1)) k++;
  return [f, k];
}
// The parts of the green that are exactly D yards from o, as bearings [left, right], a yard inside the edges. A curved green can have two.
function arcs(o, D) {
  const G = greenPoly();
  if (!G) return [];
  const c = bear(o, green()),
    st = 0.4 / D / DEG,
    on = (a) => inside(move(o, c + a, D, 0), G),
    L = Math.min(130, 4500 / D),
    R = [];
  let run = null;
  for (let a = -L; a <= L + st; a += st) {
    if (a <= L && on(a)) {
      run = run || [a, a];
      run[1] = a;
    } else if (run) {
      const m = Math.min(1 / D / DEG, (run[1] - run[0]) / 4);
      R.push([c + run[0] + m, c + run[1] - m]);
      run = null;
    }
  }
  return R;
}
const arc = (o, D, b = bear(o, green())) =>
  arcs(o, D).reduce((a, A) => {
    const e = Math.abs(turn(b, clampB(b, A)));
    return !a || e < a.e ? { e, A } : a;
  }, null)?.A || null;
const turn = (a, b) => ((b - a + 900) % 360) - 180,
  clampB = (b, A) => {
    const w = turn(A[0], A[1]),
      x = turn(A[0], b);
    return A[0] + Math.max(0, Math.min((w + 360) % 360, x));
  };
// The green's outer edges as you see them, for counting fingers in from one side
function sides(o) {
  const G = greenPoly(),
    c = bear(o, green());
  let a = 0,
    b = 0;
  for (const q of G || []) {
    const t = turn(c, bear(o, q));
    a = Math.min(a, t);
    b = Math.max(b, t);
  }
  return [c + a, c + b];
}
// Pin sheet numbers, measured along the line of play into the green: depth, how far on, how far from the nearer side
const axis = () => bear(H().path[H().path.length - 2], green());
function sheet(p) {
  const G = rim(greenPoly());
  if (!G) return null;
  const a = axis() * DEG,
    o = xy(green()),
    pr = (q) => {
      const z = xy(q),
        x = (z[0] - o[0]) * YD,
        y = (z[1] - o[1]) * YD;
      return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    };
  const Q = G.map(pr),
    lo = Math.min(...Q.map((q) => q[1])),
    hi = Math.max(...Q.map((q) => q[1])),
    [x, y] = pr(p),
    X = [];
  for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
    const A = Q[i],
      B = Q[j];
    if (A[1] > y !== B[1] > y) X.push(A[0] + ((y - A[1]) * (B[0] - A[0])) / (B[1] - A[1]));
  }
  const L = Math.max(...X.filter((v) => v <= x + 0.01)),
    R = Math.min(...X.filter((v) => v >= x - 0.01));
  const W = spanOf(G, green(), axis());
  return {
    depth: hi - lo,
    lo,
    mx: (W[2] + W[3]) / 2,
    on: y - lo,
    off: y - lo - (hi - lo) / 2,
    left: x - L,
    right: R - x,
  };
}
