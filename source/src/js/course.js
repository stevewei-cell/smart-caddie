// course.js: the selected course, its tees and handicap strokes, the hole's line of play, where you are, your bag.
// COURSES is the list from the page's course-data block. In the published page each entry is a light index line
// (id, name, place, par, tees, bytes, v) and the map itself is a separate file, courses/<id>.json, fetched and kept
// on the phone by store.js. In test.html and a standalone build every entry is the whole course.
// CUR    = the selected course's entry. Always set, so the start page works before any map is in memory.
// COURSE = the selected course's full data, or null until it is loaded. Only ever one course's map is held.
// LOADED = that data when it came from a file rather than from the page.
// The course index comes with the page, and also as courses/index.json, so a course can be re-mapped by publishing its file and
// that index alone. The newer of the two wins; the last one fetched is kept on the phone for the next start.
const INDEX_KEY = KEY + "-index";
let indexAt = +document.getElementById("course-data").dataset.at || 0;
function takeIndex(x) {
  if (!x || !(x.at > indexAt) || !Array.isArray(x.courses) || !x.courses.length || COURSES.some((c) => Array.isArray(c.holes)))
    return false;
  if (!x.courses.every((c) => c && c.id && c.name && c.v && Array.isArray(c.tees) && c.tees.length)) return false;
  COURSES.splice(0, COURSES.length, ...x.courses);
  indexAt = x.at;
  if (CUR) CUR = courseEntry(CUR.id) || COURSES[0];
  return true;
}
try {
  takeIndex(JSON.parse(localStorage.getItem(INDEX_KEY) || "null"));
} catch (e) {}
let FB = [];
let started = false;
var CUR = null,
  LOADED = null;
const hasData = (c) => !!c && Array.isArray(c.holes),
  courseReady = () => !!COURSE && COURSE.id === CUR.id,
  courseEntry = (id) => COURSES.find((c) => c.id === id);
// Green speed per course: a stimp reading, or the paces his standard stroke (back to the right toe) rolls there.
// The same stroke rolls in proportion to the stimp, and S.toe is what it rolls on a stimp 10 green.
const stimp = () => {
  const g = S.speeds[CUR.id];
  return g ? Math.max(6, Math.min(15, g.by === "p" ? (10 * g.v) / S.toe : g.v)) : S.stimp;
};
// Make a course whose data is on hand the one in play. Returns false if its file has not been fetched: see openCourse().
function loadCourse(id) {
  const entry = courseEntry(id) || COURSES[0],
    data = hasData(entry) ? entry : LOADED && LOADED.id === entry.id ? LOADED : null;
  if (!data) return false;
  if (LOADED && LOADED !== data) LOADED = null;
  CUR = entry;
  COURSE = data;
  S.course = COURSE.id;
  if (started) speedUI();
  cos0 = Math.cos(COURSE.center[0] * DEG);
  E = COURSE.elev;
  EB = E ? atob(E.d) : "";
  FB = (COURSE.fine || []).map((f) => ({ ...f, b: atob(f.d) }));
  cutGaps();
  BOX = [];
  for (const k of ["fairway", "water", "bunker", "green"])
    for (const f of COURSE.feat[k] || []) {
      // each feature in metres, with the middle and radius of a circle round it for quick off-screen tests
      const q = f.map(xy),
        mx = q.reduce((a, u) => a + u[0], 0) / q.length,
        my = q.reduce((a, u) => a + u[1], 0) / q.length;
      if (f.gaps) q.rings = [f.rim, ...f.gaps].map((r) => r.map(xy));
      BOX.push([k, q, mx, my, Math.max(...q.map((u) => Math.hypot(u[0] - mx, u[1] - my)))]);
    }
  wx =
    S.wx && S.wx.src !== "placeholder" && (S.wx.course || "kiahuna") === COURSE.id && Date.now() - S.wx.at < 108e5
      ? S.wx
      : { ...NOWX, alt: COURSE.alt, temp: S.base.temp };
  view = null;
  dropCaches();
  settle();
  if (S.hole >= N()) S.hole = 0;
  return true;
}
// Everything remembered about one course or hole. Each cache also checks its own key, so this is for memory and safety.
function dropCaches() {
  gpKey = gmKey = dpKey = slKey = "";
  gmKept.clear();
  gpVal = gmVal = pathMemo = offMemo = nearMemo = fitMemo = null;
  dpVal = [];
  slVal = [];
  for (const k in layerMemo) delete layerMemo[k];
}
// Let go of the course in memory (another one was picked and its file is still on its way).
function unloadCourse() {
  COURSE = LOADED = E = null;
  EB = "";
  FB = [];
  BOX = [];
  GC = [];
  gcFor = null;
  dropCaches();
}
// A course's data, from the page, from memory, from the phone's saved copy or from the network, in that order.
// It does not change which course is in play. The promise fails if the file cannot be had.
let fetching = null;
function fetchCourse(id) {
  const entry = courseEntry(id);
  if (!entry) return Promise.reject(new Error("unknown course"));
  if (hasData(entry)) return Promise.resolve(entry);
  if (LOADED && LOADED.id === id) return Promise.resolve(LOADED);
  if (!fetching || fetching.id !== id) {
    const p = Store.get(entry).finally(() => {
      if (fetching && fetching.p === p) fetching = null;
    });
    fetching = { id, p };
  }
  return fetching.p;
}
// Fetch the selected course if need be, then put it in play. Fails if another course was picked meanwhile.
function openCourse(id) {
  if (COURSE && COURSE.id === id) return Promise.resolve();
  return fetchCourse(id).then((data) => {
    if (COURSE && COURSE.id === id) return;
    if (CUR.id !== id) throw new Error("another course was picked");
    if (data !== courseEntry(id)) LOADED = data;
    loadCourse(id);
  });
}
const teeI = () => {
  const i = S.tees[CUR.id];
  if (i >= 0 && i < CUR.tees.length) return i;
  const b = CUR.tees.findIndex((t) => /blue/i.test(t.name));
  if (b >= 0) return b;
  // no Blue tee: open on the one nearest the length he usually plays
  const len = CUR.tees.map((t) => Math.abs(t.yards.reduce((a, y) => a + y, 0) - USUAL_YARDS));
  return len.indexOf(Math.min(...len));
};
const tee = () => CUR.tees[teeI()],
  H = () => COURSE.holes[S.hole],
  N = () => COURSE.holes.length,
  fix = () => S.fixes[COURSE.id] || {},
  green = () => fix()[S.hole] || H().green;
