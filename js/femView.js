// Interactive "FEM Simulation" stage view.
// Recreates the reference figure (FEM-Simulation-simplified-view.png) as an SVG and
// wires hover/focus on the subdomains (Omega_1..4), the Hall-sensor (B_o) points and the
// internal (B_i, H_i) points to a live chart inspector on the right.

import { loadCSV, xyFrom } from "./dataLoader.js";
import { renderLineChart } from "./chart.js";

const SVGNS = "http://www.w3.org/2000/svg";

// small SVG element builder
function s(name, attrs = {}, children = []) {
  const node = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

// ---- What each hover target should display -------------------------------
function inspectorConfig(kind, idx) {
  if (kind === "omega") {
    return {
      badge: "BH curve",
      title: `Ω${sub(idx)} — local magnetization curve`,
      desc: `Anhysteretic B(H) identified for subdomain Ω${idx}. Subdomains near the cutting edge (Ω₁) show reduced permeability due to material degradation.`,
      file: `BHdata/omega${idx}.csv`,
      xCol: "H",
      yCol: "B",
      xLabel: "H   [A/m]",
      yLabel: "B   [T]",
      showDots: true,
    };
  }
  if (kind === "bo") {
    return {
      badge: "Outside sample",
      title: "Bₒ — Hall-sensor signal",
      desc: "Flux density measured in the air region above the sample by the Hall-sensor array, over one excitation period.",
      file: "Bodata.csv",
      xCol: "x",
      yCol: "B_o",
      xLabel: "x [m]",
      yLabel: "Bₒ [T]",
      showDots: true,
    };
  }
  // bihi
  return {
    badge: "Inside sample",
    title: "Bᵢ , Hᵢ — internal profiles vs. position",
    desc: "Reconstructed internal flux density Bᵢ and field Hᵢ as functions of position x from the cutting edge. Near the edge (small x) the degraded material carries less flux and needs a stronger field; both relax to their bulk values further in.",
    file: "BiHidata.csv",
    dual: [
      { xCol: "x", yCol: "B_i", xLabel: "x   [m]", yLabel: "Bᵢ   [T]", showDots: false },
      { xCol: "x", yCol: "H_i", xLabel: "x   [m]", yLabel: "Hᵢ   [A/m]", showDots: false },
    ],
  };
}

const SUBS = ["₀", "₁", "₂", "₃", "₄"];
function sub(n) {
  return SUBS[n] || String(n);
}

// --------------------------------------------------------------------------
export function renderFEMView(container) {
  container.innerHTML = "";

  const layout = document.createElement("div");
  layout.className = "fem-layout";

  // ---- left: figure panel ----
  const figPanel = document.createElement("div");
  figPanel.className = "panel";
  figPanel.innerHTML = `
    <h2 class="panel-title">Sensor&ndash;actuator system &mdash; FEM model</h2>
    <p class="panel-hint">Hover the subdomains &Omega;<sub>1</sub>&ndash;&Omega;<sub>4</sub>, the
      B<sub>o</sub> sensor points, or the interior B<sub>i</sub>,&nbsp;H<sub>i</sub> points to inspect their data.</p>
  `;
  const fig = buildFigure(handleHover, handleLeave);
  figPanel.appendChild(fig);

  // ---- right: inspector panel ----
  const inspector = document.createElement("div");
  inspector.className = "panel inspector";
  const inspectorBody = document.createElement("div");
  inspectorBody.style.flex = "1";
  inspector.appendChild(inspectorBody);
  showEmpty(inspectorBody);

  layout.appendChild(figPanel);
  layout.appendChild(inspector);
  container.appendChild(layout);

  // guard against out-of-order async loads
  let requestToken = 0;

  function handleHover(kind, idx, targetEl) {
    setHighlight(fig, targetEl, kind, idx, true);
    const cfg = inspectorConfig(kind, idx);
    const token = ++requestToken;
    showLoading(inspectorBody, cfg);
    loadCSV(cfg.file)
      .then((parsed) => {
        if (token !== requestToken) return; // superseded by a newer hover
        if (cfg.dual) {
          drawDualChart(inspectorBody, cfg, parsed);
        } else {
          const pts = xyFrom(parsed, cfg.xCol, cfg.yCol);
          drawChart(inspectorBody, cfg, pts);
        }
      })
      .catch((err) => {
        if (token !== requestToken) return;
        showError(inspectorBody, cfg, err);
      });
  }

  function handleLeave(kind, idx, targetEl) {
    setHighlight(fig, targetEl, kind, idx, false);
    // keep the last chart visible on leave (nice for reading on a poster)
  }
}

// ---- inspector states ----------------------------------------------------
function showEmpty(body) {
  body.innerHTML = `
    <div class="inspector-empty">
      <div class="big-icon">&#128200;</div>
      <div><strong>Inspect a region</strong></div>
      <div class="loading-note">Hover any &Omega; subdomain, B<sub>o</sub> sensor point,
        or B<sub>i</sub>,&nbsp;H<sub>i</sub> point in the figure to plot its data here.</div>
    </div>`;
}

function chartHeader(cfg) {
  return `
    <div class="chart-head">
      <h2 class="panel-title" style="margin:0">${cfg.title}</h2>
      <span class="chart-badge">${cfg.badge}</span>
    </div>
    <p class="chart-desc">${cfg.desc}</p>`;
}

function showLoading(body, cfg) {
  body.innerHTML = chartHeader(cfg) + `<p class="loading-note">Loading ${cfg.file}…</p>`;
}

function showError(body, cfg, err) {
  body.innerHTML =
    chartHeader(cfg) +
    `<p class="error-note">Could not load <code>${cfg.file}</code>.<br>${err.message}</p>`;
}

function drawChart(body, cfg, points) {
  body.innerHTML = chartHeader(cfg);
  const holder = document.createElement("div");
  holder.className = "chart-holder";
  holder.appendChild(
    renderLineChart(points, {
      xLabel: cfg.xLabel,
      yLabel: cfg.yLabel,
      showDots: cfg.showDots,
    })
  );
  body.appendChild(holder);
}

// Two charts stacked one above the other (used for the Bᵢ,Hᵢ position profiles).
function drawDualChart(body, cfg, parsed) {
  body.innerHTML = chartHeader(cfg);
  cfg.dual.forEach((sub) => {
    const holder = document.createElement("div");
    holder.className = "chart-holder chart-stacked";
    holder.appendChild(
      renderLineChart(xyFrom(parsed, sub.xCol, sub.yCol), {
        xLabel: sub.xLabel,
        yLabel: sub.yLabel,
        showDots: sub.showDots,
      })
    );
    body.appendChild(holder);
  });
}

// ---- highlight helpers ---------------------------------------------------
function setHighlight(fig, targetEl, kind, idx, on) {
  if (targetEl) targetEl.classList.toggle("hovered", on);
}

// ==========================================================================
// Figure construction
// ==========================================================================
function buildFigure(onHover, onLeave) {
  const svg = s("svg", {
    class: "figure-svg",
    viewBox: "0 0 1000 980",
    xmlns: SVGNS,
  });

  svg.appendChild(buildDeviceSchematic());
  svg.appendChild(buildSubdomainDiagram(onHover, onLeave));

  return svg;
}

// ---- top: physical device schematic (decorative + labelled) --------------
function buildDeviceSchematic() {
  const g = s("g", { class: "device" });

  // iron core (yoke + two legs meeting above the sample), drawn as a ring
  // via the even-odd rule: outer boundary minus inner window.
  const poly = (pts) => "M" + pts.split(" ").join(" L") + " Z";
  const outer = "300,110 760,110 760,420 605,585 455,585 300,420";
  const inner = "362,182 698,182 698,398 530,585 530,585 362,398";
  g.appendChild(
    s("path", {
      class: "core",
      "fill-rule": "evenodd",
      d: poly(outer) + " " + poly(inner),
    })
  );

  // excitation coils (light rectangles flanking the legs)
  g.appendChild(s("rect", { class: "coil", x: 250, y: 185, width: 46, height: 205, rx: 4 }));
  g.appendChild(s("rect", { class: "coil", x: 367, y: 185, width: 46, height: 205, rx: 4 }));
  g.appendChild(s("rect", { class: "coil", x: 764, y: 185, width: 46, height: 205, rx: 4 }));
  g.appendChild(s("rect", { class: "coil", x: 647, y: 185, width: 46, height: 205, rx: 4 }));

  // sample sheets at the bottom (thin bars with a small central gap)
  g.appendChild(s("rect", { x: 375, y: 596, width: 150, height: 6, fill: "#1c2530" }));
  g.appendChild(s("rect", { x: 535, y: 596, width: 150, height: 6, fill: "#1c2530" }));

  // ---- labels with leader lines ----
  // stacked iron core
  g.appendChild(s("text", { class: "fig-label", x: 500, y: 70, "text-anchor": "middle" }, "Stacked iron core"));
  g.appendChild(s("line", { class: "leader", x1: 500, y1: 82, x2: 500, y2: 142 }));
  g.appendChild(s("circle", { class: "dot-marker", cx: 500, cy: 145, r: 6 }));

  // excitation coil
  g.appendChild(s("text", { class: "fig-label", x: 880, y: 470, "text-anchor": "end" }, "Excitation coil"));
  g.appendChild(s("line", { class: "leader", x1: 830, y1: 454, x2: 785, y2: 360 }));
  g.appendChild(s("circle", { class: "dot-marker", cx: 785, cy: 357, r: 6 }));

  // samples
  g.appendChild(s("text", { class: "fig-label", x: 175, y: 545, "text-anchor": "middle" }, "Samples"));
  g.appendChild(s("line", { class: "leader", x1: 210, y1: 552, x2: 415, y2: 598 }));
  g.appendChild(s("circle", { class: "dot-marker", cx: 418, cy: 599, r: 6 }));

  return g;
}

// ---- bottom: interactive subdomain diagram -------------------------------
function buildSubdomainDiagram(onHover, onLeave) {
  const g = s("g", { class: "subdomains" });

  // section caption
  g.appendChild(
    s("text", { class: "fig-label", x: 60, y: 662 }, "Samples divided into M subdomains Ωₘ")
  );

  // sample bar geometry
  const x0 = 60,
    barY = 772,
    barW = 880,
    barH = 70;

  // cell definitions left -> right. Cell widths grow with distance from the
  // cutting edge: Ω₁ and ν₁ (nearest the edge) are the narrowest, and each
  // succeeding region is wider than the previous, matching the reference figure.
  const cells = [
    { label: "ν₄", kind: "nu", w: 2.35 },
    { label: "ν₃", kind: "nu", w: 1.85 },
    { label: "ν₂", kind: "nu", w: 1.4 },
    { label: "ν₁", kind: "nu", w: 1.0 },
    { label: "Ω₁", kind: "omega", idx: 1, w: 1.0 },
    { label: "Ω₂", kind: "omega", idx: 2, w: 1.4 },
    { label: "Ω₃", kind: "omega", idx: 3, w: 1.85 },
    { label: "Ω₄", kind: "omega", idx: 4, w: 2.35 },
  ];

  // convert weights to pixel widths + cumulative left edges
  const wSum = cells.reduce((a, c) => a + c.w, 0);
  let acc = x0;
  cells.forEach((c) => {
    c.px = acc; // left edge (px)
    c.pw = (c.w / wSum) * barW; // width (px)
    acc += c.pw;
  });
  const cutX = cells[4].px; // cutting edge = boundary between ν₁ and Ω₁

  cells.forEach((c) => {
    const rect = s("rect", {
      x: c.px,
      y: barY,
      width: c.pw,
      height: barH,
      class: `subdomain ${c.kind}`,
    });
    if (c.kind === "omega") {
      rect.classList.add("hit");
      rect.setAttribute("tabindex", "0");
      rect.setAttribute("role", "button");
      rect.setAttribute("aria-label", `Omega ${c.idx} BH curve`);
      const enter = () => onHover("omega", c.idx, rect);
      const leave = () => onLeave("omega", c.idx, rect);
      rect.addEventListener("mouseenter", enter);
      rect.addEventListener("mouseleave", leave);
      rect.addEventListener("focus", enter);
      rect.addEventListener("blur", leave);
    }
    g.appendChild(rect);

    // subdomain label under the cell
    g.appendChild(
      s("text", { class: "sub-label", x: c.px + c.pw / 2, y: barY + barH + 26 }, c.label)
    );
  });

  // interior B_i,H_i measurement points (one per cell)
  const internalPts = [];
  cells.forEach((c) => {
    const cx = c.px + c.pw / 2;
    const dot = s("circle", {
      cx,
      cy: barY + barH / 2,
      r: 6,
      class: "internal-dot hit",
      tabindex: "0",
      role: "button",
      "aria-label": "Internal Bi Hi point",
    });
    const enter = () => onHover("bihi", null, dot);
    const leave = () => onLeave("bihi", null, dot);
    dot.addEventListener("mouseenter", enter);
    dot.addEventListener("mouseleave", leave);
    dot.addEventListener("focus", enter);
    dot.addEventListener("blur", leave);
    internalPts.push(dot);
  });

  // Hall-sensor array (box above the sample) with a row of B_o sensor points
  const arrX = 300,
    arrY = 700,
    arrW = 400,
    arrH = 44;
  const arrBox = s("rect", {
    x: arrX,
    y: arrY,
    width: arrW,
    height: arrH,
    rx: 4,
    fill: "#ffffff",
    stroke: "#55647a",
    "stroke-width": 1.4,
    class: "sensor-array-box",
  });
  g.appendChild(arrBox);

  const boDots = [];
  const nSensors = 8;
  const gap = arrW / (nSensors + 1);
  for (let k = 1; k <= nSensors; k++) {
    const cx = arrX + k * gap;
    const dot = s("circle", {
      cx,
      cy: arrY + arrH / 2,
      r: 6,
      class: "sensor-dot hit",
      tabindex: "0",
      role: "button",
      "aria-label": "Bo Hall sensor point",
    });
    const enter = () => onHover("bo", null, dot);
    const leave = () => onLeave("bo", null, dot);
    dot.addEventListener("mouseenter", enter);
    dot.addEventListener("mouseleave", leave);
    dot.addEventListener("focus", enter);
    dot.addEventListener("blur", leave);
    boDots.push(dot);
  }

  // cutting edge (dashed vertical line through the centre)
  g.appendChild(
    s("line", { class: "leader dashed", x1: cutX, y1: 690, x2: cutX, y2: barY + barH + 34 })
  );

  // append sensor dots + internal dots (after box / cells so they sit on top)
  boDots.forEach((d) => g.appendChild(d));
  internalPts.forEach((d) => g.appendChild(d));

  // ---- labels with leader lines ----
  // B_o (points outside the material)
  g.appendChild(s("text", { class: "fig-label italic point-label", x: 150, y: 694 }, "Bₒ"));
  g.appendChild(s("line", { class: "leader dashed", x1: 178, y1: 690, x2: arrX + 2 * gap, y2: arrY + arrH / 2 - 8 }));

  // Hall sensor array
  g.appendChild(s("text", { class: "fig-label", x: 620, y: 686, "text-anchor": "start" }, "Hall sensor array"));
  g.appendChild(s("line", { class: "leader", x1: 618, y1: 682, x2: arrX + 5 * gap, y2: arrY + arrH / 2 }));

  // B_i, H_i (points inside the material) — leader points at the Ω₃ interior dot
  const bihiTargetX = cells[6].px + cells[6].pw / 2;
  g.appendChild(s("text", { class: "fig-label italic point-label", x: 900, y: 915, "text-anchor": "middle" }, "Bᵢ , Hᵢ"));
  g.appendChild(
    s("line", { class: "leader dashed", x1: 868, y1: 902, x2: bihiTargetX, y2: barY + barH / 2 + 6 })
  );

  // cutting edge label
  g.appendChild(s("text", { class: "fig-label", x: 320, y: 928, "text-anchor": "middle" }, "Cutting edge"));
  g.appendChild(s("line", { class: "leader", x1: 360, y1: 912, x2: cutX - 3, y2: barY + barH + 30 }));
  g.appendChild(s("circle", { class: "dot-marker", cx: cutX, cy: barY + barH + 30, r: 6 }));

  return g;
}
