// cards.js: render() fills the header, the suggestion card and the Plays like sheet, then draws the map. status() is the cheap part.
// The club for the following shot. Between two clubs, the longer one. No driver, so the longest fairway wood is the limit.
function after(p) {
  const g = goal(),
    D = dist(p, g),
    G = greenPoly();
  if (G && inside(p, G)) return "";
  if (D < 20) return "short game";
  const c = cond(bear(p, g), p, g),
    L = bag()
      .filter((x) => !isDriver(x))
      .map((x) => ({ x, f: sim(x, c).fin }))
      .sort((a, b) => a.f - b.f);
  if (!L.length) return "";
  return swing((L.find((q) => q.f >= D - 1) || L[L.length - 1]).x);
}
const press = (id, val) =>
  document.querySelectorAll("#" + id + " button").forEach((b) => setAttr(b, "aria-pressed", b.dataset.v === val));
const row = (a, b) => `<div class="row"><span>${a}</span><b>${b}</b></div>`,
  esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const sg = (x) => {
  const r = n(x);
  return r ? `${yds(Math.abs(r))} ${r > 0 ? "longer" : "shorter"}` : "no change";
};
const age = () => (Date.now() - wx.at) / 6e4;
let toastAct = null,
  opts = "",
  seen = { k: "", at: 0 }; // the wrong-hole note shows for 8 seconds, and again when you wake the phone
