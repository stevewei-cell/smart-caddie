// pins.js: placing the flag from rangefinder readings, pin sheets (links), and the Pin panel.
// Put the flag D yards away. The flag must be on the green, so if GPS disagrees by a little, your spot moves instead of the flag.
// from = where he stands; hold = he gave this number, so it stays until he unlocks it
function setPin(D, b, { from, hold = true } = {}) {
  const h = heldNow(),
    o0 = from || (h ? (h.kind === "you" ? h.p : h.base) : base()),
    F = frontBack(o0, green());
  if (!F || !(D >= 5)) return false;
  const V = greenPoly().map((q) => dist(o0, q)),
    lo = Math.min(...V) + 1.5,
    hi = Math.max(...V) - 1.5,
    miss = D < lo ? D - lo : D > hi ? D - hi : 0;
  if (Math.abs(miss) > 20) return false;
  const o = miss ? move(o0, bear(o0, green()), -miss, 0) : o0,
    t = b ?? bear(o, flag()),
    A = arc(o, D, t);
  if (!A) return false;
  S.pins = { ...S.pins, [S.hole]: move(o, clampB(t, A), D, 0) };
  if (hold) setLock({ hole: S.hole, kind: "pin", d: D, base: base(), p: o });
  else pinMoved();
  mid = false;
  target = null;
  sel = null;
  save();
  return { miss };
}
function reading(D) {
  // a distance typed from your rangefinder: remember it with where you stood, and cross it with earlier ones
  const o = stood(),
    s = Math.hypot(1, me ? 4 : here() ? Math.max(2.5, (gps.acc * YD) / 1.5) : 5),
    L = (S.reads[S.hole] || []).filter((q) => dist(q.o, o) > 15).slice(-3),
    A = [...L, { o, d: D, s }];
  const x = setPin(D, undefined, { from: o });
  if (!x) return x;
  S.reads = { ...S.reads, [S.hole]: A };
  let c = null;
  if (L.length) {
    c = cross(A);
    // use the best spot whatever its accuracy, and say how good it is and what limits it
    if (c && c.fit < 2.2) {
      const y = setPin(D, bear(pos(), c.p), { from: o });
      if (y) {
        c.used = true;
        A[A.length - 1].pm = c.pm;
        A[A.length - 1].res = c.pm <= PM ? "" : spread(A, c.p) < LINE_DEG ? "line" : "gps";
      }
    } else if (c && c.fit >= 2.2) c.bad = true;
    if (!(c && c.used)) A[A.length - 1].res = c && c.bad ? "bad" : "line";
    if (c) c.res = A[A.length - 1].res;
  }
  save();
  return { ...x, c };
}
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
const LIMIT = {
  line: " Your spots were nearly in line, so left and right are the least sure.",
  gps: " GPS is weak here, which limits it.",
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
  const G = greenPoly();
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
const pinAt = (D, b, typed, hold) => {
  const h = heldNow(),
    x = typed ? reading(D) : setPin(D, b, { hold: hold || (!!h && h.kind === "pin") });
  if (x && !typed) {
    const L = S.reads[S.hole];
    if (L && L.length && L[L.length - 1].pm) {
      L[L.length - 1].slid = true;
      save();
    }
  }
  if (!x) say(`${n(D)} yds doesn't reach this green from here. Check the number and the hole.`);
  else if (x.c && x.c.used) {
    say(
      `Placed from ${S.reads[S.hole].length} readings, good to about ${Math.max(2, Math.ceil(x.c.pm))} yds.${LIMIT[x.c.res] || ""} Slide it if you see better.`,
    );
  } else if (x.c && x.c.bad)
    say("These distances don't agree with each other. Check the numbers, or clear the pin and start again.");
  else if (x.c) say("Your spots are too nearly in line to tell left from right. Shoot again from farther to the side.");
  else if (Math.abs(x.miss) >= 3) say(`GPS was about ${n(Math.abs(x.miss))} yds off, so your spot moved to match.`);
  render();
  return x;
};
const FA = () => Math.atan(S.finger / S.arm) / DEG;
function pinUI() {
  const o = pos(),
    p = flag(),
    D = dist(o, p),
    b = bear(o, p),
    E2 = sides(o),
    h = heldNow();
  // the number he typed, exactly, for as long as it is locked. Otherwise the live distance
  const v = String(h && !h.ref ? r1(h.d) : n(D));
  if ($("pd").value !== v && !pdTyped) $("pd").value = v;
  setHidden($("pdl"), !(h && !h.ref));
  $("pclr").textContent = h ? "Unlock" : "Clear pin";
  setHidden($("pclr"), !h && !S.pins[S.hole]);
  $("pside")
    .querySelectorAll("button")
    .forEach((e) => e.setAttribute("aria-pressed", +e.dataset.s === side));
  $("pinp").classList.toggle("near", (turn(E2[0], E2[1]) + 360) % 360 > 35);
  const f = n((Math.abs(turn(side < 0 ? E2[0] : E2[1], b)) / FA()) * 2) / 2;
  $("pf").textContent = f % 1 ? (f > 1 ? Math.floor(f) : "") + "½" : f;
  $("pf").dataset.v = f;
  const R = S.reads[S.hole] || [],
    z = R[R.length - 1],
    mv = z ? dist(z.o, stood()) : 0;
  const q = !z
    ? ""
    : z.pm
      ? z.slid
        ? `Placed from ${R.length} readings, then moved by you.`
        : `Placed from ${R.length} readings, good to about ${Math.max(2, Math.ceil(z.pm))} yds.${LIMIT[z.res] || ""}`
      : z.res === "bad"
        ? "Your distances don't agree. Check the numbers, or clear the pin and start again."
        : z.res === "line"
          ? "Not placed yet: your spots are too nearly in line. Shoot again from farther to the side."
          : "1 reading so far. Shoot again from well off to one side to place it.";
  $("ped").textContent = pdChecking
    ? "Placed. Checking where you stand, hold still…"
    : !z
    ? "Drag the pin to where you see it, or type your rangefinder distance."
    : mv > 15
      ? z.pm
        ? q + " Shoot again from here to double-check it."
        : `You have moved ${n(mv)} yds. Shoot the pin again and type it to cross-check.`
      : q;
  $("ped").classList.toggle("ok", !!(z && z.pm && !z.slid));
}
$("slb").onclick = () => {
  S.full = !S.full;
  save();
  render();
  say(S.full ? "Slopes: all" : `Slopes: within ${zoom === "green" ? 10 : 30} yds of your target`);
};
$("pinb").onclick = () => {
  if (mode === "pin") {
    mode = "target";
    render();
    return;
  }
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
};
$("pdone").onclick = () => {
  mode = "target";
  shown = "";
  render();
};
$("pclr").onclick = () => {
  if (heldNow()) return letGo();
  const q = { ...S.pins };
  delete q[S.hole];
  S.pins = q;
  {
    const w = { ...S.reads };
    delete w[S.hole];
    S.reads = w;
  }
  unlock();
  mode = "target";
  shown = "";
  save();
  render();
  say("Flag is back in the middle of the green.");
};
$("pd").addEventListener("focus", () => $("pd").select());
let pdTyped = false,
  pdChecking = false;
$("pd").addEventListener("input", () => {
  pdTyped = true;
});
const pdTake = () => {
  if (!pdTyped) return;
  pdTyped = false;
  const v = parseFloat($("pd").value);
  if (!Number.isFinite(v)) return render();
  // The number counts at once. Where he stands matters too, so a careful GPS fix follows and the pin is placed again from there; the
  // number itself never changes.
  const before = [S.pins, S.reads, lock],
    put = () => {
      const x = pinAt(v, null, true);
      // GPS must be well out: he trusts the rangefinder, so keep the pin and move him
      if (!x && Math.abs(dist(stood(), flag()) - v) < 80) {
        setLock({ hole: S.hole, kind: "you", d: v, base: base(), p: move(flag(), bear(flag(), base()), v, 0) });
        say("GPS looks well out, so the pin stayed and your spot moved to match.");
      }
      render();
    };
  const stay = me || !here() || oldTests();
  put();
  if (stay) return;
  const hole = S.hole,
    mine = lock;
  pdChecking = true;
  pinUI();
  gpsFix(6000).then((f) => {
    pdChecking = false;
    if (f && mine && lock === mine && S.hole === hole && !drag) {
      S.pins = before[0];
      S.reads = before[1];
      setLock(before[2] && before[2].kind === "pin" && dist(f.p, before[2].base) > 10 ? null : before[2]);
      put();
    } else if (playing) render();
  });
};
// The three numbers under the green, as on the pro shop's pin sheet: yards from the middle, yards on, yards from the nearer side.
function pinByNumbers(on, u, sd) {
  const x = fromSheet(on, 0, Math.max(0, u), sd);
  if (!x) return say("That spot could not be found on this green.");
  S.pins = { ...S.pins, [S.hole]: x.p };
  S.reads = { ...S.reads, [S.hole]: [] };
  unlock();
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
  const o = pos(),
    D = dist(o, flag()),
    A = arc(o, D, bear(o, flag()));
  if (t.dataset.y) pinAt(Math.round(D) + +t.dataset.y, null, false, true);
  else if (t.dataset.t && A) pinAt(D, A[0] + ((turn(A[0], A[1]) + 360) % 360) * t.dataset.t);
  else if (t.dataset.s) {
    side = +t.dataset.s;
    render();
  } else if (t.dataset.f && A) {
    const v = Math.max(0, +$("pf").dataset.v + +t.dataset.f),
      E2 = sides(o);
    pinAt(D, side < 0 ? E2[0] + v * FA() : E2[1] - v * FA());
  }
});
