/* GNN downside forecasting: what one stock's prediction is a function of.
   A small, hand-drawn correlation graph of NIFTY stocks. Clicking a stock plays a two-layer
   graph-attention forward pass as seen from that stock: layer 1 updates it and (at the same
   moment) each of its neighbours from their own neighbours; layer 2 updates it again from the
   now-informed neighbours. Edge widths are attention weights. Edges, weights and the
   probability are illustrative, not computed from market data. */
(function () {
  var art = document.getElementById("graph-learning");
  if (!art) return;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var VW = 920, VH = 330, NS = "http://www.w3.org/2000/svg";

  // ---------- the graph ---------------------------------------------------------------------
  var NODES = {
    TCS: [70, 62], INFY: [180, 40], HCLTECH: [200, 118], WIPRO: [72, 140],
    RELIANCE: [130, 232], ONGC: [58, 300], BPCL: [190, 300],
    HDFCBANK: [360, 92], ICICIBANK: [478, 50], KOTAKBANK: [492, 140], AXISBANK: [372, 180],
    BAJFINANCE: [318, 262],
    SBIN: [610, 88], BANKBARODA: [726, 46],
    MARUTI: [470, 296], "M&M": [586, 250], TATAMOTORS: [704, 300],
    TATASTEEL: [770, 170], JSWSTEEL: [862, 104], HINDALCO: [858, 236]
  };
  var EDGES = [
    ["TCS", "INFY"], ["INFY", "HCLTECH"], ["HCLTECH", "WIPRO"], ["WIPRO", "TCS"], ["INFY", "WIPRO"],
    ["INFY", "HDFCBANK"],
    ["RELIANCE", "ONGC"], ["ONGC", "BPCL"], ["RELIANCE", "BPCL"], ["RELIANCE", "HDFCBANK"],
    ["HDFCBANK", "ICICIBANK"], ["ICICIBANK", "KOTAKBANK"], ["KOTAKBANK", "AXISBANK"], ["AXISBANK", "HDFCBANK"],
    ["HDFCBANK", "KOTAKBANK"],
    ["AXISBANK", "BAJFINANCE"], ["BAJFINANCE", "MARUTI"],
    ["ICICIBANK", "SBIN"], ["SBIN", "BANKBARODA"],
    ["MARUTI", "M&M"], ["M&M", "TATAMOTORS"], ["TATAMOTORS", "TATASTEEL"],
    ["TATASTEEL", "JSWSTEEL"], ["JSWSTEEL", "HINDALCO"], ["TATASTEEL", "HINDALCO"]
  ];
  var SECTORS = [["IT", 22, 104], ["energy", 22, 262], ["private banks", 420, 222], ["NBFC", 318, 292],
                 ["PSU banks", 668, 124], ["autos", 586, 284], ["metals", 862, 274]];

  var names = Object.keys(NODES), nbr = {};
  names.forEach(function (n) { nbr[n] = []; });
  EDGES.forEach(function (e) { nbr[e[0]].push(e[1]); nbr[e[1]].push(e[0]); });

  // deterministic stand-ins for learned quantities
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
  function attention(recv) {          // softmax over the receiver's neighbours
    var ws = nbr[recv].map(function (s) { return Math.exp(2.2 * hash(recv + ">" + s)); }), z = 0;
    ws.forEach(function (w) { z += w; });
    var out = {}; nbr[recv].forEach(function (s, i) { out[s] = ws[i] / z; });
    return out;
  }
  function prob(n) { return 0.08 + 0.34 * hash("p:" + n); }

  // ---------- markup ------------------------------------------------------------------------
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var fig = document.createElement("figure");
  fig.className = "gn";
  fig.innerHTML = '<p class="gn-hint">swipe sideways to see the whole graph &rarr;</p>' +
    '<div class="gn-scroll"><div class="gn-stage"></div></div>' +
    '<div class="gn-legend" aria-hidden="true"><span><i class="k0"></i>selected stock</span>' +
    '<span><i class="k1"></i>neighbour (1 hop)</span><span><i class="k2"></i>neighbour of a neighbour (2 hops)</span>' +
    '<span><i class="ke"></i>edge width = attention weight</span></div>' +
    '<p class="gn-say" aria-live="polite"></p>' +
    "<figcaption>An illustration of how a two-layer graph attention network sees the market. The stocks are real NIFTY names, but the edges, attention weights and probabilities are illustrative, not computed from market data.</figcaption>";
  art.appendChild(fig);
  var stage = fig.querySelector(".gn-stage");
  var svg = el("svg", { viewBox: "0 0 " + VW + " " + VH, role: "group",
    "aria-label": "Correlation graph of NIFTY stocks; choose a stock to see what its prediction depends on" }, stage);

  var gSec = el("g", { class: "secs" }, svg), gE = el("g", { class: "edges" }, svg),
      gD = el("g", { class: "dots" }, svg), gN = el("g", { class: "nodes" }, svg), gT = el("g", {}, svg);
  SECTORS.forEach(function (s) {
    var t = el("text", { x: s[1], y: s[2], class: "sec", "text-anchor": s[1] < 60 ? "start" : "middle" }, gSec);
    t.textContent = s[0];
  });
  var edgeEl = {};
  function key(a, b) { return a < b ? a + "|" + b : b + "|" + a; }
  EDGES.forEach(function (e) {
    var a = NODES[e[0]], b = NODES[e[1]];
    edgeEl[key(e[0], e[1])] = el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: "edge" }, gE);
  });
  var nodeEl = {};
  function pillW(n) { return n.length * 6.6 + 16; }
  names.forEach(function (n) {
    var p = NODES[n], w = pillW(n);
    var g = el("g", { class: "node", transform: "translate(" + p[0] + " " + p[1] + ")", tabindex: "0", role: "button",
                      "aria-label": n + ": show what its prediction depends on" }, gN);
    el("rect", { x: -w / 2, y: -10, width: w, height: 20, rx: 10 }, g);
    var t = el("text", { y: 3.8, "text-anchor": "middle" }, g); t.textContent = n;
    g.addEventListener("click", function () { run(n); });
    g.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); run(n); } });
    nodeEl[n] = g;
  });
  var tag = el("g", { class: "ptag", opacity: 0 }, gT);
  var tagR = el("rect", { y: -9, height: 18, rx: 4 }, tag), tagT = el("text", { y: 3.6, "text-anchor": "middle" }, tag);

  var sayEl = fig.querySelector(".gn-say");
  function say(s) { sayEl.innerHTML = s; }

  // narrow screens: the stage scrolls sideways; centre the chosen stock unless the reader is panning
  var strip = fig.querySelector(".gn-scroll"), userPanned = false;
  ["wheel", "touchmove"].forEach(function (ev) { strip.addEventListener(ev, function () { userPanned = true; }, { passive: true }); });
  function follow(x) {
    if (userPanned || strip.scrollWidth <= strip.clientWidth + 1) return;
    strip.scrollTo({ left: x / VW * strip.scrollWidth - strip.clientWidth / 2, behavior: reduce ? "auto" : "smooth" });
  }

  // ---------- drawing state -----------------------------------------------------------------
  function setNode(n, cls) { nodeEl[n].setAttribute("class", "node" + (cls ? " " + cls : "")); }
  function setEdge(a, b, cls, w) {
    var e = edgeEl[key(a, b)];
    e.setAttribute("class", "edge" + (cls ? " " + cls : ""));
    e.style.strokeWidth = w ? w.toFixed(2) : "";
  }
  function clear() {
    names.forEach(function (n) { setNode(n, ""); });
    EDGES.forEach(function (e) { setEdge(e[0], e[1], "", 0); });
    tag.setAttribute("opacity", 0);
    while (gD.firstChild) gD.removeChild(gD.firstChild);
  }
  function width(a) { return 1 + 6 * a; }
  function plural(k, one, many) { return k + " " + (k === 1 ? one : many); }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, reduce ? 0 : ms); }); }
  function tween(ms, fn) {
    return new Promise(function (res) {
      if (reduce) { fn(1); res(); return; }
      var t0 = performance.now();
      (function step(now) {
        var t = Math.min(1, (now - t0) / ms); fn(t);
        if (t < 1) requestAnimationFrame(step); else res();
      })(t0);
    });
  }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  // one aggregation: messages travel from each sender to its receiver; edge width = attention
  function aggregate(pairs, ms, id) {
    var dots = pairs.map(function (p) {
      setEdge(p.from, p.to, "att", width(p.a));
      setNode(p.to, (nodeEl[p.to].getAttribute("class").replace(/\bnode\b|\brecv\b/g, "").trim() + " recv").trim());
      return { p: p, c: el("circle", { r: (1.6 + 3 * p.a).toFixed(2), class: "msg" }, gD) };
    });
    return tween(ms, function (t) {
      if (id !== runId) return;
      var k = ease(t);
      dots.forEach(function (d) {
        var a = NODES[d.p.from], b = NODES[d.p.to];
        d.c.setAttribute("cx", (a[0] + (b[0] - a[0]) * k).toFixed(1));
        d.c.setAttribute("cy", (a[1] + (b[1] - a[1]) * k).toFixed(1));
        d.c.setAttribute("opacity", (t < 0.85 ? 1 : (1 - t) / 0.15).toFixed(2));
      });
    }).then(function () { dots.forEach(function (d) { if (d.c.parentNode) gD.removeChild(d.c); }); });
  }

  var runId = 0;
  async function run(c) {
    var id = ++runId;
    clear(); userPanned = false; follow(NODES[c][0]);
    var hop1 = nbr[c].slice(), seen = {}; seen[c] = 1; hop1.forEach(function (n) { seen[n] = 1; });
    var hop2 = [];
    hop1.forEach(function (n) { nbr[n].forEach(function (m) { if (!seen[m]) { seen[m] = 1; hop2.push(m); } }); });
    var a0 = attention(c);

    setNode(c, "sel");
    hop1.forEach(function (n) { setNode(n, "h1"); });
    say("<b>Layer 1.</b> " + c + " updates its features from its " +
        plural(hop1.length, "neighbour", "neighbours") + ", weighting each by attention.");
    await aggregate(hop1.map(function (n) { return { from: n, to: c, a: a0[n] }; }), 1700, id);
    if (id !== runId) return;
    await sleep(450); if (id !== runId) return;

    EDGES.forEach(function (e) { setEdge(e[0], e[1], "", 0); });
    hop2.forEach(function (m) { setNode(m, "h2"); });
    say("<b>Layer 1, same step.</b> Each neighbour also updates from <em>its</em> neighbours, so information from " +
        plural(hop2.length, "stock", "stocks") + " two hops away flows in.");
    var pairs = [];
    hop1.forEach(function (n) { var an = attention(n); nbr[n].forEach(function (m) { pairs.push({ from: m, to: n, a: an[m] }); }); });
    await aggregate(pairs, 1900, id);
    if (id !== runId) return;
    await sleep(450); if (id !== runId) return;

    EDGES.forEach(function (e) { setEdge(e[0], e[1], "", 0); });
    say("<b>Layer 2.</b> " + c + " updates again from its neighbours, which now carry what they gathered from theirs.");
    await aggregate(hop1.map(function (n) { return { from: n, to: c, a: a0[n] }; }), 1700, id);
    if (id !== runId) return;
    finish(c, hop1, hop2, a0);
  }

  function finish(c, hop1, hop2, a0) {
    names.forEach(function (n) { setNode(n, "out"); });
    EDGES.forEach(function (e) { setEdge(e[0], e[1], "far", 0); });
    hop2.forEach(function (m) { setNode(m, "h2"); });
    hop1.forEach(function (n) {
      setNode(n, "h1");
      nbr[n].forEach(function (m) { if (m !== c && (hop1.indexOf(m) >= 0 || hop2.indexOf(m) >= 0)) setEdge(n, m, "rf", 0); });
    });
    hop1.forEach(function (n) { setEdge(c, n, "att", width(a0[n])); });
    setNode(c, "sel");

    var p = prob(c), label = "p = " + p.toFixed(2), w = label.length * 6.6 + 12, pos = NODES[c];
    tagT.textContent = label; tagR.setAttribute("x", -w / 2); tagR.setAttribute("width", w);
    // put the tag where it covers the fewest pills and edges: above, below, right, then left
    var best = null;
    [[0, -25], [0, 25], [(pillW(c) + w) / 2 + 8, 0], [-(pillW(c) + w) / 2 - 8, 0]].forEach(function (d, k) {
      var x = pos[0] + d[0], y = pos[1] + d[1], score = k * 0.1;
      if (x - w / 2 < 0 || x + w / 2 > VW || y < 10 || y > VH - 10) score += 100;
      names.forEach(function (n) { var q = NODES[n]; if (n !== c && Math.abs(q[0] - x) < (pillW(n) + w) / 2 + 4 && Math.abs(q[1] - y) < 22) score += 10; });
      EDGES.forEach(function (e) {
        var a = NODES[e[0]], b = NODES[e[1]];
        for (var s = 0.05; s < 0.96; s += 0.05) {
          var ex = a[0] + (b[0] - a[0]) * s, ey = a[1] + (b[1] - a[1]) * s;
          if (Math.abs(ex - x) < w / 2 + 3 && Math.abs(ey - y) < 12) { score += 3; break; }
        }
      });
      if (!best || score < best.s) best = { s: score, x: x, y: y };
    });
    tag.setAttribute("transform", "translate(" + best.x + " " + best.y + ")");
    tag.setAttribute("opacity", 1);
    say("<b>" + c + "</b>: predicted probability of a next-day drop past the threshold, <b>" + p.toFixed(2) +
        "</b>. It is a function of " + c + "&rsquo;s own history, its " + plural(hop1.length, "neighbour", "neighbours") + " (darker) and " +
        plural(hop2.length, "stock", "stocks") + " two hops away (lighter). Nothing else in the graph reaches it.");
  }

  say("Click any stock to see what its prediction depends on.");
})();
