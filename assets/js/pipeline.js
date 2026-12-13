/* Digital twin: the text-to-video pipeline.
   script -> Chatterbox TTS -> speech audio; speech audio + reference video -> LatentSync
   (fine-tuned on the speaker) -> lip-synced video. Everything is simulated: one synthetic
   speech track, timed to the script, drives the waveform, the word highlights and the mouth. */
(function () {
  var art = document.getElementById("video-generation");
  if (!art) return;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var VW = 920, VH = 262, FPS = 25;

  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  // ---------- script and a synthetic speech track timed to it -----------------------------
  var LINES = [["Hello,", "and", "welcome", "to"], ["this", "week’s", "market"],
               ["outlook.", "Let’s", "look"], ["at", "what", "moved,", "and"], ["what", "to", "watch", "next."]];
  var SYL = { "Hello,": 2, welcome: 2, market: 2, "outlook.": 2 };
  var words = [], syls = [], t = 0.3, r = rng(11);
  LINES.forEach(function (line, li) {
    line.forEach(function (w) {
      var n = SYL[w] || 1, wd = { text: w, line: li, t0: t };
      for (var k = 0; k < n; k++) { var d = 0.24 + 0.1 * r(); syls.push({ t0: t, t1: t + d, p: 0.5 + 0.5 * r() }); t += d; }
      wd.t1 = t; words.push(wd); t += 0.08; if (/[.,]$/.test(w)) t += 0.38;
    });
  });
  var DUR = t + 0.4, N = Math.ceil(DUR * FPS), env = [], wordAt = [], grain = [];
  for (var i = 0; i < N; i++) {
    var tt = i / FPS, e = 0.03;
    words.forEach(function (w) { if (tt >= w.t0 && tt < w.t1) e = Math.max(e, 0.22); });
    syls.forEach(function (s) { if (tt >= s.t0 && tt < s.t1) e = Math.max(e, s.p * Math.sin(Math.PI * (tt - s.t0) / (s.t1 - s.t0))); });
    env.push(e); grain.push(0.55 + 0.45 * r());
    var wi = -1;
    words.forEach(function (w, j) { if (tt >= w.t0 && tt < w.t1 + 0.08) wi = j; });
    wordAt.push(wi);
  }
  // mouth: smoothed envelope, then eased frame to frame so it can't flap faster than a jaw moves
  var mouth = [], prev = 0;
  for (i = 0; i < N; i++) {
    var sm = 0, sw = 0;
    for (var k = -3; k <= 3; k++) { var j = Math.min(N - 1, Math.max(0, i + k)); var q = 4 - Math.abs(k); sm += env[j] * q; sw += q; }
    prev += 0.5 * (Math.min(0.85, sm / sw * 1.15) - prev);
    mouth.push(prev);
  }
  function mouthAt(i) { return mouth[Math.min(N - 1, Math.max(0, i))]; }

  // ---------- markup ------------------------------------------------------------------------
  function wire(id, d) { return '<path class="wire" id="dt-' + id + '" d="' + d + '" marker-end="url(#dt-ah)"/>'; }
  var script = LINES.map(function (line, li) {
    var start = 0; for (var q = 0; q < li; q++) start += LINES[q].length;
    return '<text class="scr" x="24" y="' + (70 + li * 24) + '">' + line.map(function (w, k) {
      return '<tspan id="dt-word' + (start + k) + '">' + w + "</tspan>";
    }).join(" ") + "</text>";
  }).join("");
  var cells = "", rc = rng(5);
  for (var row = 0; row < 3; row++) for (var col = 0; col < 8; col++) {
    cells += '<rect class="wc" x="' + (520 + col * 11) + '" y="' + (190 + row * 11) + '" width="9" height="9" rx="1.5" style="fill-opacity:' +
      (0.25 + 0.75 * rc()).toFixed(2) + ";transition-delay:" + ((row * 8 + col) * 18) + 'ms"/>';
  }

  // U-Net layers: feature maps narrow down to the bottleneck and widen back out
  var layers = "", LAY = 8;
  for (var k = 0; k < LAY; k++) {
    // bars are centred in each half, so the two halves are mirror images about x = 591
    var down = k < 4, x = down ? 530 + k * 13 : 606 + (k - 4) * 13, xc = x + 3.5,
        top = (down ? 82 + (xc - 524) * 16 / 58 : 98 - (xc - 600) * 16 / 58) + 6, ht = 2 * (123 - top);
    var r = 'x="' + x + '" y="' + top.toFixed(1) + '" width="7" height="' + ht.toFixed(1) + '" rx="2"';
    layers += '<rect class="lay" ' + r + '/><rect class="layg" id="dt-lay' + k + '" ' + r + '/>';
  }

  var svg =
    '<svg viewBox="0 0 ' + VW + " " + VH + '" role="img" aria-label="Text-to-video pipeline: script, text-to-speech, LatentSync, lip-synced video">' +
    '<defs><marker id="dt-ah" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
    '<path d="M0 0 L6 3 L0 6 z" style="fill:var(--text-muted)"/></marker></defs>' +
    // script
    '<text x="12" y="30" class="m s">script</text>' +
    '<rect id="dt-card" class="box card" x="10" y="38" width="176" height="152" rx="8"/>' + script +
    // TTS
    wire("w1", "M186 67 H204") +
    '<rect id="dt-tts" class="box tts" x="206" y="40" width="96" height="54" rx="8"/>' +
    '<text x="254" y="64" text-anchor="middle">text-to-speech</text>' +
    '<text x="254" y="79" text-anchor="middle" class="m s">Chatterbox</text>' +
    wire("w2", "M302 67 H316") +
    '<text x="398" y="34" text-anchor="middle" class="m s">speech audio</text>' +
    '<text x="398" y="202" text-anchor="middle" class="m s">reference video of the speaker</text>' +
    // LatentSync
    '<rect id="dt-ls" class="box lsbox" x="506" y="34" width="170" height="220" rx="10"/>' +
    '<text x="591" y="54" text-anchor="middle">LatentSync</text>' +
    '<path id="dt-down" class="box unet" d="M524 82 L582 98 L582 148 L524 164 Z"/>' +
    '<path id="dt-up" class="box unet" d="M600 98 L658 82 L658 164 L600 148 Z"/>' +
    '<path class="wire" d="M582 123 H598"/>' + layers +
    wire("w3", "M478 67 H591 V112") +
    wire("w4", "M478 158 H500 V136 H522") +
    '<text x="591" y="178" text-anchor="middle" class="m s">U-Net</text>' +
    '<g id="dt-wts" class="wts tuned" role="button" tabindex="0" aria-label="Toggle speaker-tuned weights">' + cells +
    '<path class="wire link" d="M608 206 H620"/></g>' +
    '<text x="591" y="240" text-anchor="middle" class="m s" id="dt-wlab">fine-tuned on this speaker</text>' +
    // output
    wire("w5", "M676 123 H690") +
    '<rect class="track" x="692" y="208" width="220" height="3" rx="1.5"/>' +
    '<rect id="dt-prog" class="prog" x="692" y="208" width="0" height="3" rx="1.5"/>' +
    '<text x="692" y="226" class="m s">lip-synced video</text>' +
    '<text x="912" y="226" text-anchor="end" class="m s mono" id="dt-time"></text>' +
    "</svg>";

  var fig = document.createElement("figure");
  fig.className = "dt";
  fig.innerHTML = '<p class="dt-hint">swipe sideways to see the whole pipeline &rarr;</p>' +
    '<div class="dt-scroll"><div class="dt-stage">' + svg + "</div></div>" +
    '<div class="dt-ctl" role="group" aria-label="Play the video with base or speaker-tuned weights">' +
    '<button class="btn" type="button" data-w="0" aria-pressed="false"><svg class="ico" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1 L9 5 L2 9 Z"/></svg>base weights</button>' +
    '<button class="btn" type="button" data-w="1" aria-pressed="true"><svg class="ico" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1 L9 5 L2 9 Z"/></svg>speaker-tuned</button></div>' +
    '<p class="dt-say" aria-live="polite"></p>' +
    "<figcaption>An illustration of the text-to-video pipeline, with a simulated script, voice, speaker and video. LatentSync regenerates the mouth in each frame of the reference video to match the speech; the two buttons compare its base weights with weights fine-tuned on the speaker, with the difference exaggerated for clarity. Press either one to play.</figcaption>";
  art.appendChild(fig);

  var stage = fig.querySelector(".dt-stage");
  function $(id) { return document.getElementById("dt-" + id); }
  function cnv(x, y, w, h, cls) {
    var c = document.createElement("canvas");
    if (cls) c.className = cls;
    c.style.left = x / VW * 100 + "%"; c.style.top = y / VH * 100 + "%";
    c.style.width = w / VW * 100 + "%"; c.style.height = h / VH * 100 + "%";
    c.width = Math.round(w * 3); c.height = Math.round(h * 3);
    stage.appendChild(c);
    return c;
  }
  var C = {
    wave: cnv(318, 42, 160, 50, "wave"), film: cnv(318, 128, 160, 60, "film"),
    chip: cnv(622, 189, 32, 32, "chip"), out: cnv(692, 38, 220, 165, "out")
  };

  // ---------- drawing -----------------------------------------------------------------------
  function face(ctx, S, m, blink) {
    ctx.save(); ctx.scale(S / 100, S / 100);
    function ell(x, y, rx, ry, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = "#dfe7ee"; ctx.fillRect(0, 0, 100, 100);
    ell(50, 46, 33, 38, "#2e2833");
    ctx.fillStyle = "#d9a983"; ctx.fillRect(41, 70, 18, 30);
    ell(50, 106, 42, 20, "#3f6f8f");
    ell(50, 52, 24, 30, "#f0c9a5");
    ell(26, 54, 3, 5, "#e8bb94"); ell(74, 54, 3, 5, "#e8bb94");
    ctx.fillStyle = "#2e2833"; ctx.beginPath(); ctx.ellipse(48, 28, 27, 13, -0.15, 3.1, 6.4); ctx.fill();
    if (blink) { ctx.strokeStyle = "#2b2530"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(37, 48); ctx.lineTo(43, 48); ctx.moveTo(57, 48); ctx.lineTo(63, 48); ctx.stroke(); }
    else { ell(40, 48, 3.2, 2.3, "#2b2530"); ell(60, 48, 3.2, 2.3, "#2b2530"); ell(41, 47.3, 1, 0.8, "#fff"); ell(61, 47.3, 1, 0.8, "#fff"); }
    ctx.strokeStyle = "#2b2530"; ctx.lineWidth = 1.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(35, 42.5); ctx.lineTo(44, 41.5); ctx.moveTo(56, 41.5); ctx.lineTo(65, 42.5); ctx.stroke();
    ctx.strokeStyle = "#c99877"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(50, 51); ctx.lineTo(47.5, 60); ctx.lineTo(51, 61); ctx.stroke();
    var open = Math.max(0, m), h = 0.8 + open * 9, w = 8 + open * 2;
    if (open < 0.07) {
      ctx.strokeStyle = "#b2565d"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(43, 69); ctx.quadraticCurveTo(50, 70.5, 57, 69); ctx.stroke();
    } else {
      ell(50, 69, w, h / 2 + 1.2, "#c46a6f");
      ell(50, 69, w - 1.6, h / 2, "#5a1f2a");
      ctx.fillStyle = "#f6f1ea"; ctx.fillRect(50 - w + 2.5, 69 - h / 2, (w - 2.5) * 2, Math.min(2.6, h * 0.35));
      var tg = Math.min(1, Math.max(0, (open - 0.25) / 0.3));  // tongue grows in, never pops
      if (tg > 0) ell(50, 69 + h / 2 - 1.6 * tg, (w - 4) * tg, 1.8 * tg, "#c25560");
    }
    ctx.restore();
  }
  function blinkAt(i) { var p = i % 70; return p >= 60 && p < 63; }

  // reference video: a few natural frames of the speaker, not synced to anything
  var REF = [0, 0.04, 0.12, 0, 0.02, 0.08].map(function (m, k) {
    var c = document.createElement("canvas"); c.width = c.height = 120;
    face(c.getContext("2d"), 120, m, k === 3); return c;
  });
  function drawFilm(off) {
    var g = C.film.getContext("2d"), W = C.film.width, H = C.film.height, s = W / 160;
    g.fillStyle = "#26262b"; g.fillRect(0, 0, W, H);
    var fw = 44, gap = 6, step = fw + gap, sh = 14, o = off % step, base = Math.floor(off / step);
    g.fillStyle = "#e8e8ea";
    for (var x = -o / 2; x < 160; x += 9) { g.fillRect((x + 2) * s, 3 * s, 4 * s, 3 * s); g.fillRect((x + 2) * s, (60 - 6) * s, 4 * s, 3 * s); }
    for (var k = -1; k < 5; k++) {
      var fx = k * step - o + 4, img = REF[((base + k) % REF.length + REF.length) % REF.length];
      g.drawImage(img, 0, 6, 120, 108, fx * s, 9 * s, fw * s, 42 * s);
    }
    void sh;
  }
  // energy 0 = not yet synthesized (faint grey), 1 = synthesized (green); played part turns accent
  function drawWave(energy, head) {
    var g = C.wave.getContext("2d"), W = C.wave.width, H = C.wave.height, bw = W / N;
    g.clearRect(0, 0, W, H);
    g.fillStyle = cssv("--text-muted"); g.globalAlpha = 0.35; g.fillRect(0, H / 2 - 1, W, 2);
    var played = cssv("--accent"), idleCol = cssv("--text-muted");
    for (var i = 0; i < N; i++) {
      var h = Math.max(2, env[i] * grain[i] * H * 0.92), x = i * bw + bw * 0.15, y = H / 2 - h / 2;
      if (head >= 0 && i <= head) { g.globalAlpha = 1; g.fillStyle = played; g.fillRect(x, y, bw * 0.7, h); continue; }
      g.globalAlpha = 0.35 * (1 - energy); g.fillStyle = idleCol; g.fillRect(x, y, bw * 0.7, h);
      g.globalAlpha = energy; g.fillStyle = "#3fbf7f"; g.fillRect(x, y, bw * 0.7, h);
    }
    g.globalAlpha = 1;
    if (head >= 0) { g.fillStyle = cssv("--text"); g.fillRect(Math.min(W - 3, head * bw), 0, 3, H); }
  }
  var tmp = document.createElement("canvas");
  function soften(g, x, y, w, h, f) {
    tmp.width = Math.max(1, Math.round(w / f)); tmp.height = Math.max(1, Math.round(h / f));
    var q = tmp.getContext("2d"); q.imageSmoothingEnabled = true; q.drawImage(g.canvas, x, y, w, h, 0, 0, tmp.width, tmp.height);
    g.imageSmoothingEnabled = true; g.drawImage(tmp, 0, 0, tmp.width, tmp.height, x, y, w, h);
  }
  var tuned = true;
  function drawOut(i, o) {
    o = o || {};
    var g = C.out.getContext("2d"), W = C.out.width, H = C.out.height, S = H, ox = (W - S) / 2;
    g.fillStyle = "#dfe7ee"; g.fillRect(0, 0, W, H);
    var m = o.still ? 0 : tuned ? mouthAt(i) : 0.6 * mouthAt(Math.max(0, i - 3));
    g.save(); g.translate(ox, 0); face(g, S, m, !o.still && blinkAt(i)); g.restore();
    if (!tuned && !o.still) {
      var x = ox + S * 0.34, y = S * 0.58, w = S * 0.32, h = S * 0.2;
      soften(g, x, y, w, h, 7); soften(g, x, y, w, h, 4);
    }
    if (o.sub) {
      var wi = wordAt[i], line = wi >= 0 ? words[wi].line : -1;
      if (line >= 0) {
        var fs = Math.round(H * 0.08); g.font = fs + "px " + cssv("--font"); g.textBaseline = "alphabetic"; g.textAlign = "center";
        var txt = LINES[line].join(" "), tw = g.measureText(txt).width;
        g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(W / 2 - tw / 2 - fs * 0.4, H * 0.95 - fs * 1.05, tw + fs * 0.8, fs * 1.35);
        g.fillStyle = "#fff"; g.fillText(txt, W / 2, H * 0.95 - fs * 0.25); g.textAlign = "left";
      }
    }
    if (o.playBtn) {
      var cx = H * 0.12, cy = H * 0.86, rr = H * 0.075;
      g.fillStyle = "rgba(0,0,0,0.55)"; g.beginPath(); g.arc(cx, cy, rr, 0, 6.2832); g.fill();
      g.fillStyle = "#fff"; g.beginPath();
      g.moveTo(cx - rr * 0.32, cy - rr * 0.48); g.lineTo(cx + rr * 0.52, cy); g.lineTo(cx - rr * 0.32, cy + rr * 0.48); g.fill();
    }
  }
  function cssv(n) { return getComputedStyle(fig).getPropertyValue(n).trim() || "#888"; }
  var chipG = C.chip.getContext("2d"); face(chipG, C.chip.width, 0, false);

  // ---------- state helpers -----------------------------------------------------------------
  function hot(ids, on) { ids.forEach(function (id) { var e = $(id); if (e) e.classList.toggle(e.classList.contains("wire") ? "hot" : "on", on); }); }
  var curWord = -1;
  function mark(j) {
    if (j === curWord) return;
    if (curWord >= 0) $("word" + curWord).classList.remove("cur");
    if (j >= 0) $("word" + j).classList.add("cur");
    curWord = j;
  }
  function prog(f) { $("prog").setAttribute("width", (220 * Math.max(0, Math.min(1, f))).toFixed(1)); }
  function time(i) { $("time").textContent = (i / FPS).toFixed(1) + " / " + DUR.toFixed(1) + " s"; }
  var sayEl = fig.querySelector(".dt-say");
  function say(s) { sayEl.textContent = s; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, reduce ? 0 : ms); }); }
  function frame() { return new Promise(function (r) { requestAnimationFrame(r); }); }

  // narrow screens: the stage scrolls sideways; keep the active step in view until the reader pans
  var strip = fig.querySelector(".dt-scroll"), userPanned = false;
  ["wheel", "touchmove"].forEach(function (ev) { strip.addEventListener(ev, function () { userPanned = true; }, { passive: true }); });
  function follow(x) {
    if (userPanned || strip.scrollWidth <= strip.clientWidth + 1) return;
    strip.scrollTo({ left: x / VW * strip.scrollWidth - strip.clientWidth / 2, behavior: reduce ? "auto" : "smooth" });
  }

  // ---------- the run -----------------------------------------------------------------------
  var runId = 0, haveAudio = false;
  // a forward pass sweeps the layers left to right, slowed down so the eye can follow it
  var glows = [], PASS = 2.4;
  for (var q = 0; q < LAY; q++) glows.push($("lay" + q));
  function pulse(sec) {
    var pos = sec < 0 ? -99 : (sec / PASS % 1) * (LAY + 2.2);
    glows.forEach(function (gl, k) { var d = pos - k; gl.style.opacity = d >= 0 && d < 2.2 ? (1 - d / 2.2).toFixed(2) : 0; });
  }
  function idle() {
    drawWave(haveAudio ? 1 : 0, -1); drawFilm(0); mark(-1); prog(haveAudio ? 1 : 0); time(0);
    drawOut(0, { still: true, playBtn: true });
  }
  async function synth(id) {
    follow(200); hot(["w1", "tts", "card"], true);
    // the speech comes into existence all at once; the one pass through it in time is the playback
    var T0 = performance.now(), D = reduce ? 0 : 700;
    for (;;) {
      await frame(); if (id !== runId) return false;
      var p = D ? Math.min(1, (performance.now() - T0) / D) : 1;
      drawWave(p * p * (3 - 2 * p), -1);
      if (p >= 1) break;
    }
    await sleep(350); if (id !== runId) return false;
    hot(["w1", "tts", "card"], false); haveAudio = true;
    return true;
  }
  async function play(id) {
    follow(760); hot(PIPE, true);
    var T0 = performance.now();
    for (;;) {
      await frame(); if (id !== runId) return false;
      var i = Math.floor((performance.now() - T0) / 1000 * FPS);
      if (i >= N) break;
      pulse((performance.now() - T0) / 1000);
      drawOut(i, { sub: true }); drawWave(1, i); drawFilm(i * 1.2); mark(wordAt[i]); prog(i / (N - 1)); time(i);
    }
    hot(PIPE, false); pulse(-1); mark(-1); drawWave(1, -1); prog(1); time(N);
    drawOut(N - 1, { still: true, playBtn: true });
    say(tuned ? "Now try base weights to see what the speaker fine-tuning adds." : "Now try speaker-tuned to see what fine-tuning on this speaker adds.");
    return true;
  }
  // the lip-sync stage stays lit while the video plays: that is the stage producing it
  var PIPE = ["w2", "w3", "w4", "w5", "ls", "down", "up", "wts"];
  // one caption per run, set at the press, so nothing flashes past during text-to-speech
  function narrate() {
    say(tuned ? "LatentSync regenerates the lower face of each reference frame to match the speech audio, using weights fine-tuned on this speaker."
              : "Base weights: a generic mouth. Fine-tuning on this speaker’s data is what improves lip-sync fidelity for them.");
  }
  async function run() {
    var id = ++runId;
    narrate();
    if (!haveAudio) { if (!(await synth(id))) return; await sleep(300); if (id !== runId) return; }
    await play(id);
  }

  // ---------- controls ----------------------------------------------------------------------
  function setTuned(v) {
    tuned = v;
    $("wts").classList.toggle("tuned", v);
    $("wlab").textContent = v ? "fine-tuned on this speaker" : "base weights";
    C.chip.classList.toggle("off", !v);
    fig.querySelectorAll("[data-w]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.w === (v ? "1" : "0"))); });
  }
  C.out.addEventListener("click", function () { run(); });
  fig.querySelectorAll("[data-w]").forEach(function (b) {
    b.addEventListener("click", function () { setTuned(b.dataset.w === "1"); run(); });
  });
  function flip() { setTuned(!tuned); run(); }
  $("wts").addEventListener("click", flip);
  $("wts").addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });

  idle();
  say("Press either button to turn the script into a lip-synced video.");
})();
