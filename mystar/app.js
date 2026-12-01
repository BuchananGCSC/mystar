/* My Star. Static, no network requests.
   Data: data/tracks.js (window.MYSTAR_DATA, the 19 listed masses) and, loaded only when a
   student types a mass, data/grid.js (window.MYSTAR_GRID, every MIST grid track 0.8-300 Msun). */
(function () {
  "use strict";

  // ---- Constants (change here) ----
  var SOURCE_LETTER = "G";          // packet letter; confirm with the teacher before release
  var DIFFER_FACTOR = 1.5;          // values "differ" when outside this factor of each other
  var SIG = 3;                      // significant figures shown
  var TYPED_MIN = 0.8, TYPED_MAX = 300; // typed-mass range (matches GRID_MIN/GRID_MAX in process_mist.py)
  var UNIVERSE_NOTE_MASS = 0.8;     // teacher-approved plain note, this mass only
  var UNIVERSE_NOTE = "Model age is longer than the age of the universe (13.8 billion years).";
  var DIFFER_MSG = "Your value and the model's are different. In your phase table, write which one you will use and why.";
  var FULL_REF = "MIST v1.2 stellar evolution tracks ([Fe/H] = 0, rotating v/v_crit = 0.4), " +
    "Choi et al. 2016, ApJ 823, 102; Dotter 2016, ApJS 222, 8; computed with MESA (Paxton et al. 2011 and later).";
  var DIFFER_MSG_TWO = "Your value is different from both models' values. In your phase table, write which value you will use and why.";
  var STORE_KEY = "mystar.v1";

  var DATA = window.MYSTAR_DATA;
  var byMass = {};
  DATA.stars.forEach(function (s) { byMass[String(s.mass)] = s; });

  var $ = function (id) { return document.getElementById(id); };

  // ---- Typed masses: nearest MIST grid tracks (bracketing), never interpolated ----
  var GRID = window.MYSTAR_GRID || null;
  var gridWaiting = [];
  function loadGrid(cb) {
    if (GRID) { cb(); return; }
    gridWaiting.push(cb);
    if (gridWaiting.length > 1) return;
    var sc = document.createElement("script");
    sc.src = "data/grid.js";
    sc.onload = function () { GRID = window.MYSTAR_GRID; var w = gridWaiting; gridWaiting = []; w.forEach(function (f) { f(); }); };
    sc.onerror = function () { gridWaiting = []; $("typedmsg").textContent = "The typed-mass data could not be loaded. Refresh the page and try again."; };
    document.head.appendChild(sc);
  }
  function resolveTyped(m) {
    var g = GRID.stars;
    for (var i = 0; i < g.length; i++) if (Math.abs(g[i].mass - m) < 1e-9) return { stars: [g[i]], typed: m };
    var lo = null, hi = null;
    g.forEach(function (s) { if (s.mass < m) lo = s; if (s.mass > m && !hi) hi = s; });
    return { stars: [lo, hi], typed: m };
  }
  // The current selection: one star (list or exact grid mass) or two bracketing grid stars.
  function view() {
    var k = store.mass;
    if (byMass[k]) return { stars: [byMass[k]], typed: null };
    if (k && k.indexOf("t:") === 0 && GRID) return resolveTyped(Number(k.slice(2)));
    return null;
  }

  // ---- Storage (optional; app works without it) ----
  var store = { mass: "", mass2: "", per: {} };
  try {
    var raw = window.localStorage.getItem(STORE_KEY);
    if (raw) { var p = JSON.parse(raw); if (p && typeof p === "object" && p.per) store = p; }
  } catch (e) { /* storage unavailable */ }
  function save() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ }
  }
  function st() {
    var k = store.mass;
    if (!store.per[k]) store.per[k] = { L: "", T: "", life: "", revealed: false, track: false, zone: "", stages: false };
    return store.per[k];
  }

  // ---- Formatting ----
  function sig(x, n) {
    n = n || SIG;
    if (!isFinite(x)) return "";
    var v = Number(x.toPrecision(n));
    var abs = Math.abs(v);
    if (abs >= 1000) return Math.round(v).toLocaleString("en-US");
    var decimals = Math.max(0, n - 1 - Math.floor(Math.log10(abs || 1)));
    return v.toFixed(Math.min(decimals, 8));
  }
  // Ages use the fewest significant figures (3 to 6) that keep every stage boundary
  // of the current star distinct, so subtracting never gives a false zero.
  var AGE_SIG = 3;
  function fmtAge(yr, n) {
    n = n || AGE_SIG;
    if (yr >= 1e9) return sig(yr / 1e9, n) + " billion years";
    if (yr >= 1e6) return sig(yr / 1e6, n) + " million years";
    return sig(yr, n) + " years";
  }
  function agePrecision(s) {
    var ages = [];
    s.stages.forEach(function (g) { ages.push(g.start.age, g.end.age); });
    ages = ages.filter(function (a, i) { return ages.indexOf(a) === i; });
    for (var n = 3; n < 6; n++) {
      var f = ages.map(function (a) { return fmtAge(a, n); });
      if (f.every(function (x, i) { return f.indexOf(x) === i; })) return n;
    }
    return 6;
  }
  function fmtL(l) { return sig(l) + " L☉"; }
  function fmtT(t) { return sig(t) + " K"; }
  function massText(s) { return s.mass + " M☉" + (s.interpolated ? " (interpolated)" : ""); }

  function parseNum(str) {
    if (str == null) return NaN;
    var s = String(str).trim().replace(/,/g, "").replace(/\s+/g, "")
      .replace(/[×xX*]10\^?/, "e").replace(/·10\^?/, "e");
    s = s.replace(/^10\^/, "1e");
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return NaN;
    return Number(s);
  }
  function differ(a, b) {
    if (!(a > 0) || !(b > 0)) return true;
    var r = a / b;
    return r > DIFFER_FACTOR || r < 1 / DIFFER_FACTOR;
  }

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "class") e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }

  // ---- Copy ----
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove("on"); }, 2200);
  }
  function copyText(text) {
    function fallback() {
      var ta = el("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? "Copied: " + text : "Select and copy this line: " + text);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast("Copied: " + text); }, fallback);
    } else fallback();
  }
  function citeLine(s, what) { return "Source " + SOURCE_LETTER + ": MIST model track, " + massText(s) + ", " + what; }
  function copyBtn(line) {
    var b = el("button", { class: "copy", type: "button", title: line, "aria-label": "Copy citation: " + line, text: "Copy" });
    b.addEventListener("click", function () { copyText(line); });
    return b;
  }

  // ---- H-R diagram (SVG) ----
  // Same orientation as stars.ipynb: temperature on a log scale, hotter on the left.
  // y is luminosity (log scale) instead of absolute magnitude, brighter at the top.
  var HR = { W: 640, H: 470, ml: 70, mr: 26, mt: 14, mb: 58,
    Tmax: 400000, Tmin: 2000, Lmin: 1e-4, Lmax: 1e7 };
  function hx(T) { var a = Math.log10(HR.Tmax), b = Math.log10(HR.Tmin);
    return HR.ml + (a - Math.log10(T)) / (a - b) * (HR.W - HR.ml - HR.mr); }
  function hy(L) { var a = Math.log10(HR.Lmax), b = Math.log10(HR.Lmin);
    return HR.mt + (a - Math.log10(L)) / (a - b) * (HR.H - HR.mt - HR.mb); }
  var NS = "http://www.w3.org/2000/svg";
  function sv(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  // Zones: approximate regions, drawn as shaded shapes in (T, L).
  var MS_LINE = [[60000, 1e6], [45000, 4e5], [30000, 5e4], [15000, 1e3], [10000, 40], [7000, 5],
    [5800, 1], [4500, 0.2], [3500, 0.03], [2600, 0.001]];
  function band(line, dex) {
    var up = line.map(function (p) { return [p[0], p[1] * Math.pow(10, dex)]; });
    var dn = line.map(function (p) { return [p[0], p[1] / Math.pow(10, dex)]; }).reverse();
    return up.concat(dn);
  }
  function rect(T1, T2, L1, L2) { return [[T1, L1], [T2, L1], [T2, L2], [T1, L2]]; }
  var ZONES = [
    { name: "Supergiants", poly: rect(25000, 2600, 2e4, 2e6), lab: [6000, 6e5], note: [6000, 2.4e5] },
    { name: "Giants", poly: rect(6500, 2800, 8, 2000), lab: [4300, 120], note: [4300, 40] },
    { name: "Main sequence", poly: band(MS_LINE, 0.55), lab: [11000, 1.5], note: [24000, 4e3], rot: true },
    { name: "White dwarfs", poly: rect(50000, 5000, 1e-4, 1e-2), lab: [16000, 1.1e-3], note: [16000, 3.5e-4] },
  ];
  function polyPts(pts) { return pts.map(function (p) { return hx(p[0]).toFixed(1) + "," + hy(p[1]).toFixed(1); }).join(" "); }

  function drawHR(container, opts) {
    container.innerHTML = "";
    var svg = sv("svg", { viewBox: "0 0 " + HR.W + " " + HR.H, role: "img",
      "aria-label": "H-R diagram: luminosity against surface temperature, hotter stars on the left" });
    var defs = sv("defs"); var cp = sv("clipPath", { id: container.id + "-clip" });
    cp.appendChild(sv("rect", { x: HR.ml, y: HR.mt, width: HR.W - HR.ml - HR.mr, height: HR.H - HR.mt - HR.mb }));
    defs.appendChild(cp); svg.appendChild(defs);
    var plot = sv("g", { "clip-path": "url(#" + container.id + "-clip)" });
    svg.appendChild(sv("rect", { x: HR.ml, y: HR.mt, width: HR.W - HR.ml - HR.mr, height: HR.H - HR.mt - HR.mb, fill: "#fff", stroke: "#333" }));
    // grid + ticks
    var tT = [200000, 100000, 50000, 20000, 10000, 5000, 3000, 2000];
    tT.forEach(function (T) {
      var x = hx(T);
      plot.appendChild(sv("line", { class: "grid", x1: x, x2: x, y1: HR.mt, y2: HR.H - HR.mb, stroke: "#e3e7ec" }));
      svg.appendChild(sv("text", { x: x, y: HR.H - HR.mb + 16, "text-anchor": "middle", "font-size": 12, fill: "#222" }, T.toLocaleString("en-US")));
    });
    for (var e = -4; e <= 7; e++) {
      var y = hy(Math.pow(10, e));
      plot.appendChild(sv("line", { class: "grid", x1: HR.ml, x2: HR.W - HR.mr, y1: y, y2: y, stroke: "#e3e7ec" }));
      if (e % 2 === 0) svg.appendChild(sv("text", { x: HR.ml - 6, y: y + 4, "text-anchor": "end", "font-size": 12, fill: "#222" },
        e < 0 ? String(Math.pow(10, e).toFixed(-e)) : Math.pow(10, e).toLocaleString("en-US")));
    }
    // zones
    ZONES.forEach(function (z) {
      plot.appendChild(sv("polygon", { class: "zone", points: polyPts(z.poly), fill: "#dfe8f4", "fill-opacity": 0.75, stroke: "#9fb3cc", "stroke-width": 1 }));
    });
    ZONES.forEach(function (z) {
      var x = hx(z.lab[0]), y = hy(z.lab[1]);
      var t = sv("text", { class: "zonelabel", x: x, y: y, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: "#2c4a72" }, z.name);
      if (z.rot) t.setAttribute("transform", "rotate(29 " + x + " " + y + ")");
      plot.appendChild(t);
    });
    // the student's predicted zone (their own input, not a model value): heavier dashed outline + note
    ZONES.forEach(function (z) {
      if (z.name !== opts.predict) return;
      plot.appendChild(sv("polygon", { class: "predzone", points: polyPts(z.poly), fill: "none", stroke: "#000",
        "stroke-width": 3, "stroke-dasharray": "9 5", "stroke-linejoin": "round" }));
      var nx = hx(z.note[0]), ny = hy(z.note[1]);
      var n = sv("text", { class: "prednote", x: nx, y: ny, "text-anchor": "middle", "font-size": 12, "font-style": "italic",
        "font-weight": 600, fill: "#000", stroke: "#fff", "stroke-width": 3, "paint-order": "stroke" }, "your prediction");
      if (z.rot) n.setAttribute("transform", "rotate(29 " + nx + " " + ny + ")");
      plot.appendChild(n);
    });
    // tracks
    (opts.tracks || []).forEach(function (tr) {
      var d = tr.star.points.map(function (p) { return hx(p[2]).toFixed(1) + "," + hy(p[1]).toFixed(1); }).join(" ");
      plot.appendChild(sv("polyline", { class: "track" + (tr.printOnly ? " printonly" : ""), points: d, fill: "none", stroke: tr.color || "#c0392b",
        "stroke-width": 2, "stroke-dasharray": tr.dash || "none", "stroke-linejoin": "round" }));
    });
    // points
    (opts.models || []).forEach(function (m, i) {
      var cx = hx(m.T), cy = hy(m.L);
      if (i === 0) plot.appendChild(sv("circle", { class: "pt-model", cx: cx, cy: cy, r: 5.5, fill: "#1f4e8c" }));
      else plot.appendChild(sv("polygon", { class: "pt-model", fill: "#1f4e8c",
        points: [cx, cy - 7, cx - 6.5, cy + 5, cx + 6.5, cy + 5].join(" ") }));
    });
    if (opts.you && opts.you.T > 0 && opts.you.L > 0)
      plot.appendChild(sv("circle", { class: "pt-you", cx: hx(opts.you.T), cy: hy(opts.you.L), r: 6.5, fill: "none", stroke: "#e67e22", "stroke-width": 2.5 }));
    svg.appendChild(plot);
    // axis titles
    svg.appendChild(sv("text", { x: (HR.ml + HR.W - HR.mr) / 2, y: HR.H - 14, "text-anchor": "middle", "font-size": 13, "font-weight": 600 }, "Surface temperature (K)"));
    svg.appendChild(sv("text", { x: HR.ml, y: HR.H - 14, "font-size": 12, fill: "#444" }, "← hotter"));
    svg.appendChild(sv("text", { x: HR.W - HR.mr, y: HR.H - 14, "text-anchor": "end", "font-size": 12, fill: "#444" }, "cooler →"));
    var yt = sv("text", { x: 16, y: (HR.mt + HR.H - HR.mb) / 2, "text-anchor": "middle", "font-size": 13, "font-weight": 600,
      transform: "rotate(-90 16 " + (HR.mt + HR.H - HR.mb) / 2 + ")" }, "Luminosity (L☉)");
    svg.appendChild(yt);
    container.appendChild(svg);
    // legend (HTML, below)
    var items = [];
    if (opts.you) items.push("◯ your main-sequence values");
    if (opts.predict) items.push("▭ your prediction");
    (opts.models || []).forEach(function (m, i) { items.push((i === 0 ? "● " : "▲ ") + m.legend); });
    (opts.tracks || []).forEach(function (tr) { if (tr.legend && !tr.printOnly) items.push(tr.legend); });
    if (items.length) {
      var lg = el("p", { class: "legend", text: items.join("     ") });
      var po = (opts.tracks || []).filter(function (tr) { return tr.printOnly && tr.legend; });
      if (po.length) lg.appendChild(el("span", { class: "printonly", text: "     " + po.map(function (tr) { return tr.legend; }).join("     ") }));
      container.appendChild(lg);
    }
  }

  // ---- Stage table ----
  var ZONE_NAMES = ZONES.map(function (z) { return z.name; });
  function stageTable(s) {
    AGE_SIG = agePrecision(s);
    var wrap = el("div", { class: "stagewrap" });
    var t = el("table", { class: "stages" });
    t.appendChild(el("thead", null, [el("tr", null, [
      el("th", { text: "Stage" }), el("th", { text: "What the model is doing" }),
      el("th", { text: "Age at start (years)" }), el("th", { text: "Age at end (years)" }),
      el("th", { text: "Luminosity at start" }), el("th", { text: "Surface temperature at start" }),
      el("th", { text: "Luminosity at end" }), el("th", { text: "Surface temperature at end" })])]));
    var tb = el("tbody");
    s.stages.forEach(function (g) {
      var tag = "stage " + g.letter + " (" + g.name.toLowerCase() + ")";
      function cell(text, cite) { return el("td", { class: "v" }, [text, el("br"), copyBtn(citeLine(s, tag + ", " + cite))]); }
      var endAge = fmtAge(g.end.age);
      tb.appendChild(el("tr", null, [
        el("td", { text: g.letter }), el("td", { text: g.name }),
        cell(fmtAge(g.start.age), "age at start " + fmtAge(g.start.age)),
        g.endOfModel
          ? el("td", { class: "v" }, ["End of model: " + endAge, el("br"), copyBtn(citeLine(s, tag + ", age at end of model " + endAge))])
          : cell(endAge, "age at end " + endAge),
        cell(fmtL(g.start.L), "luminosity at start " + fmtL(g.start.L)),
        cell(fmtT(g.start.T), "surface temperature at start " + fmtT(g.start.T)),
        cell(fmtL(g.end.L), "luminosity at end " + fmtL(g.end.L)),
        cell(fmtT(g.end.T), "surface temperature at end " + fmtT(g.end.T)),
      ]));
    });
    t.appendChild(tb); wrap.appendChild(t);
    AGE_SIG = 3;
    wrap.appendChild(el("p", { class: "cite screenonly", text: "Source " + SOURCE_LETTER + ": " + FULL_REF }));
    return wrap;
  }

  // ---- Render ----
  function render() {
    var v = view();
    $("after-choose").hidden = !v;
    if (!v) return;
    var stars = v.stars, two = stars.length === 2, s0 = stars[0];
    var x = st();
    var shownTxt = stars.map(function (s) { return s.mass + " M☉"; }).join(" and ");
    $("printmass").textContent = v.typed == null ? "Starting mass: " + massText(s0)
      : "Starting mass: " + v.typed + " M☉ (typed). MIST " + (two ? "tracks" : "track") + " shown: " + shownTxt + ".";
    var bn = $("bracketnote");
    bn.hidden = v.typed == null;
    bn.textContent = v.typed == null ? "" : two
      ? "You typed " + v.typed + " M☉. MIST has tracks for " + shownTxt + ". Both are shown."
      : "You typed " + v.typed + " M☉. MIST has a track for this mass, so it is shown.";
    // inputs
    [["L", "in-L"], ["T", "in-T"], ["life", "in-life"]].forEach(function (p) {
      var inp = $(p[1]); if (inp.value !== x[p[0]]) inp.value = x[p[0]];
      inp.readOnly = x.revealed;
    });
    var filled = [x.L, x.T, x.life].every(function (q) { return parseNum(q) > 0; });
    $("reveal").disabled = !filled || x.revealed;
    $("reveal").textContent = x.revealed ? "Model values revealed" : "Reveal model values";
    // interpolation note (listed mass 12.5 only)
    var msgs = $("ms-msgs"); msgs.innerHTML = "";
    if (s0.interpolated) msgs.appendChild(el("p", { class: "note small",
      text: "This mass is between two masses in the MIST grid (" + s0.interpolated.between.join(" and ") +
        " M☉). Its track was interpolated from those two tracks." }));
    // model values
    var defs = [
      ["L", "m-L", "main-sequence luminosity", function (s) { return s.ms.L; }, function (s) { return fmtL(s.ms.L); }],
      ["T", "m-T", "main-sequence surface temperature", function (s) { return s.ms.T; }, function (s) { return fmtT(s.ms.T); }],
      ["life", "m-life", "main-sequence lifetime", function (s) { return s.ms.lifetime; }, function (s) { return fmtAge(s.ms.lifetime, agePrecision(s)); }],
    ];
    defs.forEach(function (r) {
      var td = $(r[1]); td.innerHTML = "";
      if (!x.revealed) { td.textContent = "—"; return; }
      var label = r[2].charAt(0).toUpperCase() + r[2].slice(1);
      var mine = parseNum(x[r[0]]);
      var allDiffer = true;
      stars.forEach(function (s) {
        var line = el("div", { class: "mline" });
        line.appendChild(document.createTextNode((two ? s.mass + " M☉ track: " : "") + label + " " + r[4](s)));
        line.appendChild(copyBtn(citeLine(s, r[2] + " " + r[4](s))));
        td.appendChild(line);
        if (!differ(mine, r[3](s))) allDiffer = false;
        if (r[0] === "life" && s.mass === UNIVERSE_NOTE_MASS) td.appendChild(el("div", { class: "note", text: UNIVERSE_NOTE }));
      });
      if (allDiffer) td.appendChild(el("div", { class: "msg", text: two ? DIFFER_MSG_TWO : DIFFER_MSG }));
    });
    if (x.revealed) msgs.appendChild(el("p", { class: "cite screenonly", text: "Source " + SOURCE_LETTER + ": " + FULL_REF }));
    // H-R
    $("showtrack").disabled = !x.revealed;
    $("showtrack").checked = x.revealed && x.track;
    $("trackhint").hidden = x.revealed;
    var STY = [{ color: "#c0392b", dash: "none", glyph: "——" }, { color: "#1f4e8c", dash: "7 5", glyph: "- - -" }];
    drawHR($("hr1"), {
      models: x.revealed ? stars.map(function (s) {
        return { L: s.ms.L, T: s.ms.T, legend: (two ? s.mass + " M☉ " : "") + "model main-sequence values" }; }) : [],
      you: x.revealed ? { L: parseNum(x.L), T: parseNum(x.T) } : null,
      // the track always prints once the stage table is shown, even when "Show full track" is off on screen
      tracks: x.revealed && (x.track || x.stages) ? stars.map(function (s, i) {
        return { star: s, color: STY[i].color, dash: STY[i].dash, printOnly: !x.track,
          legend: two ? STY[i].glyph + " " + s.mass + " M☉ track" : "— model track, " + massText(s) }; }) : [],
      predict: x.revealed && ZONE_NAMES.indexOf(x.zone) >= 0 ? x.zone : null,
    });
    // stages
    // zone prediction: a choice of the diagram's zone labels; stays changeable (the mark moves)
    if (ZONE_NAMES.indexOf(x.zone) < 0) x.zone = "";   // older free-text answers cannot be placed on the diagram
    $("zoneguess").disabled = !x.revealed;
    if ($("zoneguess").value !== x.zone) $("zoneguess").value = x.zone;
    $("showstages").disabled = !x.revealed || x.stages || !x.zone;
    $("showstages").hidden = x.stages;
    $("zonehint").hidden = x.revealed;
    $("yourzone").hidden = !x.zone;
    $("yourzone").innerHTML = "";
    $("yourzone").appendChild(document.createTextNode("Your prediction for the zone after the main sequence: "));
    $("yourzone").appendChild(el("span", { class: "zonelabel", text: x.zone }));
    var box = $("stagetable"); box.innerHTML = "";
    if (x.stages) {
      if (two) {
        var g2 = el("div", { class: "stack2" });
        stars.forEach(function (s) { g2.appendChild(el("div", null, [el("h3", { text: s.mass + " M☉ track" }), stageTable(s)])); });
        box.appendChild(g2);
      } else box.appendChild(stageTable(s0));
    }
    // compare (single-star view only)
    $("s-compare").hidden = !x.stages || two;
    renderCompare();
  }

  function renderCompare() {
    var v = view();
    var a = v && v.stars.length === 1 ? v.stars[0] : null, b = byMass[store.mass2];
    var show = !!(a && b && st().stages);
    $("compare-body").hidden = !show;
    if ($("mass2").value !== store.mass2) $("mass2").value = store.mass2;
    if (!show) return;
    drawHR($("hr2"), { tracks: [
      { star: a, color: "#c0392b", legend: "—— " + a.mass + " M☉" },
      { star: b, color: "#1f4e8c", dash: "7 5", legend: "- - - " + b.mass + " M☉" },
    ] });
    var cbox = $("compare-tables"); cbox.innerHTML = "";
    [a, b].forEach(function (s) {
      cbox.appendChild(el("div", null, [el("h3", { text: massText(s) }), stageTable(s)]));
    });
  }

  function useTyped() {
    var raw = $("typed").value, m = parseNum(raw), msg = $("typedmsg");
    if (!(m > 0)) { msg.textContent = "Type a mass as a number, for example 9.5."; return; }
    if (m < TYPED_MIN || m > TYPED_MAX) { msg.textContent = "Type a mass from " + TYPED_MIN + " to " + TYPED_MAX + " M☉."; return; }
    m = Number(m.toPrecision(6));
    if (byMass[String(m)]) {
      store.mass = String(m); $("mass").value = store.mass;
      msg.textContent = "That mass is in the list, so it is selected above.";
      save(); render(); return;
    }
    msg.textContent = "Loading tracks…";
    loadGrid(function () {
      msg.textContent = "";
      store.mass = "t:" + m; $("mass").value = "";
      save(); render();
    });
  }

  // ---- Wire up ----
  [$("mass"), $("mass2")].forEach(function (sel) {
    DATA.stars.forEach(function (s) { sel.appendChild(el("option", { value: String(s.mass), text: s.label })); });
  });
  if (!byMass[store.mass] && String(store.mass).indexOf("t:") !== 0) store.mass = "";
  if (!byMass[store.mass2]) store.mass2 = "";
  $("mass").value = store.mass;
  $("mass").addEventListener("change", function () {
    store.mass = this.value; $("typed").value = ""; $("typedmsg").textContent = ""; save(); render(); });
  $("usetyped").addEventListener("click", useTyped);
  $("typed").addEventListener("keydown", function (e) { if (e.key === "Enter") useTyped(); });
  $("mass2").addEventListener("change", function () { store.mass2 = this.value; save(); renderCompare(); });
  [["L", "in-L"], ["T", "in-T"], ["life", "in-life"]].forEach(function (p) {
    $(p[1]).addEventListener("input", function () {
      var x = st(); if (x.revealed) return; x[p[0]] = this.value; save();
      $("reveal").disabled = ![x.L, x.T, x.life].every(function (v) { return parseNum(v) > 0; });
    });
  });
  $("reveal").addEventListener("click", function () {
    var x = st(); if (![x.L, x.T, x.life].every(function (v) { return parseNum(v) > 0; })) return;
    x.revealed = true; save(); render();
  });
  $("showtrack").addEventListener("change", function () { st().track = this.checked; save(); render(); });
  $("zoneguess").addEventListener("change", function () { st().zone = this.value; save(); render(); });
  $("showstages").addEventListener("click", function () { var x = st(); if (!x.zone) return; x.stages = true; save(); render(); });
  $("printbtn").addEventListener("click", function () { window.print(); });
  $("fullref").textContent = "Source " + SOURCE_LETTER + ": " + FULL_REF;
  document.querySelector(".srcname").textContent = "Source " + SOURCE_LETTER + " in your source packet.";
  if (String(store.mass).indexOf("t:") === 0) {
    $("typed").value = store.mass.slice(2);
    loadGrid(render);
  } else render();

  // exposed for the test scripts only
  window.MYSTAR_TEST = { fmtAge: fmtAge, fmtL: fmtL, fmtT: fmtT, parseNum: parseNum, differ: differ };
})();
