// pad.js: the app's own number pad. Used instead of the phone's keyboard for every number, for two reasons: the number that is
// already there starts selected, so the first key replaces it; and the phone never records typing, so shaking it in a pocket
// does not bring up "Undo Typing".
let padNow = null;
// o = { title, val, unit, sign: "-" or "+" when the number may carry one, side: "L"/"R" to offer a side as well, ok: the wording on the big button, gps: show the GPS light, clear: a label
//       for a button that returns null, aim: true to show the arrow along the top of the phone with a hint under the title,
//       check: (number) => "" or what is wrong, in which case the pad stays open, done: (number or null, side) => {} }
function pad(o) {
  padNow = { ...o, buf: o.val == null || o.val === "" ? "" : String(o.val), fresh: true };
  $("padt").textContent = o.title;
  $("padu").textContent = o.unit || "";
  $("dPad").classList.toggle("aiming", !!o.aim);
  $("padh").hidden = !o.aim;
  $("padh").textContent = o.hint || "";
  padSay("");
  $("paddot").hidden = !o.gps;
  $("pads").hidden = !o.side;
  $("padc").hidden = !o.clear;
  $("padc").textContent = o.clear || "";
  $("padd").textContent = o.ok || "Done";
  $("padg").innerHTML = ["7", "8", "9", "4", "5", "6", "1", "2", "3", ".", "0", "⌫"]
    .map((k) => `<button data-k="${k}"${k === "⌫" ? ' aria-label="Delete"' : ""}>${k}</button>`)
    .join("");
  $("padm").hidden = !o.sign;
  $("padm").textContent = o.sign === "+" ? "+" : "+ / −";
  padShow();
  if (!$("dPad").open) $("dPad").showModal();
}
const padSay = (t) => {
    $("padmsg").textContent = t;
  },
  setAim = (t) => {
    if ($("padh").textContent !== t) $("padh").textContent = t;
  };
function padShow() {
  const p = padNow;
  $("padv").textContent = p.buf.replace("-", "−") || " ";
  $("padv").classList.toggle("sel", p.fresh && !!p.buf);
  $("pads")
    .querySelectorAll("button")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === p.side));
}
function padKey(k) {
  const p = padNow,
    sign = /^[+-]/.test(p.buf) ? p.buf[0] : "";
  if (k === "⌫") p.buf = p.fresh ? "" : p.buf.slice(0, -1);
  else if (k === "sign") {
    const body = p.buf.replace(/^[+-]/, "");
    p.buf = sign ? body : p.sign + body;
  } else {
    if (p.fresh) p.buf = "";
    if ((k === "." && p.buf.includes(".")) || p.buf.length > 6) return;
    p.buf += k;
  }
  p.fresh = false;
  padShow();
}
function padDone(cleared) {
  const p = padNow,
    v = parseFloat(p.buf);
  if (!cleared && !Number.isFinite(v)) return;
  const wrong = !cleared && p.check ? p.check(v) : "";
  if (wrong) return padSay(wrong);
  padNow = null;
  $("dPad").close();
  p.done(cleared ? null : v, p.side, p.buf);
}
$("padg").onclick = (e) => {
  const k = e.target.closest("button");
  if (k) padKey(k.dataset.k);
};
$("padm").onclick = () => padKey("sign");
$("pads").onclick = (e) => {
  const k = e.target.closest("button");
  if (!k) return;
  padNow.side = k.dataset.s;
  padShow();
};
$("padd").onclick = () => padDone(false);
$("padc").onclick = () => padDone(true);
$("dPad").addEventListener("close", () => {
  if (!$("dPad").open) listen(false); // closed for good, not just moving to the next number
});
addEventListener("keydown", (e) => {
  // a real keyboard, when the page is open on a computer
  if (!padNow || !$("dPad").open) return;
  if (/^[\d.]$/.test(e.key)) padKey(e.key);
  else if (e.key === "Backspace") padKey("⌫");
  else if (e.key === "-" && padNow.sign) padKey("sign");
  else if (e.key === "Enter") padDone(false);
  else return;
  e.preventDefault();
});
// Every number box opens the pad. Read-only keeps the phone's own keyboard away.
const NUMS = "input[type=number],#hi",
  numBoxes = () =>
    document.querySelectorAll(NUMS).forEach((i) => {
      i.readOnly = true;
      i.inputMode = "none";
    });
if (!oldTests()) {
  numBoxes();
  const seen = new MutationObserver(numBoxes);
  for (const id of ["sheets", "start"]) seen.observe($(id), { childList: true, subtree: true });
  document.addEventListener("click", (e) => {
    const i = e.target.closest && e.target.closest(NUMS);
    if (!i || i.disabled) return;
    const l = i.closest("label");
    pad({
      title: (l ? l.firstChild.textContent : i.getAttribute("aria-label") || "Number").trim(),
      val: i.value,
      sign: i.id === "hi" ? "+" : +i.min < 0 ? "-" : "",
      done: (v, s, text) => {
        i.value = i.id === "hi" ? text : v;
        i.dispatchEvent(new Event("input", { bubbles: true }));
        document.activeElement === i ? i.blur() : i.dispatchEvent(new Event("blur"));
        i.dispatchEvent(new Event("change", { bubbles: true }));
      },
    });
  });
}
