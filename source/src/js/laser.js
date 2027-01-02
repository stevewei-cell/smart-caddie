// laser.js: placing the pin with the rangefinder.
// A typed distance belongs to the pin and to the spot it was shot from, so it is an arc on the green. He walks on freely.
//   one arc:  the pin slides along it
//   two arcs: the pin is where they cross, and is locked until he unlocks it. A third distance replaces the older one.
// S.reads[hole] = up to two { id, at: where he stood, o: the middle of the arc, d: yards, s: how sure, pm/line/gap/alt on the newest }
// S.numbers[hole] = a pin typed from a pin sheet; S.chose[hole] = true once he has settled laser or sheet on this hole
const SAME_SPOT = 10, // yards: typed again from this close, it corrects the earlier distance
  FITS = 5, // yards the laser and the pin sheet may differ before he is asked
  MISS_MAX = 8; // yards two arcs may miss each other before the new one is refused
const readings = () => S.reads[S.hole] || [],
  // from the pin sheet and not moved or unlocked since
  sheetHeld = () => !readings().length && !oldTests() && !S.hold[S.hole] && !!sheetPin() && !!S.pins[S.hole] && dist(flag(), sheetPin()) < 0.3,
  pinLocked = () => readings().length > 1 || S.hold[S.hole] === "hand" || sheetHeld(),
  setHold = (v) => {
    const q = { ...S.hold };
    if (v) q[S.hole] = v;
    else delete q[S.hole];
    S.hold = q;
  },
  setReads = (L) => {
    S.reads = { ...S.reads, [S.hole]: L };
  },
  putPin = (p) => {
    S.pins = { ...S.pins, [S.hole]: p };
    pinMoved();
  },
  shotFrom = () => {
    const h = heldNow();
    return h ? h.p : base();
  },
  // still standing where he shot one of them? Then the number he typed is the one to show, however GPS wobbles
  nearShot = () => {
    const b = base(),
      L = readings();
    for (let i = L.length - 1; i >= 0; i--) if (dist(b, L[i].at) < (me ? 0.5 : SAME_SPOT)) return L[i];
    return null;
  },
  sheetPin = () => S.numbers[S.hole] || (sheetOn() ? sheetOn().pins[S.hole] : null) || null;
