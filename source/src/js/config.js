/*TEST-HOOK*/
// config.js: tunable constants, the saved settings (S) with their upgrades from older versions, and the state of the round in progress.
// ===================== Tunable constants: every number worth adjusting lives here =====================
// Shot advice
const SIDE = 7, // yards either side of the line where sand and water count toward the safe window
  PAD = 5, // yards the suggested club keeps clear of that trouble
  MU = 0.36, // how fast turf takes speed off a rolling ball
  TYP = [
    // typical roll on level turf, [stock carry, yards of roll]
    [60, 0.3],
    [115, 0.3],
    [155, 1],
    [183, 3],
    [205, 6],
    [230, 10],
  ],
  PM = 5, // crossed rangefinder readings less certain than this many yards say what limits them
  LINE_DEG = 25; // spots closer in angle than this, seen from the flag, count as nearly in line
// Greens (read on a 1-yard grid, GN x GN, centred on the green's middle)
const GN = 53,
  GH = 26,
  SPLIT = 4, // % of slope change across a crest before it is drawn as a split line
  PAST_FT = 1, // feet past the hole a putt is paced to finish
  FRINGE = 0.5, // the fringe is this fast compared with the green (his rule of thumb; no measured figure found)
  LEAN = 1, // % of side or up-and-down slope a stretch of a putt needs before a change of direction is called out
  FIRM = 2, // paces too firm, for the "don't go long" putt warning
  DROP = 4, // feet the ground must fall within 10 yds of the green's edge to count as a drop-off
  BIG = 7; // feet at which a drop-off is drawn darker
// Map
const CORR = 41, // metres kept clear either side of the hole's line, for errant shots
  FILL = {
    fairway: "light-dark(#a9d07c,#386141)",
    water: "light-dark(#7fbfdc,#245c74)",
    bunker: "light-dark(#f6e6bd,#cdb987)",
    green: "light-dark(#4fb583,#4c9c74)",
  };
// Battery: GPS listens in short bursts, then rests
const GPS_BURST_MS = 8000, // longest one burst listens
  GPS_GOOD_M = 6, // a fix this accurate ends the burst early
  GPS_REST_MS = 8000, // rest between bursts
  GPS_OLD_S = 20, // a reading older than this turns the GPS light amber
  GPS_WEAK_M = 15, // so does one less certain than this
  GPS_REST_NEAR_MS = 1000, // hardly any rest this close to the green, for chips and putts
  PUTT_NEAR = 40, // yards from the middle of the green: the Putt button shows and GPS stays on
  STAND_BACK = 2 / 3, // yards he stands behind the ball when he taps Putt
  STATUS_TICK_MS = 30000; // how often the wind's age and the dots are refreshed
// Courses
const USUAL_YARDS = 6300; // on a course with no Blue tee, start on the tee nearest this length
const DEFAULT_ON = ["kiahuna", "pgcc"], // shown on the start page until switched off; any other course starts off
  FETCH_MS = 20000, // give up on a course download after this long
  FETCH_OLD_MS = 4000, // ...or this long when an older copy is saved on the phone and can be used meanwhile
  DOWNLOAD_FAILED = "Could not download. Check your signal and try again.",
  PAGE_KEY = "windcaddie1"; // localStorage key of the saved settings (the /test/ page adds "test")