// Course Handicap = Index x Slope/113 + (Rating - Par); playing handicap applies the format's allowance. Round half up, once each.
const parOf = (c) => c.par ?? c.holes.reduce((a, h) => a + h.par, 0),
  par = () => parOf(CUR);
function playing18(t) {
  if (!t.rating || !t.slope || !Number.isFinite(S.hi)) return null;
  const raw = (S.hi * t.slope) / 113 + (t.rating - par()),
    up = (x) => Math.floor(x + 0.5 + 1e-9);
  return S.allow === 100 ? up(raw) : up((raw * S.allow) / 100);
}
const strokes = (ph, hcp) => {
  if (ph == null) return 0;
  if (ph < 0) return hcp > N() + ph ? -1 : 0;
  return Math.floor(ph / N()) + (hcp <= ph % N() ? 1 : 0);
}; // a plus player gives strokes back on the easiest holes
const phText = (ph) => (ph == null ? "" : ph < 0 ? `+${-ph}` : `${ph}`);
const dirPt = (a, b, y) => {
  const p = xy(a),
    q = xy(b),
    d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
    k = y / YD / d;
  return ll([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
};
// The mapped line starts at one tee box. Slide its start forward or back so the hole measures the selected tee's card yardage.
let pathMemo = null;
function path() {
  const h = H(),
    g = green(),
    y = tee().yards[S.hole],
    m = pathMemo;
  if (m && m.h === h && m.g === g && m.g0 === g[0] && m.g1 === g[1] && m.y === y && m.n === h.path.length && m.t === tee().name) return m.P;
  const P = buildPath();
  pathMemo = { h, g, g0: g[0], g1: g[1], y, n: h.path.length, t: tee().name, P };
  return P;
}
function buildPath() {
  const P = [...H().path.slice(0, -1), green()],
    len = (a) => a.reduce((t, p, i) => (i ? t + dist(a[i - 1], p) : 0), 0),
    own = H().tees && H().tees[tee().name]; // a tee that stands off to the side of the line has its own place on the map
  if (own) {
    P[0] = own;
    return P;
  }
  let x = len(P) - tee().yards[S.hole];
  while (x > 0 && P.length > 2 && dist(P[0], P[1]) <= x) {
    x -= dist(P[0], P[1]);
    P.shift();
  }
  P[0] = x > 0 ? dirPt(P[0], P[1], Math.min(x, dist(P[0], P[1]) - 20)) : dirPt(P[0], P[1], Math.max(x, -130));
  return P;
}
const nearPath = (p, pts) => {
  let best = [1e9, 0, 0];
  const q = xy(p);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = xy(pts[i]),
      b = xy(pts[i + 1]),
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))),
      d = Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy) * YD;
    if (d < best[0]) best = [d, i, t];
  }
  return best;
};
let offMemo = null;
const atCourse = (p) => dist(p, COURSE.center) < 2600,
  offHole = () => {
    if (!gps) return false;
    const P = path(),
      m = offMemo;
    if (m && m.P === P && m.a === gps.p[0] && m.b === gps.p[1]) return m.v;
    const v = atCourse(gps.p) && nearPath(gps.p, P)[0] > 100;
    offMemo = { P, a: gps.p[0], b: gps.p[1], v };
    return v;
  },
  here = () => (gps && atCourse(gps.p) && !offHole() ? gps.p : null), // over 100 yds from this hole's line = looking at another hole
  base = () => me || here() || path()[0],
  pos = () => {
    if (putting && me) return me; // the ball
    const h = heldNow(); // held.js
    if (h) return h.p;
    const q = nearShot(); // laser.js
    return q ? q.o : base();
  };
const flag = () => S.pins[S.hole] || green(),
  goal = () => (mid ? green() : flag()),
  opening = () => (H().par === 3 ? "green" : "hole");
const SW = ["1/4", "1/2", "3/4", "full"];
const bag = () =>
  S.bag
    .concat(S.wedges.flatMap((w) => SW.map((t, i) => [i < 3 ? `${w[0]} ${t}` : w[0], w[i + 1], w[0], i])))
    .filter((c) => c[1] >= 10 && c[1] <= 320)
    .sort((a, b) => b[1] - a[1]);
const isDriver = (c) => /driver|^d$|1 ?w/i.test(c[0]);
