// ball.js: Find my ball: two distances plus the angle the phone turns between flag and ball.
// Ball finder: two distances and the angle you turn between them
let yaw = [],
  listening = false,
  bf = {};
// Which way the phone points: the top edge, so tilting it side to side doesn't matter. Only when it stands nearly upright, the back camera.
function heading(a, b, g) {
  a *= DEG;
  b *= DEG;
  g *= DEG;
  if (Math.cos(b) > 0.35) return (720 - a / DEG) % 360;
  const zx = Math.cos(a) * Math.sin(g) + Math.cos(g) * Math.sin(a) * Math.sin(b),
    zy = Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.cos(g) * Math.sin(b);
  return (Math.atan2(-zx, -zy) / DEG + 360) % 360;
}
const onYaw = (e) => {
  if (e.alpha == null || e.beta == null) return;
  const t = Date.now();
  yaw.push([t, heading(e.alpha, e.beta, e.gamma || 0)]);
  while (yaw.length && t - yaw[0][0] > 1500) yaw.shift();
  if (bf.step === 2) {
    const d = turn(bf.f, yaw[yaw.length - 1][1]);
    $("bturn").textContent =
      Math.abs(d) < 1.5 ? "Lined up with the flag" : `Turned ${n(Math.abs(d))}° ${d > 0 ? "right" : "left"}`;
  }
};
const listen = (on) => {
  if (on === listening) return;
  listening = on;
  yaw = [];
  (on ? addEventListener : removeEventListener)("deviceorientation", onYaw);
};
// average heading just before the tap, so the tap itself doesn't move it
function steady() {
  const t = Date.now();
  let q = yaw.filter((a) => t - a[0] > 120 && t - a[0] < 650);
  if (q.length < 3) q = yaw.slice(-5);
  if (!q.length) return null;
  const d = q.map((a) => turn(q[0][1], a[1]));
  return { h: q[0][1] + d.reduce((a, x) => a + x, 0) / d.length, wob: Math.max(...d) - Math.min(...d) };
}
const third = (a, b, t) => Math.sqrt(Math.max(0, a * a + b * b - 2 * a * b * Math.cos(t * DEG)));
function bStep(k, msg) {
  bf.step = k;
  $("dBall").classList.toggle("aiming", k === 1 || k === 2);
  for (let i = 0; i < 4; i++) $("b" + i).hidden = i !== k;
  $("bmsg").textContent = msg || "";
  if (k === 2) $("bturn").textContent = "Lined up with the flag";
  if (k === 0 || k === 3) listen(false);
}
function bNums() {
  const f = parseFloat($("bfl").value),
    b = parseFloat($("bbl").value);
  if (!(f >= 5 && f <= 600)) {
    $("bmsg").textContent = "Type the distance to the flag.";
    return false;
  }
  if (!(b >= 2 && b <= 350)) {
    $("bmsg").textContent = "Type the distance to the ball.";
    return false;
  }
  bf.fd = f === bf.pre ? bf.exact : f;
  bf.bd = b;
  return true;
}
$("mB").onclick = () => {
  if (ball) {
    mode = mode === "ball" ? "target" : "ball";
    render();
    return;
  }
  me = null;
  if (mode !== "target") mode = "target";
  render();
  bf = {};
  $("bfl").value = n(dist(pos(), flag()));
  $("bbl").value = 60; // his usual distance to the ball when he finds it this way
  $("bfn").textContent = S.pins[S.hole]
    ? "From your pin. Type over it if you shoot it again."
    : "GPS to the middle of the green. Type over it if you shoot the flag.";
  bStep(0);
  bf.pre = +$("bfl").value;
  bf.exact = dist(pos(), flag());
  $("dBall").showModal();
  document.activeElement.blur();
  if (!oldTests()) askFlag();
};
// The usual way through: flag distance, Enter, ball distance, Enter, then straight to pointing the phone. Each number starts selected, so
// Enter alone accepts it. Cancel leaves both numbers on the screen behind, to change either one or to place the ball on the map instead.
function askFlag() {
  const mine = bf;
  pad({
    title: "You to flag, yards",
    unit: S.pins[S.hole] ? "from your pin" : "GPS, middle of green",
    val: $("bfl").value,
    ok: "Enter",
    gps: true,
    done: (v) => {
      $("bfl").value = v;
      askBall();
    },
  });
  const mineOpen = padNow;
  // the last GPS fix can be half a minute old, so take a new one while he looks at the number
  gpsFix(5000, () => {
    if (bf !== mine || padNow !== mineOpen || !padNow.fresh || !$("dPad").open) return;
    bf.exact = dist(pos(), flag());
    bf.pre = n(bf.exact);
    $("bfl").value = bf.pre;
    padNow.buf = String(bf.pre);
    padShow();
  });
}
function askBall() {
  pad({
    title: "You to ball, yards",
    val: $("bbl").value,
    ok: "Enter",
    clear: "Place on map instead",
    done: (v, side, text) => {
      $("bbl").value = parseFloat(text) || "";
      $(v == null ? "bskip" : "bgo").onclick(); // still inside the tap, which the iPhone needs before it shares the motion sensor
    },
  });
}
$("bgo").onclick = async () => {
  if (!bNums()) return;
  try {
    if (typeof DeviceOrientationEvent === "undefined") throw 0;
    if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== "granted")
      throw 1;
  } catch (e) {
    $("bmsg").textContent =
      e === 1 || (e && e.name === "NotAllowedError")
        ? 'Motion access is off, so the phone can\'t measure the angle. Use "Place it on the map" instead.'
        : 'This device can\'t measure the angle. Use "Place it on the map" instead.';
    return;
  }
  listen(true);
  bStep(1);
  setTimeout(() => {
    if (bf.step === 1 && !yaw.length)
      bStep(0, 'The phone isn\'t reporting which way it points. Use "Place it on the map" instead.');
  }, 2500);
};
$("bf").onclick = () => {
  const s = steady();
  if (!s) return;
  if (s.wob > 6) {
    $("bmsg").textContent = "The phone was moving. Hold still and tap again.";
    return;
  }
  bf.f = s.h;
  bf.at = Date.now();
  bStep(2);
};
$("bb").onclick = () => {
  const s = steady();
  if (!s) return;
  if (s.wob > 6) {
    $("bmsg").textContent = "The phone was moving. Hold still and tap again.";
    return;
  }
  if (Date.now() - bf.at > 60000) {
    bStep(1, "That took over a minute. Point at the flag again.");
    return;
  }
  const t = turn(bf.f, s.h);
  bf.t = t;
  bStep(3);
  $("bres").textContent = `${n(third(bf.fd, bf.bd, t))} yds`;
  $("bdet").textContent =
    `from your ball to the flag. The ball is ${n(Math.abs(t))}° ${t > 0 ? "right" : "left"} of the flag from where you stand.`;
  $("bmsg").textContent = "";
};
$("bagain").onclick = () => {
  listen(true);
  bStep(1);
};
function toMap(t) {
  // the flag first: a new distance moves the pin, then the ball goes at the measured angle from it
  if (bf.fd !== bf.exact) {
    const x = reading(bf.fd);
    if (!x) {
      $("bmsg").textContent =
        `A flag ${n(bf.fd)} yds away isn't on hole ${S.hole + 1}'s green from here, so the ball can't go on the map.`;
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
  $("dBall").close();
  render();
  say(
    t == null
      ? "Slide the ball around the circle to where it lies."
      : "If the ball looks wrong, slide it around the circle.",
  );
}
$("bmap").onclick = () => toMap(bf.t);
$("bskip").onclick = () => {
  if (bNums()) toMap(null);
};
$("dBall").addEventListener("close", () => listen(false));
document.addEventListener("visibilitychange", () => {
  if (document.hidden && (bf.step === 1 || bf.step === 2) && $("dBall").open) {
    yaw = [];
    bStep(1, "Point at the flag again.");
  }
});
