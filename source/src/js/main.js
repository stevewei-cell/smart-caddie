// ---- Start-up
new ResizeObserver(() => {
  if (playing && !drag) {
    view = null;
    render();
  }
}).observe($("mapbox"));
// A phone can freeze the page and bring it back without reloading it: start GPS and weather again.
addEventListener("pageshow", (e) => {
  if (e.persisted) wake();
});

settleShown();
{
  const last = courseEntry(S.course);
  CUR = last && isOn(last) ? last : shownCourses()[0];
  S.course = CUR.id;
}
started = true;
const inHand = loadCourse(CUR.id); // true when the course came with the page; otherwise its file is fetched below
speedUI();
bagUI();
rollsUI();
fields();
// test pins are for one day only
if (S.sheet && S.sheet.date === "test" && S.sheet.at !== today()) {
  const o = S.sheet.pins,
    P = {};
  for (const k in S.pins) if (JSON.stringify(S.pins[k]) !== JSON.stringify(o[k])) P[k] = S.pins[k];
  S.pins = P;
  S.sheet = null;
  save();
}
// back mid-round: straight to the hole. A new day starts at the course list.
const midRound = S.round && Date.now() - S.round < 216e5;
if (inHand) midRound ? play(false) : lobby();
else if (midRound) {
  // the saved copy usually arrives within a blink; if it has to come over the air, show the start page meanwhile
  const id = CUR.id,
    slow = setTimeout(lobby, 400);
  warm().then((ok) => {
    clearTimeout(slow);
    if (ok && CUR.id === id && S.round && !playing) play(false);
    else if (!playing) lobby();
  });
} else {
  lobby();
  warm();
}
hashPins();
setTimeout(() => {
  checkIndex();
  syncCourses();
}, 1500);

// Offline copy of the page itself. Not in the test build, and only where the browser allows it (https or localhost).
if ("serviceWorker" in navigator && window.isSecureContext && !window.__t)
  addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  });
