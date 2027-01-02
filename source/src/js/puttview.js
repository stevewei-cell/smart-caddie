// puttview.js: the Putt button and its two steps.
// "place": the whole green on the whole screen. GPS puts the ball down, and you may pace it, slide it, or slide the flag.
// "read":  the close view of the putt, with a small map of the green in the corner that goes back to "place".
// putting (config.js) says which step is on, or "" when neither is. While it is on, the ball is `me`, so GPS leaves it alone.
let pv = { run: 0, state: "", acc: 0, lock: null, fit: null };
// He stands about 2 feet behind the ball when he taps Putt, so the ball is that much nearer the flag than the phone.
const ballFrom = (p) => (dist(p, flag()) > 1.5 ? move(p, bear(p, flag()), STAND_BACK, 0) : p),
  // half paces up to 10, whole ones beyond; a locked distance is shown exactly as it is held
  roundPaces = (y) => (y < 9.75 ? Math.round(y * 2) / 2 : n(y)),
  paces = (y, exact) => {
    const v = exact ? r1(y) : roundPaces(y);
    return `${String(v).replace(".5", "½").replace(/^0½/, "½")} pace${v > 1 ? "s" : ""}`;
  },
  nearGreen = () => {
    const p = me || here();
    return !!p && dist(p, green()) < PUTT_NEAR;
  };
