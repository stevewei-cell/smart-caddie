// shot.js: each club's pattern, the safe window at a green, and solve(): the club, aim and plays-like number for the shot.
const norm = (c) => c.toLowerCase().replace(/[^a-z0-9]/g, "");
// A club's pattern: real shots when we have them, otherwise a typical spread for that distance
const PAT = {};
for (const [k, v] of Object.entries(SHOTS.clubs)) {
  const N = v.n,
    m = v.pts.reduce((a, p) => a + p[1], 0) / N,
    q = v.pts.map((p) => [p[0], p[1] - m]);
  const vv = q.reduce((a, p) => a + p[0] * p[0], 0) / (N - 1),
    ss = q.reduce((a, p) => a + p[1] * p[1], 0) / (N - 1),
    vs = v.tilt != null ? v.tilt * Math.sqrt(vv * ss) : q.reduce((a, p) => a + p[0] * p[1], 0) / (N - 1); // tilt: set by hand in shots.json where a few shots gave a misleading lean
  PAT[norm(k)] = {
    avg: v.avg,
    roll: v.roll || 0,
    n: N,
    pts: q,
    vv,
    ss,
    vs,
    lean: Math.abs(m) > 2 * Math.sqrt(ss / N) ? m : 0,
  };
}
const pattern = (c) =>
  PAT[norm(c[0])] || {
    avg: c[1],
    roll: 0,
    n: 0,
    pts: [],
    vv: (c[2] ? 1.8 + 0.03 * c[1] : 0.035 * c[1]) ** 2,
    ss: (c[2] ? 0.6 + 0.05 * c[1] : 0.055 * c[1]) ** 2,
    vs: 0,
    lean: 0,
  };
const n = (x) => Math.round(x),
  yds = (x) => `${n(x)} yd${n(x) === 1 ? "" : "s"}`;
const swing = (c) => (c[2] && c[3] < 3 ? `${c[2]} ${SW[c[3]]}` : c[2] ? c[2] + " full" : c[0]);
const sim = (c, cd) => {
  const s = Flight.shot(c[1], cd, S.base),
    f = pattern(c),
    k = s.carry / f.avg,
    flat = f.roll * k,
    t = flat || typical(c[1]);
  let roll = cd.p ? run(cd.p, cd.b, s.carry, t) : t;
  roll = flat ? roll : Math.max(0, roll - t); // the chart has roll for the driver only, so other clubs get just the extra a downslope adds
  return { s, k, flat, roll, fin: s.carry + roll };
}; // fin: where a full swing finishes

