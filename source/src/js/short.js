// short.js: chips and pitches. Where to land it, how it releases, and which shot is the better one.
// A shot flies `carry` paces to the landing spot, then rolls. On a level stimp 10 green each club rolls a set number of paces for every
// pace it carries (S.rolls). That is the rule of 12: the club's number taken from 12, with PW as 10 and the 50° as 11. The roll is then
// run over the real slopes, so uphill, downhill and side slopes change the landing spot and the line.
const SHORT_MAX = 50, // yards: closer than this, and off the green, is the short game
  SHORTS = [
    // id, club, kind, usual roll per pace of carry, how far out the distance tends to be (share of it), degrees offline, and the
    // strokes that fat and thin ones cost. The last three are judgment, not measured: less loft is more forgiving.
    ["p60", "60°", "pitch", 0.2, 0.13, 2.6, 0.1],
    ["p54", "54°", "pitch", 0.35, 0.115, 2.4, 0.08],
    ["c54", "54°", "chip", 0.8, 0.095, 2, 0.05],
    ["c50", "50°", "chip", 1, 0.093, 2, 0.045],
    ["cPW", "PW", "chip", 2, 0.088, 2, 0.03],
    ["c9", "9 iron", "chip", 3, 0.085, 2, 0.02],
    ["c8", "8 iron", "chip", 4, 0.085, 2, 0.02],
  ],
  KNOWN = 0.03, // strokes another club must save before it is suggested over the 54°, the one he chips with
  // putts to hole out from so many feet, for a player around a 10 handicap
  PUTTS = [[0, 1], [3, 1.08], [5, 1.3], [8, 1.55], [10, 1.65], [15, 1.82], [20, 1.92], [30, 2.06], [40, 2.17], [60, 2.38], [90, 2.7]];
// How close players usually finish, in feet. By distance in yards: scratch players from the rough (Arccos; under 10 and over 40 yards are
// filled in). By handicap: the average from inside 50 yards (Shot Scope), used to scale that.
const CLOSE = [[0, 2], [5, 4], [10, 6.1], [15, 7.8], [20, 10], [25, 12.5], [30, 15.2], [35, 16.5], [40, 17.7], [50, 20]],
  CLOSE_HCP = [[0, 10.6], [5, 13.2], [10, 14.8], [15, 17.8], [20, 19.5], [25, 22.5]],
  usualFt = (D) => (curve(CLOSE, D) * curve(CLOSE_HCP, Math.max(0, S.hi))) / CLOSE_HCP[0][1];
const curve = (T, x) => {
    for (let i = 1; i < T.length; i++)
      if (x <= T[i][0]) return T[i - 1][1] + ((T[i][1] - T[i - 1][1]) * (x - T[i - 1][0])) / (T[i][0] - T[i - 1][0]);
    return T[T.length - 1][1];
  },
  rollsFor = (q) => (Number.isFinite(S.rolls[q[0]]) ? S.rolls[q[0]] : q[3]),
  lying = (p) => {
    const at = (k) => BOX.some((b) => b[0] === k && inside(p, b[1]));
    return inside(p, greenPoly()) ? "green" : at("water") ? "water" : at("bunker") ? "sand" : "grass";
  };
