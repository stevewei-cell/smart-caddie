const Flight = (() => {
  // Golf ball: 45.93 g, 42.67 mm. Yards out, mph/deg F/ft in.
  const M = 0.04593,
    R = 0.021335,
    A = Math.PI * R * R,
    G = 9.81,
    YD = 1.09361,
    MPH = 0.44704;
  const table = (xs, ys) => (x) => {
    let i = 0;
    while (i < xs.length - 2 && x > xs[i + 1]) i++;
    const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
    return ys[i] + t * (ys[i + 1] - ys[i]);
  };
  // Launch angle and spin by stock carry (typical amateur launch-monitor numbers)
  const LX = [20, 80, 90, 115, 130, 140, 150, 160, 185, 210, 235, 280];
  const launch = table(LX, [31, 30, 28.5, 25, 22.5, 20.5, 18.8, 17, 14.5, 12.8, 13, 12]);
  const spin = table(LX, [5500, 8800, 8800, 8300, 7800, 7300, 6700, 6100, 4600, 3700, 2800, 2500]);
  const density = (tF, altFt) => {
    const T = (tF - 32) / 1.8 + 273.15,
      p = 101325 * Math.pow(1 - 2.25577e-5 * altFt * 0.3048, 5.25588);
    return p / (287.05 * T);
  };
  const cd = (S) => 0.215 + 0.3 * S,
    cl = (S) => Math.min(0.3, 0.06 + 1.05 * S);
  // wind = {along, cross} in mph at 10 m. along>0 helps, cross>0 pushes right.
  // rise = metres the landing point sits above (+) or below (-) the ball
  // One flight, stepped every 10 ms (midpoint method). This is the app's hottest loop: keep it free of allocations.
  const SHEAR_LOW = Math.pow(1 / 10, 0.14); // wind factor at and below 1 m
  function fly(v0, la, rpm, rho, along, cross, shear, rise = 0) {
    let x = 0,
      y = 0,
      z = 0,
      a = (la * Math.PI) / 180,
      vx = v0 * Math.cos(a),
      vz = v0 * Math.sin(a),
      vy = 0,
      t = 0,
      px = 0,
      py = 0,
      pz = 0,
      top = 0;
    const dt = 0.01,
      k = (0.5 * rho * A) / M,
      spin0 = (rpm * Math.PI) / 30,
      windX = along * MPH,
      windY = cross * MPH;
    while (t < 15) {
      px = x;
      py = y;
      pz = z;
      const f = shear ? (z > 1 ? Math.pow(z / 10, 0.14) : SHEAR_LOW) : 1,
        wx = windX * f,
        wy = windY * f,
        wR = spin0 * Math.exp(-t / 25) * R; // spin decays with time
      // acceleration at the start of the step. Spin axis: horizontal, square to the starting line: lift = axis x u
      let ux = vx - wx,
        uy = vy - wy,
        u = Math.sqrt(ux * ux + uy * uy + vz * vz) || 1e-6,
        S = wR / u,
        D = k * cd(S) * u,
        L = k * cl(S) * u;
      const hx = vx + ((-D * ux - L * vz) * dt) / 2,
        hy = vy + (-D * uy * dt) / 2,
        hz = vz + ((-D * vz + L * ux - G) * dt) / 2;
      // and at the half step
      ux = hx - wx;
      uy = hy - wy;
      u = Math.sqrt(ux * ux + uy * uy + hz * hz) || 1e-6;
      S = wR / u;
      D = k * cd(S) * u;
      L = k * cl(S) * u;
      x += hx * dt;
      y += hy * dt;
      z += hz * dt;
      vx += (-D * ux - L * hz) * dt;
      vy += -D * uy * dt;
      vz += (-D * hz + L * ux - G) * dt;
      t += dt;
      if (z > top) top = z;
      if ((vz < 0 && z <= rise) || z < -60) break;
    }
    const s = Math.max(0, Math.min(1, (pz - rise) / (pz - z || 1)));
    return { carry: (px + (x - px) * s) * YD, side: (py + (y - py) * s) * YD, top: top * YD, t };
  }
  // Where g crosses zero (g rises with m), on exactly the same grid as `halvings` halvings of [lo, hi] would give, but
  // in about 6 evaluations instead of 20: a secant search finds the crossing, then the two ends of its grid cell are
  // checked. `slope` is roughly how much m changes per unit of g. Falls back to plain halving if g misbehaves.
  function cross(g, lo, hi, halvings, m0, slope) {
    const n = 2 ** halvings,
      h = (hi - lo) / n,
      lim = (m) => Math.max(lo, Math.min(hi, m));
    let a = lim(m0),
      ga = g(a),
      b = lim(a - ga * slope),
      used = 1;
    if (b === a) b = lim(a + (a > (lo + hi) / 2 ? -1 : 1) * 64 * h);
    for (let i = 0; i < 8; i++) {
      const gb = g(b);
      used++;
      if (gb === ga) break;
      const m = lim(b - (gb * (b - a)) / (gb - ga));
      a = b;
      ga = gb;
      b = m;
      if (Math.abs(b - a) < h / 8) break;
    }
    let k = Math.max(0, Math.min(n - 1, Math.floor((b - lo) / h)));
    for (; used < 16; used += 2) {
      if (k > 0 && !(g(lo + k * h) < 0)) k--;
      else if (k < n - 1 && g(lo + (k + 1) * h) < 0) k++;
      else return lo + (2 * k + 1) * (h / 2);
    }
    for (let i = 0; i < halvings; i++) {
      const m = (lo + hi) / 2;
      g(m) < 0 ? (lo = m) : (hi = m);
    }
    return (lo + hi) / 2;
  }
  // ball speed that gives a stock carry in the player's "normal" conditions, calm
  let key = "",
    grid = [];
  function speed(c, base) {
    const k = base.temp + "|" + base.alt;
    if (k !== key) {
      key = k;
      grid = [];
      const rho = density(base.temp, base.alt);
      for (let d = 10; d <= 330; d += 10) {
        const la = launch(d),
          rpm = spin(d);
        grid.push(cross((m) => fly(m, la, rpm, rho, 0, 0).carry - d, 4, 100, 26, grid.length ? grid[grid.length - 1] + 2 : 15, 0.25));
      }
    }
    const i = Math.max(0, Math.min(grid.length - 2, Math.floor(c / 10) - 1));
    return grid[i] + (c / 10 - 1 - i) * (grid[i + 1] - grid[i]);
  }
  // a warm ball also leaves the face a touch faster: about 0.2% per 10 F.
  // eff = share of normal distance left on an uneven lie
  const fresh = (c, cond, base, shear) => {
    const r = fly(
      speed(c, base) * (1 + 0.0002 * (cond.temp - base.temp)),
      launch(c),
      spin(c),
      density(cond.temp, cond.alt),
      cond.along || 0,
      cond.cross || 0,
      shear,
      cond.rise || 0,
    );
    if (cond.eff) r.carry *= cond.eff;
    return r;
  };
  // The same club in the same air is asked for several times while one screen is worked out, so answers are kept.
  // Treat a returned shot as read-only.
  const KEEP = 600;
  let shots = new Map(),
    likes = new Map();
  const condKey = (cond, base) =>
    `${cond.temp}|${cond.alt}|${cond.along || 0}|${cond.cross || 0}|${cond.rise || 0}|${cond.eff === 1 ? 0 : cond.eff || 0}|${base.temp}|${base.alt}`;
  const shot = (c, cond, base, shear = true) => {
    const key = `${c}|${shear}|${condKey(cond, base)}`;
    let r = shots.get(key);
    if (!r) {
      if (shots.size >= KEEP) shots = new Map();
      shots.set(key, (r = fresh(c, cond, base, shear)));
    }
    return r;
  };
  // stock carry needed to fly D yards in these conditions
  function playsLike(D, cond, base) {
    const key = `${D}|${condKey(cond, base)}`;
    let r = likes.get(key);
    if (r === undefined) {
      if (likes.size >= KEEP) likes = new Map();
      likes.set(key, (r = cross((m) => fresh(m, cond, base, true).carry - D, 10, 330, 20, D, 1)));
    }
    return r;
  }
  return { fly, density, shot, playsLike, speed, launch, spin };
})();
if (typeof module !== "undefined") module.exports = Flight;