// What a ball carrying y yards along the line from o toward t plays like, for the adjusted cover and max
const playsAt = (o, t, y) => {
  const b = bear(o, t);
  return Flight.playsLike(Math.max(y, 5), cond(b, o, move(o, b, y, 0)), S.base);
};
// Cover and max: the safe window for a shot at the green, in yards from o along the line to t. Sand and water within SIDE yards of that
// line count. Trouble centered before the middle of the green sets cover (its far edge); trouble beyond it sets max (its near edge).
// With no trouble on a side, that number is just the green's edge and doesn't steer the club. lo/hi = the window after a cushion.
function safeWindow(o, t) {
  const G = greenPoly(),
    D = dist(o, t),
    b = bear(o, t);
  if (!G || inside(o, G) || D < 25 || D > 260) return null;
  let f = null,
    k = null;
  for (let y = Math.max(1, D - 50); y <= D + 50; y++)
    if (inside(move(o, b, y, 0), G)) {
      f = f ?? y;
      k = y;
    }
  if (f == null) return null;
  const a = b * DEG,
    O = xy(o),
    X = xy(t),
    m = (f + k) / 2,
    w = { front: f, back: k, cover: f, max: k, short: "", long: "" };
  const sa = Math.sin(a),
    ca = Math.cos(a);
  for (const [kind, q, mx, my, rad] of BOX) {
    if (
      (kind !== "bunker" && kind !== "water") ||
      Math.hypot(mx - X[0], my - X[1]) - rad > 90.01 || // nowhere near the target: the exact test below would say the same
      inside(O, q) ||
      !q.some((z) => Math.hypot(z[0] - X[0], z[1] - X[1]) < 90)
    )
      continue;
    let y0 = 1e9,
      y1 = -1e9;
    for (let y = Math.max(5, f - 25); y <= k + 25; y++)
      for (let x = -SIDE; x <= SIDE; x++)
        if (inside([O[0] + (y * sa + x * ca) / YD, O[1] + (y * ca - x * sa) / YD], q)) {
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
          break;
        }
    if (y1 < 0) continue;
    const nm = kind === "water" ? "water" : "sand";
    // a bunker in the middle of the green is in front of some targets and behind others
    const split = G.gaps && inside(ll([mx, my]), rim(G)) ? D : m;
    if ((y0 + y1) / 2 < split) {
      if (y1 + 1 >= f - 15 && (!w.short || y1 + 1 > w.cover)) {
        w.cover = y1 + 1;
        w.short = nm;
      }
    } else if (y0 - 1 <= k + 15 && (!w.long || y0 - 1 < w.max)) {
      w.max = y0 - 1;
      w.long = nm;
    }
  }
  // false front: carry past it. Tiers: with the pin set, land on its level
  const M = S.tour ? null : greenMap();
  if (M) {
    let e = null;
    for (let y = f; y <= k; y += 0.5) if (M.inFront(move(o, b, y, 0))) e = y;
    if (e != null && (!w.short || e + 1 > w.cover)) {
      w.cover = e + 1;
      w.short = "false front";
    }
    if (M.tiers > 1 && S.pins[S.hole]) {
      const at = (y) => M.tier(move(o, b, y, 0)),
        F = M.tier(flag());
      if (F && at(D) === F) {
        let a = D,
          z = D;
        while (a > f && at(a - 0.5) === F) a -= 0.5;
        while (z < k && at(z + 0.5) === F) z += 0.5;
        const other = (y, s) => [1, 2, 3].every((q) => at(y + s * q) && at(y + s * q) !== F);
        if (other(a, -1) && (!w.short || a > w.cover)) {
          w.cover = a;
          w.short = "tier step";
        }
        if (other(z, 1) && (!w.long || z < w.max)) {
          w.max = z;
          w.long = "tier step";
        }
      }
    }
  }
  if (!w.short && w.cover > w.max) w.cover = w.max;
  if (!w.long && w.max < w.cover) w.max = w.cover;
  const pad = Math.min(PAD, (w.max - w.cover) / 2);
  w.tight = !!(w.short || w.long) && w.max - w.cover < 6;
  w.lo = w.short && !w.tight ? w.cover + pad : -1e9;
  w.hi = w.long && !w.tight ? w.max - pad : 1e9;
  return w;
}

