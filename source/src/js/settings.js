// settings.js: the menu sheets: clubs, wedges, handicap, finger aiming, green speed, tournament mode, green fixes.
function fields() {
  {
    const t = tee(),
      ph = playing18(t);
    $("hline").textContent =
      ph == null
        ? "This tee has no rating, so strokes are not shown."
        : `Playing handicap ${phText(ph)} from ${t.name} at ${CUR.name} (rating ${t.rating.toFixed(1)}, slope ${t.slope}). Index set ${new Date(S.hiSet + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.`;
  }
  $("fline").textContent =
    `One finger covers about ${((100 * S.finger) / S.arm).toFixed(1)} yds at 100 yds, and ${((200 * S.finger) / S.arm).toFixed(1)} at 200.`;
  for (const [i, v] of [
    ["ws", n(wx.speed)],
    ["wt", n(wx.temp)],
    ["wa", n(wx.alt)],
    ["bt", S.base.temp],
    ["ba", S.base.alt],
    ["fg", S.finger],
    ["fa", S.arm],
    ["hi", hiText()],
    ["al", S.allow],
  ])
    if (document.activeElement !== $(i)) $(i).value = v;
  $("wf").value = n(wx.from / 22.5) % 16;
}
function bagUI() {
  $("wed").innerHTML =
    `<div class="wed"><span>Wedge</span>${SW.map((t) => `<span>${t === "full" ? "Full" : t}</span>`).join("")}</div>` +
    S.wedges
      .map(
        (w, i) =>
          `<div class="wed"><input id="w${i}_0" aria-label="Wedge name" value="${esc(w[0])}">${SW.map((t, j) => `<input id="w${i}_${j + 1}" type="number" inputmode="numeric" min="0" max="200" aria-label="${esc(w[0])} ${t} swing yards" value="${w[j + 1] || ""}">`).join("")}</div>`,
      )
      .join("");
  $("bag").innerHTML = S.bag
    .map(
      (c, i) =>
        `<div class="bag"><input id="cn${i}" aria-label="Club name" value="${esc(c[0])}"><input id="cy${i}" aria-label="Carry yards" type="number" inputmode="numeric" min="20" max="320" value="${esc(c[1])}"><button data-x="${i}" aria-label="Remove ${esc(c[0])}">✕</button></div>`,
    )
    .join("");
}
function rollsUI() {
  $("rolls").innerHTML = SHORTS.map(
    (q) => `<label>${esc(q[1])} ${q[2]}<input data-roll="${q[0]}" type="number" inputmode="decimal" min="0" max="8" step="0.1" value="${r1(rollsFor(q))}"></label>`,
  ).join("");
}
$("rolls").addEventListener("change", (e) => {
  const id = e.target.dataset.roll,
    v = parseFloat(e.target.value);
  if (!id) return;
  S.rolls = { ...S.rolls };
  if (v > 0 && v <= 8) S.rolls[id] = v;
  else delete S.rolls[id];
  save();
  rollsUI();
});
// sheets
const open = (id) => {
  fields();
  $(id).showModal();
  document.activeElement.blur();
};
document.querySelectorAll("dialog").forEach((d) => {
  d.addEventListener("click", (e) => {
    if ((e.target === d && !d.classList.contains("aiming")) || e.target.closest("[data-close]")) d.close();
  });
  d.addEventListener("close", () => render());
});
$("plbox").onclick = () => open("dPL");
$("wbtn").onclick = () => open("dPL");
$("gear").onclick = () => open("dMenu");
const hiText = () => (!Number.isFinite(S.hi) ? "" : S.hi < 0 ? "+" + (-S.hi).toFixed(1) : S.hi.toFixed(1));
const teeRows = () =>
  CUR.tees
    .map(
      (t, i) =>
        `<button class="tee" data-i="${i}" aria-pressed="${i === teeI()}"><i style="background:${esc(t.color)}"></i><span>${esc(t.name)}<small>${t.rating && t.slope ? `Rating ${(+t.rating).toFixed(1)} · Slope ${t.slope}` : "No rating listed"}</small></span><span class="r">${t.yards.reduce((a, b) => a + b, 0).toLocaleString()}${playing18(t) == null ? "" : `<small>${phText(playing18(t))} stroke${playing18(t) === 1 ? "" : "s"}</small>`}</span></button>`,
    )
    .join("") +
  `<p class="m">Handicap Index ${hiText()}${S.allow === 100 ? "" : `, ${S.allow}% allowance`}. Change it in the menu under My handicap.</p>`;
const setTee = (e) => {
  const b = e.target.closest(".tee");
  if (!b) return false;
  S.tees = { ...S.tees, [CUR.id]: +b.dataset.i };
  save();
  return true;
};
$("info").onclick = () => {
  $("tees2").innerHTML = teeRows();
  open("dTee");
};
$("tees2").onclick = (e) => {
  if (setTee(e)) {
    view = null;
    fields();
    $("dTee").close();
  }
};
$("wf").innerHTML = PTS.map((p, i) => `<option value="${i}">${p}</option>`).join("");
for (const i of ["ws", "wt", "wa", "wf"])
  $(i).addEventListener("change", () => {
    const g = (k, lo, hi, d) => {
      const v = parseFloat($(k).value);
      return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
    };
    setWx({
      speed: g("ws", 0, 60, wx.speed),
      temp: g("wt", 20, 120, wx.temp),
      alt: g("wa", -300, 12000, wx.alt),
      from: +$("wf").value * 22.5,
      gust: 0,
      src: "manual",
      at: Date.now(),
    });
  });
