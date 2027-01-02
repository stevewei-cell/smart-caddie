// compass.js: which way the phone points. Used to measure the turn from one thing to another (Ball, Find green).
// Turning is measured by the motion sensor, which is good to a degree or two. North comes from the compass, which can be well out.
let yaw = [], // the last second and a half of [time, heading]
  north = null, // the iPhone's own compass: { h: degrees from magnetic north, acc: how far out it may be, t }
  listening = false,
  listenT = 0,
  onTurn = null,
  onSleep = null; // what to tell him when it stops by itself
const LISTEN_MS = 120000,
  SHAKE = 6; // degrees the phone may wobble in the half second before a tap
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
  if (e.webkitCompassHeading != null && e.webkitCompassAccuracy >= 0) north = { h: e.webkitCompassHeading, acc: e.webkitCompassAccuracy, t };
  if (onTurn) onTurn(yaw[yaw.length - 1][1]);
};
const listen = (on, each) => {
  onTurn = on ? each || null : null;
  clearTimeout(listenT);
  // never left running: it stops by itself after two minutes, and whenever the phone is locked
  if (on) listenT = setTimeout(() => {
      listen(false);
      if (onSleep) onSleep();
    }, LISTEN_MS);
  if (on === listening) return;
  listening = on;
  yaw = [];
  north = null;
  (on ? addEventListener : removeEventListener)("deviceorientation", onYaw);
};
// average heading just before the tap, so the tap itself doesn't move it
function steady() {
  const t = Date.now();
  let q = yaw.filter((a) => t - a[0] > 120 && t - a[0] < 650);
  if (q.length < 3) q = yaw.slice(-5);
  if (!q.length) return null;
  const d = q.map((a) => turn(q[0][1], a[1]));
  return { at: t, h: q[0][1] + d.reduce((a, x) => a + x, 0) / d.length, wob: Math.max(...d) - Math.min(...d) };
}
// iPhones share the motion sensor only after a tap, so call this from inside one. Resolves to "" or what went wrong.
async function askMotion() {
  try {
    if (typeof DeviceOrientationEvent === "undefined") return "none";
    if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== "granted") return "off";
  } catch (e) {
    return e && e.name === "NotAllowedError" ? "off" : "none";
  }
  return "";
}
const MOTION = {
  off: "Motion access is off, so the phone can't measure the angle.",
  none: "This phone isn't reporting which way it points.",
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) listen(false);
});
