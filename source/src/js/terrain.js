// terrain.js: ground height from the elevation grids, the lie under the ball, and how far a ball rolls after it lands.
const inFine = (p, F) => p[0] < F.nw[0] && p[0] > F.se[0] && p[1] > F.nw[1] && p[1] < F.se[1];
let GC = [], // unpacked close-up green surveys of this course, by hole
  gcFor = null;
function patch(h = S.hole) {
  if (gcFor !== COURSE) {
    gcFor = COURSE;
    GC = [];
  }
  const k = h;
  if (GC[k] !== undefined) return GC[k];
  const g = (COURSE.greens || []).find((g) => g.hole === h + 1);
  if (!g) return (GC[k] = null);
  const b = atob(g.d),
    z = new Float32Array(b.length);
  for (let j = 0, i = 0, row = 0, v = 0; j < g.ny; j++) {
    v = row;
    for (let x = 0; x < g.nx; x++, i++) {
      v += b.charCodeAt(i) - 128;
      if (!x) row = v;
      z[i] = g.min + v * g.step;
    }
  }
  return (GC[k] = { ...g, z });
}
function elev(p) {
  const g = patch();
  if (g && inFine(p, g)) {
    const x = Math.min(g.nx - 1.001, ((p[1] - g.nw[1]) / (g.se[1] - g.nw[1])) * (g.nx - 1)),
      y = Math.min(g.ny - 1.001, ((p[0] - g.nw[0]) / (g.se[0] - g.nw[0])) * (g.ny - 1)),
      i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j,
      q = j * g.nx + i,
      Z = g.z;
    return (Z[q] * (1 - a) + Z[q + 1] * a) * (1 - b) + (Z[q + g.nx] * (1 - a) + Z[q + g.nx + 1] * a) * b;
  }
  const F = FB.find((f) => inFine(p, f));
  let z = grid(p, E, EB);
  return F ? z + grid(p, F, F.b) : z;
}
function grid(p, E, EB) {
  const x = Math.max(0, Math.min(E.nx - 1.001, ((p[1] - E.nw[1]) / (E.se[1] - E.nw[1])) * (E.nx - 1))),
    y = Math.max(0, Math.min(E.ny - 1.001, ((p[0] - E.nw[0]) / (E.se[0] - E.nw[0])) * (E.ny - 1))),
    i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j,
    v = (u, w) => EB.charCodeAt(w * E.nx + u);
  return (
    E.min +
    E.step * ((v(i, j) * (1 - a) + v(i + 1, j) * a) * (1 - b) + (v(i, j + 1) * (1 - a) + v(i + 1, j + 1) * a) * b)
  );
} // metres
const cond = (b, p, q) => {
  const rise = S.slope && E ? elev(q) - elev(p) : 0,
    a = (wx.from + 180 - b) * DEG,
    w = Math.min(wx.speed, 40),
    L = lie(p, b);
  return {
    p,
    b,
    L,
    eff: L ? 1 - (L.up > 0 ? 0.0035 : -0.0018) * L.up : 1,
    rise,
    temp: wx.temp,
    alt: wx.alt,
    along: w * Math.cos(a),
    cross: w * Math.sin(a),
  };
};
// The ground under the ball, in degrees, looking along bearing b. up: + uphill. side: + ground rises to the right = ball above a right-hander's feet.
function lie(p, b) {
  if (
    !S.slope ||
    S.tour ||
    !FB.some((f) => (!f.hole || f.hole === S.hole + 1) && inFine(p, f)) ||
    dist(p, path()[0]) < 15 ||
    COURSE.feat.green.some((g) => inside(p, g))
  )
    return null;
  const k = 2.5,
    t = (a, c) => Math.atan(((elev(a) - elev(c)) * YD) / (2 * k)) / DEG,
    q = (v, m) => Math.max(-m, Math.min(m, v));
  return { up: q(t(move(p, b, k, 0), move(p, b, -k, 0)), 12), side: q(t(move(p, b, 0, k), move(p, b, 0, -k)), 15) };
}
// Distance off a slope (eff, above): the 6-iron study lost 1.8% up a 5 degree slope and 0.9% down one.
// Which way is downhill at p, and how steep: [bearing, degrees]
const fall = (p, k = 2.5) => {
  const n = ((elev(move(p, 0, k, 0)) - elev(move(p, 0, -k, 0))) * YD) / (2 * k),
    e = ((elev(move(p, 90, k, 0)) - elev(move(p, 90, -k, 0))) * YD) / (2 * k);
  return [Math.atan2(-e, -n) / DEG, Math.atan(Math.hypot(n, e)) / DEG];
};
// Slope arrows for the map, all pointing downhill. st = yards between them. Only where the detailed survey covers the hole.
const surveyed = (p) => FB.some((f) => inFine(p, f)) || (!!patch() && inFine(p, patch()));
// How far right (+) the lie sends a shot that carries y yards with a club of stock distance d.
// Side tilt turns the face by its loft; the ball starts about 80% of the way to the face. Up and down slopes: 6-iron study on 5 degree slopes (Blenkinsop, J. Applied Biomechanics).
const liePush = (L, d, y) => {
  if (!L) return 0;
  const loft = (Flight.launch(d) / 0.8) * DEG,
    f = -0.8 * Math.atan(Math.tan(loft) * Math.sin(L.side * DEG)),
    u = -L.up * (L.up > 0 ? 0.0059 : 0.0026);
  return y * Math.tan(f + u);
};
const lieText = (L) => {
  if (!L) return "";
  const u = Math.round(Math.abs(L.up)),
    d = Math.round(Math.abs(L.side)),
    o = [];
  if (u >= 2) o.push(`${u}° ${L.up > 0 ? "uphill" : "downhill"}`);
  if (d >= 2) o.push(`ball ${d}° ${L.side > 0 ? "above" : "below"} feet`);
  return o.length ? "Lie: " + o.join(", ") : "Lie: about level";
};
// Bounce and roll over the real ground. flat = roll on level turf. R&A tests: about 2 yds less roll per degree steeper landing on a 25-yd roll,
// so 8% per degree. After that the ball loses speed to the turf (MU) and gains or loses it to the slope, yard by yard.
const typical = (d) => {
  let i = 0;
  while (i < TYP.length - 2 && d > TYP[i + 1][0]) i++;
  const [a, b] = [TYP[i], TYP[i + 1]];
  return Math.max(0, Math.min(10, a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0])));
};
function run(p, b, y, flat) {
  if (!E || !S.slope || S.tour || flat <= 0) return flat;
  const at = (k) => move(p, b, y + k, 0);
  if (COURSE.feat.green.some((g) => inside(at(0), g))) return flat;
  const gr = (k, w) => Math.max(-0.35, Math.min(0.35, ((elev(at(k + w)) - elev(at(k - w))) * YD) / (2 * w))),
    a = Math.atan(gr(2, 4)) / DEG;
  let e = MU * flat * Math.max(0.15, Math.min(2, 1 - 0.08 * a)),
    d = 0;
  while (e > 0 && d < 60) {
    const f = MU + gr(d + 0.5, FB.length ? 2 : 5);
    if (f > 0 && e < f) return d + e / f;
    e -= f;
    d++;
  }
  return d;
}
