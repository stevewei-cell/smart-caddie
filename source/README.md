# Smart Caddie

A golf caddie web page for the phone (vanilla JS + SVG, no framework, no dependencies). It is used outdoors for
hours on battery, often with a poor signal, so speed, battery and offline use come first.

## Layout

```
src/app.html      markup, with placeholders that build.py fills in
src/style.css     all styles
src/engine.js     ball flight (also loads in node)
src/shots.json    launch-monitor shots per club
src/sw.js         service worker: keeps a copy of the page for use with no signal
src/js/*.js       the app, concatenated in the order listed in build.py into one block scope
  config          TUNABLE CONSTANTS, saved settings (S) and their upgrades, round state
  dom             page writes that skip unchanged content (setText, setHTML, flushText)
  geo             lat/lon <-> metres, dist, bear, move, inside (with bounding boxes)
  course          selected course, tees, handicap strokes, hole line, position, bag
  held            one typed distance, held until he unlocks it (lock in config.js)
  store           course files saved on the phone (Cache API); which courses are switched on
  terrain         elevation, lies, roll            green     green outline, middle, pin-sheet numbers
  greenmap        false fronts, tiers, splits      slopes    slope arrows, drop-offs
  putt            putt line and pace               shot      club patterns, safe window, solve()
  pins            flag from rangefinder readings, pin links, Pin panel
  draw            the map, in four cached layers   cards     render(): header, suggestion card, Plays like sheet
  weather-gps     weather, GPS bursts, pausing     input     buttons, pinch, drags
  ball            Find my ball                     settings  menu sheets
  start           start page, Manage courses       main      start-up, service worker registration
courses/<id>.json one file per course
tests/            golden.py, perf.py, courses.py, suite/*.py, all.sh
tools/            prof.py (where the time goes), engine_check.js (flight engine vs the original)
```

Names are short on purpose where tests reach them through the test hook (`S`, `me`, `target`, `zoom`, `view`, `solve`,
`render`, `loadCourse`, `COURSES`, `COURSE` ...). Do not rename those.

## Build, test, publish

```
python3 build.py                 # -> dist/index.html, dist/courses/<id>.json, dist/sw.js, dist/test.html
python3 build.py --live          # the same for the live page: no TRIAL courses
python3 build.py --standalone    # also dist/standalone.html: every course inside one file, no hook
sh tests/all.sh                  # build + everything; expect "360 of 360 match", errs [] and "failed []"
python3 tests/perf.py            # timings at 6x CPU slowdown, heap, weight and start-up of the published page
python3 tools/prof.py tick drag  # self-time per function for a scenario
```

- `dist/index.html` holds a light course index in `<script id="course-data">`: an array of
  `{id,name,place,par,tees,hcp,bytes,v}` (`v` = hash of the course file). The maps are fetched from
  `courses/<id>.json?v=<hash>` beside the page and saved on the phone.
