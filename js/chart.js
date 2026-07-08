// Dependency-free SVG line-chart renderer.
// Returns an <svg> element drawing the given series with axes, gridlines and ticks.

const SVGNS = "http://www.w3.org/2000/svg";

function el(name, attrs = {}, text) {
  const node = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

// "Nice" axis bounds + tick step for a given data range.
function niceTicks(min, max, count = 5) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const rawStep = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let step;
  if (norm < 1.5) step = 1;
  else if (norm < 3) step = 2;
  else if (norm < 7) step = 5;
  else step = 10;
  step *= mag;
  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = niceMin; v <= niceMax + step * 1e-6; v += step) {
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  }
  return { min: niceMin, max: niceMax, ticks };
}

function fmt(v) {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1000 || a < 0.01) return v.toExponential(1);
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(a < 1 ? 2 : 1);
}

/**
 * @param {[number,number][]} points  data as [x, y] pairs (draw order preserved -> loops OK)
 * @param {object} opts  { title, xLabel, yLabel, showDots, width, height }
 * @returns {SVGElement}
 */
export function renderLineChart(points, opts = {}) {
  const width = opts.width || 460;
  const height = opts.height || 340;
  const m = { top: 34, right: 18, bottom: 48, left: 62 };
  const plotW = width - m.left - m.right;
  const plotH = height - m.top - m.bottom;

  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const xB = niceTicks(Math.min(...xs), Math.max(...xs));
  const yB = niceTicks(Math.min(...ys), Math.max(...ys));

  const sx = (x) => m.left + ((x - xB.min) / (xB.max - xB.min)) * plotW;
  const sy = (y) => m.top + plotH - ((y - yB.min) / (yB.max - yB.min)) * plotH;

  const svg = el("svg", {
    class: "chart-svg",
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": opts.title || "chart",
  });

  if (opts.title) {
    svg.appendChild(
      el("text", { class: "chart-title", x: m.left, y: 18 }, opts.title)
    );
  }

  // gridlines + y ticks
  for (const t of yB.ticks) {
    const y = sy(t);
    svg.appendChild(
      el("line", { class: "grid-line", x1: m.left, y1: y, x2: m.left + plotW, y2: y })
    );
    svg.appendChild(
      el("text", { class: "tick-label", x: m.left - 8, y: y + 4, "text-anchor": "end" }, fmt(t))
    );
  }
  // x ticks
  for (const t of xB.ticks) {
    const x = sx(t);
    svg.appendChild(
      el("line", { class: "grid-line", x1: x, y1: m.top, x2: x, y2: m.top + plotH })
    );
    svg.appendChild(
      el("text", { class: "tick-label", x: x, y: m.top + plotH + 18, "text-anchor": "middle" }, fmt(t))
    );
  }

  // axes
  svg.appendChild(
    el("line", { class: "axis-line", x1: m.left, y1: m.top + plotH, x2: m.left + plotW, y2: m.top + plotH })
  );
  svg.appendChild(
    el("line", { class: "axis-line", x1: m.left, y1: m.top, x2: m.left, y2: m.top + plotH })
  );

  // axis titles
  if (opts.xLabel) {
    svg.appendChild(
      el("text", { class: "axis-title", x: m.left + plotW / 2, y: height - 8, "text-anchor": "middle" }, opts.xLabel)
    );
  }
  if (opts.yLabel) {
    const yx = 16;
    const yy = m.top + plotH / 2;
    svg.appendChild(
      el("text", { class: "axis-title", x: yx, y: yy, "text-anchor": "middle", transform: `rotate(-90 ${yx} ${yy})` }, opts.yLabel)
    );
  }

  // series polyline
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p[0]).toFixed(2)},${sy(p[1]).toFixed(2)}`).join(" ");
  svg.appendChild(el("path", { class: "series-line", d }));

  // optional dots
  if (opts.showDots) {
    for (const p of points) {
      svg.appendChild(el("circle", { class: "series-dot", cx: sx(p[0]), cy: sy(p[1]), r: 2.6 }));
    }
  }

  return svg;
}
