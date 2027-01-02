// pins.js: placing the flag from rangefinder readings, pin sheets (links), and the Pin panel.
// The widest angle at the flag between any two of the spots you shot it from. Opposite sides of the flag (180°) are in line too.
const spread = (R, p) => {
  let w = 0;
  for (const a of R)
    for (const b of R) {
      const t = Math.abs(turn(bear(p, a.o), bear(p, b.o)));
      w = Math.max(w, Math.min(t, 180 - t));
    }
  return w;
};
// ---- where the flag must be, given every rangefinder reading on this hole. Each spot on the green is weighed by how well it fits
// all the distances, allowing for GPS error. Returns the best spot and how far off it could be in its least certain direction.
function cross(R) {
  const G = greenPoly();
  if (!G) return null;
  const g = G.map(xy),
    b = [
      Math.min(...g.map((q) => q[0])),
      Math.max(...g.map((q) => q[0])),
      Math.min(...g.map((q) => q[1])),
      Math.max(...g.map((q) => q[1])),
    ],
    O = R.map((q) => xy(q.o)),
    st = 0.6;
  let W = 0,
    X = 0,
    Y = 0,
    XX = 0,
    YY = 0,
    XY = 0;
  const C = [];
  let top = 1e9;
  for (let x = b[0]; x <= b[1]; x += st)
    for (let y = b[2]; y <= b[3]; y += st) {
      if (
        !inside(
          [y, x],
          g.map((q) => [q[1], q[0]]),
        )
      )
        continue;
      let e = 0;
      R.forEach((q, i) => {
        const m = (Math.hypot(x - O[i][0], y - O[i][1]) * YD - q.d) / q.s;
        e += m * m;
      });
      C.push([x, y, e]);
      if (e < top) top = e;
    }
  if (!C.length) return null;
  for (const [x, y, e] of C) {
    const w = Math.exp(-(e - top) / 2);
    W += w;
    X += w * x;
    Y += w * y;
    XX += w * x * x;
    YY += w * y * y;
    XY += w * x * y;
  }
  X /= W;
  Y /= W;
  const a = XX / W - X * X,
    c = YY / W - Y * Y,
    d = XY / W - X * Y,
    big = (a + c) / 2 + Math.sqrt((a - c) ** 2 / 4 + d * d);
  return { p: ll([X, Y]), pm: Math.sqrt(Math.max(0, big)) * YD, fit: Math.sqrt(top / R.length) };
}
// Pin panel
// #pins=course~2027-01-15~1,31/36,5L;2,... = hole, yards on / the sheet's green depth, yards from the left or right edge
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const sheetOn = () =>
  S.sheet &&
  S.sheet.course === CUR.id &&
  (S.sheet.date === today() || (S.sheet.date === "test" && S.sheet.at === today()))
    ? S.sheet
    : null;
function fromSheet(on, depth, u, side) {
  const G = rim(greenPoly());
  if (!G) return null;
  const A = axis(),
    s0 = sheet(green()),
    k = depth ? s0.depth / depth : 1,
    y = Math.max(1, Math.min(s0.depth - 1, on * k)),
    q = move(green(), A, s0.lo + y, 0),
    X = []; // depth is stretched to fit this map's green
  const a = A * DEG,
    o = xy(q),
    Q = G.map((p) => {
      const z = xy(p),
        dx = (z[0] - o[0]) * YD,
        dy = (z[1] - o[1]) * YD;
      return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
    });
  for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
    const m = Q[i],
      w = Q[j];
    if (m[1] > 0 !== w[1] > 0) X.push(m[0] + ((0 - m[1]) * (w[0] - m[0])) / (w[1] - m[1]));
  }
  X.sort((m, w) => m - w);
  if (X.length < 2) return null;
  const run = side === "R" ? [X[X.length - 2], X[X.length - 1]] : [X[0], X[1]],
    W = run[1] - run[0],
    e = Math.min(1, W / 4),
    x = Math.max(
      run[0] + e,
      Math.min(run[1] - e, side === "R" ? run[1] - u : side === "L" ? run[0] + u : (run[0] + run[1]) / 2),
    );
  return { p: move(q, A, 0, x), off: (!!depth && Math.abs(s0.depth - depth) > Math.max(5, depth * 0.2)) || u > W + 1 };
}
const sheetParts = (t) =>
  /pins=([a-z0-9-]+)~(test|\d{4}-\d\d-\d\d)~([^\s&]+)/i.exec(
    (() => {
      try {
        return decodeURIComponent(t);
      } catch (e) {
        return t;
      }
    })(),
  );
