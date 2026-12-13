/* Interactive two-layer graph attention demo. Synthetic returns, hand-drawn
   graph and hand-set model parameters. No market data. */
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


  const names = Object.keys(NODES);
  const sigmoid = x => 1 / (1 + Math.exp(-x));
  const byName = fn => Object.fromEntries(names.map(n => [n, fn(n)]));
  const nbr = byName(() => []);
  EDGES.forEach(([a,b]) => {
    nbr[a].push(b);
    nbr[b].push(a);
  });
  const series = byName(n => Array.from({length: 20}, (_, i) => 2.4 * (hash(i + '/' + n) - .5)));
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

  // Scalar GRU. Larger hidden values encode more downside pressure.
  function encode(returns) {
    return returns.reduce((h, x) => {
      const z = sigmoid(-.65 + .16*x + .12*h);
      const r = sigmoid(.4 - .2*x + .15*h);
      return z*h + (1-z)*Math.tanh(-.35*x + .28*r*h);
    }, 0);
  }

  function layer(input, scale) {
    const weights = {};
    const values = byName(n => {
      const scores = nbr[n].map(m => Math.exp(scale * Math.tanh(2*input[m] + .5*input[n])));
      const sum = scores.reduce((a,b) => a+b, 0);
      weights[n] = {};
      let message = 0;
      nbr[n].forEach((m,i) => {
        weights[n][m] = scores[i] / sum;
        message += weights[n][m] * input[m];
      });
      return Math.tanh(.45*input[n] + .65*message);
    });
    return {weights, values};
  }

  const first = layer(byName(n => encode(series[n])), 1.4);
  const second = layer(first.values, 1.8);

  // ---------- markup ------------------------------------------------------------------------
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var fig = document.createElement("figure");
  fig.className = "gn";

  fig.innerHTML = `
    <div class="gn-frame">
      <div class="gn-scroll"><div class="gn-stage"></div></div>
      <span class="gn-phase"></span>
    </div>
    <p class="gn-say" aria-live="polite">Select a stock to see which neighbours inform its forecast.</p>
    <figcaption>Illustrative example using synthetic data. Thicker lines indicate greater attention.</figcaption>`;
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
  EDGES.forEach(([from, to]) => {
    const a = NODES[from], b = NODES[to];
    edgeEl[key(from, to)] = el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: "edge" }, gE);
  });
  var nodeEl = {};
  function pillW(n) { return n.length * 6.6 + 16; }
  names.forEach(function (n) {
    var p = NODES[n], w = pillW(n);
    var g = el("g", { class: "node", transform: "translate(" + p[0] + " " + p[1] + ")", tabindex: "0", role: "button",
                      "aria-label": n + ": show what its prediction depends on" }, gN);
    el("rect", { x: -w / 2, y: -10, width: w, height: 20, rx: 10 }, g);
    var t = el("text", { y: 3.8, "text-anchor": "middle" }, g); t.textContent = n;
    g.addEventListener("click", function () { selectTarget(n); });
    g.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); selectTarget(n); } });
    nodeEl[n] = g;
  });
  var tag = el("g", { "aria-hidden": "true", class: "ptag", opacity: 0 }, gT);
  var tagR = el("rect", { y: -9, height: 18, rx: 4 }, tag), tagT = el("text", { y: 3.6, "text-anchor": "middle" }, tag);

  var sayEl = fig.querySelector(".gn-say");
  const phase = fig.querySelector(".gn-phase");
  function describe(step, caption) {
    phase.textContent = step;
    sayEl.innerHTML = caption;
  }

  const strip = fig.querySelector(".gn-scroll");

  // ---------- drawing state -----------------------------------------------------------------
  function setNode(n, cls) { nodeEl[n].setAttribute("class", "node" + (cls ? " " + cls : "")); }
  function setEdge(a, b, cls, w) {
    var e = edgeEl[key(a, b)];
    e.setAttribute("class", "edge" + (cls ? " " + cls : ""));
    e.style.strokeWidth = w ? w.toFixed(2) : "";
  }
  // Trace only the inward paths that bring new stocks into the target's neighbourhood.
  let frame;
  function selectTarget(c) {
    cancelAnimationFrame(frame);
    gD.replaceChildren();
    tag.setAttribute("opacity", 0);
    tagT.textContent = "";
    if (strip.scrollWidth > strip.clientWidth) {
      strip.scrollTo({left: NODES[c][0] / VW * strip.scrollWidth - strip.clientWidth / 2,
                      behavior: reduce ? "auto" : "smooth"});
    }

    const direct = nbr[c];
    const outer = new Set();
    const paths = [];
    const duration = 1800;
    const layerTwo = 400 + duration;
    const prediction = layerTwo + duration;
    function addPath(from, to, weight, start) {
      const dot = el("circle", {r: 2.6 + 2 * weight, class: "msg", opacity: 0}, gD);
      paths.push({from, to, weight, start, dot});
    }
    direct.forEach(n => {
      nbr[n].forEach(m => {
        if (m === c || direct.includes(m)) return;
        outer.add(m);
        addPath(m, n, first.weights[n][m], 400);
      });
      addPath(n, c, second.weights[c][n], layerTwo);
    });

    names.forEach(n => {
      setNode(n, n === c ? "sel" : direct.includes(n) ? "h1" : outer.has(n) ? "h2" : "out");
      nodeEl[n].setAttribute("aria-pressed", String(n === c));
    });
    EDGES.forEach(([a,b]) => setEdge(a,b,"far"));
    paths.forEach(p => setEdge(p.from, p.to, "rf"));
    const count = (n, word) => n + " " + word + (n === 1 ? "" : "s");
    let secondShown = false;
    if (!reduce) {
      describe("Layer 1 / 2", "Each neighbour of <b>" + c + "</b> gathers information from its own neighbours.");
    }

    const start = performance.now();
    function draw(now) {
      const elapsed = reduce ? prediction : now - start;
      if (!secondShown && elapsed >= layerTwo && elapsed < prediction) {
        secondShown = true;
        describe("Layer 2 / 2", "<b>" + c + "</b> combines updates from " +
          count(direct.length, "direct neighbour") + ", including information from " +
          count(outer.size, "stock") + " two hops away.");
      }
      for (const p of paths) {
        if (elapsed < p.start || p.done) continue;
        if (!p.active) {
          p.active = true;
          setEdge(p.from, p.to, "att", 0.8 + 5 * p.weight);
        }
        const t = Math.min(1, (elapsed - p.start) / duration);
        const k = t * t * (3 - 2 * t);
        const a = NODES[p.from], b = NODES[p.to];
        p.dot.setAttribute("cx", a[0] + (b[0] - a[0]) * k);
        p.dot.setAttribute("cy", a[1] + (b[1] - a[1]) * k);
        p.dot.setAttribute("opacity", 1);
        if (t === 1) {
          p.done = true;
          p.dot.remove();
          if (p.to !== c) setEdge(p.from, p.to, "rf", 0.8 + 5 * p.weight);
        }
      }
      if (elapsed < prediction) {
        frame = requestAnimationFrame(draw);
      } else {
        const label = (100 * sigmoid(-1.85 + 4 * second.values[c])).toFixed(1) + "%";
        showBadge(c, label);
        describe("Prediction", "The model gives <b>" + c + "</b> a <b>" + label +
          "</b> chance of closing <b>3% or more</b> below today’s close on the next trading day.");
      }
    }
    draw(start);
  }

  function showBadge(c, label) {
    var w = label.length * 7 + 12, pos = NODES[c];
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
  }
})();
