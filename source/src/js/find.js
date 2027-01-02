// find.js: Find green. For a shot where the green is out of sight: the phone shows which way it is.
// 1. Best: point at something in view that is on the map, such as the left edge of a bunker, then turn until it says so. Turning is
//    measured well by the motion sensor, for as long as the screen stays on.
// 2. Remember a target while it is in view: point at it, walk on, and be shown where it is. The motion sensor forgets when the phone
//    locks, but pointing at a known target also shows how far out the compass is, and that correction is kept (S.cal).
// 3. Compass alone, with that correction if there is a recent one.
// mode "find" = choosing on the map. Then the dFind screen: step "aim" (point at a landmark), "sight" (point at the target to remember),
// "turn" (find the green or the target).
let fnd = {}; // { mark, step, goal: "green" | "dot" | "sight", h: the sensor's heading at the landmark, at }
const FIND_MIN = 60, // yards: nearer than this nobody needs it
  LANDMARK_FAR = 100, // a landmark nearer than this lets a small GPS error throw the line off
  ON_LINE = 1.5, // degrees
  CAL_MS = 45 * 60000, // a compass correction is used for this long
  CAL_ERR = 5, // degrees the corrected compass is taken to be good to. Judgment, until he has tried it on the course
  // How far magnetic north lies east of true north in 2027: [lat, lng, degrees]. World Magnetic Model. Add a row with a course elsewhere.
  DECL = [[21.9, -159.5, 9.2], [19.8, -156, 9.3], [37.5, -122.3, 12.8]];
const declination = () => {
    const c = COURSE.center,
      q = DECL.map((d) => [Math.hypot(d[0] - c[0], d[1] - c[1]), d[2]]).sort((a, b) => a[0] - b[0])[0];
    return q[0] < 3 ? q[1] : null;
  },
  // bunkers he might see: on this hole's side of things and far enough off to point at
  landmarks = () => COURSE.feat.bunker.map(middleOf).filter((p) => dist(pos(), p) > 40 && dist(pos(), p) < 350 && nearPath(p, path())[0] < 70);
function middleOf(q) {
  const s = q.reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]);
  return [s[0] / q.length, s[1] / q.length];
}
// What he tapped: a bunker if it is on or beside one, otherwise just that spot
function pickMark(p) {
  const b = COURSE.feat.bunker.find((q) => inside(p, q)) || COURSE.feat.bunker.map((q) => [dist(middleOf(q), p), q]).filter((x) => x[0] < 15).sort((a, c) => a[0] - c[0]).map((x) => x[1])[0];
  return b ? { p: middleOf(b), name: "the bunker", edge: b, f: 0.5 } : { p, name: "that spot" };
}
// The bunker as he sees it from here: the bearings of its left and right edges
function edgesOf(q, o) {
  const c = bear(o, middleOf(q)),
    T = q.map((p) => turn(c, bear(o, p)));
  return { c, l: Math.min(...T), r: Math.max(...T) };
}
// Where the landmark is, seen from o. On a bunker, f runs from 0 at its left edge to 1 at its right
function markBear(m, o) {
  if (!m.edge) return bear(o, m.p);
  const e = edgesOf(m.edge, o);
  return e.c + e.l + (e.r - e.l) * m.f;
}
const sightNow = () => (S.sight && S.sight.hole === S.hole && S.sight.course === CUR.id && Date.now() - S.sight.at < 72e5 ? S.sight : null),
  calNow = () => (S.cal && S.cal.course === CUR.id && Date.now() - S.cal.at < CAL_MS ? S.cal : null);
