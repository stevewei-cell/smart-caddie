// greenmap.js: reading a green's close-up survey: false fronts, tiers, crests (splits), and where a landed ball releases to.
// What the shape of this green says, on a 1-yard grid along the line of play (x right, y toward the back, from the green's middle).
// False front: the front edge climbs too steeply to hold a ball. Tiers: two or more flat areas at different heights with a steep step between.
// Tuned on PGCC, where it finds the false fronts and the tiered greens (8, 12, 14) a member named.
let gmKey = "",
  gmVal = null;
// Where a ball ends up after it lands at p, moving away from you fast enough to release d yards on the level of the green. Started off
// the green, it is slowed by the longer grass until it gets there, the same as in puttAt().
function release(p, A, d, path) {
  const g = 9.81,
    Y = 0.9144,
    mu = (1.829 * 1.829) / (2 * g * stimp() * 0.3048),
    t = 0.04,
    G = path && greenPoly(),
    off = !!G && !inside(p, G);
  let x = 0,
    v = Math.sqrt(2 * mu * g * d * Y);
  for (let k = 0; k < (path ? 400 : 150); k++) {
    const q = Math.hypot(x, v);
    if (q < 0.06) break;
    const m = off && !inside(p, G) ? mu / FRINGE : mu;
    const sx = (elev(move(p, A, 0, 0.7)) - elev(move(p, A, 0, -0.7))) / (1.4 * Y),
      sy = (elev(move(p, A, 0.7, 0)) - elev(move(p, A, -0.7, 0))) / (1.4 * Y);
    x -= ((m * g * x) / q + (5 / 7) * g * sx) * t;
    v -= ((m * g * v) / q + (5 / 7) * g * sy) * t;
    p = move(p, A, (v * t) / Y, (x * t) / Y);
    if (path) path.push(p);
  }
  return p;
}
function greenMap() {
  const key = [COURSE.id, S.hole, green(), stimp()].join();
  if (key === gmKey) return gmVal;
  gmKey = key;
  if (!gmKept.has(key)) {
    if (gmKept.size >= 3) gmKept.delete(gmKept.keys().next().value);
    gmKept.set(key, readGreen());
  }
  return (gmVal = gmKept.get(key));
}
const gmKept = new Map(); // the last three greens read, so stepping back a hole costs nothing
function readGreen() {
  const G = greenPoly();
  if (!patch() || !G) return null;
  const c = green(),
    A = axis(),
    N = GN,
    Z = new Float32Array(N * N),
    I = new Uint8Array(N * N),
    at = (x, y) => move(c, A, y, x);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const p = at(i - GH, j - GH);
      Z[j * N + i] = elev(p) * YD_M;
      I[j * N + i] = inside(p, G) ? 1 : 0;
    }
  const der = (d) => {
      const o = new Float32Array(N * N);
      for (let j = 1; j < N - 1; j++)
        for (let i = 1; i < N - 1; i++) o[j * N + i] = (Z[j * N + i + d] - Z[j * N + i - d]) * 50;
      return blur(o);
    },
    sx = der(1),
    sy = der(N);
  const HOLD = Math.max(4, Math.min(6.5, 50 / stimp())),
    PEAK = 7,
    CUT = 4.5,
    top = new Array(N).fill(null);
  for (let i = 0; i < N; i++) {
    const ys = [];
    for (let j = 0; j < N; j++) if (I[j * N + i]) ys.push(j);
    if (ys.length < 4) continue;
    const f = ys[0],
      e = ys[ys.length - 1];
    let j = f;
    while (j < f + 4 && sy[j * N + i] < HOLD) j++;
    if (j >= f + 4) continue;
    let pk = 0;
    while (j <= e && sy[j * N + i] >= HOLD) {
      pk = Math.max(pk, sy[j * N + i]);
      j++;
    }
    top[i] = [f, j - f, pk];
  }
  let F0 = N,
    F1 = 0;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++)
      if (I[j * N + i]) {
        F0 = Math.min(F0, j);
        F1 = Math.max(F1, j);
      }
  F1 -= F0; // a front is on the near part of the green, not where a tier meets the side
  const ff = new Array(N).fill(null);
  let run = [];
  for (let i = 0; i <= N; i++) {
    if (i < N && top[i]) run.push(i);
    else {
      {
        const m = run.map((q) => top[q][0]).sort((a, b) => a - b)[run.length >> 1];
        run = m - F0 > Math.max(6, 0.3 * F1) ? [] : run.filter((q) => top[q][0] <= m + 4);
      }
      if (run.length > 3 && run.some((q) => top[q][2] >= PEAK)) {
        const d = run.map((q) => top[q][1]).sort((a, b) => a - b)[run.length >> 1];
        if (d > 1) run.forEach((q) => (ff[q] = [top[q][0], Math.min(top[q][1], d + 3)]));
      }
      run = [];
    }
  }
  const ln = ff.map(
    (q, i) =>
      q &&
      q[0] +
        (0.25 * ((ff[i - 1] || q)[0] + (ff[i - 1] || q)[1] + (ff[i + 1] || q)[0] + (ff[i + 1] || q)[1]) +
          0.5 * (q[0] + q[1])) -
        q[0],
  );
  const zone = (i, j) => ln[i] != null && j < ln[i],
    slope = (k) => Math.hypot(sx[k], sy[k]),
    flat = new Uint8Array(N * N),
    er = new Uint8Array(N * N),
    lab = new Uint8Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      flat[k] = I[k] && !zone(i, j) && slope(k) < CUT ? 1 : 0;
    }
  for (let j = 1; j < N - 1; j++)
    for (let i = 1; i < N - 1; i++) {
      let a = 1;
      for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) a &= flat[(j + u) * N + i + v];
      er[j * N + i] = a;
    }
  let T = [];
  for (let s = 0; s < N * N; s++)
    if (er[s] && !lab[s]) {
      const q = [s],
        id = T.length + 1;
      lab[s] = id;
      for (let h = 0; h < q.length; h++)
        for (const d of [1, -1, N, -N]) {
          const k = q[h] + d;
          if (er[k] && !lab[k]) {
            lab[k] = id;
            q.push(k);
          }
        }
      T.push({ id, q, z: q.reduce((a, k) => a + Z[k], 0) / q.length });
    }
  T = T.filter((t) => t.q.length >= 16).sort((a, b) => a.z - b.z);
  const M = [];
  for (const t of T) {
    const m = M[M.length - 1];
    if (m && t.z - m.z < 0.33) {
      m.z = (m.z * m.q.length + t.z * t.q.length) / (m.q.length + t.q.length);
      m.q = m.q.concat(t.q);
    } else M.push({ q: [...t.q], z: t.z });
  }
  const tier = new Uint8Array(N * N);
  if (M.length > 1)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        if (!I[k] || zone(i, j)) continue;
        const d = M.map((m) => {
          let b = 1e9;
          for (const q of m.q) {
            const x = (q % N) - i,
              y = ((q / N) | 0) - j,
              e = x * x + y * y;
            if (e < b) b = e;
          }
          return b;
        });
        let a = d.indexOf(Math.min(...d));
        // the step itself belongs to the lower tier: a ball that stops there rolls down
        if (slope(k) >= CUT) {
          const near = d.map((e, q) => (e <= 64 && Math.sqrt(e) <= Math.sqrt(d[a]) + 4 ? q : 9)).filter((q) => q < 9);
          if (near.length) a = Math.min(a, ...near);
        }
        tier[k] = a + 1;
      }
  const step = [];
  if (M.length > 1)
    for (let t = 2; t <= M.length; t++) {
      const F = blur(Float32Array.from(tier, (v) => (v >= t ? 1 : 0))),
        W = blur(Float32Array.from(tier, (v) => (v ? 1 : 0)));
      for (let k = 0; k < N * N; k++) F[k] = W[k] > 0.05 ? F[k] / W[k] : 0;
      iso(F, 0.5, (a, b) => {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
          k = Math.round(m[1]) * N + Math.round(m[0]);
        if (tier[k]) step.push([at(a[0] - GH, a[1] - GH), at(b[0] - GH, b[1] - GH)]);
      });
    }
  const front = [];
  let seg = [];
  for (let i = 0; i <= N; i++) {
    if (i < N && ln[i] != null) seg.push(at(i - GH, ln[i] - GH - 0.5));
    else {
      if (seg.length > 1) front.push(seg);
      seg = [];
    }
  }
  // A split is a crest: the ground falls away on both sides of it, at least 1% each way and SPLIT% between them, for 5 yards or more.
  const gx = blur(blur(sx)),
    gy = blur(blur(sy)),
    lin = (F, x, y) => {
      const i = Math.max(0, Math.min(N - 2, Math.floor(x))),
        j = Math.max(0, Math.min(N - 2, Math.floor(y))),
        u = x - i,
        v = y - j,
        k = j * N + i;
      return (F[k] * (1 - u) + F[k + 1] * u) * (1 - v) + (F[k + N] * (1 - u) + F[k + N + 1] * u) * v;
    },
    onG = (x, y) => {
      const i = Math.round(x),
        j = Math.round(y);
      return i >= 0 && j >= 0 && i < N && j < N && I[j * N + i] && !zone(i, j);
    };
  const cr = [];
  for (let j = 4; j < N - 5; j++)
    for (let i = 4; i < N - 5; i++) {
      const x = i + 0.5,
        y = j + 0.5;
      if (!onG(x, y)) continue;
      const xx = lin(gx, x + 1, y) - lin(gx, x - 1, y),
        yy = lin(gy, x, y + 1) - lin(gy, x, y - 1),
        xy2 = (lin(gx, x, y + 1) - lin(gx, x, y - 1) + lin(gy, x + 1, y) - lin(gy, x - 1, y)) / 2,
        th = 0.5 * Math.atan2(2 * xy2, xx - yy) + Math.PI / 2,
        u = Math.cos(th),
        v = Math.sin(th);
      const at2 = (d) => lin(gx, x + u * d, y + v * d) * u + lin(gy, x + u * d, y + v * d) * v,
        a = -at2(3),
        b = at2(-3);
      if (a < 1 || b < 1 || a + b < SPLIT || !onG(x + u * 1.5, y + v * 1.5) || !onG(x - u * 1.5, y - v * 1.5)) continue;
      const f = (p, q) => gx[q * N + p] * u + gy[q * N + p] * v,
        A1 = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ].map((q) => [q, f(...q)]),
        e = [];
      for (let k = 0; k < 4; k++) {
        const [P1, f1] = A1[k],
          [P2, f2] = A1[(k + 1) % 4];
        if (f1 > 0 !== f2 > 0) {
          const t = f1 / (f1 - f2);
          e.push([P1[0] + (P2[0] - P1[0]) * t, P1[1] + (P2[1] - P1[1]) * t]);
        }
      }
      if (e.length === 2) cr.push({ e, w: a + b, u, v, x, y });
    }
  const split = [];
  {
    const left = new Set(cr);
    while (left.size) {
      const s0 = [...left][0],
        g = [s0];
      left.delete(s0);
      for (let h = 0; h < g.length; h++)
        for (const o of [...left])
          if (Math.hypot(o.x - g[h].x, o.y - g[h].y) < 2.3) {
            left.delete(o);
            g.push(o);
          }
      // draw it as one smooth line, in order along its length
      const mx = g.reduce((a, o) => a + o.x, 0) / g.length,
        my = g.reduce((a, o) => a + o.y, 0) / g.length;
      let U = 0,
        V = 0;
      for (const o of g) {
        const s = o.u * g[0].u + o.v * g[0].v < 0 ? -1 : 1;
        U += o.u * s;
        V += o.v * s;
      }
      const L = Math.hypot(U, V),
        dx = -V / L,
        dy = U / L,
        Q = g
          .flatMap((o) => o.e)
          .map((q) => [(q[0] - mx) * dx + (q[1] - my) * dy, (q[0] - mx) * -dy + (q[1] - my) * dx])
          .sort((a, b) => a[0] - b[0]),
        t0 = Q[0][0],
        t1 = Q[Q.length - 1][0];
      if (t1 - t0 < 5) continue;
      const l = [];
      for (let t = t0; t <= t1 + 0.01; t += (t1 - t0) / Math.max(4, Math.round(t1 - t0))) {
        let w = 0,
          m = 0;
        for (const q of Q) {
          const k = Math.exp(-((q[0] - t) ** 2) / 2.9);
          w += k;
          m += k * q[1];
        }
        m /= w;
        l.push(at(mx + dx * t - dy * m - GH, my + dy * t + dx * m - GH));
      }
      const nb = A + Math.atan2(U, V) / DEG,
        far = (v0) => {
          const D = l
            .slice(1, -1)
            .map((q) => dist(release(move(q, nb, 1.5, 0), A, v0), release(move(q, nb, -1.5, 0), A, v0)))
            .sort((a, b) => a - b);
          return D[D.length >> 1];
        };
      // keep it only if it matters: balls landing 3 yards apart, one each side, must finish at least twice that apart
      if (Math.max(far(4), far(6)) >= 6) split.push({ l, len: t1 - t0 });
    }
  }
  const C = xy(c),
    ca = Math.cos(A * DEG),
    sa = Math.sin(A * DEG),
    ij = (p) => {
      const q = xy(p),
        x = (q[0] - C[0]) * YD,
        y = (q[1] - C[1]) * YD;
      return [Math.round(x * ca - y * sa) + GH, x * sa + y * ca + GH];
    };
  return {
    front,
    step,
    split,
    tiers: M.length,
    rise: M.length > 1 ? M.map((m) => (m.z - M[0].z) * 36) : [],
    inFront: (p) => {
      const [i, y] = ij(p);
      return ln[i] != null && y < ln[i] - 0.5 && y > -1;
    },
    tier: (p) => {
      const [i, y] = ij(p),
        j = Math.round(y);
      return i < 0 || j < 0 || i >= N || j >= N ? 0 : tier[j * N + i];
    },
  };
}
const YD_M = 1.0936,
  blur = (a) => {
    const N = GN,
      o = new Float32Array(N * N),
      t = new Float32Array(N * N);
    for (let k = 1; k < N * N - 1; k++) t[k] = 0.21 * a[k - 1] + 0.58 * a[k] + 0.21 * a[k + 1];
    for (let k = N; k < N * N - N; k++) o[k] = 0.21 * t[k - N] + 0.58 * t[k] + 0.21 * t[k + N];
    return o;
  };
function iso(F, l, add) {
  const N = GN;
  for (let j = 0; j < N - 1; j++)
    for (let i = 0; i < N - 1; i++) {
      const a = F[j * N + i] - l,
        b = F[j * N + i + 1] - l,
        c = F[j * N + N + i + 1] - l,
        d = F[j * N + N + i] - l,
        q = [];
      if (a > 0 !== b > 0) q.push([i + a / (a - b), j]);
      if (b > 0 !== c > 0) q.push([i + 1, j + b / (b - c)]);
      if (d > 0 !== c > 0) q.push([i + d / (d - c), j + 1]);
      if (a > 0 !== d > 0) q.push([i, j + a / (a - d)]);
      if (q.length === 2) add(q[0], q[1]);
    }
}