let pinAsk = null; // { hole, text } while he has to choose between the laser and the pin sheet
// The pin must be on the green. If the distance falls a little outside it, GPS is out, so the spot he shot from moves instead.
function fitSpot(D, at) {
  const G = greenPoly();
  if (!G || !(D >= 5)) return null;
  const V = G.map((q) => dist(at, q)),
    lo = Math.min(...V) + 1.5,
    hi = Math.max(...V) - 1.5,
    miss = D < lo ? D - lo : D > hi ? D - hi : 0;
  if (Math.abs(miss) > 20) return null;
  return { o: miss ? move(at, bear(at, green()), -miss, 0) : at, miss };
}
// Where two arcs cross, on the green or just off its edge
function crossings(a, b) {
  const A = xy(a.o),
    B = xy(b.o),
    R = a.d / YD,
    r = b.d / YD,
    dx = B[0] - A[0],
    dy = B[1] - A[1],
    L = Math.hypot(dx, dy);
  if (L < 1 || L > R + r || L < Math.abs(R - r)) return [];
  const x = (L * L + R * R - r * r) / (2 * L),
    y = Math.sqrt(Math.max(0, R * R - x * x));
  return [1, -1]
    .map((s) => ll([A[0] + (x * dx - s * y * dy) / L, A[1] + (x * dy + s * y * dx) / L]))
    .filter((p) => dist(p, onGreen(p)) < 3);
}
// Put the pin where the arcs say. Returns null, or { bad: yards } when two arcs miss each other by too much.
function solvePin() {
  const L = readings(),
    q = L[L.length - 1],
    near = sheetPin() || flag();
  if (!q) return null;
  for (const k of ["pm", "line", "gap", "alt"]) delete q[k];
  if (L.length === 1) {
    const b = bear(q.o, flag()),
      A = arc(q.o, q.d, b);
    if (A) putPin(move(q.o, clampB(b, A), q.d, 0));
    return null;
  }
  const X = crossings(L[0], q).sort((a, b) => dist(a, near) - dist(b, near)),
    c = cross(L);
  let p = X[0];
  if (!p) {
    if (!c) return { bad: 99 };
    const gap = Math.max(...L.map((r) => Math.abs(dist(r.o, c.p) - r.d)));
    if (gap > MISS_MAX) return { bad: gap };
    p = c.p;
    q.gap = gap;
  }
  q.pm = c ? Math.max(2, Math.ceil(c.pm)) : 5;
  q.line = spread(L, p) < LINE_DEG;
  q.alt = X[1] && dist(X[1], p) > 4 ? X[1] : null;
  putPin(p);
  return null;
}
// A distance from the rangefinder. slot = the arc he tapped to replace; spot = where from, if not where he stands now.
// Returns false when it can't reach this green from there.
function takeShot(D, slot, spot, quietly) {
  const old = readings(),
    was = slot == null ? null : old[slot];
  let at = spot || shotFrom();
  if (was && dist(was.at, at) < SAME_SPOT) at = was.at; // the same shot, typed again
  const f = fitSpot(D, at);
  if (!f) return false;
  const q = { id: Date.now(), at, o: f.o, d: D, s: Math.hypot(1, me ? 4 : here() ? Math.max(2.5, (gps.acc * YD) / 1.5) : 5) },
    L = old.filter((r, i) => i !== slot && dist(r.at, at) > SAME_SPOT).map((r) => ({ ...r })),
    pin0 = S.pins;
  setReads([...L, q].slice(-2));
  const hold0 = S.hold;
  setHold("");
  const x = solvePin();
  target = null;
  mid = false;
  sel = null;
  if (x) {
    setReads(old);
    S.pins = pin0;
    S.hold = hold0;
    save();
    render();
    say(`That misses your other arc by ${n(Math.min(x.bad, 99))} yds, so it was not used. Check the number, or shoot it again.`);
    return true;
  }
  sheetCheck();
  save();
  render();
  tellShot(quietly);
  return true;
}
function shotText() {
  const L = readings(),
    q = L[L.length - 1],
    fits = sheetPin() ? " It agrees with the pin sheet." : "";
  if (!q) return "";
  if (L.length < 2) return `The pin is on your ${r1(q.d)}-yard arc.${fits || " Shoot it again from well off to one side to pin it down."}`;
  return `Pin locked from ${r1(L[0].d)} and ${r1(q.d)}, good to about ${q.pm} yds.${q.gap ? " The arcs don't quite meet, so it is at the closest point." : ""}${q.line ? " Your two spots were nearly in line with it, so left and right are the least sure." : ""}${fits}`;
}
// The Pin screen already says all this at the top, unless there is a pin sheet to agree with or the arcs did not quite meet
function tellShot(quietly) {
  const q = readings()[readings().length - 1];
  if (!quietly && !pinAsk && q && (mode !== "pin" || sheetPin() || q.gap || q.line)) say(shotText());
}
// Does the laser agree with the pin sheet? If not, he chooses.
function sheetCheck() {
  const p = sheetPin(),
    L = readings(),
    q = L[L.length - 1];
  pinAsk = null;
  if (!p || !q || S.chose[S.hole]) return;
  const gap = L.length > 1 ? dist(flag(), p) : Math.abs(dist(q.o, p) - q.d),
    slack = Math.max(FITS, L.length > 1 ? q.pm + 1 : !me && here() ? gps.acc * YD + 1 : FITS);
  if (gap <= slack) return;
  pinAsk = {
    hole: S.hole,
    text:
      L.length > 1
        ? `Your laser puts the pin ${n(gap)} yards from where the pin sheet has it.`
        : `You shot ${r1(q.d)}, but the pin sheet's pin is ${n(dist(q.o, p))} from there.`,
  };
}
function choosePin(laser) {
  pinAsk = null;
  if (laser) S.chose = { ...S.chose, [S.hole]: true };
  else {
    setReads([]);
    putPin(sheetPin());
    setHold("");
  }
  save();
  render();
  say(laser ? shotText() : "Using the pin sheet. Your laser arcs are cleared.");
}
function freePin() {
  setReads([]);
  setHold(sheetPin() ? "free" : "");
  const c = { ...S.chose };
  delete c[S.hole];
  S.chose = c;
  pinAsk = null;
  save();
  render();
  say("Pin unlocked. It stays there until you move it.");
}
const lockedSay = () =>
  say(
    readings().length > 1
      ? `The pin is locked by your two distances. ${putting ? "Tap its padlock" : "Tap Unlock"} to move it freely, or tap an arc to change it.`
      : `The pin is locked ${sheetHeld() ? "from the pin sheet" : "where you put it"}. ${putting ? "Tap its padlock" : "Tap Unlock"} to move it.`,
  );
