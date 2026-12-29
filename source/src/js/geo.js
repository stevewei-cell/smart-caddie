// geo.js: the flat map. Latitude/longitude <-> metres from the course centre, distances, bearings, point-in-polygon.
const xy = (p) => [(p[1] - COURSE.center[1]) * 111320 * cos0, (p[0] - COURSE.center[0]) * 110700]; // metres east, north
const ll = (q) => [COURSE.center[0] + q[1] / 110700, COURSE.center[1] + q[0] / (111320 * cos0)];
// dist and move are called tens of thousands of times a screen (putts, slopes), so they do the flat-map sums in place
// rather than through xy() and ll(), which would make a small array each time. Same arithmetic, same answers.
const dist = (a, b) => {
  const c = COURSE.center;
  return (
    Math.hypot(
      (a[1] - c[1]) * 111320 * cos0 - (b[1] - c[1]) * 111320 * cos0,
      (a[0] - c[0]) * 110700 - (b[0] - c[0]) * 110700,
    ) * YD
  );
};
const bear = (a, b) => {
  const p = xy(a),
    q = xy(b);
  return (Math.atan2(q[0] - p[0], q[1] - p[1]) / DEG + 360) % 360;
};
let moveB = NaN, // the last bearing asked for, and its sine and cosine: runs of moves share one bearing
  moveSin = 0,
  moveCos = 1;
const move = (p, b, f, rt) => {
  if (b !== moveB) {
    const a = b * DEG;
    moveB = b;
    moveSin = Math.sin(a);
    moveCos = Math.cos(a);
  }
  const c = COURSE.center,
    x = (p[1] - c[1]) * 111320 * cos0 + (f * moveSin + rt * moveCos) / YD,
    y = (p[0] - c[0]) * 110700 + (f * moveCos - rt * moveSin) / YD;
  return [c[0] + y / 110700, c[1] + x / (111320 * cos0)];
};
// Is p inside polygon g? Most points are nowhere near, so each polygon's bounding box is worked out once and tried first.
const BOUNDS = new WeakMap();
const boundsOf = (g) => {
  let b = BOUNDS.get(g);
  if (!b) {
    b = [Infinity, -Infinity, Infinity, -Infinity];
    for (const q of g) {
      if (q[0] < b[0]) b[0] = q[0];
      if (q[0] > b[1]) b[1] = q[0];
      if (q[1] < b[2]) b[2] = q[1];
      if (q[1] > b[3]) b[3] = q[1];
    }
    BOUNDS.set(g, b);
  }
  return b;
};
const inside = (p, g) => {
  const B = boundsOf(g);
  if (p[0] < B[0] || p[0] > B[1] || p[1] < B[2] || p[1] > B[3]) return false;
  let c = false;
  for (let i = 0, j = g.length - 1; i < g.length; j = i++)
    if (
      g[i][0] > p[0] !== g[j][0] > p[0] &&
      p[1] < ((g[j][1] - g[i][1]) * (p[0] - g[i][0])) / (g[j][0] - g[i][0]) + g[i][1]
    )
      c = !c;
  return c;
};
