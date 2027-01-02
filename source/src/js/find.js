// find.js: Find green. For a shot where the green is out of sight: the phone shows which way it is.
// The good way: point at something in view that is on the map, such as a bunker, then turn until it says so. Turning is measured well;
// the compass, used alone, can be several degrees out.
// mode "find" = choosing the landmark on the map. Then the dFind screen: step "aim" (point at it) and step "turn" (find the green).
let fnd = {};
const FIND_MIN = 60, // yards: nearer than this nobody needs it
  LANDMARK_FAR = 100, // a landmark nearer than this lets a small GPS error throw the line off
  ON_LINE = 1.5, // degrees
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
  return b ? { p: middleOf(b), name: "the bunker" } : { p, name: "that spot" };
}
function findUI(r) {
  const on = mode === "find",
    d = dist(pos(), green());
  setHidden($("fndb"), S.tour || putting || mode !== "target" || zoom !== "hole" || !!r.short || d < FIND_MIN || d > 300 || !(me || here() || heldNow()));
  setHidden($("fbar"), !on);
  if (on) setHidden($("sugg"), true);
}
$("fndb").onclick = () => {
  mode = "find";
  shown = "";
  render();
};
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
async function startFind(mark) {
  fnd = { mark, step: mark ? "aim" : "turn", dot: false, t0: Date.now() };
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
    else if (!mark && !north) $("fmsg").textContent = "This phone doesn't share its compass here. Go back and pick something you can see.";
  }, 2500);
}
const findGoal = () => (fnd.dot && target ? target : green());
function findStep() {
  const aim = fnd.step === "aim",
    o = pos(),
    g = findGoal();
  $("ft").textContent = aim ? "1. Point at " + fnd.mark.name : fnd.mark ? "2. Turn to the green" : "Turn to the green";
  $("fh").textContent = aim ? `${n(dist(o, fnd.mark.p))} yards away. Hold it flat, top edge at the middle of it` : "";
  $("fbig").textContent = aim ? "" : "…";
  $("fgo").hidden = !aim;
  $("fagain").hidden = aim || !fnd.mark;
  $("fagain").textContent = "Point at it again";
  $("fdot").hidden = aim || !target || dist(target, green()) < 5;
  $("fdot").textContent = fnd.dot ? "Show the middle of the green" : "Show my red dot instead";
  $("fnote").textContent = aim
    ? dist(o, fnd.mark.p) < LANDMARK_FAR
      ? "This is close, so a small GPS error matters more. Something over 100 yards away works better."
      : ""
    : findNote(o, g);
}
// How far to either side the line could be at the green
function findNote(o, g) {
  const D = dist(o, g),
    a = gps && !me ? Math.min(20, gps.acc * YD) : 3,
    err = fnd.mark ? Math.hypot(2, (a / dist(o, fnd.mark.p)) / DEG, (a / D) / DEG) : Math.max(5, (north && north.acc) || 10);
  return `${n(D)} yards to ${fnd.dot ? "your red dot" : "the middle"}. ${fnd.mark ? "" : "By compass only, so "}${fnd.mark ? "Good" : "good"} to about ${n(D * Math.tan(err * DEG))} yards either side. When it is on line, pick a tree or cloud above it to aim at.`;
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
  if (fnd.mark) d = turn(h, fnd.h + turn(bear(o, fnd.mark.p), want));
  else {
    const e = declination();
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
  fnd.h = s.h;
  fnd.at = Date.now();
  fnd.step = "turn";
  fnd.on = false;
  listen(true, findTurn);
  findStep();
};
$("fagain").onclick = () => {
  if (fnd.mark) fnd.step = "aim";
  $("fmsg").textContent = "";
  $("dFind").classList.remove("online");
  listen(true, findTurn);
  findStep();
};
$("fdot").onclick = () => {
  fnd.dot = !fnd.dot;
  findStep();
};
$("dFind").addEventListener("close", () => {
  listen(false);
  $("dFind").classList.remove("online");
  fnd = {};
});
