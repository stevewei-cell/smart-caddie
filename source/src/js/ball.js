// ball.js: Ball. How far is my ball from the pin? Two distances from where he stands, and the angle the phone turns between them.
// Two presses: point at the pin and press Enter, point at the ball and press Enter. Each press takes the number and the direction together.
let bf = {};
$("mB").onclick = () => {
  if (ball) {
    mode = mode === "ball" ? "target" : "ball";
    render();
    return;
  }
  me = null;
  mode = "target";
  render();
  bf = { exact: dist(pos(), flag()), sensor: "wait" };
  bf.pre = n(bf.exact);
  askFlag();
  // still inside the tap, which the iPhone needs before it shares the motion sensor
  const mine = bf;
  askMotion().then((bad) => {
    if (bf !== mine) return;
    bf.sensor = bad;
    if (bad) padSay(`${MOTION[bad]} Use the map instead.`);
    else if ($("dPad").open) listen(true, showTurn);
  });
};
const showTurn = (h) => {
    if (bf.f == null || !padNow || !padNow.aim) return;
    const d = turn(bf.f, h);
    setAim(Math.abs(d) < 1.5 ? "Lined up with the pin" : `Turned ${n(Math.abs(d))}° ${d > 0 ? "right" : "left"}`);
  },
  // The direction at this press, or a reason to press again
  pointNow = () => {
    if (bf.sensor) return bf.sensor === "wait" ? "Starting the sensor. Press Enter again." : `${MOTION[bf.sensor]} Use the map instead.`;
    if (!listening) {
      listen(true, showTurn); // it had stopped to save the battery
      if (bf.f != null) setTimeout(askFlag, 0);
      return "The pointer had gone to sleep. Point again, then press Enter.";
    }
    const s = steady();
    if (!s) return `${MOTION.none} Use the map instead.`;
    return s.wob > SHAKE ? "The phone was moving. Hold it still and press Enter again." : s;
  };
function askFlag() {
  const mine = bf;
  bf.f = null;
  pad({
    title: "1. Point at the pin",
    unit: S.pins[S.hole] ? "yds, you to pin" : "yds, middle of green",
    val: (bf.shown = heldNow() || nearShot() ? +r1(bf.exact) : bf.pre),
    ok: "Enter",
    gps: true,
    aim: true,
    hint: "Hold it flat, top edge at the pin",
    clear: "Use map instead",
    check: (v) => {
      if (!(v >= 5 && v <= 600)) return "Enter from 5 to 600 yards to the pin.";
      const s = pointNow();
      if (typeof s === "string") return s;
      bf.f = s.h;
      bf.at = Date.now();
      return "";
    },
    done: (v, side, text) => {
      const d = v ?? parseFloat(text);
      bf.fd = !(d >= 5) || d === bf.shown ? bf.exact : d; // not changed: keep the pin where it is
      askBall(v == null);
    },
  });
  const open = padNow;
  // the last GPS fix can be half a minute old, so take a new one while he points
  if (!heldNow() && !nearShot())
    gpsFix(5000, () => {
      if (bf !== mine || padNow !== open || !padNow.fresh || !$("dPad").open) return;
      bf.exact = dist(pos(), flag());
      bf.pre = n(bf.exact);
      bf.shown = bf.pre;
      padNow.buf = String(bf.pre);
      padShow();
    });
}
function askBall(byMap) {
  pad({
    title: byMap ? "You to your ball, yards" : "2. Point at your ball",
    unit: byMap ? "" : "yds, you to ball",
    val: bf.bd || 60, // his usual distance to the ball when he finds it this way
    ok: byMap ? "Show on map" : "Enter",
    aim: !byMap,
    hint: "Lined up with the pin",
    clear: byMap ? "" : "Use map instead",
    check: (v) => {
      if (!(v >= 2 && v <= 350)) return "Enter from 2 to 350 yards to your ball.";
      if (byMap) return "";
      const s = pointNow();
      if (typeof s === "string") return s;
      if (Date.now() - bf.at > 60000) {
        setTimeout(() => {
          askFlag();
          padSay("That took over a minute. Point at the pin again.");
        }, 0);
        return "That took over a minute.";
      }
      bf.t = turn(bf.f, s.h);
      return "";
    },
    done: (v, side, text) => {
      bf.bd = v ?? (parseFloat(text) || 60);
      listen(false);
      toMap(v == null || byMap ? null : bf.t);
    },
  });
}
function toMap(t) {
  // the pin first: a new distance moves the pin, then the ball goes at the measured angle from it
  if (bf.fd !== bf.exact) {
    const x = takeShot(bf.fd, null, null, true);
    if (!x) {
      say(`A pin ${n(bf.fd)} yds away isn't on hole ${S.hole + 1}'s green from here. Check the number and the hole.`);
      return;
    }
  }
  const o = pos();
  let b = bear(o, flag());
  if (t == null) {
    const L = path(),
      q = nearPath(o, L),
      a = xy(L[q[1]]),
      c = xy(L[q[1] + 1]),
      m = ll([a[0] + q[2] * (c[0] - a[0]), a[1] + q[2] * (c[1] - a[1])]);
    if (q[0] > 5) b = bear(o, m);
  } else b += t;
  ball = { o, d: bf.bd, b };
  me = move(o, b, bf.bd, 0);
  gpsOff();
  target = null;
  sel = null;
  mode = "ball";
  zoom = "hole";
  shown = "";
  render();
  say(
    t == null
      ? "Slide the ball around the circle to where it lies."
      : `Ball placed, ${n(Math.abs(t))}° ${t > 0 ? "right" : "left"} of the pin. If it looks wrong, slide it around the circle.`,
  );
}