// =======================================================================================================
const oldTests = () => /*OLD-TESTS*/ false; // true only in test.html unless a test turns it off: see build.py
const $ = (i) => document.getElementById(i),
  DEG = Math.PI / 180,
  YD = 1.09361,
  PTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const DEF = {
  hole: 0,
  bag: [
    ["Driver", 225],
    ["5 wood", 205],
    ["7 wood", 195],
    ["5 iron", 183],
    ["6 iron", 168],
    ["7 iron", 155],
    ["8 iron", 138],
    ["9 iron", 128],
    ["PW", 115],
  ],
  // wedge swings: 1/4, 1/2, 3/4, full. From his Dec 27, 2026 chart, which has no full swings (0 = skipped).
  wedges: [
    ["50°", 45, 75, 95, 0],
    ["54°", 40, 65, 80, 0],
    ["60°", 32, 50, 60, 0],
  ],
  base: { temp: 60, alt: 0 },
  tour: false,
  bias: true,
  slope: true,
  arrows: true,
  full: false,
  stimp: 10,
  speeds: { pgcc: { by: "s", v: 10 } },
  toe: 12,
  rolls: {}, // paces of roll for each pace of carry, by short-game shot, where he has measured his own: see short.js
  finger: 0.7,
  arm: 24,
  shots: "",
  course: "",
  tees: {},
  fixes: {},
  hi: PLAYER.index,
  hiFrom: "",
  allow: 100,
  round: 0,
  wx: null,
  pins: {},
  reads: {}, // rangefinder distances to the pin, by hole: see laser.js
  numbers: {},
  chose: {},
  hold: {}, // by hole: "hand" = he locked the pin where it is, "free" = he unlocked a pin-sheet pin
  sheet: null,
  sight: null, // the target he asked Find green to remember: { hole, course, p, name, at }
  cal: null, // how far out his compass was when he last pointed at something known: { off, at, course }
  lock: null, // a typed distance that is still held: see held.js
};
const TEST = /\/test\//.test(location.pathname),
  KEY = TEST ? PAGE_KEY + "test" : PAGE_KEY; // the test page starts from the live settings, then keeps its own
let S = { ...DEF };
try {
  S = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(PAGE_KEY) || "{}") };
} catch (e) {}
if (S.shots !== SHOTS.version) {
  S.bag = DEF.bag;
  S.wedges = DEF.wedges;
  S.shots = SHOTS.version;
} // new chart: start from its distances
if (!S.gap50) {
  S.wedges = S.wedges.map((w) => (w[0] === "48°" ? ["50°", ...w.slice(1)] : w));
  S.gap50 = true;
}
if (!S.gapYds) {
  S.wedges = S.wedges.map((w) => (w.join() === "50°,50,75,83,90" ? DEF.wedges[0] : w));
  S.gapYds = true;
}
if (S.wedgeSet !== "2026-12-27") {
  S.wedges = DEF.wedges;
  S.wedgeSet = "2026-12-27";
} // new wedge chart replaces saved wedge numbers
if (!S.no3w) {
  S.bag = S.bag.filter((c) => !/^3\s*-?\s*w(ood)?$/i.test(String(c[0]).trim()));
  S.no3w = true;
} // not carrying it as of Dec 28, 2026; can be added back under My clubs
if (S.fix) {
  S.fixes = { kiahuna: S.fix, ...S.fixes };
  delete S.fix;
} // green fixes from before there were several courses
if (!Number.isFinite(S.hi)) S.hi = PLAYER.index; // damaged settings must not stop the page
if (!S.shown || typeof S.shown !== "object") S.shown = {}; // S.shown[id]: is the course on the start page and kept on the phone
if (S.hiFrom !== PLAYER.asOf) {
  S.hi = PLAYER.index;
  S.hiFrom = PLAYER.asOf;
  S.hiSet = PLAYER.asOf;
} // newer GHIN lookup in the file wins
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) {}
};
const NOWX = { speed: 0, from: 0, temp: S.base.temp, alt: 0, src: "none", at: 0 };
let COURSE,
  cos0,
  E,
  EB,
  BOX,
  wx = NOWX,
  gps = null,
  gpsErr = "",
  me = null,
  target = null,
  mode = "target",
  view = null,
  sel = null,
  zoom = "hole",
  drag = null,
  putting = "", // "place" or "read" after the Putt button: see puttview.js
  last = null,
  zm = { f: 1, x: 0, y: 0 },
  shown = "",
  quiet = 0,
  held = null,
  playing = false,
  lock = null,
  ball = null,
  mid = false;
// S.pins[hole] = where the flag is this round. lock = a distance you typed, held until you unlock it: see held.js.
// ball = {o: where you stood, d: yards, b: bearing}; mid = target the middle even though a pin is set
// target = exactly where the target dot sits, where the ball should finish; me = a spot picked by hand
