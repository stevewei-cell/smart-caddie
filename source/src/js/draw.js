// draw.js: the map.
function wrap(p, v) {
  const q = xy(p),
    a = v.b * DEG,
    x = q[0] - v.o[0],
    y = q[1] - v.o[1];
  return [x * Math.cos(a) - y * Math.sin(a), -(x * Math.sin(a) + y * Math.cos(a))];
}
function unwrap(q, v) {
  const a = v.b * DEG,
    x = q[0],
    y = -q[1];
  return ll([v.o[0] + x * Math.cos(a) + y * Math.sin(a), v.o[1] - x * Math.sin(a) + y * Math.cos(a)]);
}
// The map is drawn as four stacked layers, bottom to top. Each is rebuilt only when what it shows has changed, and
// put on the page only if its markup differs, so a dragged target or a GPS tick redraws just the shot layer.
//   ground: fairways, sand, water, greens, the fade over other holes, the green's 5-yard grid
//   read:   slope arrows, the fine grid round the target, the putt corridor
//   marks:  drop-offs, false fronts, tier steps and crests
//   shot:   flag, target, aim, dispersion oval, distances, you
const painted = {}; // layer id -> the markup now on the page
function paint(id, markup) {
  if (painted[id] === markup) return;
  painted[id] = markup;
  $(id).innerHTML = markup;
}
// A layer's markup is kept while its key and the things it was built from (compared by identity) stay the same.
const layerMemo = {};
function layer(id, key, refs, build) {
  const m = layerMemo[id];
  if (m && m.key === key && m.refs.length === refs.length && m.refs.every((x, i) => x === refs[i])) return m.markup;
  const markup = build();
  layerMemo[id] = { key, refs, markup };
  return markup;
}
const J = (a) => a[0].toFixed(1) + " " + a[1].toFixed(1);

