// Interactive "Cutting Effects" stage view.
// Recreates material-degradation-profile.png as an interactive widget:
//   * a material strip (jagged cut edge -> undamaged bulk) with a draggable delta marker
//   * a live plot of relative permeability mu_r(x) = mu_bulk * (1 - (1 - gamma) * exp(-x/delta))
// Hovering the strip locates the cursor position on the curve below; the strip colour
// reddens with local damage (governed by delta and gamma).

const SVGNS = "http://www.w3.org/2000/svg";

// ---- model / geometry constants ------------------------------------------
const MU_BULK = 8000;      // relative permeability of the undamaged bulk
const X_MAX = 2000;        // µm, right edge of strip & plot
const Y_MAX = 9000;        // plot y-axis top

const W = 900, H = 600;                 // viewBox
const PX0 = 95, PX1 = 865;              // shared horizontal plot/strip span
const PLOTW = PX1 - PX0;
const STRIP_TOP = 48, STRIP_BOT = 138;  // material strip band
const PLOT_TOP = 238, PLOT_BOT = 512;   // curve plot band
const PLOTH = PLOT_BOT - PLOT_TOP;

// colours for the damage gradient (light steel bulk -> dark red damage)
const BULK_RGB = [233, 237, 241];
const DAMAGE_RGB = [176, 42, 42];