// Strokes still to come from where the ball stops
function toCome(p, h) {
  const l = lying(p),
    s = curve(PUTTS, dist(p, h) * 3);
  return l === "green" ? s : l === "grass" ? s + 0.25 : l === "sand" ? Math.max(s, 1.7) + 0.9 : 3.6;
}
// One shot: carry c along bearing A, then release. Returns where it lands, its roll and where it stops.
function playShort(p, A, c, ratio) {
  const land = move(p, A, c, 0),
    l = lying(land);
  if (l === "sand" || l === "water") return { land, end: land, path: [land], dead: true };
  const path = [land],
    like = ratio * c, // paces it would roll on a level stimp 10 green
    end = release(land, A, (like * stimp()) / 10, path);
  return { land, end, path, like };
}
function shortShot(p, h, q) {
  const D = dist(p, h),
    b = bear(p, h),
    ratio = rollsFor(q),
    G = greenPoly();
  let A = b,
    lo = null;
  for (let c = 1; c < D + 12; c += 0.5)
    if (inside(move(p, b, c, 0), G) && inside(move(p, b, Math.max(0, c - 1.5), 0), G)) {
      lo = c; // at least a pace and a half onto the green, so a slight miss still lands on it
      break;
    }
  if (lo == null) return null;
  // finish a foot past. Each try also turns the line by what the last one missed by
  const want = D + 1 / 3,
    go = (c) => {
      const s = playShort(p, A, c, ratio),
        e = bear(p, s.end),
        d = dist(p, s.end),
        t = turn(b, e);
      if (d > 2 && Math.abs(t) < 50) A = b + turn(b, A) - t * 0.8;
      return { ...s, far: d * Math.cos(t * DEG) - want };
    };
  let hi = D + 6,
    s = null;
  go(lo);
  if (go(lo).far < 0) {
    let a = lo;
    for (let i = 0; i < 11; i++) {
      const c = (a + hi) / 2;
      go(c).far > 0 ? (hi = c) : (a = c);
    }
    lo = (a + hi) / 2;
  }
  go(lo);
  let line = A;
  // at least a pace and a half onto the green, so a slight miss still lands on it
  const fits = (a, c) => lying(move(p, a, c, 0)) === "green" && inside(move(p, a, c - 1.5, 0), G),
    miss = (a, c) => (fits(a, c) ? dist(playShort(p, a, c, ratio).end, h) : 1e9);
  // On a tilted green the sums above can settle on a poor answer, so look around it for a better one
  let m = miss(line, lo);
  if (m > 0.7 && !drag)
    for (const [a0, c0] of [[line, lo], [b, lo]]) {
      let a = a0,
        c = c0,
        mm = miss(a, c);
      for (let da = 4, dc = 2; da > 0.4; ) {
        let moved = false;
        for (const [x, y] of [[da, 0], [-da, 0], [0, dc], [0, -dc]]) {
          const k = Math.abs(turn(b, a + x)) > 35 ? 1e9 : miss(a + x, c + y);
          if (k < mm - 0.02) {
            mm = k;
            a += x;
            c += y;
            moved = true;
          }
        }
        if (!moved) {
          da /= 2;
          dc /= 2;
        }
      }
      if (mm < m) {
        m = mm;
        line = a;
        lo = c;
      }
    }
  if (m > 1e8) return null;
  s = playShort(p, line, lo, ratio);
  const out = (q[4] * D + 0.3) / (1 + ratio); // the whole shot is out by a share of its length, and the carry by its part of that
  // nine shots either side of that one: a little short, long, left and right
  let sum = 0;
  for (const [x, wx1] of [[-1.2, 0.3], [0, 0.4], [1.2, 0.3]])
    for (const [y, wy] of [[-1.2, 0.3], [0, 0.4], [1.2, 0.3]]) {
      const z = playShort(p, line + y * q[5], Math.max(0.5, lo + x * out), ratio);
      sum += wx1 * wy * toCome(z.end, h);
    }
  const leave = dist(s.end, h);
  return {
    id: q[0],
    club: q[1],
    kind: q[2],
    ratio,
    carry: lo,
    roll: dist(s.land, h),
    like: s.like,
    land: s.land,
    path: s.path,
    end: s.end,
    leave,
    off: D * Math.tan(turn(b, line) * DEG), // yards right of the pin that the shot starts toward
    strokes: sum + q[6],
  };
}
let shortMemo = {};
function shortGame(p, h) {
  const key = [!!drag, COURSE.id, S.hole, stimp(), JSON.stringify(S.rolls), p.map((x) => x.toFixed(5)), h].join("|");
  if (shortMemo.key === key) return shortMemo.v;
  const L = SHORTS.map((q) => shortShot(p, h, q)).filter(Boolean),
    cost = (s) => s.strokes + (s.club === "54°" ? 0 : KNOWN),
    best = (k) => L.filter((s) => s.kind === k).sort((a, b) => cost(a) - cost(b))[0] || null,
    pitch = best("pitch"),
    chip = best("chip"),
    first = pitch && chip ? (cost(pitch) < cost(chip) ? pitch : chip) : pitch || chip;
  const v = first ? { all: L, pitch, chip, first } : null;
  shortMemo = { key, v };
  return v;
}
let shortPick = ""; // "pitch" or "chip" once he taps one; "" = the better one
// The card and boxes for a chip or pitch. Called by render() after the usual ones have been filled in.
function shortCard(r) {
  const on = !!r.short;
  setHidden($("shb"), !on || mode === "pin" || !!putting);
  $("puttb").classList.toggle("hi", on); // clear of the Chip and Pitch buttons
  setText("pll", on ? "Land it" : "Plays like");
  setText("althd", on ? "Your options" : "Clubs either side");
  setHidden($("aimhd"), on);
  setHidden($("bias2").parentNode, on);
  if (!on) return;
  const { pitch, chip, first } = r.short,
    s = r.shot,
    other = s === pitch ? chip : pitch,
    pc = (x) => paces(Math.max(1, x)),
    ft = (x) => `${Math.max(1, n(x * 3))} ft`,
    off = Math.abs(s.off * 3),
    side = s.off > 0 ? "right" : "left",
    name = (x) => `${x.club} ${x.kind}`,
    // a warning only when no shot at all can be expected to stop as close as his handicap usually gets from here
    usual = usualFt(r.dg),
    bestFt = Math.min(...r.short.all.map((x) => x.leave)) * 3,
    hard = bestFt > usual;
  for (const [k, x] of [["chip", chip], ["pitch", pitch]]) {
    const e = $("sh" + k);
    setHidden(e, !x);
    if (x) setAttr(e, "aria-pressed", x === s);
    if (x) setText("sh" + k + "t", `${k[0].toUpperCase() + k.slice(1)} ${x.club}`);
  }
  setHTML("pl", pc(s.carry).replace(/ (pace\w*)/, " <span class=u>$1</span>"));
  setText("plw", `then rolls ${pc(s.roll)}`);
  setText("sl", s === first ? "Better shot" : "Other shot");
  setText("sg", name(s));
  setText("aim", off < 0.75 ? "At the pin" : `${off < 1.5 ? "1 ft" : `${n(off)} ft`} ${side}`);
  // up or down to the landing spot: a pitch comes down at about 45 degrees and a chip flatter, so height costs a chip more
  const climb = ((elev(s.land) - elev(r.p)) * YD) * (s.kind === "pitch" ? 1 : 1.6);
  setText("fing", Math.abs(climb) >= 1 ? `Fly it like ${n(s.carry + climb)}` : "");
  const d = other ? other.strokes - s.strokes : 0;
  setText("why", `Releases like a ${paces(Math.max(0.5, s.like)).replace(/ paces?/, "")}-pace putt.` + (hard ? ` Hard to get close: about ${ft(bestFt / 3)} away is the best there is.` : ""));
  setText("lie", !other
    ? ""
    : Math.abs(d) < 0.05
      ? `Little to choose between this and the ${name(other)}`
      : d > 0
        ? `Safer than the ${name(other)}`
        : `The ${name(other)} is safer here`);
  $("why").style.display = "";
  sheetHTML("win", "");
  sheetHTML("aimb", "");
  setText("plh", "Chip or pitch");
  sheetHTML("brk", row("Lands", `${pc(s.carry)} away`) + row("Rolls", `${pc(s.roll)} to the pin`) + row("Releases like", `a level ${paces(Math.max(0.5, s.like)).replace(/ paces?/, "")}-pace putt`) + row(`Usual for a ${hiText()} handicap from here`, `${n(usual)} ft away`) + row("Starts toward", off < 0.75 ? "the pin" : `${n(off)} ft ${side} of it`));
  sheetHTML("alts", r.short.all.map((x) => row(`${esc(name(x))}: ${x.leave > 4 ? "runs too far" : `carry ${n(x.carry)}, roll ${n(x.roll)}`}`, `${(x.strokes + 1).toFixed(2)} strokes`)).join("") +
    `<p class="m">Strokes to finish the hole, averaged over your usual small misses. This is an estimate: it allows for the slope and speed of the green, but not for your lie, the grass or the wind. Set how much each club rolls in the menu, under My clubs.</p>`);
}
for (const k of ["chip", "pitch"])
  $("sh" + k).onclick = () => {
    shortPick = k;
    render();
  };
