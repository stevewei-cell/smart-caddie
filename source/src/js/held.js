// held.js: his distance from the pin (or his red dot), typed on the main screen from the rangefinder and held until he lets go of it.
// GPS never changes it. Distances that place the pin are another matter: see laser.js.
// lock (config.js) = { hole, d, base, p, ref }
//   base = where GPS, the tee or Me had him when he typed it; p = where the number puts him; ref = his red dot, if it was not the pin.
const heldNow = () => (lock && lock.hole === S.hole && lock.kind !== "pin" && (!me || dist(me, lock.base) < 0.5) ? lock : null),
  heldTo = (h) => h.ref || flag();
function setLock(l) {
  lock = l && { at: Date.now(), ...l };
  S.lock = lock; // saved, so the number survives the phone reloading the page
}
const unlock = () => setLock(null);
// The pin was moved by hand: a distance to the pin still holds, so he moves with it.
function pinMoved() {
  const h = heldNow();
  if (h && !h.ref) setLock({ ...h, p: move(flag(), bear(flag(), h.p), h.d, 0) });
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
  setLock({ hole: S.hole, d, base: b, p: gpsKnows ? move(q, bear(q, b), d, 0) : onLine(q, d), ref });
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
// GPS has since had a good reading somewhere else, away from both where it had him then and where the number puts him: he has walked on.
// Say so for a few seconds and let him decide.
let doubted = { k: "", at: 0 };
function heldDoubt() {
  const h = heldNow();
  if (!h || me || ball || putting || mode !== "target" || !here() || gps.acc > 12) return "";
  if (dist(here(), h.p) < 30 || dist(here(), h.base) < 30) return "";
  const k = [h.at, Math.round(dist(here(), h.p) / 40)].join();
  if (doubted.k !== k) {
    doubted = { k, at: Date.now() };
    setTimeout(() => playing && status(), 8100);
  }
  return Date.now() - doubted.at < 8000 ? `GPS now has you ${n(dist(here(), heldTo(h)))} yds away. Your ${r1(h.d)} is still locked. Tap to unlock it.` : "";
}
$("distbox").onclick = askDist;
