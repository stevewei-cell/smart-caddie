// input.js: hole buttons, pinch-zoom, and dragging the target, aim, yourself, the pin and the ball.
const clearShot = () => {
  putting = "";
  pv.run++;
  target = me = sel = ball = null;
  shortPick = "";
  listen(false); // and stop following a remembered target
  unlock();
  mid = false;
};
const go = (d) => {
  S.hole = (S.hole + d + N()) % N();
  const was = me;
  clearShot();
  zoom = opening();
  shown = "";
  view = null;
  mode = "target";
  save();
  render();
  if (was) gpsBurst();
};
$("prev").onclick = () => go(-1);
$("next").onclick = () => go(1);
$("toast").onclick = () => {
  if (toastAct) toastAct();
};
$("mT").onclick = () => {
  mode = "target";
  render();
};
$("mM").onclick = () => {
  mode = "me";
  render();
};
$("usegps").onclick = () => {
  me = ball = null;
  unlock();
  if (mode === "me" || mode === "ball") mode = "target";
  render();
  gpsAsk();
  gpsLight();
};
$("reset").onclick = () => {
  const had = S.pins[S.hole];
  mid = !!had && !(mid && !target);
  target = null;
  sel = null;
  shown = "";
  if (mode === "pin") mode = "target";
  render();
  if (had) say(mid ? "Target is the middle of the green. Tap Reset again for the pin." : "Target is the pin.");
};
// Only the map zooms. Safari ignores the page's own zoom settings, so pinches anywhere else are stopped here; without this a pinch that
// starts on the buttons enlarges the whole page, and the map then swallows the pinch that would undo it.
for (const t of ["gesturestart", "gesturechange"])
  document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