// ---- framing: which part of the course the map shows
// Green view fits the green, the sand beside it and its drop-offs. Those points only change with the hole.
const ringsD = (R) => R.map((a) => `M${a.map(J).join("L")}Z`).join("");
let fitMemo = null;
function greenFitPoints() {
  const poly = greenPoly(),
    g = green(),
    dz = drops(),
    m = fitMemo;
  if (m && m.course === COURSE && m.poly === poly && m.g === g && m.dz === dz) return m;
  // sand within 8 yards of the green. NEAR_DEG is a generous 8 yards in degrees, to rule most sand out at a glance
  const GP = poly || [g],
    NEAR_DEG = 0.0003,
    B = boundsOf(GP),
    close = (q) => q[0] > B[0] - NEAR_DEG && q[0] < B[1] + NEAR_DEG && q[1] > B[2] - NEAR_DEG && q[1] < B[3] + NEAR_DEG,
    near = (q) => close(q) && GP.some((g) => dist(g, q) < 8),
    pts = [
      ...GP,
      ...COURSE.feat.bunker.flatMap((b) => b.filter(near)),
      ...dz.flatMap((d) => d.q.filter((x, i) => i % 3 === 0).map((x) => move(x.p, x.h, x.toe + 4, 0))),
    ];
  return (fitMemo = { course: COURSE, poly, g, dz, GP, pts });
}
function fitGreen(r, W, Q, TOP, BOT, pt) {
  const keep = mode === "me" && !pt && view && view.z === "green" && view.hole === S.hole && !!view.pt === !!pt,
    place = putting === "place",
    // The front of the green, where the fairway comes in, is always at the bottom. Only the close view of a putt turns, to run up the screen
    v = { b: pt ? r.b : !oldTests() ? axis() : keep ? view.v.b : bear(r.p, green()), o: xy(green()) },
    // Close in, the ball is shown too. Measured to the middle of the green, never to the pin: moving the pin must not change the view
    ballToo = mode !== "pin" && !S.tour && !oldTests() && !pt && !inside(r.p, greenPoly() || []) && dist(r.p, green()) <= SHORT_MAX + 10,
    AV = Math.max(150, Q - TOP - BOT),
    fit0 = greenFitPoints(),
    GP = fit0.GP,
    G = (place ? [...fit0.pts, ...(pv.fit && dist(pv.fit, green()) < 45 ? [pv.fit] : [])] : ballToo ? [...fit0.pts, r.p] : fit0.pts).map((p) => wrap(p, v));
  let l = Infinity,
    e = -Infinity,
    t = Infinity,
    f = -Infinity;
  for (const a of G) {
    if (a[0] < l) l = a[0];
    if (a[0] > e) e = a[0];
    if (a[1] < t) t = a[1];
    if (a[1] > f) f = a[1];
  }
  // the same size wherever the pin and the aim are, so the green doesn't jump about as they move
  const k = Math.max(24 / W, (e - l + 4) / W, (f - t + 4) / AV),
    x = (l + e) / 2,
    y = (t + f) / 2;
  const fitted = { v, k, x0: x - (W * k) / 2, y0: y - (TOP + (Q - TOP - BOT) / 2) * k, pt };
  if (pt) {
    // from the ball to a little past the hole, clear of the card (the flag stands 40 px tall) and the buttons
    const a = wrap(r.p, v),
      h = wrap(r.t, v),
      T = r.putt && r.putt.long ? r.putt.long.path.map((q) => wrap(q, v)) : [],
      past = Math.max(1.2, Math.min(3, r.D * 0.12)),
      X = [a[0], h[0], ...T.map((q) => q[0])],
      hi = Math.min(h[1] - past, ...T.map((q) => q[1])),
      fl = 46,
      ay = Q - TOP - BOT - 26,
      cx = (Math.min(...X) + Math.max(...X)) / 2,
      K = Math.max(
        (a[1] - hi) / (ay - 14),
        (a[1] - h[1]) / (ay - fl),
        (Math.max(...X) - Math.min(...X) + 3) / (W - 20),
        7 / ay,
      );
    fitted.k = K;
    fitted.x0 = cx - (W * K) / 2;
    const span = (a[1] - hi) / K,
      y1 = TOP + 14 + Math.max(0, (ay - 14 - span) / 2);
    fitted.y0 = hi - Math.max(y1, TOP + fl - (h[1] - hi) / K) * K;
  }
  return fitted;
}
// Hole view fits the whole line of play plus a corridor, and wherever you, the target and a found ball are.
function fitHole(r, pts, W, Q, TOP, BOT) {
  const v = { b: bear(pts[0], green()), o: xy(green()) },
    q = pts.map((p) => wrap(p, v)),
    X = q.map((a) => a[0]),
    Y = q.map((a) => a[1]),
    bx = [Math.min(...X) - CORR, Math.max(...X) + CORR, Math.min(...Y) - 24, Math.max(...Y) + 14];
  for (const p of [r.p, r.t, ball && ball.o])
    if (p) {
      const a = wrap(p, v);
      bx[0] = Math.min(bx[0], a[0] - 8);
      bx[1] = Math.max(bx[1], a[0] + 8);
      bx[2] = Math.min(bx[2], a[1] - 8);
      bx[3] = Math.max(bx[3], a[1] + 8);
    }
  const k = Math.max((bx[1] - bx[0]) / W, (bx[3] - bx[2]) / (Q - TOP - BOT));
  return { v, k, x0: (bx[0] + bx[1]) / 2 - (W * k) / 2, y0: (bx[2] + bx[3]) / 2 - (TOP + (Q - TOP - BOT) / 2) * k };
}

// The green bull's-eye: where to send the ball. The landing spot of a chip or pitch, or the smarter target on a longer shot
const bull = (x, y) =>
  `<g id="bull"><circle cx="${x}" cy="${y}" r="14" fill="#fff" stroke="#0b1f26" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="11" fill="#0c8a3e"/><circle cx="${x}" cy="${y}" r="6.5" fill="#fff"/><circle cx="${x}" cy="${y}" r="3" fill="#0c8a3e"/></g>`;

