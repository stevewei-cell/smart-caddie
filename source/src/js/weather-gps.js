// weather-gps.js: live weather, GPS bursts, and stopping both whenever the page is hidden or on the start page.
const setWx = (o) => {
  wx = { ...wx, ...o, course: COURSE.id };
  S.wx = wx;
  save();
  fields();
  render();
};
let tried = 0,
  fails = 0,
  again = 0;
async function weather() {
  const id = COURSE.id,
    p = COURSE.center;
  clearTimeout(again);
  tried = Date.now();
  $("live").textContent = "Checking…";
  try {
    const ctl = new AbortController(),
      tm = setTimeout(() => ctl.abort(), 12000);
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${p[0].toFixed(3)}&longitude=${p[1].toFixed(3)}&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=mph&temperature_unit=fahrenheit`;
    const res = await fetch(u, { signal: ctl.signal });
    clearTimeout(tm);
    if (!res.ok) throw 0;
    const c = (await res.json()).current;
    if (![c.wind_speed_10m, c.wind_direction_10m, c.temperature_2m].every(Number.isFinite)) throw 0;
    if (id !== COURSE.id) return;
    fails = 0;
    $("live").textContent = "Get live weather";
    setWx({
      speed: c.wind_speed_10m,
      from: c.wind_direction_10m,
      temp: c.temperature_2m,
      gust: c.wind_gusts_10m,
      alt: COURSE.alt,
      src: "live",
      at: Date.now(),
    });
  } catch (e) {
    if (id !== COURSE.id) return;
    $("live").textContent = "Could not reach the weather. Try again";
    const d = Math.min(15e3 * 2 ** fails++, 6e5); // up to 10 minutes apart; a returning signal tries at once
    tried = Date.now() - 12e4 + d;
    again = setTimeout(() => {
      if (active() && wx.src !== "manual" && age() > 8) weather();
    }, d + 50);
    if (playing) status();
  }
}

/* Battery: nothing runs while the phone is locked or another app is up. GPS runs in short bursts, 8 s apart, and nearly
   all the time close to the green. In Low Power Mode it reads once when the app opens and then only when GPS is pressed.
   The screen redraws only when something changed. */
let watch = null,
  nextGps = 0,
  stopT = 0,
  gpsAsked = 0, // when he pressed GPS and the reading is still coming, else 0
  tick = 0;
const active = () => playing && !document.hidden;
function gpsOff() {
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = null;
  clearTimeout(stopT);
}
function gpsBurst() {
  clearTimeout(nextGps);
  if (!active() || me) return;
  if (!navigator.geolocation) {
    gpsErr = "GPS is not available on this page. Use Me to place yourself.";
    status();
    return;
  }
  gpsOff();
  let best = null;
  const t0 = Date.now();
  const done = () => {
    gpsOff();
    if (best) {
      const mv = !gps || dist(gps.p, best.p) > (nearGreen() ? 1 : 3);
      const first = !gps;
      gpsErr = "";
      if (mv || Math.abs(gps.acc - best.acc) > 8) {
        gps = best;
        gps.at = Date.now();
        if (!drag) render();
      } else {
        gps.acc = best.acc;
        gps.at = Date.now();
      }
      if (first) status();
    } else {
      if (!gps && !gpsErr) gpsErr = "No GPS fix yet. Shots start from the tee.";
      status();
    }
    gpsRest();
    gpsLight();
  };
  watch = navigator.geolocation.watchPosition(
    (p) => {
      const q = { p: [p.coords.latitude, p.coords.longitude], acc: p.coords.accuracy };
      if (!best || q.acc <= best.acc + 3) best = q;
      if (!gps) {
        gps = q;
        gps.at = Date.now();
        gpsErr = "";
        if (!drag) render();
      }
      if (q.acc <= GPS_GOOD_M && Date.now() - t0 > 1500) done();
    },
    (e) => {
      if (e.code === 1) {
        gpsErr = "GPS is blocked for this page. Allow location, or use Me to place yourself.";
        gpsOff();
        status();
        return;
      }
      gpsErr = "No GPS fix yet. Shots start from the tee.";
      status();
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
  );
  stopT = setTimeout(done, GPS_BURST_MS);
}
// When to read next: soon near the green, a little later elsewhere, and not until he asks in Low Power Mode.
function gpsRest() {
  clearTimeout(nextGps);
  if (me || lowPower) return;
  nextGps = setTimeout(gpsBurst, nearGreen() ? GPS_REST_NEAR_MS : GPS_REST_MS);
}
// The GPS button: a careful reading now, whatever the schedule.
async function gpsAsk() {
  const mine = (gpsAsked = Date.now()),
    was = gps && gps.at,
    f = await gpsFix(8000, () => {
      if (gpsAsked === mine && !drag && !me) render();
    });
  if (gpsAsked !== mine) return;
  gpsAsked = 0;
  if (f === undefined) return gpsLight(); // something else, such as Putt, took over the reading
  if (me) return gpsLight();
  if (!drag) render();
  if (!f)
    say(gpsErr || (was ? `No new GPS reading. Still using the one from ${ago(was)} ago.` : "No GPS reading yet. Shots start from the tee."));
  else if (!atCourse(f.p)) say("You are not at the course, so shots start from the tee.");
  else if (offHole()) say("You are not on this hole, so shots start from the tee.");
  else say(`GPS updated, good to about ${Math.max(1, n(f.acc * YD))} yds.`);
}
const ago = (t) => {
  const s = Math.max(0, (Date.now() - t) / 1000);
  return s < 60 ? `${Math.floor(s / 5) * 5}s` : `${Math.floor(s / 60)} min`;
};
// What the light says: the color and a word or two. It shows how old the reading behind the numbers is, and whether it was a good one.
function gpsState() {
  if (me || ball) return ["o", "Placed"];
  if (gpsAsked || (!gps && !gpsErr)) return ["p", "Reading"];
  if (!gps) return ["", "No GPS"];
  if (!atCourse(gps.p) || offHole()) return ["y", "From tee"];
  if (gps.acc > GPS_WEAK_M) return ["y", `±${n(gps.acc * YD)} yds`];
  const s = (Date.now() - (gps.at || 0)) / 1000;
  return [s > GPS_OLD_S ? "y" : "g", s < 5 ? "Now" : ago(gps.at)];
}
let lightT = 0;
function gpsLight() {
  const [c, t] = gpsState();
  for (const id of ["gdot", "pinlt", "paddot"]) {
    const k = "dot" + (c ? " " + c : "");
    if ($(id).className !== k) $(id).className = k;
  }
  setText("gtxt", t);
  flushText();
}
/* Low Power Mode. A web page is not told about it, but iPhones draw pages at 30 frames a second instead of 60 while it is on, so the app
   times a few frames. If a phone stops doing that, nothing is found and GPS simply keeps its normal schedule. */
let lowPower = false,
  powerT = 0;
const frameMs = () =>
  new Promise((ok) => {
    const L = [];
    let last = 0;
    const f = (t) => {
      if (document.hidden) return ok(0);
      if (last) L.push(t - last);
      last = t;
      if (L.length < 20) requestAnimationFrame(f);
      else ok(L.sort((a, b) => a - b)[10]);
    };
    requestAnimationFrame(f);
  });
async function checkPower() {
  if (!active() || drag || oldTests()) return;
  const slow = (ms) => ms > 27 && ms < 45;
  let on = slow(await frameMs());
  if (on !== lowPower && active()) {
    await new Promise((ok) => setTimeout(ok, 700));
    if (slow(await frameMs()) !== on || !active()) return; // a busy moment, not the mode
    lowPower = on;
    if (on) {
      clearTimeout(nextGps);
      say("Low Power Mode is on, so GPS reads only when you press GPS.");
    } else {
      say("Low Power Mode is off, so GPS updates by itself again.");
      gpsBurst();
    }
  }
}
// One careful fix: listen for up to ms and average what comes in, trusting the sharper readings more. Used when a spot matters:
// placing a putt, or standing somewhere to shoot the flag. each(best so far) runs as it settles. Returns null if nothing came. Only one
// runs at a time: a new one ends the last, which returns undefined and changes nothing.
let dropFix = null;
function gpsFix(ms, each) {
  return new Promise((ok) => {
    if (!navigator.geolocation || !active()) return ok(null);
    if (dropFix) dropFix();
    gpsOff();
    clearTimeout(nextGps);
    const L = [],
      t0 = Date.now();
    let id = null,
      timer = 0,
      over = false;
    const mean = () => {
        const top = Math.min(...L.map((q) => q.acc)),
          K = L.filter((q) => q.acc <= top * 1.6);
        let w = 0,
          a = 0,
          b = 0;
        for (const q of K) {
          const k = 1 / q.acc ** 2;
          w += k;
          a += k * q.p[0];
          b += k * q.p[1];
        }
        return { p: [a / w, b / w], acc: top }; // GPS errors drift slowly, so averaging is not claimed to sharpen acc
      },
      done = () => {
        if (over) return;
        over = true;
        dropFix = null;
        clearTimeout(timer);
        navigator.geolocation.clearWatch(id);
        const m = L.length ? mean() : null;
        if (m) {
          gps = m;
          gps.at = Date.now();
          gpsErr = "";
        }
        gpsRest();
        gpsLight();
        ok(m);
      };
    dropFix = () => {
      over = true;
      dropFix = null;
      clearTimeout(timer);
      navigator.geolocation.clearWatch(id);
      ok(undefined);
    };
    id = navigator.geolocation.watchPosition(
      (p) => {
        if (over) return;
        L.push({ p: [p.coords.latitude, p.coords.longitude], acc: Math.max(1, p.coords.accuracy) });
        const m = mean();
        gps = m;
        gps.at = Date.now();
        gpsErr = "";
        if (each) each(m);
        if (L.length >= 4 && m.acc <= GPS_GOOD_M && Date.now() - t0 > 2500) done();
      },
      (e) => {
        if (e.code === 1) done();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
    timer = setTimeout(done, ms);
  });
}
function wake() {
  clearInterval(tick);
  seen.k = "";
  clearInterval(lightT);
  clearInterval(powerT);
  if (!active()) {
    if (dropFix) dropFix();
    gpsOff();
    clearTimeout(nextGps);
    gpsAsked = 0;
    return;
  }
  lightT = setInterval(gpsLight, 2500);
  powerT = setInterval(checkPower, 30000);
  setTimeout(checkPower, 1200);
  const w = () => {
    if ((wx.src !== "manual" && age() > 8 && Date.now() - tried > 12e4) || (wx.src === "manual" && age() > 180))
      weather();
    else status();
  };
  w();
  tick = setInterval(w, STATUS_TICK_MS);
  gpsBurst();
}
document.addEventListener("visibilitychange", wake);
addEventListener("online", () => {
  if (fails && active() && wx.src !== "manual") weather();
});
addEventListener("pagehide", () => {
  if (dropFix) dropFix();
  gpsOff();
  clearTimeout(nextGps);
  clearInterval(tick);
});
