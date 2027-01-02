// held.js: one distance from the rangefinder, held until he lets go of it. GPS never changes a number he typed.
// lock (config.js) = { hole, kind, d, base, p, ref }
//   kind "you": typed on the main screen. The pin (or his red dot) stays, and he stands d yards from it.
//   kind "pin": typed in the Pin panel. He stays, and the pin is d yards away.
//   base = where GPS, the tee or Me had him when he typed it; p = where the number puts him; ref = his red dot, if it was not the pin.
const heldNow = () => (lock && lock.hole === S.hole && (!me || dist(me, lock.base) < 0.5) ? lock : null),
  heldTo = (h) => h.ref || flag(),
  // where he really stands, for a new reading: a typed spot is kept while GPS only wobbles, but not once he has walked
  stood = () => {
    const h = heldNow();
    return h && dist(base(), h.base) < 10 ? (h.kind === "you" ? h.p : h.base) : base();
  };
function setLock(l) {
  lock = l && { at: Date.now(), ...l };
  S.lock = lock; // saved, so the number survives the phone reloading the page
}
const unlock = () => setLock(null);
// The pin was moved by hand: a distance to the pin still holds, so he moves with it.
function pinMoved() {
  const h = heldNow();
  if (h && h.kind === "you" && !h.ref) setLock({ ...h, p: move(flag(), bear(flag(), h.p), h.d, 0) });
}
// The spot on the hole's line that is d yards from q, looking from the green back to the tee. Used when GPS has no idea.
function onLine(q, d) {
  const L = path();
  for (let i = L.length - 1; i > 0; i--) {
    const a = xy(L[i]),
      b = xy(L[i - 1]);
    for (let k = 0; k <= 1; k += 0.01) {
      const p = ll([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
      if (dist(p, q) >= d) return move(q, bear(q, p), d, 0);
    }
  }
  return move(q, bear(q, L[0]), d, 0);
}
function holdYou(d, ref) {
  const q = ref || goal(),
    b = base(),
    was = dist(b, q),
    gpsKnows = me || here();
  setLock({ hole: S.hole, kind: "you", d, base: b, p: gpsKnows ? move(q, bear(q, b), d, 0) : onLine(q, d), ref });
  save();
  sel = null;
  render();
  if (gpsKnows && Math.abs(was - d) > 60) say(`That is ${n(Math.abs(was - d))} yds from where GPS has you. Check the number and the hole.`);
  else if (!gpsKnows) say("Locked. Tap Me to slide yourself left or right.");
}
// The big number on the main screen: tap it to type what the rangefinder says.
function askDist() {
  if (putting === "read") {
    putting = "place";
    shown = "";
    view = null;
    render();
    return askPaces();
  }
  if (mode === "pin") return;
  const dot = target && dist(target, goal()) > 1.5 ? target : null,
    h = heldNow();
  pad({
    title: `You to ${dot ? "your red dot" : mid ? "the middle of the green" : "the pin"}, yards`,
    unit: h ? "locked" : "GPS",
    val: n(dist(pos(), dot || goal())),
    gps: true,
    ok: "Lock it",
    clear: h ? "Unlock" : "",
    done: (v) => {
      if (v == null) return letGo();
      if (v < 5 || v > 650) return say("Enter from 5 to 650 yards.");
      holdYou(v, dot || (mid ? green() : null));
    },
  });
}
function letGo() {
  unlock();
  save();
  render();
  say("Unlocked. Distances follow GPS again.");
}
// GPS has a good reading that puts him somewhere else: say so, and let him decide.
function heldDoubt() {
  const h = heldNow();
  if (!h || me || ball || putting || mode === "pin" || !here() || gps.acc > 12) return "";
  const d = dist(here(), heldTo(h));
  return Math.abs(d - h.d) > 30 || dist(here(), h.base) > 30
    ? `GPS now has you ${n(d)} yds away. Your ${r1(h.d)} is still locked. Tap to unlock it.`
    : "";
}
$("distbox").onclick = askDist;
