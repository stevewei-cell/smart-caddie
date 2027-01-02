// ---- Course files kept on the phone
// A course that is switched on is saved with the browser's Cache API under its address courses/<id>.json?v=<hash>,
// so it opens with no signal. The hash comes from the course index in the page: when a course is re-mapped the hash
// changes, the new file is fetched when there is a signal, and the older saved copy is used when there is not.
// The live page and the /test/ page keep separate saves.
const Store = (() => {
  const NAME = "smartcaddie-courses-" + (TEST ? "test" : "live"),
    address = (c) => `courses/${c.id}.json?v=${c.v}`,
    isFile = (request, id) => new URL(request.url).pathname.endsWith(`/courses/${id}.json`),
    isCurrent = (request, c) => new URL(request.url).search === "?v=" + c.v;
  // The saved copies, or null where the browser has no cache storage (very old, or private browsing).
  const box = async () => {
    try {
      return "caches" in self ? await caches.open(NAME) : null;
    } catch (e) {
      return null;
    }
  };
  const valid = (data, c) => !!data && data.id === c.id && Array.isArray(data.holes) && !!data.feat;
  // Fetch one course file, check it really is that course (not an error page), save it and drop older versions.
  async function download(c, ms = FETCH_MS) {
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), ms);
    try {
      const res = await fetch(address(c), { signal: stop.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const text = await res.text(),
        data = JSON.parse(text);
      if (!valid(data, c)) throw new Error("not this course");
      const b = await box();
      if (b) {
        try {
          await b.put(address(c), new Response(text, { headers: { "Content-Type": "application/json" } }));
          for (const q of await b.keys()) if (isFile(q, c.id) && !isCurrent(q, c)) await b.delete(q);
        } catch (e) {} // no room on the phone: the course still opens this time
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }
  async function savedCopy(c, wantCurrent) {
    const b = await box();
    if (!b) return null;
    for (const q of await b.keys())
      if (isFile(q, c.id) && isCurrent(q, c) === wantCurrent) {
        try {
          const data = await (await b.match(q)).json();
          if (valid(data, c)) return data;
        } catch (e) {}
        await b.delete(q); // damaged: fetch it again
      }
    return null;
  }
  // The course's data: the saved current version, else a fresh download, else an older saved version.
  async function get(c) {
    const now = await savedCopy(c, true);
    if (now) return now;
    const old = await savedCopy(c, false);
    try {
      return await download(c, old ? FETCH_OLD_MS : FETCH_MS);
    } catch (e) {
      if (old) return old;
      throw e;
    }
  }
  // Which courses are saved: { id: "current" | "old" }
  async function saved() {
    const b = await box(),
      out = {};
    if (!b) return out;
    for (const q of await b.keys()) {
      const m = /\/courses\/([^/]+)\.json$/.exec(new URL(q.url).pathname),
        c = m && courseEntry(m[1]);
      if (!c) await b.delete(q); // a course that is no longer in the app
      else if (isCurrent(q, c) || !out[c.id]) out[c.id] = isCurrent(q, c) ? "current" : "old";
    }
    return out;
  }
  async function remove(id) {
    const b = await box();
    if (b) for (const q of await b.keys()) if (isFile(q, id)) await b.delete(q);
  }
  return { get, download, saved, remove };
})();

// ---- Which courses are switched on
// Courses that came with the page itself (test.html, a standalone build) are always on hand; the switch only hides them.
const isOn = (c) => S.shown[c.id] ?? (DEFAULT_ON.includes(c.id) || c.id === S.course),
  shownCourses = () => COURSES.filter(isOn);
// Record a choice for every course now, so a course added to the app later starts off rather than follow a rule.
function settleShown() {
  for (const c of COURSES) if (typeof S.shown[c.id] !== "boolean") S.shown[c.id] = isOn(c);
  if (!COURSES.some(isOn)) S.shown[COURSES[0].id] = true;
}
// Fetch, without holding them in memory, the switched-on courses that are missing from the phone or out of date.
// Runs once a little after the page opens, and never while the page is hidden.
let syncing = false;
async function syncCourses() {
  if (syncing || document.hidden) return;
  syncing = true;
  try {
    const have = await Store.saved();
    for (const c of shownCourses())
      if (!hasData(c) && have[c.id] !== "current" && !document.hidden) await Store.download(c).catch(() => {});
  } catch (e) {}
  syncing = false;
}
// Ask for a newer course index, at start and whenever the phone wakes. If the course in play has changed, fetch it and offer it with one
// tap, so nothing moves under you in the middle of a hole.
let indexAsked = 0,
  newMap = false;
async function checkIndex() {
  if (COURSES.some(hasData) || Date.now() - indexAsked < (playing ? 2e7 : 60000)) return; // once a round
  indexAsked = Date.now();
  try {
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), 8000),
      res = await fetch("courses/index.json", { cache: "no-store", signal: stop.signal });
    if (!res.ok) return;
    const x = await res.json();
    clearTimeout(timer);
    const was = CUR.v,
      id = CUR.id;
    if (!takeIndex(x)) return;
    try {
      localStorage.setItem(INDEX_KEY, JSON.stringify(x));
    } catch (e) {}
    settleShown();
    if (CUR.id !== id || CUR.v !== was) {
      const data = await Store.download(CUR);
      if (playing) {
        newMap = data;
        status();
      } else {
        unloadCourse();
        LOADED = data;
        loadCourse(CUR.id);
      }
    }
    if (!playing) lobby();
    syncCourses();
  } catch (e) {} // no signal: what is on the phone still works
}
function useNewMap() {
  const data = newMap;
  newMap = false;
  if (!data || data.id !== CUR.id) return;
  const hole = S.hole;
  unloadCourse();
  LOADED = data;
  loadCourse(data.id);
  S.hole = hole;
  view = null;
  render();
  say("The updated map is on.");
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && started) checkIndex();
});
