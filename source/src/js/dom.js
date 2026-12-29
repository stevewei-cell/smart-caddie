// ---- Writing to the page
// Changing text makes the browser lay the page out again, even when the new text equals the old. The cards are
// worked out afresh on every GPS tick and every drag frame, and mostly come out the same, so their writes are
// collected here and only real differences reach the page. Call flushText() before anything measures the page.
const outNow = new Map(), // id -> [is it HTML, value] written since the last flush
  shownHTML = {}; // id -> the HTML now on the page, for elements last written as HTML
const setText = (id, v) => outNow.set(id, [false, String(v)]),
  setHTML = (id, v) => outNow.set(id, [true, v]),
  sheetHTML = (id, v) => quickNow || setHTML(id, v), // parts of the Plays like sheet: skipped while it cannot be open
  textNow = (id) => (outNow.has(id) ? outNow.get(id)[1] : $(id).textContent);
let quickNow = false; // true while a drag is being redrawn
function flushText() {
  for (const [id, [isHTML, v]] of outNow) {
    const el = $(id);
    if (isHTML) {
      if (shownHTML[id] !== v) {
        el.innerHTML = v;
        shownHTML[id] = v;
      }
    } else if (shownHTML[id] !== undefined || el.textContent !== v) {
      el.textContent = v;
      shownHTML[id] = undefined;
    }
  }
  outNow.clear();
}
// The same for attributes and the hidden flag.
const setAttr = (el, name, v) => {
  v = String(v);
  if (el.getAttribute(name) !== v) el.setAttribute(name, v);
};
const setHidden = (el, v) => {
  v = !!v;
  if (el.hidden !== v) el.hidden = v;
};