for (const [i, k, lo, hi] of [
  ["bt", "temp", 30, 110],
  ["ba", "alt", -300, 12000],
])
  $(i).addEventListener("change", () => {
    const v = parseFloat($(i).value);
    if (Number.isFinite(v)) S.base = { ...S.base, [k]: Math.max(lo, Math.min(hi, v)) };
    save();
    fields();
    render();
  });
for (const [i, k, lo, hi] of [
  ["fg", "finger", 0.3, 1.5],
  ["fa", "arm", 12, 40],
])
  $(i).addEventListener("change", () => {
    const v = parseFloat($(i).value);
    if (Number.isFinite(v)) S[k] = Math.max(lo, Math.min(hi, v));
    save();
    fields();
    render();
  });
$("hi").addEventListener("change", () => {
  const x = $("hi").value.trim(),
    v = parseFloat(x.replace("+", ""));
  if (Number.isFinite(v) && v <= 54 && (x[0] !== "+" || v <= 10)) {
    const d = new Date();
    S.hi = Math.round((x[0] === "+" ? -v : v) * 10) / 10;
    S.hiSet = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  save();
  fields();
  render();
});
$("al").addEventListener("change", () => {
  const v = parseFloat($("al").value);
  if (Number.isFinite(v)) S.allow = Math.max(10, Math.min(100, Math.round(v)));
  save();
  fields();
  render();
});
$("live").onclick = weather;
$("bag").addEventListener("change", (e) => {
  const m = e.target.id.match(/^c([ny])(\d+)$/);
  if (!m) return;
  S.bag = S.bag.map((c, i) =>
    i === +m[2]
      ? m[1] === "n"
        ? [e.target.value.trim() || "Club", c[1]]
        : [c[0], parseFloat(e.target.value) || 0]
      : c,
  );
  save();
  render();
});
$("wed").addEventListener("change", (e) => {
  const m = e.target.id.match(/^w(\d+)_(\d)$/);
  if (!m) return;
  S.wedges = S.wedges.map((w, i) =>
    i === +m[1]
      ? w.map((v, j) =>
          j !== +m[2]
            ? v
            : j
              ? Math.max(0, Math.min(200, parseFloat(e.target.value) || 0))
              : e.target.value.trim() || "Wedge",
        )
      : w,
  );
  sel = null;
  save();
  render();
});
$("bag").addEventListener("click", (e) => {
  const i = e.target.dataset.x;
  if (i != null) {
    S.bag = S.bag.filter((_, j) => j !== +i);
    save();
    bagUI();
    render();
  }
});
$("add").onclick = () => {
  S.bag = [...S.bag, ["New club", 170]];
  save();
  bagUI();
  render();
};
const r1 = (x) => String(Math.round(x * 10) / 10);
function speedUI(bad) {
  const g = S.speeds[CUR.id],
    s = stimp();
  $("gsn").textContent =
    bad ||
    `${CUR.name}: ${g ? (g.by === "p" ? `set from your ${r1(g.v)} paces` : `set to stimp ${r1(s)}`) : "not set yet, so using stimp 10"}. Fill in either one. Measure paces on a level spot.`;
  $("stp").value = r1(s);
  $("stpp").value = r1((s * S.toe) / 10);
  $("toe").value = S.toe;
  $("gsgo").textContent = `Green speed here: stimp ${r1(s)}. Change`;
}
for (const [i, by] of [
  ["stp", "s"],
  ["stpp", "p"],
])
  $(i).onchange = () => {
    const v = parseFloat($(i).value),
      k = by === "p" ? S.toe / 10 : 1,
      lo = Math.ceil(60 * k) / 10,
      hi = Math.floor(150 * k) / 10,
      ok = v >= lo && v <= hi;
    if (ok) S.speeds = { ...S.speeds, [CUR.id]: { by, v } };
    save();
    speedUI(ok ? "" : `Enter a number from ${lo} to ${hi}.`);
    render();
  };
$("toe").onchange = () => {
  const v = parseFloat($("toe").value);
  if (v >= 6 && v <= 20) S.toe = v;
  save();
  speedUI();
  render();
};
$("gsgo").onclick = () => {
  $("dPL").close();
  lobby();
  $("gsd").scrollIntoView({ block: "center" });
};
for (const [i, k] of [
  ["slope", "slope"],
  ["arrows", "arrows"],
  ["bias", "bias"],
  ["bias2", "bias"],
  ["tm", "tour"],
]) {
  $(i).checked = S[k];
  $(i).onchange = () => {
    S[k] = $(i).checked;
    if (k === "bias") $("bias").checked = $("bias2").checked = S.bias;
    if (k === "tour") sel = null;
    save();
    render();
  };
}
$("fix").onclick = () => {
  if (!gps || gps.acc > 12 || dist(gps.p, H().green) > 45) {
    $("fixline").textContent = "Not saved. This needs a good GPS fix while you stand on this green.";
    return;
  }
  S.fixes = { ...S.fixes, [COURSE.id]: { ...fix(), [S.hole]: gps.p } };
  save();
  $("fixline").textContent = `Saved for hole ${S.hole + 1}.`;
  render();
};
$("unfix").onclick = () => {
  const f = { ...fix() };
  delete f[S.hole];
  S.fixes = { ...S.fixes, [COURSE.id]: f };
  save();
  $("fixline").textContent = `Hole ${S.hole + 1} is back to the original map.`;
  render();
};