// ---- small helpers -------------------------------------------------------
function s(name, attrs = {}, children = []) {
  const node = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

// text node with a subscript + optional tail, e.g. mu_bulk, mu_r(x)
function muText(x, y, subStr, tail, opts = {}) {
  const attrs = { x, y, ...opts };
  const kids = [
    "μ",
    s("tspan", { "baseline-shift": "sub", "font-size": "0.72em" }, subStr),
  ];
  if (tail) kids.push(s("tspan", { "baseline-shift": "baseline" }, tail));
  return s("text", attrs, kids);
}

function fmtInt(v) {
  return Math.round(v).toLocaleString("en-US");
}

function lerpColor(a, b, t) {
  const c = a.map((av, i) => Math.round(av + (b[i] - av) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// ---- coordinate mappings -------------------------------------------------
const px = (xUm) => PX0 + (xUm / X_MAX) * PLOTW;
const pxInv = (pixel) => Math.max(0, Math.min(X_MAX, ((pixel - PX0) / PLOTW) * X_MAX));
const py = (mu) => PLOT_BOT - (mu / Y_MAX) * PLOTH;

// ==========================================================================
export function renderCuttingView(container) {
  container.innerHTML = "";

  // model state
  const state = { delta: 750, gamma: 0.19 };
  const muR = (x) => MU_BULK * (1 - (1 - state.gamma) * Math.exp(-x / state.delta));
  const damage = (x) => (1 - state.gamma) * Math.exp(-x / state.delta); // 0..(1-gamma)

  // ---- panel + controls ----
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.innerHTML = `
    <h2 class="panel-title">Cutting-edge material degradation</h2>
    <p class="panel-hint">Drag the <b>&delta;</b> marker on the material to set the damaged-zone depth,
      adjust <b>&gamma;</b> to set the edge permeability, and hover the material to locate a
      position on the &mu;<sub>r</sub>(x) curve below.</p>
  `;

  const controls = document.createElement("div");
  controls.className = "cutting-controls";
  controls.innerHTML = `
    <label class="ctrl">
      <span class="ctrl-label">&gamma; (edge factor)</span>
      <input id="gammaRange" type="range" min="0.05" max="0.6" step="0.01" value="0.19" />
      <output id="gammaOut" class="ctrl-out">0.19</output>
    </label>
    <label class="ctrl">
      <span class="ctrl-label">&delta; (damage depth)</span>
      <input id="deltaRange" type="range" min="50" max="2000" step="10" value="750" />
      <output id="deltaOut" class="ctrl-out">750 &micro;m</output>
    </label>
    <div class="ctrl preset-group">
      <span class="ctrl-label">Presets</span>
      <button class="preset-btn" data-delta="750">Punching (&delta;&asymp;750&nbsp;&micro;m)</button>
      <button class="preset-btn" data-delta="200">Spark erosion (&delta;&asymp;200&nbsp;&micro;m)</button>
    </div>
  `;
  panel.appendChild(controls);

  // ---- SVG widget ----
  const svg = s("svg", { class: "cutting-svg", viewBox: `0 0 ${W} ${H}`, xmlns: SVGNS });
  panel.appendChild(svg);
  container.appendChild(panel);

  // gradient def
  const defs = s("defs");
  const grad = s("linearGradient", { id: "matGradient", x1: "0", y1: "0", x2: "1", y2: "0" });
  const NSTOPS = 20;
  const stops = [];
  for (let i = 0; i <= NSTOPS; i++) {
    const st = s("stop", { offset: `${(i / NSTOPS) * 100}%`, "stop-color": "#fff" });
    grad.appendChild(st);
    stops.push(st);
  }
  defs.appendChild(grad);
  svg.appendChild(defs);

  buildStrip(svg);
  buildPlot(svg);

  // element references we update
  const el = {
    matFill: svg.querySelector("#matFill"),
    deltaLine: svg.querySelector("#deltaLine"),
    deltaHandle: svg.querySelector("#deltaHandle"),
    deltaLabel: svg.querySelector("#deltaLabel"),
    dmgLabel: svg.querySelector("#dmgLabel"),
    bulkLabel: svg.querySelector("#bulkLabel"),
    curve: svg.querySelector("#curvePath"),
    edgeDot: svg.querySelector("#edgeDot"),
    edgeLabel: svg.querySelector("#edgeLabel"),
    indicator: svg.querySelector("#indicator"),
    indStripLine: svg.querySelector("#indStripLine"),
    indPlotLine: svg.querySelector("#indPlotLine"),
    indDot: svg.querySelector("#indDot"),
    indReadX: svg.querySelector("#indReadX"),
    indReadMu: svg.querySelector("#indReadMu"),
    gammaRange: controls.querySelector("#gammaRange"),
    gammaOut: controls.querySelector("#gammaOut"),
    deltaRange: controls.querySelector("#deltaRange"),
    deltaOut: controls.querySelector("#deltaOut"),
  };

  // ---- update routines --------------------------------------------------
  function updateGradient() {
    for (let i = 0; i <= NSTOPS; i++) {
      const xUm = (i / NSTOPS) * X_MAX;
      stops[i].setAttribute("stop-color", lerpColor(BULK_RGB, DAMAGE_RGB, damage(xUm)));
    }
  }

  function updateStrip() {
    const dx = px(state.delta);
    el.deltaLine.setAttribute("x1", dx);
    el.deltaLine.setAttribute("x2", dx);
    el.deltaLabel.setAttribute("x", dx);
    el.deltaHandle.setAttribute("transform", `translate(${dx} 0)`);
    // region labels centred in their zones, clamped to stay readable
    const dmgCenter = Math.max(PX0 + 55, (PX0 + dx) / 2);
    const bulkCenter = Math.min(PX1 - 55, (dx + PX1) / 2);
    el.dmgLabel.setAttribute("x", dmgCenter);
    el.bulkLabel.setAttribute("x", bulkCenter);
    el.dmgLabel.style.opacity = dx - PX0 < 70 ? 0 : 1;
  }

  function updateCurve() {
    const N = 120;
    let d = "";
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * X_MAX;
      d += `${i === 0 ? "M" : "L"}${px(x).toFixed(2)},${py(muR(x)).toFixed(2)}`;
    }
    el.curve.setAttribute("d", d);
    const muEdge = muR(0);
    el.edgeDot.setAttribute("cx", px(0));
    el.edgeDot.setAttribute("cy", py(muEdge));
    el.edgeLabel.setAttribute("y", py(muEdge) + 26);
  }

  function updateReadouts() {
    el.gammaOut.textContent = state.gamma.toFixed(2);
    el.deltaOut.innerHTML = `${Math.round(state.delta)} &micro;m`;
    el.gammaRange.value = state.gamma;
    el.deltaRange.value = state.delta;
  }

  function updateIndicator(xUm) {
    if (xUm == null) {
      el.indicator.style.display = "none";
      return;
    }
    el.indicator.style.display = "";
    const xpix = px(xUm);
    const mu = muR(xUm);
    el.indStripLine.setAttribute("x1", xpix);
    el.indStripLine.setAttribute("x2", xpix);
    el.indPlotLine.setAttribute("x1", xpix);
    el.indPlotLine.setAttribute("x2", xpix);
    el.indPlotLine.setAttribute("y1", py(mu));
    el.indDot.setAttribute("cx", xpix);
    el.indDot.setAttribute("cy", py(mu));
    el.indReadX.textContent = `x = ${fmtInt(xUm)} µm`;
    el.indReadMu.innerHTML = "";
    el.indReadMu.appendChild(document.createTextNode("μ"));
    el.indReadMu.appendChild(s("tspan", { "baseline-shift": "sub", "font-size": "0.72em" }, "r"));
    el.indReadMu.appendChild(document.createTextNode(` ≈ ${fmtInt(mu)}`));
  }

  function redrawAll() {
    updateGradient();
    updateStrip();
    updateCurve();
    updateReadouts();
  }

  // ---- interactions -----------------------------------------------------
  function clientToSvgX(clientX, clientY) {
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(ctm.inverse()).x;
  }

  // drag the delta handle on the material
  let dragging = false;
  function startDrag(ev) {
    dragging = true;
    el.deltaHandle.setPointerCapture?.(ev.pointerId);
    ev.preventDefault();
  }
  function moveDrag(ev) {
    if (!dragging) return;
    const sx = clientToSvgX(ev.clientX, ev.clientY);
    if (sx == null) return;
    state.delta = Math.max(50, Math.min(X_MAX, pxInv(sx)));
    updateGradient();
    updateStrip();
    updateCurve();
    updateReadouts();
  }
  function endDrag() {
    dragging = false;
  }
  el.deltaHandle.addEventListener("pointerdown", startDrag);
  el.deltaHandle.addEventListener("pointermove", moveDrag);
  el.deltaHandle.addEventListener("pointerup", endDrag);
  el.deltaHandle.addEventListener("pointercancel", endDrag);

  // hover the strip (or the plot) to locate x on the curve
  const hoverHit = svg.querySelector("#hoverHit");
  const plotHit = svg.querySelector("#plotHit");
  function onHoverMove(ev) {
    const sx = clientToSvgX(ev.clientX, ev.clientY);
    if (sx == null) return;
    updateIndicator(pxInv(sx));
  }
  [hoverHit, plotHit].forEach((h) => {
    h.addEventListener("mousemove", onHoverMove);
    h.addEventListener("mouseleave", () => updateIndicator(null));
  });

  // controls
  el.gammaRange.addEventListener("input", (e) => {
    state.gamma = parseFloat(e.target.value);
    redrawAll();
  });
  el.deltaRange.addEventListener("input", (e) => {
    state.delta = parseFloat(e.target.value);
    redrawAll();
  });
  controls.querySelectorAll(".preset-btn").forEach((b) =>
    b.addEventListener("click", () => {
      state.delta = parseFloat(b.dataset.delta);
      redrawAll();
    })
  );

  // initial paint
  redrawAll();
  updateIndicator(null);
}

// ==========================================================================
// static SVG scaffolding
// ==========================================================================
function buildStrip(svg) {
  const g = s("g", { class: "strip" });

  // jagged left (cut) edge points, top -> bottom
  const teeth = 7;
  const td = 11;
  const segH = (STRIP_BOT - STRIP_TOP) / teeth;
  const left = [];
  for (let i = 0; i <= teeth; i++) {
    left.push({ x: PX0 + (i % 2 === 0 ? 0 : td), y: STRIP_TOP + i * segH });
  }
  // filled body path: top-left tip -> top edge -> right edge -> bottom -> up jagged edge
  let d = `M${left[0].x},${STRIP_TOP} L${PX1},${STRIP_TOP} L${PX1},${STRIP_BOT} L${left[teeth].x},${STRIP_BOT}`;
  for (let i = teeth - 1; i >= 0; i--) d += ` L${left[i].x},${left[i].y}`;
  d += " Z";
  g.appendChild(s("path", { id: "matFill", d, fill: "url(#matGradient)" }));

  // borders: solid top / bottom / jagged-left, dashed right (bulk continues)
  g.appendChild(s("line", { class: "strip-border", x1: left[0].x, y1: STRIP_TOP, x2: PX1, y2: STRIP_TOP }));
  g.appendChild(s("line", { class: "strip-border", x1: left[teeth].x, y1: STRIP_BOT, x2: PX1, y2: STRIP_BOT }));
  let jag = `M${left[0].x},${left[0].y}`;
  for (let i = 1; i <= teeth; i++) jag += ` L${left[i].x},${left[i].y}`;
  g.appendChild(s("path", { class: "strip-border", fill: "none", d: jag }));
  g.appendChild(s("line", { class: "strip-border dashed", x1: PX1, y1: STRIP_TOP, x2: PX1, y2: STRIP_BOT }));

  // zone labels
  g.appendChild(s("text", { id: "dmgLabel", class: "zone-label", x: 250, y: (STRIP_TOP + STRIP_BOT) / 2 + 5, "text-anchor": "middle" }, "damaged zone"));
  g.appendChild(s("text", { id: "bulkLabel", class: "zone-label muted", x: 650, y: (STRIP_TOP + STRIP_BOT) / 2 + 5, "text-anchor": "middle" }, "undamaged bulk"));

  // cut-edge label + arrow
  g.appendChild(s("text", { class: "fig-note", x: PX0 - 6, y: STRIP_TOP - 10, "text-anchor": "end" }, "cut edge"));
  g.appendChild(s("line", { class: "arrow", x1: PX0 - 52, y1: STRIP_TOP - 6, x2: PX0 - 4, y2: STRIP_TOP + 6, "marker-end": "url(#arrowHead)" }));

  // x-axis arrow under the strip
  g.appendChild(s("line", { class: "arrow", x1: PX0, y1: STRIP_BOT + 30, x2: PX0 + 300, y2: STRIP_BOT + 30, "marker-end": "url(#arrowHead)" }));
  g.appendChild(s("text", { class: "axis-title italic", x: PX0 + 312, y: STRIP_BOT + 35 }, "x"));

  // delta marker: dashed line + label + draggable handle
  g.appendChild(s("line", { id: "deltaLine", class: "delta-line", x1: px(750), y1: STRIP_TOP - 22, x2: px(750), y2: STRIP_BOT + 12 }));
  g.appendChild(s("text", { id: "deltaLabel", class: "delta-label italic", x: px(750), y: STRIP_TOP - 28, "text-anchor": "middle" }, "δ"));
  const handle = s("g", { id: "deltaHandle", class: "delta-handle", transform: `translate(${px(750)} 0)` });
  handle.appendChild(s("rect", { x: -15, y: STRIP_TOP - 12, width: 30, height: 20, rx: 5, class: "handle-pill" }));
  handle.appendChild(s("text", { x: 0, y: STRIP_TOP + 3, "text-anchor": "middle", class: "handle-arrows" }, "↔"));
  g.appendChild(handle);

  // arrowhead marker (shared)
  const defs = s("defs");
  const marker = s("marker", { id: "arrowHead", markerWidth: 9, markerHeight: 9, refX: 7, refY: 4, orient: "auto" });
  marker.appendChild(s("path", { d: "M0,0 L8,4 L0,8 Z", fill: "#1c2530" }));
  defs.appendChild(marker);
  g.appendChild(defs);

  // transparent hover target over the strip
  g.appendChild(s("rect", { id: "hoverHit", x: PX0, y: STRIP_TOP, width: PLOTW, height: STRIP_BOT - STRIP_TOP, fill: "transparent", style: "cursor:crosshair" }));

  svg.appendChild(g);
}

function buildPlot(svg) {
  const g = s("g", { class: "deg-plot" });

  const xTicks = [0, 400, 800, 1200, 1600, 2000];
  const yTicks = [0, 2000, 4000, 6000, 8000];

  // gridlines + ticks
  for (const t of yTicks) {
    const y = py(t);
    g.appendChild(s("line", { class: "grid-line", x1: PX0, y1: y, x2: PX1, y2: y }));
    g.appendChild(s("text", { class: "tick-label", x: PX0 - 10, y: y + 4, "text-anchor": "end" }, fmtInt(t)));
  }
  for (const t of xTicks) {
    const x = px(t);
    g.appendChild(s("line", { class: "grid-line", x1: x, y1: PLOT_TOP, x2: x, y2: PLOT_BOT }));
    g.appendChild(s("text", { class: "tick-label", x, y: PLOT_BOT + 20, "text-anchor": "middle" }, fmtInt(t)));
  }

  // mu_bulk dotted line + label
  g.appendChild(s("line", { class: "bulk-line", x1: PX0, y1: py(MU_BULK), x2: PX1, y2: py(MU_BULK) }));
  g.appendChild(muText(PX0 + 10, py(MU_BULK) - 8, "bulk", null, { class: "annot" }));

  // axes
  g.appendChild(s("line", { class: "axis-line", x1: PX0, y1: PLOT_BOT, x2: PX1, y2: PLOT_BOT }));
  g.appendChild(s("line", { class: "axis-line", x1: PX0, y1: PLOT_TOP, x2: PX0, y2: PLOT_BOT }));

  // axis titles
  g.appendChild(s("text", { class: "axis-title", x: (PX0 + PX1) / 2, y: H - 12, "text-anchor": "middle" }, "Distance from cut edge  x  [µm]"));
  const yTitleX = 26, yTitleY = (PLOT_TOP + PLOT_BOT) / 2;
  g.appendChild(
    s("text", { class: "axis-title", x: yTitleX, y: yTitleY, "text-anchor": "middle", transform: `rotate(-90 ${yTitleX} ${yTitleY})` }, [
      "Relative permeability  μ",
      s("tspan", { "baseline-shift": "sub", "font-size": "0.72em" }, "r"),
      s("tspan", { "baseline-shift": "baseline" }, "(x)"),
    ])
  );

  // the interactive curve
  g.appendChild(s("path", { id: "curvePath", class: "deg-curve", d: "" }));

  // mu_edge annotation
  g.appendChild(s("circle", { id: "edgeDot", class: "edge-dot", cx: PX0, cy: py(1500), r: 4 }));
  g.appendChild(
    s("text", { id: "edgeLabel", class: "annot", x: PX0 + 12, y: py(1500) + 26 }, [
      "μ",
      s("tspan", { "baseline-shift": "sub", "font-size": "0.72em" }, "edge"),
      s("tspan", { "baseline-shift": "baseline" }, " = μ"),
      s("tspan", { "baseline-shift": "sub", "font-size": "0.72em" }, "bulk"),
      s("tspan", { "baseline-shift": "baseline" }, " · γ"),
    ])
  );

  // hover indicator group (hidden by default)
  const ind = s("g", { id: "indicator", style: "display:none" });
  ind.appendChild(s("line", { id: "indStripLine", class: "ind-line", x1: PX0, y1: STRIP_TOP, x2: PX0, y2: STRIP_BOT }));
  ind.appendChild(s("line", { id: "indPlotLine", class: "ind-line", x1: PX0, y1: PLOT_TOP, x2: PX0, y2: PLOT_BOT }));
  ind.appendChild(s("circle", { id: "indDot", class: "ind-dot", cx: PX0, cy: PLOT_BOT, r: 5 }));
  const readBg = s("g", { class: "ind-read" });
  readBg.appendChild(s("rect", { x: PX0 + 8, y: PLOT_TOP + 6, width: 150, height: 46, rx: 6, class: "ind-read-bg" }));
  readBg.appendChild(s("text", { id: "indReadX", class: "ind-read-txt", x: PX0 + 18, y: PLOT_TOP + 25 }, ""));
  readBg.appendChild(s("text", { id: "indReadMu", class: "ind-read-txt", x: PX0 + 18, y: PLOT_TOP + 44 }, ""));
  ind.appendChild(readBg);
  g.appendChild(ind);

  // transparent hover target over the plot
  g.appendChild(s("rect", { id: "plotHit", x: PX0, y: PLOT_TOP, width: PLOTW, height: PLOTH, fill: "transparent", style: "cursor:crosshair" }));

  svg.appendChild(g);
}