function solve(noPick, quick) {
  const p = pos(),
    g = goal(),
    dg = dist(p, g),
    pts = path(),
    np = nearPath(p, pts),
    B = S.base;
  let left = 0,
    full = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = dist(pts[i], pts[i + 1]);
    full += d;
    left += i < np[1] ? 0 : i === np[1] ? d * (1 - np[2]) : d;
  }
  // driver only from the tee: past the first 35 yards of the hole it comes out of the list
  const onTee = H().par === 3 ? dg > 80 : left > full - 35;
  let clubs = bag();
  if (!onTee && clubs.some((c) => !isDriver(c))) clubs = clubs.filter((c) => !isDriver(c));
  const own = (!noPick && sel && (clubs.find((c) => c[0] === sel) || bag().find((c) => c[0] === sel))) || null;
  if (own && !clubs.includes(own)) clubs = [own, ...clubs].sort((a, b) => b[1] - a[1]);
  if (!clubs.length) return { p, g, dg, none: true };
  const top = own || clubs[0];
  let t = target || g,
    kind = target ? "spot" : "green";
  if (!target && !S.tour && sim(top, cond(bear(p, g), p, g)).fin < dg - 8) {
    kind = "fairway"; // out of reach: target the point on the hole's line where that club finishes
    const past = (q) => {
      const d = dist(p, q);
      return d >= top[1] * 0.6 && d >= sim(top, cond(bear(p, q), p, q)).fin;
    };
    let hit = null;
    for (let i = np[1]; i < pts.length - 1 && !hit; i++) {
      const a = xy(pts[i]),
        b = xy(pts[i + 1]),
        at = (k) => ll([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
      let lo = i === np[1] ? np[2] : 0;
      for (let k = lo; k < 1.04; k += 0.05) {
        const e = Math.min(k, 1);
        if (past(at(e))) {
          let hi = e;
          for (let j = 0; j < 6; j++) {
            const m = (lo + hi) / 2;
            past(at(m)) ? (hi = m) : (lo = m);
          }
          hit = at(hi);
          break;
        }
        lo = e;
      }
    }
    t = hit || g;
  }
  const D = dist(p, t),
    b = bear(p, t),
    c = cond(b, p, t);
  {
    const G = greenPoly();
    const on = G && inside(p, G);
    if (on && !putting && !S.tour && !oldTests()) return { p, g, dg, t, D, b, kind, close: true, green: true };
    if ((on || putting) && !S.tour) {
      const h = flag();
      return {
        p,
        g: h,
        dg: dist(p, h),
        t: h,
        D: dist(p, h),
        b: bear(p, h),
        kind: "green",
        close: true,
        putt: ((q) => {
          if (q && !q.none && q.path && dist(p, h) > 0.7) {
            q.long = longSide(p, h, q);
            q.notes = puttNotes(q.path, dist(p, h));
          }
          return q;
        })(patch() && putting !== "place" ? putt(p, h) : null),
        ong: true,
      };
    }
  }
  // off the green and close: a chip or a pitch, unless he has picked a club or a spot of his own
  if (!own && !target && !S.tour && !oldTests() && patch() && dist(p, g) <= SHORT_MAX && lying(p) !== "water") {
    const q = shortGame(p, g);
    if (q) return { p, g, dg, t: g, D: dg, b: bear(p, g), kind: "green", close: true, short: q, shot: q[shortPick] || q.first };
  }
  if (D < 8) return { p, g, dg, t, D, b, kind, close: true };
  const all = clubs.map((x) => ({ x, ...sim(x, c) }));
  const w = dist(t, g) < 30 ? safeWindow(p, t) : null,
    to = w ? Math.max(w.lo, Math.min(w.hi, D)) : D, // where the shot should finish: the target, unless that is too close to trouble
    fits = (x) => !w || (x.s.carry >= w.lo - 0.5 && x.fin <= w.hi + 0.5),
    near = (L) => L.reduce((a, x) => (!a || Math.abs(x.fin - to) < Math.abs(a.fin - to) ? x : a), null);
  let pick = near(all.filter(fits)) || near(all),
    part = false;
  // between clubs: take the shortest club that gets there and swing it easier
  if (kind !== "fairway" && (Math.abs(pick.fin - to) > (Math.abs(to - D) > 1 ? 2.5 : 5) || !fits(pick))) {
    const z = all.filter((x) => x.fin >= to).pop();
    if (z) {
      pick = z;
      part = true;
    }
  }
  const auto = pick,
    autoPart = part;
  if (own) {
    pick = all.find((z) => z.x === own);
    part = false;
  }
  const roll = part ? 0 : pick.roll,
    want = Math.max(D - roll, 5); // carry needed so the ball finishes on the target
  // PL is the headline. P1..P4 split it into temperature, altitude, elevation, wind and lie for the Plays like sheet;
  // a quick solve (while dragging, when that sheet cannot be open) skips them.
  const PL = Flight.playsLike(want, c, B),
    P1 = quick ? PL : Flight.playsLike(want, { temp: c.temp, alt: B.alt }, B),
    P2 = quick ? PL : Flight.playsLike(want, { temp: c.temp, alt: c.alt }, B),
    P3 = quick ? PL : Flight.playsLike(want, { temp: c.temp, alt: c.alt, rise: c.rise }, B),
    P4 = c.L && !quick ? Flight.playsLike(want, { ...c, eff: 1 }, B) : PL,
    PS = part && to !== D ? Flight.playsLike(to, c, B) : PL; // the swing to make, when it isn't the target's own number
  const s = part ? Flight.shot(PS, c, B) : pick.s,
    land = part ? to : Math.max(s.carry, 1),
    pat = pattern(pick.x),
    k = land / pat.avg,
    fin = land + roll;
  // off = yards right of the aim line that the shot finishes, at the target's distance
  const lean = pat.lean * k,
    drift = s.side,
    push = liePush(c.L, part ? PS : pick.x[1], land),
    off = ((drift + push + (S.bias ? lean : 0)) * D) / land;
  return {
    p,
    g,
    dg,
    t,
    D,
    b,
    kind,
    c,
    w,
    to,
    PS,
    PL: PL + roll,
    dT: P1 - want,
    dA: P2 - P1,
    dE: P3 - P2,
    dW: P4 - P3,
    dL: PL - P4,
    push,
    flat: part ? 0 : pick.flat,
    L: c.L,
    club: pick.x,
    part,
    s,
    drift,
    lean,
    off,
    land,
    roll,
    fin,
    pat,
    k,
    mid: move(p, b, fin, 0),
    aim: move(p, b, D, -off),
    own,
    auto: auto.x,
    autoPart,
    all,
    clubs,
    over: fin - D,
  };
}