function draw(r) {
  const box = $("map"),
    W = box.clientWidth,
    Q = box.clientHeight;
  if (!W || !Q) return;
  const pts = path(),
    z = zoom,
    TOP =
      mode === "pin"
        ? oldTests()
          ? $("ped").offsetHeight + 50
          : 138 // room for four lines of text and the flag, always, so the green keeps its size
        : putting === "place"
          ? $("ptop").offsetHeight + 34
        : S.tour
          ? 16
          : z === "green" && !r.ong && !oldTests()
            ? 150 // the same whatever the card says
            : Math.max(80, $("sugg").offsetTop + $("sugg").offsetHeight + 6),
    BOT = mode === "find" ? 212 : putting === "place" ? $("pbar").offsetHeight + 8 : z === "green" && mode !== "pin" && !r.ong && !S.tour && !oldTests() ? 178 /* room for Chip/Pitch or Smart target, always, so the green keeps its size */ : z === "green" && !(r.ong && mode !== "pin") ? 104 : 66;
  press("views", z);
  const pt = z === "green" && r.ong && r.D > 0.7 && mode !== "pin" && putting !== "place",
    sz = z + (pt ? "p" : "");
  if (sz !== shown) {
    if (pt || shown === "greenp") view = null;
    shown = sz;
    zm = { f: 1, x: 0, y: 0 };
  }
  // the framing holds still while something is being dragged
  if (!drag || !view) view = z === "green" ? fitGreen(r, W, Q, TOP, BOT, pt) : fitHole(r, pts, W, Q, TOP, BOT);
  if (!drag || !view.zoomed) {
    view.x0 += zm.x * view.k;
    view.y0 += zm.y * view.k;
    view.k /= zm.f;
    view.zoomed = true;
    view.z = z;
    view.hole = S.hole;
  }
  setHidden($("zout"), zm.f === 1 && !zm.x && !zm.y);
  const { v, k } = view,
    ca = Math.cos(v.b * DEG),
    sa = Math.sin(v.b * DEG);
  // PX: metres on the course -> pixels on the map. P: the same from latitude and longitude.
  const PX = (q) => {
      const x = q[0] - v.o[0],
        y = q[1] - v.o[1];
      return [(x * ca - y * sa - view.x0) / k, (-(x * sa + y * ca) - view.y0) / k];
    },
    P = (p) => PX(xy(p));
  const sh = z === "green" && sheet(flag()),
    set = !!S.pins[S.hole],
    GM = S.tour ? null : greenMap(),
    frame = [W, Q, z, S.hole, v.b, v.o[0], v.o[1], k, view.x0, view.y0].join();

  // ---- ground
  paint(
    "mapGround",
    layer("mapGround", frame + !!sh, [COURSE, pts, sh && greenPoly()], () => {
      let o = "",
        near = "";
      const line = pts.map(xy),
        G = xy(green()),
        dl = (a) => {
          let m = 1e9;
          for (let i = 0; i < line.length - 1; i++) {
            const [p, q] = [line[i], line[i + 1]],
              x = q[0] - p[0],
              y = q[1] - p[1],
              t = Math.max(0, Math.min(1, ((a[0] - p[0]) * x + (a[1] - p[1]) * y) / (x * x + y * y || 1)));
            m = Math.min(m, Math.hypot(a[0] - p[0] - t * x, a[1] - p[1] - t * y));
          }
          return m;
        };
      for (const [kind, q, mx, my, rad] of BOX) {
        // well off the screen: skip before working out every point
        const c0 = PX([mx, my]),
          rp = rad / k;
        if (c0[0] + rp < 0 || c0[0] - rp > W || c0[1] + rp < 0 || c0[1] - rp > Q) continue;
        const s = q.map(PX);
        let a = 1e9,
          b = -1e9,
          c = 1e9,
          d = -1e9;
        for (const u of s) {
          if (u[0] < a) a = u[0];
          if (u[0] > b) b = u[0];
          if (u[1] < c) c = u[1];
          if (u[1] > d) d = u[1];
        }
        if (b < 0 || a > W || d < 0 || c > Q) continue;
        const mine = kind === "green" ? inside(G, q) : kind !== "fairway" && q.some((a) => dl(a) < CORR);
        const el = `<path d="${q.rings ? ringsD(q.rings.map((a) => a.map(PX))) + '" fill-rule="evenodd' : `M${s.map(J).join("L")}Z`}" fill="${FILL[kind]}"${kind === "green" ? ' stroke="light-dark(#fff,#dfeee6)" stroke-width="1.5"' : kind === "bunker" ? ' stroke="#a88d4e" stroke-width="1"' : ""}/>`;
        if (mine) near += el;
        else o += el;
      }
      // fade everything that belongs to other holes
      o +=
        `<mask id="mk"><rect width="${W}" height="${Q}" fill="#fff"/><path d="M${pts.map((p) => J(P(p))).join("L")}" fill="none" stroke="#000" stroke-width="${((2 * CORR) / k).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/></mask><rect width="${W}" height="${Q}" fill="light-dark(#dfe9cb,#1a2c1e)" fill-opacity=".82" mask="url(#mk)"/>` +
        near;
      if (sh) {
        const c = 5 / YD / k,
          A = axis(),
          q = P(move(green(), A, sh.lo + sh.depth / 2, sh.mx)),
          gp = greenPoly(),
          D = ringsD([rim(gp), ...(gp.gaps || [])].map((a) => a.map(P))),
          eo = gp.gaps ? ' fill-rule="evenodd" clip-rule="evenodd"' : "",
          R = Math.ceil(80 / YD / k / c),
          w = R * c;
        let g = "";
        // faint 5-yard grid out from the center: the middle lines are stronger, and each line across is 5 yards of the +/- number
        for (let i = -R; i <= R; i++) {
          if (i) g += `M${i * c} ${-w}V${w}M${-w} ${i * c}H${w}`;
        }
        o += `<clipPath id="gc"><path d="${D}"${eo}/></clipPath><path d="${D}"${eo} fill="#79c41f"/><g clip-path="url(#gc)"><g id="grid" transform="translate(${q[0]} ${q[1]}) rotate(${A - v.b})" fill="none" stroke="#17380a"><path d="${g}" stroke-width="1" stroke-opacity=".34"/><path d="M0 ${-w}V${w}M${-w} 0H${w}" stroke-width="1.8" stroke-opacity=".6"/></g></g><path d="${D}" fill="none" stroke="#2c4a12" stroke-width="2"/>`;
      }
      return o;
    }),
  );

  // ---- read: slope arrows
  let o = "";
  if (S.arrows && !S.tour && (FB.length || patch())) {
    const ppy = 1 / (YD * k),
      st = Math.max(z === "green" ? 9 : 14, Math.round(((z === "green" ? 27 : 22) * YD * k) / 2) * 2),
      pp = (z === "green" && r.ong && r.putt && r.putt.path) || null,
      far = (q) => !pp.some((b) => dist(b, q) < 2.3 * Math.max(1, 13 / ppy)),
      L = pp
        ? [...(S.full ? slopes(z, v.b, st).filter((q) => far(q[0])) : []), ...pathSlopes(pp, ppy)]
        : S.full || putting === "place"
          ? slopes(z, v.b, st)
          : r.t
            ? nearSlopes(z, r.t, v.b, ppy)
            : [],
      small = pp ? 6.2 : !S.full && putting !== "place" && z === "green" ? fineStep(ppy) * ppy * 0.42 : 99,
      fine = !S.full && !pp && sh && r.t && putting !== "place",
      dz = S.tour ? [] : drops();
    // pp ? a new list every time : the same list while nothing moved
    o = layer("mapRead", [frame, small, fine ? r.t : ""].join(), [COURSE, L, pp, dz, sh && greenPoly()], () => {
      let o = "";
      if (pp)
        o += `<path class="cor" clip-path="url(#gc)" d="M${pp.map((q) => J(P(q))).join("L")}" fill="none" stroke="#e9ffd0" stroke-opacity=".5" stroke-width="${(4.6 * Math.max(ppy, 13)).toFixed(1)}" stroke-linejoin="round"/>`;
      if (fine) {
        const [tx, ty] = P(r.t),
          c = 2.5 * ppy,
          A = axis(),
          q = P(move(green(), A, sh.lo + sh.depth / 2, sh.mx)),
          N = Math.ceil(30 / 2.5);
        let g = "";
        if (fineStep(ppy) < 5)
          for (let i = -N; i <= N; i++) if (i % 2) g += `M${i * c} ${-N * c}V${N * c}M${-N * c} ${i * c}H${N * c}`;
        o += `<clipPath id="fc"><circle cx="${tx}" cy="${ty}" r="${10 * ppy}"/></clipPath><g clip-path="url(#gc)"><g clip-path="url(#fc)"><g id="fine" transform="translate(${q[0]} ${q[1]}) rotate(${A - v.b})"><path d="${g}" fill="none" stroke="#17380a" stroke-width=".8" stroke-opacity=".4"/></g></g></g>`;
      }
      for (const [p, b, l, on] of L) {
        if (!on && z === "green" && dz.some((d) => d.q.some((x) => dist(x.p, p) < x.toe + 1))) continue;
        const [x, y] = P(p);
        if (x < -9 || y < -9 || x > W + 9 || y > Q + 9) continue;
        if (l < 0) {
          o += `<circle class="sd" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.5" fill="light-dark(#5b2a86,#dcc2ff)" fill-opacity=".5"/>`;
          continue;
        }
        const h = Math.min(small, [5, 6.5, 8][l]),
          w = small < 8 ? [1.1, 1.6, 2.3][l] : [1.4, 2, 2.8][l],
          a = Math.min(h * 0.65, [3, 3.8, 4.6][l]);
        o += `<path class="sa" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(b - v.b).toFixed(0)})" d="M0 ${h}V${-h}M${-a} ${-h + a + 0.5}L0 ${-h}L${a} ${-h + a + 0.5}" fill="none" stroke="${on ? "#12300a" : "light-dark(#5b2a86,#dcc2ff)"}" stroke-width="${w}" stroke-opacity="${on ? 0.8 : 0.85}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      return o;
    });
  }
  paint("mapRead", o);

  // ---- marks. Purple: drop-offs. Red: short of this line the ball rolls back off the front.
  // Blue dashes: top of the step between tiers. Blue dots: a crest.
  const dzMarks = !S.tour && S.arrows ? drops() : null;
  paint(
    "mapMarks",
    layer("mapMarks", frame + !!r.ong, [COURSE, dzMarks, GM], () => {
      let o = "";
      for (const d of dzMarks || []) {
        const g = z === "green",
          ppy = 1 / (YD * k),
          col = "light-dark(#5b1a5e,#e9b3ff)";
        if (!g) {
          const l = d.q.map((x) => J(P(move(x.p, x.h, 2.2, 0)))).join("L");
          o += `<path class="drp" d="M${l}" fill="none" stroke="${col}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`;
          continue;
        }
        const e = d.q.map((x) => J(P(x.p))),
          f = d.q.map((x) => J(P(move(x.p, x.h, x.toe, 0)))).reverse();
        o += `<path class="drp" d="M${e.join("L")}L${f.join("L")}Z" fill="${col}" fill-opacity="${d.ft >= BIG ? 0.3 : 0.17}"/>`;
        let t = "";
        const st = Math.max(1, Math.round(11 / ppy)),
          w = Math.min(3.2, 1.1 * ppy * 0.35 + 1.6);
        for (let i = Math.floor(((d.q.length - 1) % st) / 2); i < d.q.length; i += st) {
          const x = d.q[i],
            a = P(move(x.p, x.h, 0, 0)),
            b = P(move(x.p, x.h, x.toe, 0)),
            n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            ux = (-(b[1] - a[1]) / n) * w,
            uy = ((b[0] - a[0]) / n) * w;
          t += `M${J([a[0] + ux, a[1] + uy])}L${J([a[0] - ux, a[1] - uy])}L${J(b)}Z`;
        }
        o += `<path d="${t}" fill="${col}" fill-opacity=".72"/>`;
        const [lx, ly] = P(move(d.w.p, d.w.h, d.w.toe + 13 / ppy, 0));
        if (!r.ong)
          o += `<text x="${Math.max(16, Math.min(W - 16, lx)).toFixed(1)}" y="${(ly + 5).toFixed(1)}" font-size="14" font-weight="800" text-anchor="middle" fill="${col}" stroke="light-dark(#fff,#10240f)" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${Math.round(d.ft)} ft</text>`;
      }
      if (GM) {
        for (const q of GM.front) {
          const d = q.map((p) => J(P(p))).join("L");
          o += `<path d="M${d}" fill="none" stroke="#fff" stroke-width="${z === "green" ? 6 : 4}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".85"/><path class="ffl" d="M${d}" fill="none" stroke="#e0101f" stroke-width="${z === "green" ? 3.5 : 2.2}" stroke-linecap="round" stroke-linejoin="round"/>`;
        }
        if (z === "green")
          for (const s of GM.split) {
            const d = s.l.map((p) => J(P(p))).join("L");
            o += `<path class="spl" d="M${d}" fill="none" stroke="#fff" stroke-width="6.5" stroke-opacity=".75" stroke-linecap="round" stroke-linejoin="round"/><path d="M${d}" fill="none" stroke="#1b3fae" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray=".1 7.5"/>`;
          }
        if (z === "green" && GM.step.length)
          o += `<path class="trl" d="${GM.step.map(([a, b]) => `M${J(P(a))}L${J(P(b))}`).join("")}" fill="none" stroke="#fff" stroke-width="5" stroke-opacity=".7" stroke-linecap="round"/><path d="${GM.step.map(([a, b], i) => (i % 3 === 2 ? "" : `M${J(P(a))}L${J(P(b))}`)).join("")}" fill="none" stroke="#1b3fae" stroke-width="3" stroke-linecap="round"/>`;
      }
      return o;
    }),
  );

  // ---- shot: redrawn every time
  o = "";
  const [gx, gy] = P(flag()),
    [mx, my] = P(r.p);
  if (z === "green" && putting !== "read") o += arcMarks(P, k, W, Q, TOP, BOT);
  {
    const q = readings()[readings().length - 1];
    if ((mode === "pin" || putting === "place") && q && q.alt) o += ghostFlag(...P(q.alt), "");
    if (pinAsk && pinAsk.hole === S.hole && z === "green" && putting !== "read" && sheetPin()) o += ghostFlag(...P(sheetPin()), "Sheet");
  }
  if (mode === "pin") {
    o += `<circle id="pdot" cx="${gx}" cy="${gy}" r="17" fill="#fff" fill-opacity=".45" stroke="#0a3d4a" stroke-width="2.5"/>`;
  }
  if (ball) {
    const [ox, oy] = P(ball.o),
      R = ball.d / YD / k;
    o += `<circle cx="${ox}" cy="${oy}" r="${R}" fill="none" stroke="#0b1f26" stroke-opacity=".7" stroke-width="5" stroke-dasharray="7 7"/><circle cx="${ox}" cy="${oy}" r="${R}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="7 7"/><circle cx="${ox}" cy="${oy}" r="6" fill="#fff" stroke="#0a3d4a" stroke-width="3"/><text x="${ox + 11}" y="${oy + 5}" font-size="14" font-weight="700" fill="#0b1f26" stroke="#fff" stroke-width="3" paint-order="stroke">You</text>`;
  }
  const hl = heldNow();
  if (hl && mode !== "pin" && !putting && !S.tour) {
    // a short piece of the ring he is held on, or half of it while he slides himself around
    const c = heldTo(hl),
      b = bear(c, hl.p),
      w = mode === "me" ? 90 : Math.min(60, 25 / hl.d / DEG),
      q = [];
    for (let i = -24; i <= 24; i++) q.push(J(P(move(c, b + (w * i) / 24, hl.d, 0))));
    o += `<path d="M${q.join("L")}" fill="none" stroke="#0b1f26" stroke-opacity=".7" stroke-width="5" stroke-dasharray="7 7"/><path id="hring" d="M${q.join("L")}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="7 7"/>`;
  }
  if (putting === "place") {
    const s = sheet(green()),
      [x, y] = P(move(green(), axis(), s ? s.lo - 3.5 : -18, s ? s.mx : 0));
    o += `<text id="front" x="${Math.min(x, $("map").clientWidth - 195)}" y="${y}" text-anchor="middle" font-size="14" font-weight="700" fill="#0b1f26" stroke="#fff" stroke-opacity=".8" stroke-width="3.5" paint-order="stroke">Front of green</text>`;
  }
  if (putting === "place" && pv.lock) {
    const R = dist(r.p, flag()) / k;
    o += `<circle cx="${gx}" cy="${gy}" r="${R}" fill="none" stroke="#0b1f26" stroke-opacity=".7" stroke-width="5" stroke-dasharray="7 7"/><circle id="lring" cx="${gx}" cy="${gy}" r="${R}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="7 7"/>`;
  }
  if (!(sh && set)) o += `<path d="M${gx} ${gy}v-26l14 5-14 6" fill="#d2391a" stroke="#0b1f26" stroke-width="1.5"/>`;
  let hc = null,
    ha = null,
    LB = null,
    LE = null;
  const T = r.t && P(r.t);
  if (mode === "pin");
  else if (!S.tour && r.c) {
    const [ax, ay] = (ha = P(r.aim)),
      [cx, cy] = P(r.mid),
      f = r.pat,
      m = Math.min(1, r.fin / r.D) * 0.62,
      qx = mx + (ax - mx) * m,
      qy = my + (ay - my) * m;
    hc = T;
    LB = [0.25 * mx + 0.5 * qx + 0.25 * cx, 0.25 * my + 0.5 * qy + 0.25 * cy];
    LE = [cx, cy];
    // two standard deviations either way: about 6 shots in 7
    const L11 = Math.sqrt(f.vv),
      L21 = f.vs / L11,
      L22 = Math.sqrt(Math.max(f.ss - L21 * L21, 0.01)),
      E = [];
    for (let i = 0; i < 48; i++) {
      const t = (i * Math.PI) / 24,
        u = 2 * Math.cos(t),
        w = 2 * Math.sin(t);
      E.push(J(P(move(r.p, r.b, r.fin + L11 * u * r.k, (L21 * u + L22 * w) * r.k))));
    }
    o += `<path d="M${E.join("L")}Z" fill="#d2391a" fill-opacity=".2" stroke="#d2391a" stroke-width="2.5"${f.n ? "" : ' stroke-dasharray="7 5"'}/>`;
    o += `${aimLine(mx, my, ax, ay)}<path d="M${mx} ${my}Q${qx} ${qy} ${cx} ${cy}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;
    o += aimCross(ax, ay, 10);
  } else if (r.putt && r.putt.path && mode !== "pin") {
    const q = r.putt.path.map((p) => J(P(p))).join("L"),
      [ax, ay] = P(move(r.p, r.b, r.D, r.putt.off / 36));
    if (r.putt.long) {
      const l = r.putt.long.path,
        e = P(l[l.length - 1]);
      o += `<path class="lng" d="M${[flag(), ...l].map((p) => J(P(p))).join("L")}" fill="none" stroke="#fff" stroke-width="6" stroke-opacity=".7" stroke-linecap="round"/><path d="M${[flag(), ...l].map((p) => J(P(p))).join("L")}" fill="none" stroke="#e0101f" stroke-width="3" stroke-dasharray="7 6" stroke-linecap="round"/><circle cx="${e[0]}" cy="${e[1]}" r="5" fill="#fff" stroke="#e0101f" stroke-width="2.5"/>`;
    }
    o += `${aimLine(mx, my, ax, ay)}<path d="M${q}" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>${aimCross(ax, ay, 8)}`;
  } else if (r.shot && !putting) {
    // flight: a curve that rises off the straight line, with a shadow. Then the roll. The green bull's-eye is where to land it
    const [lx, ly] = P(r.shot.land),
      up = Math.hypot(lx - mx, ly - my) * (r.shot.kind === "pitch" ? 0.42 : 0.2),
      sx = lx > mx ? -1 : 1,
      roll = r.shot.path.map((p) => J(P(p))).join("L"),
      fly = `M${mx} ${my}Q${(mx + lx) / 2 + sx * up} ${(my + ly) / 2 - up * 0.3} ${lx} ${ly}`;
    o += `<path d="M${mx} ${my}L${lx} ${ly}" stroke="#0b1f26" stroke-opacity=".3" stroke-width="3" fill="none"/><path d="${fly}" fill="none" stroke="#0b1f26" stroke-opacity=".75" stroke-width="5.5" stroke-dasharray="1 9" stroke-linecap="round"/><path class="fly" d="${fly}" fill="none" stroke="#fff" stroke-width="3.5" stroke-dasharray="1 9" stroke-linecap="round"/><path class="rol" d="M${roll}" fill="none" stroke="#0b1f26" stroke-opacity=".6" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M${roll}" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    o += bull(lx, ly);
  } else if (T) {
    o += `<line x1="${mx}" y1="${my}" x2="${T[0]}" y2="${T[1]}" stroke="#fff" stroke-width="3"/>`;
    hc = r.close ? null : T;
  }
  if (z === "hole" && mode !== "pin" && T && !r.close) {
    const e = S.tour || !r.c ? r.t : r.mid,
      E3 = LE || T,
      Lg = P(goal()),
      left = dist(e, goal()),
      GP = greenPoly(),
      on = GP && inside(e, GP),
      hit = S.tour || !r.c ? r.D : r.fin,
      B = LB || [(mx + T[0]) / 2, (my + T[1]) / 2];
    const lab = (x, y, t, c) => {
      const w = t.length * 9.5 + 6;
      x = Math.max(w, Math.min(W - w, x));
      y = Math.max(TOP + 30, Math.min(Q - BOT - (c ? 20 : 4), y));
      o += `<g text-anchor="middle" fill="#fff" stroke="#0b1f26" paint-order="stroke" stroke-linejoin="round" font-stretch="88%"><text class="dl" x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="31" font-weight="800" stroke-width="6">${t}</text>${c ? `<text class="dc" x="${x.toFixed(1)}" y="${(y + 19).toFixed(1)}" font-size="18" font-weight="700" stroke-width="5">${esc(c)}</text>` : ""}</g>`;
    };
    if (!on && left >= 1) {
      const c = left <= 225 && !S.tour ? after(e) : "",
        len = Math.hypot(Lg[0] - E3[0], Lg[1] - E3[1]);
      o += `<path d="M${J(E3)}L${J(Lg)}" stroke="#0b1f26" stroke-width="5"/><path d="M${J(E3)}L${J(Lg)}" stroke="#fff" stroke-width="2.5"/>`;
      const X = (E3[0] + Lg[0]) / 2,
        Y = (E3[1] + Lg[1]) / 2;
      len < 95 ? lab(X + (X > W / 2 ? -58 : 58), Y + 4, "" + n(left), c) : lab(X, Y + 4, "" + n(left), c);
    }
    if (Math.hypot(E3[0] - mx, E3[1] - my) > 70) lab(B[0], B[1] + 10, "" + n(hit));
  }
  if (mode === "find")
    for (const p of landmarks()) {
      const [x, y] = P(p);
      o += `<circle class="lmk" cx="${x}" cy="${y}" r="15" fill="none" stroke="#0b1f26" stroke-width="6"/><circle cx="${x}" cy="${y}" r="15" fill="none" stroke="#ff8a00" stroke-width="3.5"/>`;
    }
  // the smarter target, until he takes it
  if (r.smart && !r.smart.on && mode === "target") o += bull(...P(r.smart.p));
  const on = sh && set && r.t && dist(r.t, flag()) < 1.5;
  if (T && mode !== "pin")
    o += on
      ? `<circle cx="${T[0]}" cy="${T[1]}" r="11" fill="none" stroke="#fff" stroke-width="6"/><circle id="tdot" cx="${T[0]}" cy="${T[1]}" r="11" fill="none" stroke="#d2391a" stroke-width="3.5"/>`
      : `<circle id="tdot" cx="${T[0]}" cy="${T[1]}" r="7.5" fill="#d2391a" stroke="#fff" stroke-width="2.5"/>`;
  if (sh && set)
    o += `<ellipse id="hole" cx="${gx}" cy="${gy}" rx="5" ry="3.6" fill="#000" stroke="#fff" stroke-width="1"/><path d="M${gx} ${gy}V${gy - 38}" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><path d="M${gx} ${gy}V${gy - 38}" stroke="#0b1f26" stroke-width="2"/><path d="M${gx} ${gy - 38}l22 7.500-22 7.500z" fill="#d2391a" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>`;
  if (z === "green" && !S.tour && pinLocked() && putting !== "read")
    o += `<g id="plkd" transform="translate(${gx + 13} ${gy - 3})"><rect x="-2" y="-4" width="17" height="21" rx="4" fill="#fff" stroke="#0b1f26" stroke-width="1"/><path d="M3.500 5.500V3.500a3 3 0 0 1 6 0V5.500" fill="none" stroke="#0a3d4a" stroke-width="1.8"/><rect x="2" y="5.500" width="9" height="7.500" rx="1.5" fill="#0a3d4a"/></g>`;
  if (mode === "me" || mode === "ball" || putting === "place")
    o += `<circle cx="${mx}" cy="${my}" r="22" fill="#fff" fill-opacity=".45" stroke="#0a3d4a" stroke-width="2.5"/>`;
  o += ball
    ? `<circle id="mdot" cx="${mx}" cy="${my}" r="8" fill="#fff" stroke="#0b1f26" stroke-width="2.5"/>`
    : `<circle id="mdot" cx="${mx}" cy="${my}" r="9" fill="#0a3d4a" stroke="#fff" stroke-width="3"/>`;
  const pbar = sh && !(r.ong && mode !== "pin");
  $("psh").hidden = !pbar;
  if (sh) {
    const u = Math.min(sh.left, sh.right);
    $("pdep").textContent = `Depth: ${n(sh.depth)}`;
    const f = n(sh.off);
    $("poff").textContent = set ? (f > 0 ? "+" : "") + f : "";
    $("pon").textContent = set ? `${n(sh.on)},` : "";
    $("plr").textContent = set ? `${n(u)}${sh.left <= sh.right ? "L" : "R"}` : "Set pin";
  }
  const vb = `0 0 ${W} ${Q}`;
  if (painted.viewBox !== vb) box.setAttribute("viewBox", (painted.viewBox = vb));
  paint("mapShot", o);
  const put = (id, q, show) => {
    const el = $(id);
    el.hidden = !show || q[0] < 0 || q[1] < 0 || q[0] > W || q[1] > Q;
    if (show) el.style.transform = `translate(${q[0]}px,${q[1]}px)`;
  };
  put("hC", hc, !!hc && mode === "target");
  put("hA", ha, !!ha && mode === "target" && (drag === "hA" || Math.hypot(ha[0] - hc[0], ha[1] - hc[1]) > 26));
  setAttr($("warr"), "transform", `rotate(${wx.from + 180 - v.b})`);
}
// Where to aim: white dashes and a white cross, each on a dark edge, so they show on dark and light maps and over the slope arrows.
const aimLine = (x, y, X, Y) =>
    `<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="#0b1f26" stroke-width="5" stroke-opacity=".8" stroke-linecap="round"/><line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="#fff" stroke-width="2.6" stroke-dasharray="8 6"/>`,
  aimCross = (x, y, a) =>
    `<path d="M${x - a} ${y}h${2 * a}M${x} ${y - a}v${2 * a}" stroke="#0b1f26" stroke-width="8" stroke-linecap="round"/><path d="M${x - a} ${y}h${2 * a}M${x} ${y - a}v${2 * a}" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`;
