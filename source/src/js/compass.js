// compass.js: which way the phone points. Used to measure the turn from one thing to another (Ball, Find green).
// Turning is measured by the motion sensor, which is good to a degree or two. North comes from the compass, which can be well out.
let yaw = [], // the last second and a half of [time, heading]
  north = null, // the iPhone's own compass: { h: degrees from magnetic north, acc: how far out it may be, t }
  norths = [], // its readings over the last 0.7 s, averaged into north
  listening = false,
  listenT = 0,
  onTurn = null,
  onSleep = null; // what to tell him when it stops by itself
// walk: he pointed at a target and is walking with the phone in his hand. { h: the sensor's heading then, b: the true bearing, at }
// The sensor keeps its place only while it runs without a break, so it is left on, and the screen kept awake, for up to WALK_MS.
let walk = null,
  awake = null;
const WALK_MS = 6 * 60000,
  LISTEN_MS = 120000,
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
  if (e.webkitCompassHeading != null && e.webkitCompassAccuracy >= 0) {
    norths.push([t, e.webkitCompassHeading]);
    while (t - norths[0][0] > 700) norths.shift();
    const d = norths.map((a) => turn(norths[0][1], a[1]));
    north = { h: (norths[0][1] + d.reduce((a, x) => a + x, 0) / d.length + 360) % 360, acc: e.webkitCompassAccuracy, t };
  }
  if (onTurn) onTurn(yaw[yaw.length - 1][1]);
};
const listen = (on, each) => {
  onTurn = on ? each || null : null;
  clearTimeout(listenT);
  // never left running: it stops by itself after two minutes, and whenever the phone is locked
  if (on) listenT = setTimeout(() => {
      listen(false);
      if (onSleep) onSleep();
    }, walk && Date.now() - walk.at < WALK_MS ? Math.max(1000, walk.at + WALK_MS - Date.now()) : LISTEN_MS);
  if (on === listening) return;
  listening = on;
  if (!on) endWalk();
  yaw = [];
  north = null;
  norths = [];
  (on ? addEventListener : removeEventListener)("deviceorientation", onYaw);
};
// A screen that used the sensor is done with it: off, unless it is following him to his next spot
const stopTurn = () => {
  if (walk) onTurn = null;
  else listen(false);
};
async function startWalk(h, b) {
  walk = { h, b, at: Date.now() };
  listen(true);
  try {
    awake = await navigator.wakeLock.request("screen");
    if (!walk) endWalk();
  } catch (e) {} // older iPhones: he has to keep the screen on himself
}
function endWalk() {
  walk = null;
  if (awake) awake.release().catch(() => {});
  awake = null;
}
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
  if (!document.hidden || !listening) return;
  listen(false);
  if (onSleep) onSleep(); // it loses its place while the phone is locked
});