- `dist/test.html` holds every full course in that block plus `window.__t` (eval inside the app's scope). Never publish it.
  The app accepts either form: an entry that already has `holes` is used as it is.
- Publish `dist/index.html`, `dist/sw.js` and `dist/courses/` together into the site folder. The test version is the
  same three items copied into `test/` (its settings key and saved courses are separate, and each folder's worker only
  answers for its own page). `player-data` is unchanged: `{"index":..,"asOf":".."}`.
- `tests/golden.json` is the record of what the player sees (text, map framing, SVG class counts) over every hole.
  A change that alters it needs a deliberate `python3 tests/golden.py save`; a refactor must not.

## Adding a course

1. Write `courses/<id>.json` (id: lowercase letters, digits, dashes):
   `id, name, place, center [lat,lon], alt (ft)`,
   `tees [{name,color,yards[per hole],rating,slope}]`, `holes [{par,hcp,path [[lat,lon]... tee to green],green [lat,lon]}]`,
   `feat {fairway,water,bunker,green}` (lists of `[lat,lon]` polygons),
   `elev {nw,se,nx,ny,min,step,d}` (metres = min + step x byte, base64 rows from the north-west),
   optional `fine [{...same, hole?}]` (a finer correction added to `elev`; turns on lies and fairway slope arrows) and
   `greens [{hole,nw,se,nx,ny,min,step,d}]` (close-up surveys, delta-coded; turn on putts, false fronts, tiers, drop-offs).
   Add its id to `TRIAL` in build.py: it then ships to the test page only. Once approved, take it out.
2. `python3 build.py`, then `sh tests/all.sh`. Golden reports the new course's states as "new"; look at them, then save.
3. Publish `dist/courses/<id>.json` with the new `dist/index.html`. Nothing else changes.

A new course starts switched off (unless listed in `DEFAULT_ON`). The player switches it on under Manage courses on
the start page: on = shown and downloaded, off = hidden and removed from the phone. Tee, green speed, green fixes and
pin sheets for it stay in the settings (`S.shown`, `S.tees`, `S.speeds`, `S.fixes`). Re-mapping a course changes its
hash: phones fetch the new file when they next have a signal and use the saved one until then.

## Tunable constants (top of src/js/config.js)

| Name | Meaning |
|---|---|
| `SIDE`, `PAD` | yards beside the line where sand/water count; cushion the club keeps from trouble |
| `MU`, `TYP` | turf friction for roll; typical roll by stock carry |
| `PM` | yards within which crossed rangefinder readings may place the flag |
| `GN`, `GH` | green reading grid (1-yard cells) and its half-width |
| `SPLIT` | % slope change across a crest to draw a split line |
| `FIRM` | paces too firm for the "don't go long" putt warning |
| `DROP`, `BIG` | feet of fall beside a green to mark a drop-off; feet to draw it darker |
| `CORR`, `FILL` | corridor kept in view beside the hole's line (m); map colours |
| `GPS_BURST_MS`, `GPS_GOOD_M`, `GPS_REST_MS`, `GPS_REST_STILL_MS` | GPS listens in bursts, then rests |
| `STATUS_TICK_MS` | refresh of wind age and status dots |
| `DEFAULT_ON`, `FETCH_MS`, `FETCH_OLD_MS` | courses on by default; download time limits |
| `PAGE_KEY` | localStorage key (`windcaddie1`; the `/test/` page uses `windcaddie1test`) |
| (elsewhere) | ball physics: `src/engine.js`; default bag and wedges: `DEF` in config.js |

## Rules the app follows

- **Tournament mode** (`S.tour`): distance only. No club, aim, plays-like, lies, slope arrows, drop-offs, green reading
  or putt advice; the suggestion card is hidden. Anything new that advises must check `S.tour`.
- **Safe window**: sand and water within `SIDE` yards of the line set Cover (carry past) and Max (stop before); the
  suggested club keeps `PAD` yards clear when the gap allows.
- **False front** (red line): the front edge climbs too steeply to hold a ball. It becomes the Cover number.
- **Tiers** (dashed blue): flat areas at different heights with a steep step between. Once the pin is set, Cover/Max
  keep the shot on the pin's tier. The step itself belongs to the lower tier.
- **Splits** (dotted blue): a crest where balls landing 3 yards apart, one each side, finish at least 6 yards apart.
- **Drop-offs** (purple): ground falling `DROP` ft or more within 10 yards of the green's edge, not counting sand,
  water, or fairway in front. Shown with their depth; listed on the card when the target is near the green.
- **Lies**: only where a fine survey covers the spot, off the tee and off greens. Uphill/downhill changes distance,
  sidehill changes aim. Roll after landing follows the real slope.
- **Putts**: paced in the player's own paces (3 ft), to finish 18 inches past; red tail = `FIRM` paces too firm.
- **Position**: GPS over 100 yards from the hole's line means "not on this hole": shots start from the tee.
  Pins are per round; green speed, tee and green fixes are per course.

## Performance rules of thumb

- Flight is the costly part. `Flight.shot` and `Flight.playsLike` remember recent answers; `playsLike` finds its answer
  in about 6 flights but lands on exactly the grid the original 20-step halving gave (`tools/engine_check.js` proves it).
- `draw()` builds four layers (ground, read, marks, shot). A layer is rebuilt only when its key or inputs change and is
  written to the page only when its markup differs. Keep per-frame things in the shot layer.
- While dragging, `solve(_, quick)` skips numbers only the Plays like sheet shows. Card text goes through
  `setText`/`setHTML`, so unchanged text costs no layout; call `flushText()` before measuring the page.
- Per-hole results (`path`, `greenPoly`, `greenMap`, `drops`, `slopes`, `nearSlopes`) are cached by value keys that
  include whatever they depend on (course, hole, green fix, tee, stimp). `dropCaches()` clears them on a course change.
- Nothing runs while the page is hidden or on the start page: `wake()` alone starts and stops GPS, weather, timers.

## Updating one course without touching the app
`python3 tools/course_update.py <id> <site folder>` checks the course, then writes only `courses/<id>.json` and `courses/index.json` in that folder
(`test/`, or the top folder for the live page). Commit and push those two files. Phones fetch the index at start and when they wake, and offer the new map
with one tap. Test: `tests/suite/tidx.py`. The Putt steps, number pad and pin panel are tested by `tests/suite/tview.py`.

## 1.7 additions
- `held.js`: a distance typed on the main screen moves the player and is never changed by GPS.
- `laser.js`: distances typed in the Pin screen are arcs (`S.reads`, at most two); two lock the pin at their crossing. `S.numbers` = pins typed from a sheet.
- `compass.js`: motion sensor and compass, shared by Ball and Find green. It stops by itself after two minutes.
- `find.js`: Find green. `DECL` holds magnetic declination by region; add a row for a course outside Hawaii or Northern California.
- `short.js`: chips and pitches inside 50 yards. `SHORTS` holds roll per pace of carry (rule of 12, the 50° as 10) and the judgment-based error sizes.
- `smart.js`: the smarter target. `ROUGH`, `PUTTS` and `SM` are judgment built on published strokes-gained tables, not his own rounds.

## 1.7.1

- `cutGaps()` (green.js): a bunker wholly inside a green becomes a gap in it. The outline carries `rim` (outer edge) and `gaps`; `rim(G)` for sizes and pin sheets, the outline itself for "is this green".
- A hole may carry `tees: {"Tee name": [lat, lon]}` when a tee stands off to the side of the hole's line (Hualalai 18). Otherwise the start slides along the line to match the card.
- Known: Princeville Makai 18, Lani and Ka'upu tees (403 yds) still start in the pond; their real spot could not be found on the map or the photo.
