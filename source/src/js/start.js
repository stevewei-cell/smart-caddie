// ---- Start page: pick a course and tee, then play
function lobby() {
  putting = "";
  playing = false;
  wake();
  $("app").hidden = true;
  $("start").hidden = false;
  $("resume").hidden = !S.round;
  $("resume").textContent = `Resume at hole ${S.hole + 1}`;
  $("courses").innerHTML = shownCourses()
    .map(
      (c) =>
        `<button class="course" data-id="${esc(c.id)}" aria-pressed="${c.id === CUR.id}"><b>${esc(c.name)}</b><small>${esc(c.place)} · Par ${parOf(c)}</small></button>`,
    )
    .join("");
  $("tees").innerHTML = teeRows();
  sheetUI();
  scrollTo(0, 0);
}
function play(fresh) {
  if (fresh) {
    S.hole = 0;
    S.pins = sheetOn() ? { ...S.sheet.pins } : {};
    S.reads = {};
    S.numbers = {};
    S.chose = {};
  S.hold = {};
  }
  const keep = !fresh && S.lock && S.lock.hole === S.hole && Date.now() - S.lock.at < 108e5 ? S.lock : null; // 3 hours
  clearShot();
  setLock(keep);
  if (keep && keep.ref) target = keep.ref; // the red dot he measured to
  zoom = opening();
  view = null;
  shown = "";
  mode = "target";
  S.round = Date.now();
  save();
  playing = true;
  $("start").hidden = true;
  $("app").hidden = false;
  fields();
  render();
  wake();
}
// Select another course on the start page. Its map may still be on its way: the page only needs its index line.
function showCourse(id) {
  const c = courseEntry(id);
  if (!c) return;
  const changed = c.id !== CUR.id || !courseReady();
  CUR = c;
  S.course = c.id;
  if (changed && !loadCourse(id)) {
    unloadCourse();
    speedUI();
    warm();
  }
  tried = fails = 0;
  S.round = 0;
  S.hole = 0;
  S.pins = {};
  S.reads = {};
  S.numbers = {};
  S.chose = {};
  S.hold = {};
  gps = null;
  clearShot();
  save();
}
// Start fetching the selected course so that Start round does not have to wait. Says so only if it fails.
const startNote = (t) => {
  $("cst").textContent = t;
};
function warm() {
  const id = CUR.id;
  startNote("");
  return openCourse(id).then(
    () => true,
    () => {
      if (CUR.id === id && !courseReady() && !playing) startNote(`${CUR.name}: ${DOWNLOAD_FAILED}`);
      return false;
    },
  );
}
// Start round and Resume: straight in if the course is in memory, otherwise once its file has arrived.
let starting = false;
function start(fresh) {
  if (courseReady()) return play(fresh);
  if (starting) return;
  starting = true;
  const id = CUR.id,
    label = $("play").textContent;
  $("play").textContent = "Loading course…";
  $("play").disabled = $("resume").disabled = true;
  warm().then((ok) => {
    starting = false;
    $("play").textContent = label;
    $("play").disabled = $("resume").disabled = false;
    if (ok && CUR.id === id && !playing) play(fresh);
  });
}
$("courses").onclick = (e) => {
  const b = e.target.closest(".course");
  if (!b) return;
  if (b.dataset.id !== CUR.id) showCourse(b.dataset.id);
  lobby();
};
$("tees").onclick = (e) => {
  if (setTee(e)) $("tees").innerHTML = teeRows();
};
$("play").onclick = () => start(true);
$("resume").onclick = () => start(false);
$("toStart").onclick = () => {
  $("dMenu").close();
  lobby();
};

// ---- Manage courses: which ones show on the start page and are kept on this phone
const mb = (bytes) => `${Math.max(0.1, bytes / 1e6).toFixed(1)} MB`;
let courseNotes = {}; // id -> a progress or failure line that replaces the usual status
async function manageUI() {
  const have = await Store.saved().catch(() => ({})),
    on = shownCourses(),
    state = (c) =>
      courseNotes[c.id] ||
      (hasData(c) || have[c.id] === "current"
        ? "Saved on this phone"
        : have[c.id] === "old"
          ? "Saved on this phone. An update is waiting for a signal"
          : "Not on this phone");
  $("clist").innerHTML = COURSES.map(
    (c) =>
      `<label class="crow"><span><b>${esc(c.name)}</b><small>${esc(c.place)}${c.bytes ? " · " + mb(c.bytes) : ""}</small><small class="cs" role="status">${esc(state(c))}</small></span><input type="checkbox" role="switch" class="sw" data-id="${esc(c.id)}" aria-label="Show ${esc(c.name)} and keep it on this phone"${isOn(c) ? " checked" : ""}${isOn(c) && on.length < 2 ? " disabled" : ""}></label>`,
  ).join("");
  const kept = COURSES.filter((c) => !hasData(c) && have[c.id]);
  $("cuse").textContent = COURSES.some((c) => !hasData(c))
    ? `${kept.length} of ${COURSES.length} courses on this phone, about ${mb(kept.reduce((a, c) => a + c.bytes, 0))}.${on.length < 2 ? " One course always stays on." : ""}`
    : on.length < 2
      ? "One course always stays on."
      : "";
}
async function setShown(id, want) {
  const c = courseEntry(id);
  if (!c || (!want && shownCourses().length < 2 && isOn(c))) return manageUI();
  S.shown = { ...S.shown, [id]: want };
  delete courseNotes[id];
  if (!want) {
    // hidden, and its map leaves the phone. Tee, green speed, fixes and pin sheet for it stay in the settings.
    if (CUR.id === id) showCourse(shownCourses()[0].id);
    save();
    await Store.remove(id).catch(() => {});
    return manageUI();
  }
  save();
  if (hasData(c)) return manageUI();
  courseNotes[id] = "Downloading…";
  await manageUI();
  try {
    await Store.download(c);
    delete courseNotes[id];
  } catch (e) {
    if (isOn(c)) courseNotes[id] = "Not on this phone. " + DOWNLOAD_FAILED;
  }
  return manageUI();
}
$("mng").onclick = () => {
  courseNotes = {};
  manageUI();
  open("dCourses");
};
$("clist").onchange = (e) => {
  const id = e.target.dataset.id;
  if (id) setShown(id, e.target.checked);
};
$("dCourses").addEventListener("close", () => {
  if (!playing) lobby();
});
$("addc").onclick = () => {
  $("addbox").hidden = !$("addbox").hidden;
};
$("copyc").onclick = () => {
  const t = `Map a new course for my Smart Caddie app: ${$("newc").value.trim() || "[course name and town]"}. Use the golf course mapping skill, and show it to me to review before adding it.`;
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(
    () => {
      $("copied").textContent = "Copied. Paste it into Claude.";
    },
    () => {
      $("copied").textContent = t;
    },
  );
};