// Needs the sheet's course in memory: takeSheet() sees to that first.
function readSheet(t) {
  const m = sheetParts(t);
  if (!m) return "No pins found in that text.";
  const c = COURSES.find((x) => x.id === m[1]);
  if (!c) return "Those pins are for a course that is not in this app yet.";
  const other = c.id !== CUR.id;
  if ((!COURSE || c.id !== COURSE.id) && !loadCourse(c.id)) return DOWNLOAD_FAILED;
  if (other) {
    // pins for another course: switch to it, as if picked on the start page
    S.shown = { ...S.shown, [c.id]: true };
    S.round = 0;
    S.hole = 0;
    gps = null;
    clearShot();
    S.pins = {};
    S.reads = {};
  }
  const h0 = S.hole,
    pins = {},
    off = [];
  for (const e of m[3].split(";")) {
    const q = /^(\d+),(\d+(?:\.\d+)?)(?:\/(\d+))?,(\d+(?:\.\d+)?)?([LRC])$/i.exec(e);
    if (!q || +q[1] < 1 || +q[1] > N()) continue;
    S.hole = q[1] - 1;
    const x = fromSheet(+q[2], +q[3] || 0, +q[4] || 0, q[5].toUpperCase());
    if (x) {
      pins[S.hole] = x.p;
      if (x.off) off.push(+q[1]);
    }
  }
  S.hole = h0;
  const k = Object.keys(pins).length;
  if (!k) return "No pins could be read from that text.";
  S.sheet = { course: c.id, date: m[2], at: today(), pins, off };
  if (playing && sheetOn()) {
    S.pins = { ...S.pins, ...pins };
    S.reads = {};
    S.chose = {};
    S.hold = {};
    unlock();
    target = null;
    mid = false;
  }
  save();
  return "";
}
function sheetUI(msg) {
  const q = S.sheet && S.sheet.course === CUR.id ? S.sheet : null,
    k = q ? Object.keys(q.pins).length : 0,
    d =
      q && q.date !== "test"
        ? new Date(q.date + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
        : "";
  $("pst").textContent =
    msg ||
    (!q
      ? ""
      : q.date === "test"
        ? `${k} test pins loaded, for today only.`
        : sheetOn()
          ? `${k} pins loaded for today, ${d}.`
          : `${k} pins saved for ${d}. They are only used that day.`) +
      (q && q.off.length
        ? ` Check hole${q.off.length > 1 ? "s" : ""} ${q.off.join(", ")}: the sheet and this map differ there.`
        : "");
  $("pclear").hidden = !q;
}
const takeSheet = (t) => {
  // the pins are placed on the course's map, so fetch that first if it is not in memory
  const m = sheetParts(t),
    c = m && courseEntry(m[1]);
  if (c && !(COURSE && COURSE.id === c.id) && !hasData(c)) {
    sheetUI("Loading the course for these pins…");
    fetchCourse(c.id).then(
      (data) => {
        LOADED = data; // readSheet() puts it in play
        takeSheetNow(t);
      },
      () => (playing ? say(DOWNLOAD_FAILED) : sheetUI(DOWNLOAD_FAILED)),
    );
  } else takeSheetNow(t);
};
const takeSheetNow = (t) => {
  const e = readSheet(t);
  if (playing) {
    render();
    say(
      e ||
        (sheetOn()
          ? `${Object.keys(S.sheet.pins).length} pins placed.`
          : "Those pins are for another day, so they were saved but not placed."),
    );
  } else {
    lobby();
    sheetUI(e);
  }
};
$("ppaste").onclick = async () => {
  let t = "";
  try {
    t = await navigator.clipboard.readText();
  } catch (e) {}
  if (/pins=/.test(t)) {
    $("pbox").hidden = true;
    takeSheet(t);
  } else {
    $("pbox").hidden = false;
    sheetUI(t ? "What you copied has no pins in it. Paste the link here instead." : "Paste the pin link here.");
    $("ptext").value = "";
    $("ptext").focus();
  }
};
$("ptext").addEventListener("input", () => {
  if (/pins=.+~.+~.+/.test($("ptext").value)) {
    $("pbox").hidden = true;
    takeSheet($("ptext").value);
  }
});
$("pclear").onclick = () => {
  S.sheet = null;
  save();
  sheetUI();
};
const hashPins = () => {
  if (!/pins=/.test(location.hash)) return;
  const t = location.hash;
  history.replaceState(null, "", location.pathname + location.search);
  takeSheet(t);
};
addEventListener("hashchange", hashPins);
// The pin D yards from him on the bearing b, or as near as the green allows. Not a reading: only moves the pin.
function setPin(D, b) {
  const q = readings()[0],
    o = q ? q.o : pos(),
    f = fitSpot(D, o);
  if (!f) return false;
  const t = b ?? bear(f.o, flag()),
    A = arc(f.o, D, t);
  if (!A) return false;
  putPin(move(f.o, clampB(t, A), D, 0));
  target = null;
  mid = false;
  sel = null;
  save();
  render();
  return true;
}
function pinUI() {
  const L = readings(),
    last1 = L[L.length - 1],
    h = heldNow(),
    here1 = nearShot(),
    v = String(pdWait != null ? r1(pdWait) : here1 ? r1(here1.d) : h && !h.ref ? r1(h.d) : n(dist(pos(), flag())));
  if ($("pd").value !== v && !pdTyped) $("pd").value = v;
  setHidden($("pdl"), !pinLocked());
  $("pclr").textContent = L.length || pinLocked() ? "Unlock" : "Clear pin";
  setHidden($("pclr"), !L.length && !S.pins[S.hole]);
  $("pinp").classList.toggle("fixed", pinLocked());
  $("ped").textContent = pdChecking
    ? "Checking where you stand, hold still…"
    : !L.length && pinLocked()
      ? `${sheetHeld() ? "Pin locked from the pin sheet" : "Pin locked where you put it"}. Type your rangefinder distance to check it, or Unlock to move it.`
      : !L.length
      ? "Drag the pin to where you see it, or type your rangefinder distance."
      : L.length < 2
        ? `The pin slides along your ${r1(last1.d)}-yard arc. Shoot it again from well off to one side to pin it down. Tap the arc to change it.`
        : `Pin locked from ${r1(L[0].d)} and ${r1(last1.d)}, good to about ${last1.pm} yds.${last1.line ? " Left and right are the least sure." : ""} ${last1.alt ? "It could also be at the white flag: tap it to switch." : "Tap an arc to change it."}`;
  $("ped").classList.toggle("ok", pinLocked());
}
$("slb").onclick = () => {
  S.full = !S.full;
  save();
  render();
  say(S.full ? "Slopes: all" : `Slopes: within ${zoom === "green" ? 10 : 30} yds of your target`);
};
// From the hole view, Pin goes straight to typing the distance, and Done goes back there
let pinFrom = "green";
$("pinb").onclick = () => {
  if (mode === "pin") return $("pdone").onclick();
  pinFrom = zoom;
  zoom = "green";
  mode = "pin";
  shown = "";
  target = null;
  mid = false;
  render();
  if (!S.pins[S.hole]) {
    S.pins = { ...S.pins, [S.hole]: [...green()] };
    save();
  }
  render();
  if (pinFrom === "hole" && !oldTests()) askLaser();
};
$("pdone").onclick = () => {
  mode = "target";
  if (pinFrom === "hole" && zoom === "green") zoom = "hole";
  pinFrom = "green";
  shown = "";
  render();
};
$("pclr").onclick = () => {
  if (readings().length || pinLocked()) return freePin();
  for (const k of ["pins", "numbers"]) {
    const q = { ...S[k] };
    delete q[S.hole];
    S[k] = q;
  }
  mode = "target";
  shown = "";
  save();
  render();
  say("The pin is back in the middle of the green.");
};
$("pd").addEventListener("focus", () => $("pd").select());
let pdTyped = false,
  pdChecking = false, // a careful GPS fix is under way for the number just typed
  pdWait = null; // ...and that number can't be placed until it arrives
$("pd").addEventListener("input", () => {
  pdTyped = true;
});
const pdTake = () => {
  if (!pdTyped) return;
  pdTyped = false;
  const v = parseFloat($("pd").value);
  if (!Number.isFinite(v)) return render();
  shoot(v);
};
// The three numbers under the green, as on the pro shop's pin sheet: yards from the middle, yards on, yards from the nearer side.
function pinByNumbers(on, u, sd) {
  const x = fromSheet(on, 0, Math.max(0, u), sd);
  if (!x) return say("That spot could not be found on this green.");
  S.numbers = { ...S.numbers, [S.hole]: x.p };
  const c = { ...S.chose };
  delete c[S.hole];
  S.chose = c;
  // numbers from a pin sheet, after the laser: if they disagree, he chooses
  if (readings().length) sheetCheck();
  if (!pinAsk) {
    setReads([]);
    putPin(x.p);
    setHold("");
  }
  target = null;
  mid = false;
  sel = null;
  save();
  render();
  if (x.off) say("The green is not that wide there, so the pin went to the edge.");
}
function askPin(what) {
  const s = sheet(flag());
  if (!s) return;
  const set = !!S.pins[S.hole],
    sd = s.left <= s.right ? "L" : "R",
    u = n(Math.min(s.left, s.right)),
    on = n(s.on),
    deep = n(s.depth);
  if (what === "off")
    pad({
      title: "Yards from the middle",
      unit: "− is short of the middle",
      val: set ? n(s.off) : "",
      sign: "-",
      done: (v) => pinByNumbers(v + s.depth / 2, u, sd),
    });
  else if (what === "on" || !set)
    pad({
      title: "Yards on from the front",
      unit: `of ${deep}`,
      val: set ? on : "",
      done: (v) => {
        pinByNumbers(v, set ? u : 0, set ? sd : "C");
        if (!set) askPin("side");
      },
    });
  else
    pad({
      title: "Yards from the side",
      val: u,
      side: sd,
      done: (v, side) => pinByNumbers(s.on, v, side),
    });
}
$("poff").onclick = () => askPin("off");
$("pon").onclick = () => askPin("on");
$("plr").onclick = () => askPin("side");
$("pd").addEventListener("blur", pdTake);
$("pd").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("pd").blur();
});
$("pinp").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  const L = readings(),
    q = nearShot(),
    o = L.length === 1 ? L[0].o : pos(),
    D = L.length === 1 ? L[0].d : dist(o, flag()),
    A = arc(o, D, bear(o, flag()));
  // + and − change the number in the box, which is always from where he stands now. If he shot it from here, that distance changes.
  // From a new spot it becomes a new distance. With none yet, they just move the pin a yard.
  if (t.dataset.y) {
    const d = +t.dataset.y;
    if (q) return takeShot(Math.round(q.d) + d, L.indexOf(q), q.at, true);
    if (!L.length && pinLocked()) return lockedSay();
    const now = Math.round(dist(pos(), flag())) + d;
    return L.length ? shoot(now) : setPin(now);
  }
  if (!t.dataset.t) return;
  if (pinLocked()) return lockedSay();
  if (!A) return;
  // Left and right as on the screen, with the front of the green at the bottom, wherever he stands
  const w = (turn(A[0], A[1]) + 360) % 360,
    across = (a) => {
      const q = move(o, a, D, 0),
        g = green();
      return dist(g, q) * Math.sin(turn(axis(), bear(g, q)) * DEG);
    },
    f = across(A[0]) <= across(A[0] + w) ? +t.dataset.t : 1 - t.dataset.t;
  setPin(D, A[0] + w * f);
});
