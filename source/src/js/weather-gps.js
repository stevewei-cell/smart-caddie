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
    const d = Math.min(15e3 * 2 ** fails++, 12e4);
    tried = Date.now() - 12e4 + d;
    again = setTimeout(() => {
      if (active() && wx.src !== "manual" && age() > 8) weather();
    }, d + 50);
    if (playing) status();
  }
}

/* Battery: nothing runs while the phone is locked or another app is up. GPS runs in short bursts, 15 s apart while
   walking and 30 s when still, instead of all the time. The screen redraws only when something changed. */
let watch = null,
  nextGps = 0,
  stopT = 0,
  still = 0,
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
      still = mv ? 0 : still + 1;
      const first = !gps;
      gpsErr = "";
      if (mv || Math.abs(gps.acc - best.acc) > 8) {
        gps = best;
        if (!drag) render();
      } else gps.acc = best.acc;
      if (first) status();
    } else status();
    nextGps = setTimeout(
      gpsBurst,
      nearGreen() ? GPS_REST_NEAR_MS : still > 2 ? GPS_REST_STILL_MS : GPS_REST_MS,
    );
  };
  watch = navigator.geolocation.watchPosition(
    (p) => {
      const q = { p: [p.coords.latitude, p.coords.longitude], acc: p.coords.accuracy };
      if (!best || q.acc <= best.acc + 3) best = q;
      if (!gps) {
        gps = q;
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
// One careful fix: listen for up to ms and average what comes in, trusting the sharper readings more. Used when a spot matters:
// placing a putt, or standing somewhere to shoot the flag. each(best so far) runs as it settles. Returns null if nothing came.
function gpsFix(ms, each) {
  return new Promise((ok) => {
    if (!navigator.geolocation || !active()) return ok(null);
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
        clearTimeout(timer);
        navigator.geolocation.clearWatch(id);
        const m = L.length ? mean() : null;
        if (m) {
          gps = m;
          gpsErr = "";
        }
        if (!me) nextGps = setTimeout(gpsBurst, GPS_REST_NEAR_MS);
        ok(m);
      };
    id = navigator.geolocation.watchPosition(
      (p) => {
        if (over) return;
        L.push({ p: [p.coords.latitude, p.coords.longitude], acc: Math.max(1, p.coords.accuracy) });
        const m = mean();
        gps = m;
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
  if (!active()) {
    gpsOff();
    clearTimeout(nextGps);
    return;
  }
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
addEventListener("pagehide", () => {
  gpsOff();
  clearTimeout(nextGps);
  clearInterval(tick);
});