function startPutt() {
  pv = { run: pv.run + 1, state: "reading", acc: 0, lock: null, fit: null };
  target = sel = ball = null;
  unlock();
  mid = false;
  putting = "place";
  mode = "putt";
  zoom = "green";
  shown = "";
  view = null;
  const o = me || here();
  me = o && dist(o, green()) < 80 ? ballFrom(o) : move(flag(), axis() + 180, 8, 0);
  pv.fit = me;
  render();
  locateBall();
}
async function locateBall() {
  const run = pv.run,
    // a paced distance beats GPS: then GPS only gives the direction from the flag
    put = (p) => {
      const q = ballFrom(p);
      me = pv.lock ? move(flag(), bear(flag(), q), pv.lock, 0) : q;
    },
    f = await gpsFix(8000, (q) => {
      if (run !== pv.run || drag || !(dist(q.p, green()) < 80)) return;
      pv.acc = q.acc * YD;
      put(q.p);
      render();
    });
  if (run !== pv.run) return;
  if (f && dist(f.p, green()) < 80) {
    pv.acc = f.acc * YD;
    put(f.p);
    pv.state = pv.acc <= 5 ? "good" : "weak";
    // now that the spot is known, make sure it is on the screen, and leave the map so while things are adjusted
    if (putting === "place") {
      pv.fit = me;
      shown = "";
    }
  } else pv.state = "none";
  render();
}
function endPutt() {
  if (!putting) return;
  pv.run++;
  putting = "";
  mode = "target";
  me = null;
  shown = "";
  view = null;
  render();
  if (lowPower) gpsRest();
  else gpsBurst();
}
function askPaces() {
  pad({
    title: "Paces from the pin to your ball",
    unit: "paces of 3 feet",
    val: pv.lock || Math.round(dist(pos(), flag()) * 2) / 2,
    done: (v) => {
      if (v < 0.5 || v > 60) return say("Enter from ½ to 60 paces.");
      lockPaces(v);
      pv.fit = me;
      shown = "";
      render();
    },
  });
}
// Locked: the ball stays this many paces from the pin, whatever GPS says and wherever it is slid. Shown the same way everywhere: a
// padlock beside the distance, and the dashed ring that Ball also uses for a fixed distance.
function lockPaces(v) {
  pv.lock = v;
  me = move(flag(), bear(flag(), pos()), v, 0);
}
function toggleLock() {
  if (pv.lock) {
    // the ball stays where it is, free to slide. A GPS reading still under way must not pull it off
    pv.lock = null;
    pv.run++;
    pv.state = "moved";
  } else lockPaces(Math.max(0.5, roundPaces(dist(pos(), flag()))));
  render();
}
// Everything on the screen that belongs to the two steps. Called by render() with the shot it worked out.
function puttUI(r) {
  const place = putting === "place",
    read = putting === "read",
    c = $("app").classList;
  c.toggle("placing", place);
  c.toggle("reading", read);
  setHidden($("puttb"), !!putting || S.tour || mode === "pin" || mode === "ball" || !nearGreen());
  $("puttb").classList.toggle("up", zoom === "green");
  setHidden($("ptop"), !place);
  setHidden($("pbar"), !place);
  setHidden($("pvb"), !read);
  setHidden($("mini"), !read);
  if (!putting) return;
  // two boxes, pin and ball. White with a closed padlock = held: the pin on its arc or at its spot, the ball at its paces
  const L = readings(),
    fixed = pinLocked(),
    pinOn = fixed || L.length > 0;
  setText("ppinv", fixed ? (sheetHeld() ? "Sheet" : "Locked") : L.length ? `${r1(L[0].d)} yds` : "Free");
  setText("pdistv", pv.lock ? paces(pv.lock, true) : paces(dist(pos(), flag())));
  $("tpin").classList.toggle("on", pinOn);
  $("tball").classList.toggle("on", !!pv.lock);
  setAttr($("ppinl"), "aria-label", pinOn ? "Unlock the pin" : "Lock the pin here");
  setAttr($("plock"), "aria-label", pv.lock ? "Unlock the ball's distance" : "Lock the ball's distance");
  setText("ptop", `${fixed ? "Pin locked." : L.length ? "Flag slides on its arc." : pv.lock ? "Drag the flag." : "Drag the flag or the ball."} ${pv.lock ? "Ball slides on its ring." : fixed || L.length ? "Drag the ball." : ""}`.trim());
  const a = Math.max(1, n(pv.acc)),
    [dot, t] =
      pv.state === "reading"
        ? [" y", pv.acc ? `GPS settling, good to ${a} yds…` : "Reading GPS…"]
        : pv.state === "good"
          ? [" g", `GPS is good, to about ${a} yds`]
          : pv.state === "weak"
            ? ["", `GPS is weak, about ${a} yds. ${pv.lock ? "Slide" : "Pace it or slide"} the ball`]
            : pv.state === "moved"
              ? [" o", pv.lock ? "Ball moved, still at your distance" : "Ball placed by you"]
              : ["", "No GPS here. Slide the ball to its spot"];
  $("pgdot").className = "dot" + dot;
  setText("pgpst", t);
  if (read) miniMap(r);
}
function miniMap(r) {
  const G = greenPoly();
  if (!G) return setHidden($("mini"), true);
  // turned like the main picture: the ball at the bottom, the pin straight above it
  const v = { b: bear(r.p, flag()), o: xy(green()) },
    W = 92,
    Q = 104,
    pts = [...G, r.p, flag()].map((p) => wrap(p, v)),
    X = pts.map((a) => a[0]),
    Y = pts.map((a) => a[1]),
    x0 = Math.min(...X) - 3,
    y0 = Math.min(...Y) - 3,
    k = Math.max((Math.max(...X) + 3 - x0) / W, (Math.max(...Y) + 3 - y0) / Q),
    ox = (W - (Math.max(...X) + 3 - x0) / k) / 2,
    oy = (Q - (Math.max(...Y) + 3 - y0) / k) / 2,
    P = (p) => {
      const a = wrap(p, v);
      return [(a[0] - x0) / k + ox, (a[1] - y0) / k + oy];
    },
    ring = (q, f) => `<path d="M${q.map((p) => J(P(p))).join("L")}Z" fill="${f}"/>`,
    near = COURSE.feat.bunker.filter((b) => b.some((p) => dist(p, green()) < 40)),
    a = P(r.p),
    h = P(flag()),
    line = r.putt && r.putt.path ? r.putt.path.map((p) => J(P(p))).join("L") : `${J(a)}L${J(h)}`;
  const m =
    near.map((b) => ring(b, FILL.bunker)).join("") +
    ring(rim(G), "#79c41f") +
    (G.gaps || []).map((b) => ring(b, FILL.bunker)).join("") +
    `<path d="M${line}" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="${h[0]}" cy="${h[1]}" r="4" fill="#d2391a" stroke="#fff" stroke-width="1.5"/><circle cx="${a[0]}" cy="${a[1]}" r="4.500" fill="#0a3d4a" stroke="#fff" stroke-width="1.5"/>`;
  if (miniMap.m !== m) $("minis").innerHTML = miniMap.m = m;
}
$("puttb").onclick = startPutt;
$("pclose").onclick = endPutt;
// Done with the read: on to the next hole, with a way back for a moment. The last hole stays put.
$("pvdone").onclick = () => {
  endPutt();
  const was = S.hole;
  if (was === N() - 1) return say("That was the last hole.");
  go(1);
  say(`Hole ${was + 2}. Tap here to go back to hole ${was + 1}.`, () => go(was - S.hole));
};
$("pdistb").onclick = askPaces;
$("plock").onclick = toggleLock;
$("ppinb").onclick = askLaser;
$("ppinl").onclick = () => {
  if (pinLocked() || readings().length) return freePin();
  setHold("hand");
  save();
  render();
};
$("pgps").onclick = () => {
  // read again from where he stands now; a paced distance is kept
  pv.run++;
  pv.state = "reading";
  pv.acc = 0;
  render();
  locateBall();
};
$("pread").onclick = () => {
  putting = "read";
  shown = "";
  view = null;
  render();
};
$("mini").onclick = $("pvback").onclick = () => {
  putting = "place";
  pv.fit = pos();
  shown = "";
  view = null;
  render();
};
// Place: press anywhere and slide to move the ball; start on the flag to move the flag. The flag keeps to its arc and a paced ball to its
// paces. A tap on an arc changes its distance.
{
  const el = $("map");
  let k = null,
    wait = 0;
  const px = (p) => {
      const a = wrap(p, view.v);
      return [(a[0] - view.x0) / view.k, (a[1] - view.y0) / view.k];
    },
    step = (e) => {
      if (!k.pin) pv.run++; // a hand on the ball ends the GPS reading
      const P = xy(k.p),
        A = xy(k.a),
        B = xy(at(e)),
        q = ll([P[0] + B[0] - A[0], P[1] + B[1] - A[1]]);
      if (k.pin) {
        if (!slidePin(q)) return;
        if (pv.lock) me = move(flag(), k.from, pv.lock, 0);
      } else {
        me = pv.lock ? move(flag(), bear(flag(), q), pv.lock, 0) : q;
        pv.state = "moved";
      }
      render();
    };
  el.addEventListener("pointerdown", (e) => {
    if (putting !== "place" || !e.isPrimary || e.button || !view) return;
    const b = el.getBoundingClientRect(),
      c = [e.clientX - b.left, e.clientY - b.top],
      f = px(flag()),
      m = px(pos()),
      df = Math.min(Math.hypot(c[0] - f[0], c[1] - f[1]), Math.hypot(c[0] - f[0] - 8, c[1] - f[1] + 28)),
      pin = df < 30 && df < Math.hypot(c[0] - m[0], c[1] - m[1]),
      was = [me, S.pins, pv.state];
    k = { pin, p: pin ? flag() : pos(), a: at(e), from: bear(flag(), pos()), xy: [e.clientX, e.clientY], far: 0 };
    drag = "putt";
    held = () => {
      [me, S.pins, pv.state] = was;
      k = null;
    };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (!k || drag !== "putt" || !e.isPrimary) return;
    k.far = Math.max(k.far, Math.hypot(e.clientX - k.xy[0], e.clientY - k.xy[1]));
    if (wait || k.far < 6) return;
    wait = requestAnimationFrame(() => {
      wait = 0;
      if (k && drag === "putt") step(e);
    });
  });
  const end = (e) => {
    if (drag !== "putt" || !e.isPrimary) return;
    const tap = k && k.far < 6 && e.type === "pointerup",
      stuck = k && k.pin && pinLocked();
    k = null;
    drag = null;
    save();
    render();
    if (tap && tapArc(e)) return;
    if (stuck) lockedSay();
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
}