// He is pointing at something whose true bearing is b: note how far out the compass is
function calibrate(b) {
  if (north) S.cal = { off: turn(north.h, b), at: Date.now(), course: CUR.id };
}
function findUI(r) {
  const on = mode === "find",
    d = dist(pos(), green());
  setHidden($("fndb"), S.tour || putting || mode !== "target" || zoom !== "hole" || !!r.short || d < FIND_MIN || !(me || here() || heldNow()));
  setText("fndt", sightNow() ? "Find target" : "Find green");
  $("fndb").classList.toggle("on", !!walk);
  setHidden($("fbar"), !on);
  if (on) {
    setHidden($("sugg"), true);
    setText("fsight", r.t && dist(r.t, flag()) > 1.5 ? "Remember my red dot" : S.pins[S.hole] ? "Remember the pin" : "Remember the green");
  }
}
$("fndb").onclick = () => {
  if (sightNow()) return startFind(null, "sight");
  findPick();
};
// Point at the red dot or pin now, while he can see it, to be shown the way to it later
$("fsight").onclick = () => {
  const t = (last && last.t) || flag();
  fnd = {};
  startFind({ p: [...t], name: dist(t, flag()) > 1.5 ? "your red dot" : S.pins[S.hole] ? "the pin" : "the middle of the green", keep: true });
};
function findPick() {
  mode = "find";
  shown = "";
  render();
}
$("fcancel").onclick = () => {
  mode = "target";
  shown = "";
  render();
};
$("map").addEventListener("click", (e) => {
  if (mode !== "find" || Date.now() - quiet < 350) return;
  const m = pickMark(at(e)),
    d = dist(pos(), m.p);
  if (d < 20) return say("That is too close to point at. Tap something farther away.");
  startFind(m);
});
$("fcomp").onclick = () => startFind(null);
async function startFind(mark, goal) {
  fnd = { mark, step: !mark ? "turn" : mark.keep ? "sight" : "aim", goal: goal || "green" };
  mode = "target";
  shown = "";
  render();
  $("fmsg").textContent = "";
  $("dFind").showModal();
  document.activeElement.blur();
  findStep();
  const mine = fnd,
    bad = await askMotion(); // still inside the tap
  if (fnd !== mine || !$("dFind").open) return;
  if (bad) {
    fnd.bad = true;
    $("fmsg").textContent = MOTION[bad];
    return;
  }
  listen(true, findTurn);
  setTimeout(() => {
    if (fnd !== mine || !$("dFind").open) return;
    if (!yaw.length) $("fmsg").textContent = MOTION.none;
    else if (!mark && !north && !walk) $("fmsg").textContent = "This phone doesn't share its compass here. Go back and pick something you can see.";
  }, 2500);
}
const findGoal = () => (fnd.goal === "sight" && sightNow() ? sightNow().p : fnd.goal === "dot" && target ? target : green()),
  goalName = () => (fnd.goal === "sight" && sightNow() ? sightNow().name : fnd.goal === "dot" ? "your red dot" : "the middle of the green");
function findStep() {
  const aim = fnd.step !== "turn",
    m = fnd.mark,
    o = pos(),
    other = aim ? "" : fnd.goal !== "green" ? "Show the middle of the green" : sightNow() ? `Show ${sightNow().name}` : target && dist(target, green()) > 5 ? "Show my red dot" : "";
  $("ft").textContent = fnd.step === "sight" ? `Point at ${m.name}` : aim ? m.edge ? "1. Which part can you see?" : "1. Point at " + m.name : `${m ? "2. " : ""}Turn to ${goalName()}`;
  $("fh").textContent = !aim
    ? ""
    : m.edge
      ? "Slide the arrow to the part you can see. Then point the phone at it and press Enter."
      : `${n(dist(o, m.p))} yards away. Hold it flat, top edge at it, and press Enter.${m.keep ? " Then walk with the phone in your hand and this app on the screen. In a pocket it still works, by compass, but less exactly." : ""}`;
  $("fbig").textContent = aim ? "" : "…";
  $("fgo").hidden = !aim;
  $("fedge").toggleAttribute("hidden", !(aim && m.edge));
  $("dFind").classList.toggle("edge", !!(aim && m.edge));
  $("fagain").hidden = aim || !(m || sightNow());
  $("fagain").textContent = m ? "Point at it again" : "Use something else";
  $("fdot").hidden = !other;
  $("fdot").textContent = other;
  $("fnote").textContent = aim
    ? dist(o, m.p) < LANDMARK_FAR && !m.keep
      ? "This is close, so a small GPS error matters more. Something over 100 yards away works better."
      : ""
    : findNote(o, findGoal());
  if (aim && m.edge) edgeDraw();
}
// The bunker turned the way he looks at it, with an arc from its left edge to its right and a small arrow that slides along it
const EW = 320,
  EH = 190;