document.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  },
  { passive: false },
);
$("zout").onclick = () => {
  shown = "";
  render();
};
$("views").onclick = (e) => {
  const v = e.target.dataset.v;
  if (v) {
    zoom = v;
    shown = "";
    if (mode === "pin") mode = "target";
    render();
  }
};
$("club").onchange = () => {
  sel = $("club").value || null;
  render();
};
// pinch to zoom, one finger to pan once zoomed; tapping Hole or Green goes back to the normal view
{
  const box = $("mapbox");
  let g = null,
    q = 0;
  const paint = () => {
    if (!q)
      q = requestAnimationFrame(() => {
        q = 0;
        if (last) draw(last);
      });
  };
  const zoomTo = (f, b, m) => {
    const W = $("map").clientWidth,
      Q = $("map").clientHeight;
    f = Math.max(0.4, Math.min(10, f));
    const lim = (v, s) => Math.max(-0.6 * s, Math.min(1.6 * s, v + s / 2 / f)) - s / 2 / f;
    zm = { f, x: lim(b[0] - m[0] / f, W), y: lim(b[1] - m[1] / f, Q) };
    paint();
  };
  const read = (e) => {
    const o = $("map").getBoundingClientRect(),
      t = [...e.touches].slice(0, 2).map((a) => [a.clientX - o.left, a.clientY - o.top]);
    return t.length > 1
      ? {
          n: 2,
          m: [(t[0][0] + t[1][0]) / 2, (t[0][1] + t[1][1]) / 2],
          d: Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]) || 1,
        }
      : { n: 1, m: t[0], d: 1 };
  };
  const start = (e) => {
    if (!e.touches.length) {
      g = null;
      return;
    }
    const t = read(e);
    if (t.n === 1 && (mode !== "target" || e.target.closest("button,select") || (zm.f === 1 && !zm.x && !zm.y))) {
      g = null;
      return;
    }
    if (t.n === 2) {
      if (drag) {
        if (typeof held === "function") held();
        else target = held;
        drag = null;
        render();
      }
      e.preventDefault();
    }
    g = { ...t, f: zm.f, b: [t.m[0] / zm.f + zm.x, t.m[1] / zm.f + zm.y] };
  };
  box.addEventListener("touchstart", start, { passive: false });
  box.addEventListener("touchend", start, { passive: false });
  box.addEventListener("touchcancel", () => {
    g = null;
  });
  box.addEventListener(
    "touchmove",
    (e) => {
      if (!g || drag) return;
      const t = read(e);
      e.preventDefault();
      if (t.n !== g.n) return start(e);
      if (t.n === 1 && Math.hypot(t.m[0] - g.m[0], t.m[1] - g.m[1]) < 6 && !g.go) return;
      g.go = true;
      quiet = Date.now();
      zoomTo(t.n === 2 ? (g.f * t.d) / g.d : g.f, g.b, t.m);
    },
    { passive: false },
  );
  for (const t of ["gesturestart", "gesturechange"])
    box.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  box.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const o = $("map").getBoundingClientRect(),
        m = [e.clientX - o.left, e.clientY - o.top];
      zoomTo(zm.f * Math.exp(-e.deltaY * 0.01), [m[0] / zm.f + zm.x, m[1] / zm.f + zm.y], m);
    },
    { passive: false },
  );
}
const at = (e) => {
  const b = $("map").getBoundingClientRect();
  return unwrap([view.x0 + (e.clientX - b.left) * view.k, view.y0 + (e.clientY - b.top) * view.k], view.v);
};
$("map").onclick = (e) => {
  if (mode !== "target" || Date.now() - quiet < 350) return;
  target = at(e);
  sel = null;
  render();
}; // moving the target goes back to the suggested club
// Me: press anywhere and drag; the shot updates as you go
{
  const el = $("map");
  let from = null,
    wait = 0;
  const to = (q) => {
    const h = heldNow();
    if (h) setLock({ ...h, p: move(heldTo(h), bear(heldTo(h), q), h.d, 0) }); // he knows how far, so he only slides around
    else me = q;
    ball = null;
    gpsOff();
    if (target && dist(target, green()) > 40) target = null;
    render();
  };
  el.addEventListener("pointerdown", (e) => {
    if (mode !== "me" || !e.isPrimary || e.button) return;
    drag = "me";
    const was = [me, lock];
    held = () => {
      me = was[0];
      setLock(was[1]);
    };
    from = [e.clientX, e.clientY];
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (drag !== "me" || !from || !e.isPrimary) return;
    if (from.length === 2 && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 4) return;
    from.length = 3;
    const q = at(e);
    if (!wait)
      wait = requestAnimationFrame(() => {
        wait = 0;
        if (drag === "me") to(q);
      });
  });
  el.addEventListener("pointerup", (e) => {
    if (drag !== "me" || !e.isPrimary) return;
    to(at(e));
    drag = null;
    render();
  });
  el.addEventListener("pointercancel", () => {
    if (drag === "me") {
      drag = null;
      render();
    }
  });
}
// the nearest spot toward the middle that is on the green, a yard and a half in from the edge
function onGreen(q) {
  const G = greenPoly(),
    m = green();
  if (!G) return q;
  const D = dist(m, q),
    b = bear(m, q),
    ok = (d) => inside(move(m, b, d, 0), G);
  if (D < 0.3 || (ok(D) && ok(D + 1.5))) return q;
  if (G.gaps) {
    // sand in the middle: the nearest green to where he put it, a yard and a half clear of any edge
    const good = (p) => inside(p, G) && [0, 90, 180, 270].every((a) => inside(move(p, a, 1.5, 0), G));
    if (good(q)) return q;
    for (let e = 0.5; e < 60; e += 0.5)
      for (let a = 0; a < 360; a += 15) {
        const p = move(q, b + 180 + a, e, 0);
        if (good(p)) return p;
      }
  }
  let lo = 0,
    hi = D + 1.5;
  if (!ok(0)) return q;
  for (let d = 0; d <= D + 1.5; d += 0.5)
    if (!ok(d)) {
      hi = d;
      break;
    }
  return move(m, b, Math.max(0, Math.min(D, hi - 1.5)), 0);
}
// Pin and Ball: press anywhere and slide. The ball stays on its arc. The flag moves freely until you type a rangefinder distance, then stays at it
{
  const el = $("map");
  let k = null,
    wait = 0;
  const add = (p, a, b) => {
    const P = xy(p),
      A = xy(a),
      B = xy(b);
    return ll([P[0] + B[0] - A[0], P[1] + B[1] - A[1]]);
  };
  const step = (e) => {
    const q = add(k.p, k.a, at(e));
    if (k.m === "pin") {
      if (!slidePin(q)) return;
    } else {
      ball = { ...ball, b: bear(ball.o, q) };
      me = move(ball.o, ball.b, ball.d, 0);
    }
    render();
  };
  el.addEventListener("pointerdown", (e) => {
    if ((mode !== "pin" && mode !== "ball") || !e.isPrimary || e.button) return;
    if (mode === "pin") {
      const p = flag(),
        was = S.pins,
        l0 = lock;
      k = { m: "pin", p, a: at(e), xy: [e.clientX, e.clientY] };
      held = () => {
        S.pins = was;
        setLock(l0);
      };
    } else {
      const b = ball,
        w = me;
      k = { m: "ball", p: me, a: at(e) };
      held = () => {
        ball = b;
        me = w;
      };
    }
    drag = mode;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (!k || drag !== k.m || !e.isPrimary || wait) return;
    wait = requestAnimationFrame(() => {
      wait = 0;
      if (k && drag === k.m) step(e);
    });
  });
  const end = (e) => {
    if (!k || !e.isPrimary) return;
    const on = drag === k.m;
    k = null;
    if (on) {
      drag = null;
      save();
      render();
    }
  };
  el.addEventListener("pointerup", (e) => {
    const from = k && drag === k.m && k.xy,
      far = from ? Math.hypot(e.clientX - from[0], e.clientY - from[1]) : 0,
      was = held;
    if (from && far < 8) {
      // a tap, not a slide
      if (typeof was === "function") was();
      end(e);
      tapArc(e);
      return;
    }
    if (k && drag === k.m) step(e);
    end(e);
    if (from && pinLocked()) lockedSay();
  });
  el.addEventListener("pointercancel", end);
}
$("tst").hidden = !TEST;
let due = 0,
  grab = [0, 0];
for (const id of ["hC", "hA"]) {
  const el = $(id);
  el.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    drag = id;
    held = target;
    const c = el.getBoundingClientRect();
    grab = [e.clientX - c.left - 24, e.clientY - c.top - 24];
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  el.onpointermove = (e) => {
    if (drag !== id || due) return;
    const q = at({ clientX: e.clientX - grab[0], clientY: e.clientY - grab[1] });
    due = requestAnimationFrame(() => {
      due = 0;
      if (drag !== id) return;
      const p = pos();
      target = id === "hA" && last && last.off != null ? move(p, bear(p, q), dist(p, q), last.off) : q;
      sel = null;
      render();
    });
  };
  el.onpointerup = el.onpointercancel = () => {
    drag = null;
    render();
  };
}