function render() {
  if (!playing) return;
  // While something is dragged the Plays like sheet cannot be open, so its numbers wait for the drag to end.
  const quick = (quickNow = !!drag && !$("dPL").open),
    h = H(),
    r = solve(false, quick),
    sug = sel ? solve(true, quick) : r,
    T = S.tour;
  if (r.c && !oldTests()) r.smart = quick ? last && last.smart : smartTarget(r);
  last = r;
  if (sug.auto) r.auto = sug.auto;
  {
    const k = strokes(playing18(tee()), h.hcp);
    setHTML("hn", `Hole ${S.hole + 1}${k ? ` <em>${k > 0 ? `${k} stroke${k > 1 ? "s" : ""}` : "give 1"}</em>` : ""}`);
  }
  setHTML("hp", `<i style="background:${esc(tee().color)}"></i>${tee().yards[S.hole]} yds · Par ${h.par} · HCP ${h.hcp}`);
  setAttr($("mT"), "aria-pressed", mode === "target");
  setAttr($("mM"), "aria-pressed", mode === "me");
  setAttr($("mB"), "aria-pressed", mode === "ball");
  {
    const on = S.arrows && !T && (FB.length > 0 || !!patch());
    setHidden($("slb"), !on);
    setAttr($("slb"), "aria-pressed", S.full);
    $("pinb").classList.toggle("mv", on);
  }
  setHidden($("pinb"), (zoom !== "green" && oldTests()) || mode === "find");
  $("app").classList.toggle("pinning", mode === "pin");
  setAttr($("pinb"), "aria-pressed", mode === "pin");
  setHidden($("pinp"), mode !== "pin");
  setHidden($("ped"), mode !== "pin");
  if (mode === "pin") pinUI();
  setText("dist", n(r.D ?? r.dg));
  const nearG = r.t && dist(r.t, r.g) < 30,
    F = frontBack(r.p, r.g);
  const pinOff = S.pins[S.hole] && r.t && dist(r.t, flag()) > 1.5;
  const h0 = heldNow(),
    // is the number on show the one he typed?
    shot0 = h0 ? null : nearShot(),
    typed0 = h0 || shot0,
    mine0 = !!typed0 && !r.ong && !!r.t && Math.abs(r.D - typed0.d) < 0.6 && dist(r.t, h0 ? heldTo(h0) : flag()) < 1.5;
  distCell(mine0, (mine0 && dist(r.t, flag()) < 1.5 ? "To pin" : "To target"));
  if (mine0) setText("dist", r1(typed0.d));
  if (h0) setHidden($("dlk"), false); // his spot is held, even while the number shown is for something else
  setText("fb", nearG
    ? F
      ? `F ${n(F[0])} · ${pinOff && !mine0 ? `Pin ${n(dist(r.p, flag()))}` : `M ${n(dist(r.p, green()))}`} · B ${n(F[1])}`
      : "On the green"
    : `${n(r.dg)} to ${S.pins[S.hole] && !mid ? "pin" : "green"}`);
  const w = r.t && !r.close && dist(r.t, r.g) < 30 ? (r.w !== undefined ? r.w : safeWindow(r.p, r.t)) : null;
  // the same two numbers as they play, beside the plays-like distance
  const adj = w && r.c && r.PL ? [n(playsAt(r.p, r.t, w.cover)), n(playsAt(r.p, r.t, w.max))] : null;
  // Max above, Cover below, beside the distance. Bold when trouble sets the number; otherwise it is just the edge of the green.
  const cmx = (k, x, on) => (w && x != null ? `<small>${k}</small>${on ? "<b>" : "<i>"}${n(x)}${on ? "</b>" : "</i>"}` : "");
  setHTML("mx", cmx("Max", w && w.max, w && w.long));
  setHTML("cv", cmx("Cover", w && w.cover, w && w.short));
  setHTML("mx2", adj ? cmx("Max", adj[1], w.long) : "");
  setHTML("cv2", adj ? cmx("Cover", adj[0], w.short) : "");
  const both = (x, i) => (adj && adj[i] !== n(x) ? `${n(x)}, plays ${adj[i]}` : n(x));
  sheetHTML("win", w
    ? "<h3>Safe window</h3>" +
      (adj ? row("Total adjustment to your target", sg(n(r.PL) - n(r.D))) : "") +
      row(
        w.short === "false front"
          ? "Cover: carry past the false front"
          : w.short === "tier step"
            ? "Cover: reach the pin's tier"
            : w.short
              ? `Cover: carry the ${w.short} short`
              : "Cover: front of the green",
        both(w.cover, 0),
      ) +
      row(
        w.long === "tier step"
          ? "Max: stay on the pin's tier"
          : w.long
            ? `Max: stop before the ${w.long} long`
            : "Max: back of the green",
        both(w.max, 1),
      ) +
      `<p class="m">${w.tight ? "Too tight to fit a club safely, so the suggestion is for the target only." : `The suggested club keeps ${PAD} yards clear of trouble where it can.`} Counts mapped sand and water within ${SIDE} yards of your line, plus false fronts and tier steps on greens with a close-up survey. Tiers count once the pin is set. Check a close carry with your rangefinder.</p>`
    : "");
  $("plbox").style.visibility = T ? "hidden" : "";
  setHidden($("sugg"), T || r.none || mode === "pin");
  setText("pl", r.PL ? n(r.PL) : "–");
  const al = r.c ? r.c.along : 0,
    cr = r.c ? r.c.cross : 0,
    parts = [
      Math.abs(al) >= 1 && `${n(Math.abs(al))} mph ${al > 0 ? "helping" : "hurting"}`,
      Math.abs(cr) >= 1 && `${n(Math.abs(cr))} mph pushing ${cr > 0 ? "right" : "left"}`,
    ].filter(Boolean);
  setText("plw", wx.src === "none"
      ? "No wind info"
      : r.PL
        ? n(r.PL) - n(r.D)
          ? `${Math.abs(n(r.PL) - n(r.D))} ${r.PL > r.D ? "longer" : "shorter"}`
          : "Same as actual"
        : "\u00a0");
  setText("plh", r.PL ? `${n(r.D)} plays like ${n(r.PL)}` : "Plays like");
  if (!r.c) {
    sheetHTML("brk", "");
    sheetHTML("aimb", "");
    sheetHTML("alts", "");
    setText("sl", r.green ? "On the green" : "Suggested club");
    setText("sg", r.green ? "Tap Putt" : r.close ? "Short game" : "–");
    setText("aim", "–");
    setText("fing", "");
    setText("why", "\u00a0");
    setText("lie", "");
  } else {
    const mine = r.own && r.own[0] !== r.auto[0];
    setText("sl", mine
      ? "Your pick"
      : !sug.autoPart
        ? "Suggested club"
        : sug.PS < r.auto[1] * 0.8
          ? "Suggested: part"
          : "Suggested: easy");
    setText("sg", swing(mine ? r.own : r.auto));
    const d = Math.abs(n(r.off)),
      side = r.off > 0 ? "left" : "right";
    setText("aim", d < 1 ? "At target" : `${yds(d)} ${side}`);
    // fingers held up at arm's length: angle between target and aim line, divided by the angle one finger covers
    const hf = Math.round((Math.atan(Math.abs(r.off) / r.D) / Math.atan(S.finger / S.arm)) * 2) / 2,
      ft = hf % 1 ? (hf > 1 ? Math.floor(hf) : "") + "½" : hf;
    setText("fing", d < 1 ? "" : hf < 0.5 ? "Under ½ finger" : `${ft} finger${hf > 1 ? "s" : ""}`);
    const o = n(r.over),
      lv = n(dist(r.mid, r.g));
    const cl = w && w.short ? n(r.land) - n(w.cover) : null,
      mx = w && w.long ? n(w.max) - n(r.fin) : null,
      moved = w && r.part && Math.abs(r.to - r.D) >= 1.5;
    const safe =
      !w || !(w.short || w.long)
        ? ""
        : w.tight
          ? `Tight: ${Math.max(0, n(w.max) - n(w.cover))} yds between trouble`
          : mine
            ? cl != null && cl < 0
              ? `${-cl} short of cover`
              : mx != null && mx < 0
                ? `${-mx} past max`
                : ""
            : moved
              ? `Play it ${n(r.fin)}. Swing like a ${n(r.PS)}-yard shot`
              : !r.part && cl != null && cl >= 0
                ? `${Math.abs(o) < 2 ? "On target" : `${Math.abs(o)} ${o > 0 ? "past" : "short"}`}, clears the ${w.short} by ${cl}`
                : !r.part && mx != null && mx >= 0 && o < -2
                  ? `${-o} short, stays clear of the ${w.long}`
                  : "";
    const sl = n(r.roll) - n(r.flat),
      rl = `rolls ${n(r.roll)}${Math.abs(sl) > 1 ? (sl > 0 ? " downhill" : " uphill") : ""}`;
    setText("lie", lieText(r.L));
    setText("why", safe
      ? safe + (mine && !w.tight ? `. Suggested: ${swing(r.auto)}` : "")
      : !nearG
        ? !r.part && r.kind === "spot" && o < -8
          ? `Finishes ${-o} short of the target`
          : mine
            ? `Suggested: ${swing(r.auto)}`
            : n(r.roll)
              ? `Carries ${n(r.land)}, ${rl}`
              : r.part
                ? `Swing it like a ${n(r.PL)}-yard shot`
                : "\u00a0"
        : mine
          ? `${Math.abs(o) < 2 ? "Finishes on target" : `Finishes ${Math.abs(o)} ${o > 0 ? "past" : "short"}`}. Suggested: ${swing(r.auto)}`
          : r.part
            ? `Swing it like a ${n(r.PL)}-yard shot`
            : Math.abs(o) < 2
              ? "Full swing finishes on target"
              : `Full swing finishes ${Math.abs(o)} ${o > 0 ? "past" : "short"}`);
    let g = "";
    if (wx.gust > wx.speed + 4 && !quick) {
      const e = Math.min(wx.gust, 40) / Math.max(Math.min(wx.speed, 40), 1);
      g = row(
        `In a ${n(wx.gust)} mph gust`,
        `plays ${n(Flight.playsLike(Math.max(r.D - r.roll, 5), { ...r.c, along: al * e, cross: cr * e }, S.base) + r.roll)}`,
      );
    }
    // whole numbers that add up to the headline: any rounding left over goes on the biggest item
    const Q4 = [r.dW, r.dE, r.dT, r.dA, r.dL],
      q = Q4.map(n),
      big = Q4.reduce((a, x, i, A) => (Math.abs(x) > Math.abs(A[a]) ? i : a), 0);
    q[big] += n(r.PL) - n(r.D) - q.reduce((a, x) => a + x, 0);
    sheetHTML("brk", row(`Wind: ${wx.src === "none" ? "no info, using calm" : parts.length ? parts.join(", ") : "calm"}`, sg(q[0])) +
      (S.slope && E
        ? row(
            Math.abs(r.c.rise) < 0.3
              ? "Elevation: level"
              : `Elevation: ${n(Math.abs(r.c.rise) * 3.281)} ft ${r.c.rise > 0 ? "uphill" : "downhill"}`,
            sg(q[1]),
          )
        : "") +
      (r.L ? row(lieText(r.L), sg(q[4])) : "") +
      row(`Temperature: ${n(wx.temp)}°F`, sg(q[2])) +
      row(`Altitude: ${n(wx.alt)} ft`, sg(q[3])) +
      g);
    if (n(r.roll))
      sheetHTML("brk", textNow("brk") + row(
        "Roll after it lands" + (Math.abs(sl) > 1 ? ` (${n(r.flat)} if it were level)` : ""),
        yds(r.roll),
      ));
    // aim: wind push + usual miss = the number on the map, at the target's distance
    const lr = (x) => (x ? `${yds(Math.abs(x))} ${x > 0 ? "right" : "left"}` : "none"),
      tot = Math.sign(r.off) * n(Math.abs(r.off)),
      ln = n(r.lean),
      ly = n((r.push * r.D) / r.land),
      mv = S.bias && r.lean ? tot - n(((r.drift + r.push) * r.D) / r.land) : 0;
    sheetHTML("aimb", row("Wind pushes the ball", lr(tot - mv - ly)) +
      (r.L ? row("The lie sends it", lr(ly)) : "") +
      (mv || ln
        ? row(`Your usual ${esc(r.club[0])} miss${S.bias ? "" : " (not allowed for)"}`, lr(S.bias ? mv : ln))
        : "") +
      `<div class="sum">${row("So aim", tot ? lr(-tot) : "at target")}</div>`);
    const i = r.all.findIndex((z) => z.x === r.club);
    sheetHTML("alts", [r.all[i - 1], r.all[i], r.all[i + 1]]
      .filter(Boolean)
      .map((z) => {
        const e = n(z.fin - r.D);
        return row(
          `${esc(swing(z.x))} goes ${n(z.fin)}`,
          e ? `${Math.abs(e)} ${e > 0 ? "past" : "short"}` : "on target",
        );
      })
      .join(""));
  }
  // club menu: rebuilt only when it changes, so an open menu is never disturbed
  const list = bag(),
    oh =
      `<option value="">Suggested${r.auto ? ": " + esc(swing(r.auto)) : ""}</option>` +
      list.map((c) => `<option value="${esc(c[0])}">${esc(swing(c))} · ${n(c[1])}</option>`).join("");
  if (oh !== opts) {
    opts = oh;
    $("club").innerHTML = oh;
  }
  $("club").value = sel || "";
  $("why").style.display = textNow("why") === "\u00a0" && textNow("lie") ? "none" : "";
  {
    const D = {};
    if (!T && S.arrows && nearG && !r.ong)
      for (const d of drops()) {
        const s = d.side.join(" and ");
        D[s] = Math.max(D[s] || 0, Math.round(d.ft));
      }
    const L = Object.entries(D).sort((a, b) => b[1] - a[1]);
    setText("dpt", L.length ? "Drop-off: " + L.map((x) => `${x[0]} ${x[1]} ft`).join(", ") : "");
  }
  puttCard(r);
  shortCard(r);
  smartUI(r);
  findUI(r);
  askUI();
  puttUI(r);
  flushText(); // before draw() measures the card
  draw(r);
  status();
}
// The distance box: white with a padlock while it shows a number he typed
function distCell(on, label) {
  setText("dl", label);
  setHidden($("dlk"), !on);
  $("distbox").classList.toggle("held", on);
}
function puttCard(r) {
  const on = !!r.ong;
  if (on) distCell(putting && !!pv.lock, "To hole");
  setHidden($("gsgo"), !on);
  if (!on) return;
  const q = r.putt,
    ft = (x) => `${n(x)} ft`,
    hp = (x) => (x / 3 < 9.75 ? Math.round(x / 1.5) / 2 : n(x / 3)),
    pt = (x) => String(x).replace(".5", "½").replace(/^0½/, "½"),
    pc = (x) => `${pt(x)} pace${x > 1 ? "s" : ""}`,
    big = (x) => `${pt(x)} <span class=u>pace${x > 1 ? "s" : ""}</span>`,
    inch = (x) => {
      const a = Math.abs(x);
      return a < 12
        ? `${n(a)} in`
        : a < 36
          ? `${Math.round(a / 3) * 3} in`
          : `${(Math.round(a / 6) / 2).toString().replace(".5", "½").replace(/^0½/, "½")} ft`;
    };
  const held = putting && pv.lock ? +r1(pv.lock) : 0; // locked paces are shown exactly
  setHTML("dist", big(held || hp(r.D * 3)));
  setText("fb", S.pins[S.hole]
    ? ft(r.D * 3) +
      (q ? (Math.abs(q.rise) < 1 ? ", about level" : `, ${inch(q.rise)} ${q.rise > 0 ? "uphill" : "downhill"}`) : "")
    : "Pin not set: using middle");
  setText("sl", putting && !inside(r.p, greenPoly() || []) ? "From the fringe" : "On the green");
  setText("sg", "Putter");
  $("why").style.display = "";
  if (!q || q.none) {
    setText("pl", "–");
    setText("plw", "\u00a0");
    setText("aim", "–");
    setText("fing", "");
    setText("why", !q
      ? "No close-up survey of this green"
      : q.quick
        ? "Too quick to stop at the hole: just touch it"
        : "Too much slope to work out from here");
    setText("lie", "");
    return;
  }
  const st = stimp(),
    A = held || hp(q.ft),
    L = hp(q.plays),
    Z = hp((q.plays * 10) / st),
    d = Z - A,
    dd = (x, a, b) => (x ? `${pc(Math.abs(x))} ${x > 0 ? a : b}` : "no change"),
    side = q.off > 0 ? "right" : "left",
    a = Math.abs(q.off);
  setHTML("pl", big(Z));
  setText("plw", d ? dd(d, "longer", "shorter") : "Same as actual");
  setText("plh", `${pc(A)} plays like ${pt(Z)}`);
  setText("aim", a < 1 ? "At the hole" : `${inch(a)} ${side}`);
  const cups = Math.round(a / 4.25);
  const hf = Math.round((Math.atan(a / 36 / (r.D + 2)) / Math.atan(S.finger / S.arm)) * 2) / 2,
    fw = hf < 0.5 ? "under ½ finger" : `${pt(hf)} finger${hf > 1 ? "s" : ""}`;
  setText("fing", a < 1 ? "" : cups < 1 ? "Inside the cup" : `${fw[0].toUpperCase() + fw.slice(1)}`);
  setText("why", a < 1 ? `Little or no break. Hit it ${pc(Z)}` : `Breaks ${q.off > 0 ? "left" : "right"}${q.swing >= 1 ? `, then back ${side} at the hole` : ""}. Hit it ${pc(Z)}`);
  // a bunker inside the green can lie between the ball and the hole
  const gp = greenPoly(),
    line = (gp && gp.gaps && q.path) || [],
    sand = line.some((p, i) => gp.gaps.some((b) => inside(p, b) || (i && inside(mid2(line[i - 1], p), b))));
  setText("lie", sand ? "The bunker is in the way: putt around it, or chip" : q.long
    ? `Don't go long: ${q.long.off ? "it runs off the green" : `it runs ${n(q.long.past)} paces past`}`
    : (me || heldNow()) && !(putting && pv.state === "weak")
      ? ""
      : gps
        ? `GPS is only good to ${Math.max(1, n(gps.acc))} yds: ${putting ? "check the ball" : "tap Me, slide to ball"}`
        : "");
  sheetHTML("brk", row(
      Math.abs(q.rise) < 1 ? "About level" : `${inch(q.rise)} ${q.rise > 0 ? "uphill" : "downhill"}`,
      dd(L - A, "longer", "shorter"),
    ) +
    row(`Green speed, stimp ${r1(st)}`, dd(Z - L, "longer", "shorter")) +
    row("My toe stroke", pc(S.toe)));
  sheetHTML("aimb", row("Slope breaks it", a < 1 ? "none" : `${inch(a)} ${q.off > 0 ? "left" : "right"}`) +
    `<div class="sum">${row("So aim", a < 1 ? "at the hole" : `${inch(a)} ${side}`)}</div>${a < 1 ? "" : row("In cups", cups < 1 ? "inside the cup" : String(cups)) + row("In fingers, from 2 paces behind the ball", fw)}<p class="m">A general read only. It is paced to finish about ${n((q.firm || PAST_FT) * 12)} inches past, and small breaks near the hole won't show.</p>`);
  const watch = [...(q.notes || []), ...(q.firm ? [`Steep at the hole: this read runs it ${pt(q.firm)} ft past`] : [])];
  if (watch.length) setText("dpt", watch.join(". "));
  sheetHTML("alts", "");
  sheetHTML("win", "");
}
const mid2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function status() {
  // dots, wind box and messages: cheap, no shot math
  const a = age(),
    none = wx.src === "none" || a > 180;
  $("wdot").className = "dot" + (none ? "" : a > 10 ? " y" : " g");
  setAttr($("wbtn"), 
    "aria-label",
    none
      ? "No wind info. Tap to enter wind."
      : `Wind ${n(wx.speed)} miles per hour from ${PTS[n(wx.from / 22.5) % 16]}, ${a > 10 ? n(a) + " minutes old" : "current"}`,
  );
  setText("wspd", none ? "– mph" : n(wx.speed) + " mph");
  setText("wtxt", none ? "" : PTS[n(wx.from / 22.5) % 16]);
  $("warr").style.visibility = none || wx.speed < 1 ? "hidden" : "";
  setText("wxline", wx.src === "live"
      ? `Live weather from ${a < 1.5 ? "just now" : n(a) + " min ago"}.${wx.speed > 40 ? " Too windy to model well, so 40 mph is used." : ""}`
      : wx.src === "manual"
        ? `Using the numbers you typed ${a < 1.5 ? "just now" : n(a) + " min ago"}.`
        : "No wind info yet, so shots are worked out for calm air.");
  const far = gps && !atCourse(gps.p),
    off = offHole();
  gpsLight();
  setText("lpline", lowPower ? "Low Power Mode: on. GPS reads when the app opens and when you press GPS." : "Low Power Mode: off, or this phone doesn't show it. GPS updates by itself.");
  setText("gpsline", ball
    ? "Position: your ball. Tap GPS to go back to where you are."
    : me
      ? "Position: the spot you picked. Tap GPS to go back to where you are."
      : far
        ? "GPS: you are not at the course, so shots start from the tee."
        : off
          ? "GPS: you are not on this hole, so shots start from the tee."
          : gps
            ? `GPS: accurate to about ${n(gps.acc * YD)} yds, read ${ago(gps.at || Date.now())} ago.`
            : gpsErr || "GPS: looking. Shots start from the tee until it finds you.");
  let m = "";
  toastAct = null;
  if (gps && !me && !far && nearPath(gps.p, path())[0] > 60) {
    let b = null;
    COURSE.holes.forEach((x, i) => {
      const d = nearPath(gps.p, x.path)[0];
      if (i !== S.hole && d < 30 && (!b || d < b[0])) b = [d, i];
    });
    if (b) {
      const k = S.hole + ":" + b[1];
      if (seen.k !== k) {
        seen.k = k;
        seen.at = Date.now();
        setTimeout(() => {
          if (playing) status();
        }, 8100);
      }
      if (Date.now() - seen.at < 8000) {
        m = `You look closer to hole ${b[1] + 1}. Tap to switch.`;
        toastAct = () => go(b[1] - S.hole);
      }
    } else seen.k = "";
  }
  if (ball) {
    m = `${n(dist(me || pos(), flag()))} yds from your ball to the ${S.pins[S.hole] ? "flag" : "middle of the green"}. Tap here to go back to GPS.`;
    toastAct = () => $("usegps").click();
  }
  if (newMap && !m) {
    m = "This course's map was updated. Tap to use it now.";
    toastAct = useNewMap;
  }
  const doubt = !m && heldDoubt();
  if (doubt) {
    m = doubt;
    toastAct = letGo;
  }
  if (say.until > Date.now()) {
    m = say.text;
    toastAct = say.act;
  }
  setText("toast", m);
  setHidden($("toast"), !m);
  flushText();
}
// act: what tapping the message does
const say = (t, act) => {
  say.text = t;
  say.act = () => {
    say.until = 0;
    act ? act() : status();
  };
  say.until = Date.now() + 4500;
  status();
  setTimeout(() => {
    if (playing) status();
  }, 4600);
};