function edgeDraw() {
  const o = pos(),
    m = fnd.mark,
    e = edgesOf(m.edge, o),
    D = dist(o, m.p),
    // across = the angle from him, as yards at that distance; up = how far away it is
    Q = m.edge.map((p) => [Math.tan(turn(e.c, bear(o, p)) * DEG) * D, dist(o, p) - D]),
    x0 = Math.tan(e.l * DEG) * D,
    x1 = Math.tan(e.r * DEG) * D,
    y0 = Math.min(...Q.map((q) => q[1])),
    y1 = Math.max(...Q.map((q) => q[1])),
    R = (EW - 70) / 2,
    k = Math.min((2 * R) / Math.max(1, x1 - x0), 74 / Math.max(1, y1 - y0)),
    kx = (2 * R) / Math.max(1, x1 - x0), // the arc always spans the full width, so the small ones are easy to slide on too
    cx = EW / 2,
    base = EH - 46,
    X = (x) => cx + (x - (x0 + x1) / 2) * kx,
    Y = (y) => base + 18 - (y - y0) * Math.min(k, kx),
    t = 2 * m.f - 1, // -1 left, 1 right
    ax = cx + R * t,
    ay = base - Math.sqrt(Math.max(0, 1 - t * t)) * 92,
    len = Math.hypot(t * R, base - ay) || 1,
    ux = (ax - cx) / len,
    uy = (ay - base) / len;
  const s = `<path d="M${Q.map((q) => J([X(q[0]), Y(q[1])])).join("L")}Z" fill="${FILL.bunker}" stroke="#a88d4e" stroke-width="2" stroke-linejoin="round"/><path d="M${cx - R} ${base}A${R} 92 0 0 1 ${cx + R} ${base}" fill="none" stroke="#0b1f26" stroke-opacity=".55" stroke-width="7" stroke-linecap="round"/><path d="M${cx - R} ${base}A${R} 92 0 0 1 ${cx + R} ${base}" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><path d="M${ax} ${ay}V${EH - 4}" stroke="#ff8a00" stroke-width="3" stroke-dasharray="5 5"/><g id="fedg" transform="translate(${ax} ${ay})"><circle r="21" fill="#fff" stroke="#0b1f26" stroke-width="2"/><path d="M0 11L-9 -5H9Z" fill="#ff8a00" stroke="#0b1f26" stroke-width="1.5" stroke-linejoin="round"/></g><text x="6" y="${EH - 6}" font-size="14" font-weight="700" fill="currentColor">Left edge</text><text x="${EW - 6}" y="${EH - 6}" text-anchor="end" font-size="14" font-weight="700" fill="currentColor">Right edge</text>`;
  $("fedge").innerHTML = s;
}
{
  const el = $("fedge");
  let on = false;
  const slide = (e) => {
    const b = el.getBoundingClientRect(),
      R = (EW - 70) / 2,
      x = ((e.clientX - b.left) / b.width) * EW;
    fnd.mark.f = Math.max(0, Math.min(1, (x - (EW / 2 - R)) / (2 * R)));
    edgeDraw();
  };
  el.addEventListener("pointerdown", (e) => {
    if (!fnd.mark || !fnd.mark.edge || !e.isPrimary) return;
    on = true;
    el.setPointerCapture(e.pointerId);
    slide(e);
  });
  el.addEventListener("pointermove", (e) => on && slide(e));
  for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, () => (on = false));
}
// How far to either side the line could be at the green
function findNote(o, g) {
  const D = dist(o, g),
    a = gps && !me ? Math.min(20, gps.acc * YD) : 3,
    c = calNow(),
    err = fnd.mark ? Math.hypot(2, (a / dist(o, fnd.mark.p)) / DEG, (a / D) / DEG) : walk ? Math.hypot(2 + (Date.now() - walk.at) / 60000, (a / D) / DEG) : c ? Math.hypot(CAL_ERR, (a / D) / DEG) : Math.max(5, (north && north.acc) || 10),
    how = fnd.mark ? "" : walk ? "Followed since you pointed. " : c ? `By compass, corrected when you pointed ${Date.now() - c.at < 60000 ? "a moment" : ago(c.at)} ago. ` : "By compass only. ";
  return `${n(D)} yards to ${goalName()}. ${how}Good to about ${n(D * Math.tan(err * DEG))} yards either side. When it is on line, pick a tree or cloud above it to aim at.`;
}
onSleep = () => {
  if (!$("dFind").open || fnd.step !== "turn") return;
  fnd.on = false;
  $("dFind").classList.remove("online");
  $("fbig").textContent = "";
  $("fmsg").textContent = "The pointer went to sleep to save the battery.";
  $("fagain").hidden = false;
  $("fagain").textContent = fnd.mark ? "Point at it again" : "Wake it up";
};
function findTurn(h) {
  if (fnd.step !== "turn") return;
  const o = pos(),
    want = bear(o, findGoal());
  let d;
  if (fnd.mark) d = turn(h, fnd.h + turn(fnd.b, want));
  else if (walk) {
    d = turn(h, walk.h + turn(walk.b, want));
    // a second opinion from the corrected compass
    const c = calNow();
    if (c && north && Math.abs(turn(turn(h, walk.h + turn(walk.b, 0)), turn(north.h + c.off, 0))) > 12 && !$("fmsg").textContent)
      $("fmsg").textContent = "The compass disagrees with the turn sensor by more than 12°. If you can see something on the map, point at that instead.";
  } else {
    const c = calNow(),
      e = c ? c.off : declination();
    if (!north || e == null) return;
    d = turn(north.h + e, want);
    if (fnd.acc !== north.acc) {
      fnd.acc = north.acc;
      $("fnote").textContent = findNote(o, findGoal());
    }
  }
  const on = Math.abs(d) < (fnd.on ? ON_LINE * 1.6 : ON_LINE), // a little slack once there, so it doesn't flicker
    t = on ? "On line" : `Turn ${n(Math.max(1, Math.abs(d)))}° ${d > 0 ? "right" : "left"}`;
  fnd.on = on;
  if ($("fbig").textContent !== t) $("fbig").textContent = t;
  $("dFind").classList.toggle("online", on);
  if (fnd.mark && Date.now() - fnd.at > 60000 && !$("fmsg").textContent) $("fmsg").textContent = "It has been a minute. Point at " + fnd.mark.name + " again to be sure.";
}
$("fgo").onclick = () => {
  if (fnd.bad) return;
  if (!listening) {
    listen(true, findTurn);
    $("fmsg").textContent = "The pointer had gone to sleep. Point again, then press Enter.";
    return;
  }
  const s = steady();
  $("fmsg").textContent = !s ? MOTION.none : s.wob > SHAKE ? "The phone was moving. Hold it still and press Enter again." : "";
  if (!s || s.wob > SHAKE) return;
  fnd.b = markBear(fnd.mark, pos());
  calibrate(fnd.b);
  if (fnd.step === "sight") {
    const m = fnd.mark;
    S.sight = { hole: S.hole, course: CUR.id, p: m.p, name: m.name, at: Date.now() };
    save();
    startWalk(s.h, fnd.b);
    $("dFind").close();
    return say(`Got it. Keep the phone in your hand with this screen on, then tap Find target and I'll point you to ${m.name}.`);
  }
  save();
  fnd.h = s.h;
  fnd.at = Date.now();
  fnd.step = "turn";
  fnd.on = false;
  listen(true, findTurn);
  findStep();
};
$("fagain").onclick = () => {
  $("fmsg").textContent = "";
  $("dFind").classList.remove("online");
  if (!listening && !fnd.mark) return listen(true, findTurn), findStep(); // it was only asleep
  if (!fnd.mark) {
    S.sight = null;
    listen(false);
    save();
    $("dFind").close();
    return findPick();
  }
  fnd.step = "aim";
  listen(true, findTurn);
  findStep();
};
$("fdot").onclick = () => {
  fnd.goal = fnd.goal !== "green" ? "green" : sightNow() ? "sight" : "dot";
  fnd.on = false;
  findStep();
};
$("dFind").addEventListener("close", () => {
  stopTurn();
  $("dFind").classList.remove("online");
  fnd = {};
});
