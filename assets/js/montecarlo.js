(function () {
  var art = document.getElementById("portfolio-management");
  if (!art) return;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function cssv(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  function gauss() { return Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(2 * Math.PI * Math.random()); }

  var fig = document.createElement("figure");
  fig.className = "mc";
  fig.innerHTML =
    '<canvas aria-label="Interactive illustration: simulated price paths with draggable take-profit and stop-loss levels"></canvas>' +
    '<div class="stats"><span class="tp">take-profit hit <b>&ndash;</b></span><span class="sl">stop-loss hit <b>&ndash;</b></span>' +
    '<span class="op">still open <b>&ndash;</b></span></div>' +
    '<figcaption>An illustration of Monte Carlo take-profit and stop-loss calibration, with simulated price paths. For the chosen pair of levels, the readout shows the share of paths that reach take-profit first, stop-loss first, or neither by the horizon. Drag the dashed lines to move the levels; tap elsewhere to resample.</figcaption>';
  art.appendChild(fig);
  var cv = fig.querySelector("canvas"), c = cv.getContext("2d");
  var st = { tp: fig.querySelector(".tp b"), sl: fig.querySelector(".sl b"), op: fig.querySelector(".op b") };

  var NP = 90, T = 120, VOL = 0.0095, DRIFT = 0.0003;
  var paths = [], tp = 0.10, sl = -0.06, YMAX = 0.17, W = 0, H = 0, PADL = 8, PADR = 72;
  function sample() {
    paths = [];
    for (var i = 0; i < NP; i++) {
      var p = [0], v = 0;
      for (var t = 1; t <= T; t++) { v += DRIFT + VOL * gauss(); p.push(Math.exp(v) - 1); }
      paths.push(p);
    }
  }
  // Size from the figure, never from the canvas itself: a canvas measured off its own pixel
  // buffer (e.g. if the stylesheet is stale) grows by devicePixelRatio on every resize.
  function size() {
    var dpr = window.devicePixelRatio || 1;
    W = fig.clientWidth; H = 230;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function X(t) { return PADL + t / T * (W - PADL - PADR); }
  function Y(r) { return H / 2 - r / YMAX * (H / 2 - 10); }
  function R(y) { return (H / 2 - y) / (H / 2 - 10) * YMAX; }

  function draw(upto) {
    var acc = cssv("--accent"), mut = cssv("--text-muted"), txt = cssv("--text"), red = "#d0574f";
    c.clearRect(0, 0, W, H);
    // entry line
    c.strokeStyle = mut; c.globalAlpha = 0.35; c.lineWidth = 1; c.setLineDash([]);
    c.beginPath(); c.moveTo(PADL, Y(0)); c.lineTo(W - PADR, Y(0)); c.stroke(); c.globalAlpha = 1;

    var nTP = 0, nSL = 0;
    paths.forEach(function (p) {
      var hit = 0, end = upto;
      for (var t = 1; t <= upto; t++) {
        if (p[t] >= tp) { hit = 1; end = t; break; }
        if (p[t] <= sl) { hit = -1; end = t; break; }
      }
      if (hit > 0) nTP++; else if (hit < 0) nSL++;
      c.strokeStyle = hit > 0 ? acc : hit < 0 ? red : mut;
      c.globalAlpha = hit ? 0.55 : 0.22;
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(X(0), Y(0));
      for (var u = 1; u <= end; u++) c.lineTo(X(u), Y(Math.max(-YMAX, Math.min(YMAX, p[u]))));
      c.stroke();
      if (hit) {
        c.globalAlpha = 0.9; c.fillStyle = c.strokeStyle;
        c.beginPath(); c.arc(X(end), Y(hit > 0 ? tp : sl), 1.8, 0, 6.28); c.fill();
      }
    });
    c.globalAlpha = 1;

    // the two levels, with handles on the right
    [[tp, acc, "TP +" + (tp * 100).toFixed(1) + "%"], [sl, red, "SL −" + (-sl * 100).toFixed(1) + "%"]].forEach(function (L) {
      var y = Y(L[0]);
      c.strokeStyle = L[1]; c.lineWidth = 1.5; c.setLineDash([5, 4]);
      c.beginPath(); c.moveTo(PADL, y); c.lineTo(W - PADR + 4, y); c.stroke(); c.setLineDash([]);
      c.fillStyle = L[1];
      c.beginPath(); c.roundRect ? c.roundRect(W - PADR + 6, y - 9, PADR - 10, 18, 3) : c.rect(W - PADR + 6, y - 9, PADR - 10, 18); c.fill();
      c.fillStyle = "#fff"; c.font = "10px " + cssv("--mono"); c.textBaseline = "middle"; c.textAlign = "center";
      c.fillText(L[2], W - PADR / 2 + 1, y + 0.5);
    });
    c.fillStyle = mut; c.font = "10px " + cssv("--mono"); c.textAlign = "left"; c.textBaseline = "alphabetic";
    c.fillText("entry", PADL + 2, Y(0) - 4);

    function pct(n) { return Math.round(n / NP * 100) + "%"; }
    st.tp.textContent = pct(nTP); st.sl.textContent = pct(nSL); st.op.textContent = pct(NP - nTP - nSL);
  }

  // grow the fan once when it scrolls into view
  var grown = false;
  function grow() {
    if (reduce) { draw(T); grown = true; return; }
    var t0 = null;
    (function step(ts) {
      if (t0 === null) t0 = ts;
      var u = Math.min(1, (ts - t0) / 2200);
      draw(Math.max(1, Math.round(u * T)));
      if (u < 1) requestAnimationFrame(step); else grown = true;
    })(performance.now());
  }
  new IntersectionObserver(function (e) {
    if (e[0].isIntersecting && !grown) grow();
  }, { threshold: 0.4 }).observe(cv);

  // dragging the levels
  var drag = null, moved = false;
  function local(ev) { var r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }
  function near(y) {
    var dt = Math.abs(y - Y(tp)), ds = Math.abs(y - Y(sl));
    if (Math.min(dt, ds) > 16) return null;
    return dt <= ds ? "tp" : "sl";
  }
  cv.addEventListener("pointerdown", function (ev) {
    var p = local(ev); drag = near(p[1]); moved = false;
    if (drag) { cv.setPointerCapture(ev.pointerId); ev.preventDefault(); }
  });
  cv.addEventListener("pointermove", function (ev) {
    var p = local(ev);
    if (!drag) { cv.classList.toggle("grab", !!near(p[1])); return; }
    moved = true;
    var r = R(p[1]);
    if (drag === "tp") tp = Math.min(YMAX - 0.01, Math.max(0.01, r));
    else sl = Math.max(-YMAX + 0.01, Math.min(-0.01, r));
    draw(T);
  });
  cv.addEventListener("pointerup", function (ev) {
    if (!drag && !moved) { sample(); grown = false; grow(); }
    drag = null;
  });

  // phones fire resize when the address bar shows or hides; only redraw when the width changes
  addEventListener("resize", function () { if (fig.clientWidth !== W) { size(); draw(grown ? T : 1); } });
  sample(); size(); draw(1);
})();