// Slide the pin to q: along its arc if it has one, otherwise anywhere on the green. False when it is locked.
function slidePin(q) {
  const L = readings();
  if (pinLocked()) return false;
  if (L.length) {
    const w = bear(L[0].o, q),
      A = arc(L[0].o, L[0].d, w);
    if (A) putPin(move(L[0].o, clampB(w, A), L[0].d, 0));
  } else putPin(onGreen(q));
  return true;
}
// Type the rangefinder's distance to the pin
function askLaser() {
  const q = nearShot();
  pad({
    title: "You to the pin, yards",
    unit: q ? "shot from here" : me ? "from your spot" : "GPS",
    val: q ? r1(q.d) : n(dist(pos(), flag())),
    gps: true,
    ok: "Enter",
    done: (v) => shoot(v),
  });
}
// Tap an arc in the Pin screen: change that distance, or shoot it afresh from where he is now
function askArc(i) {
  const q = readings()[i];
  if (!q) return;
  const same = dist(q.at, shotFrom()) < SAME_SPOT;
  pad({
    title: "Replace this distance",
    unit: same ? "yds, same spot" : "yds, from where you are",
    val: r1(q.d),
    ok: "Replace it",
    gps: !same,
    clear: "Remove this arc",
    done: (v) => {
      if (v == null) {
        setReads(readings().filter((r, j) => j !== i));
        solvePin();
        sheetCheck();
        save();
        return render();
      }
      shoot(v, i);
    },
  });
}
// The number counts at once. Where he stands matters too, so a careful GPS fix follows and the arc is redrawn from there.
function shoot(v, slot) {
  const old = slot == null ? null : readings()[slot],
    settled = me || heldNow() || !here() || oldTests() || (old && dist(old.at, shotFrom()) < SAME_SPOT),
    done = takeShot(v, slot, null, !settled);
  const fail = () => {
    // GPS must be well out. He trusts the rangefinder, so the pin stays and he moves
    if (S.pins[S.hole] && Math.abs(dist(shotFrom(), flag()) - v) < 80) {
      setLock({ hole: S.hole, d: v, base: base(), p: move(flag(), bear(flag(), base()), v, 0) });
      save();
      render();
      say("GPS looks well out, so the pin stayed and your spot moved to match.");
    } else {
      render();
      say(`${r1(v)} yds doesn't reach this green from here. Check the number and the hole.`);
    }
  };
  if (settled) return done || fail();
  const hole = S.hole,
    mine = done ? readings()[readings().length - 1] : null;
  pdWait = done ? null : v;
  pdChecking = true;
  render();
  gpsFix(6000).then((f) => {
    pdChecking = false;
    pdWait = null;
    const L = readings(),
      k = mine ? L.findIndex((r) => r.id === mine.id && r.d === v) : -1;
    if (!playing || S.hole !== hole) return;
    if (mine && k < 0) return render(); // changed or cleared meanwhile
    if (f && !me && dist(f.p, mine ? mine.at : base()) < 60) {
      if (mine) setReads(L.filter((r, i) => i !== k));
      if (takeShot(v, null, f.p)) return;
      if (mine) setReads(L);
    }
    if (mine) {
      solvePin();
      sheetCheck();
      save();
      render();
      tellShot();
    } else fail();
  });
}
// ---- drawing
let arcTags = []; // where the yardage tags are on the map, for tapping: [x, y, which arc]
function arcMarks(P, k, W, Q, TOP, BOT) {
  let o = "";
  arcTags = [];
  readings().forEach((q, i, L) => {
    const E2 = sides(q.o),
      pad8 = Math.min(40, 7 / q.d / DEG),
      w = ((turn(E2[0], E2[1]) + 360) % 360) + 2 * pad8,
      pts = [];
    for (let j = 0; j <= 60; j++) pts.push(P(move(q.o, E2[0] - pad8 + (w * j) / 60, q.d, 0)));
    const d = pts.map(J).join("L"),
      on = pts.filter((a) => a[0] > 22 && a[0] < W - 22 && a[1] > TOP + 4 && a[1] < Q - BOT - 4),
      f = P(flag()),
      clear = on.filter((a) => Math.hypot(a[0] - f[0], a[1] - f[1]) > 42), // not on top of the flag
      t = clear.length ? (i ? clear[clear.length - 1] : clear[0]) : null,
      faint = L.length > 1 && !i ? 0.75 : 1;
    o += `<g class="arc" opacity="${faint}"><path d="M${d}" fill="none" stroke="#0b1f26" stroke-opacity=".7" stroke-width="5" stroke-dasharray="7 7"/><path d="M${d}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="7 7"/></g>`;
    if (t) {
      const s = r1(q.d),
        hw = s.length * 4.6 + 9;
      arcTags.push([t[0], t[1], i]);
      o += `<g class="arctag"><rect x="${t[0] - hw}" y="${t[1] - 12}" width="${2 * hw}" height="24" rx="7" fill="#fff" stroke="#0b1f26" stroke-width="1.5"/><text x="${t[0]}" y="${t[1] + 5.5}" text-anchor="middle" font-size="16" font-weight="800" fill="#0a3d4a">${s}</text></g>`;
    }
  });
  return o;
}
const ghostFlag = (x, y, t) =>
  `<g class="ghost" opacity=".8"><circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#0b1f26" stroke-width="1.5"/><path d="M${x} ${y}V${y - 30}" stroke="#0b1f26" stroke-width="2"/><path d="M${x} ${y - 30}l18 6-18 6z" fill="#fff" stroke="#0b1f26" stroke-width="1.5"/>${t ? `<text x="${x}" y="${y + 20}" text-anchor="middle" font-size="13" font-weight="800" fill="#0b1f26" stroke="#fff" stroke-width="3.5" paint-order="stroke">${t}</text>` : ""}</g>`;
// What a tap in the Pin screen landed on: the other crossing, a yardage tag, or an arc away from the flag
function tapArc(e) {
  const L = readings(),
    q = L[L.length - 1],
    b = $("map").getBoundingClientRect(),
    x = e.clientX - b.left,
    y = e.clientY - b.top,
    px = (p) => {
      const a = wrap(p, view.v);
      return [(a[0] - view.x0) / view.k, (a[1] - view.y0) / view.k];
    },
    far = (a) => Math.hypot(a[0] - x, a[1] - y);
  if (!q) return false;
  const tag = arcTags.map((t) => [far(t), t[2]]).sort((a, c) => a[0] - c[0])[0];
  if (tag && tag[0] < 26) {
    askArc(tag[1]);
    return true;
  }
  if (q.alt && far(px(q.alt)) < 26) {
    const p = flag();
    putPin(q.alt);
    q.alt = p;
    sheetCheck();
    save();
    render();
    return true;
  }
  if (far(px(flag())) < 26) return false;
  const p = at(e),
    hit = L.map((r, i) => [Math.abs(dist(p, r.o) - r.d) / YD / view.k, i]).sort((a, c) => a[0] - c[0])[0];
  if (hit[0] > 16) return false;
  askArc(hit[1]);
  return true;
}
function askUI() {
  const on = !!pinAsk && pinAsk.hole === S.hole && putting !== "read" && (mode === "pin" || zoom === "green");
  setHidden($("askb"), !on);
  if (on) setText("askt", pinAsk.text + " Which one?");
}
$("asklaser").onclick = () => choosePin(true);
$("asksheet").onclick = () => choosePin(false);
