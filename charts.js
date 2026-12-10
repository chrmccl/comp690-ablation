/* Minimal SVG charts: line (crosshair tooltip) and slope (per-dot tooltip).
   Colours are CSS variables, so charts follow the light/dark theme without redrawing. */
(() => {
"use strict";

const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "style") Object.assign(node.style, v);
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  if (parent) parent.appendChild(node);
  return node;
}

function niceTicks(lo, hi, count = 5) {
  const span = hi - lo || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= count) || 10 * mag;
  const ticks = [];  // rounded outward, so every value sits inside the axis
  for (let t = Math.floor(lo / step + 1e-9) * step; t <= Math.ceil(hi / step - 1e-9) * step + 1e-9; t += step) ticks.push(+t.toFixed(10));
  return ticks;
}

/* One shared tooltip. Rows: {color, value, label}. All text inserted with textContent. */
const Tip = {
  node: null,
  show(evt, head, rows) {
    const tip = this.node || (this.node = document.getElementById("tooltip"));
    tip.replaceChildren();
    if (head) {
      const h = document.createElement("div");
      h.className = "t-head";
      h.textContent = head;
      tip.appendChild(h);
    }
    for (const r of rows) {
      const row = document.createElement("div");
      row.className = "t-row";
      const key = document.createElement("i");
      key.style.setProperty("--c", r.color || "var(--ink-3)");
      const b = document.createElement("b");
      b.textContent = r.value;
      const s = document.createElement("span");
      s.textContent = r.label;
      row.append(key, b, s);
      tip.appendChild(row);
    }
    tip.hidden = false;
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + w > innerWidth - 8) x = evt.clientX - w - pad;
    if (y + h > innerHeight - 8) y = evt.clientY - h - pad;
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  },
  hide() { if (this.node) this.node.hidden = true; },
};

/* Spread direct labels vertically so they don't overlap. */
function spread(labels, minGap, lo, hi) {
  labels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + minGap);
  const overflow = labels.length ? labels[labels.length - 1].y - hi : 0;
  if (overflow > 0) labels.forEach(l => { l.y -= overflow; });
  for (let i = labels.length - 2; i >= 0; i--) labels[i].y = Math.min(labels[i].y, labels[i + 1].y - minGap);
  labels.forEach(l => { l.y = Math.max(l.y, lo); });
  return labels;
}

/* Line chart.
   opts: {x: number[], xTicks?: string[], series: [{id, group, label, color, values, width, dash, points,
          direct, tooltip}], height, yTitle, xTitle, fmt, marker (x index), dimmed: Set(groups), yMin, yMax} */
function lineChart(container, opts) {
  const draw = () => {
    container.replaceChildren();
    const W = Math.max(300, container.clientWidth);
    const H = opts.height || 300;
    const m = { l: 46, r: opts.directWidth ?? 84, t: opts.yTitle ? 34 : 12, b: opts.xTitle ? 46 : 30 };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": opts.label || "chart" }, container);
    const xs = opts.x;
    const all = opts.series.flatMap(s => s.values.filter(v => v != null));
    const ticks = niceTicks(opts.yMin ?? Math.min(...all), opts.yMax ?? Math.max(...all), opts.yTickCount || 5);
    const y0 = Math.min(ticks[0], opts.yMin ?? Infinity), y1 = Math.max(ticks[ticks.length - 1], opts.yMax ?? -Infinity);
    const xMin = Math.min(...xs), xMax = Math.max(...xs);
    const X = v => m.l + (xMax === xMin ? 0.5 : (v - xMin) / (xMax - xMin)) * (W - m.l - m.r);
    const Y = v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
    const fmt = opts.fmt || (v => v.toFixed(1));

    for (const t of ticks) {
      el("line", { class: "grid-line", x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }, svg);
      el("text", { class: "axis-label", x: m.l - 8, y: Y(t) + 4, "text-anchor": "end", text: opts.yTickFmt ? opts.yTickFmt(t) : t }, svg);
    }
    xs.forEach((v, i) => {
      el("text", { class: "axis-label", x: X(v), y: H - m.b + 18, "text-anchor": "middle",
                   text: opts.xTicks ? opts.xTicks[i] : v }, svg);
    });
    if (opts.xTitle) el("text", { class: "axis-title", x: (m.l + W - m.r) / 2, y: H - 6, "text-anchor": "middle", text: opts.xTitle }, svg);
    if (opts.yTitle) el("text", { class: "axis-title", x: 0, y: 12, text: opts.yTitle }, svg);

    if (opts.marker != null) {
      el("line", { class: "hair", x1: X(xs[opts.marker]), x2: X(xs[opts.marker]), y1: m.t, y2: H - m.b,
                   style: { strokeDasharray: "3 3" } }, svg);
    }

    const dimmed = opts.dimmed || new Set();
    for (const s of opts.series) {
      const g = el("g", { class: "series" + (dimmed.has(s.group) ? " dim" : "") }, svg);
      const pts = s.values.map((v, i) => (v == null ? null : [X(xs[i]), Y(v)]));
      const d = pts.map((p, i) => (p ? `${i && pts[i - 1] ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}` : "")).join("");
      el("path", { d, fill: "none", style: { stroke: s.color, strokeWidth: s.width || 2, strokeDasharray: s.dash || "none",
                   opacity: s.opacity ?? 1, strokeLinejoin: "round", strokeLinecap: "round" } }, g);
      if (s.points) {
        pts.forEach(p => p && el("circle", { cx: p[0], cy: p[1], r: 4.5, style: { fill: s.color, stroke: "var(--bg)", strokeWidth: 2 } }, g));
      }
    }

    const labels = opts.series.filter(s => s.direct && !dimmed.has(s.group)).map(s => {
      const last = s.values.length - 1;
      return { text: s.direct === true ? s.label : s.direct, y: Y(s.values[last]) + 4, x: X(xs[last]) + 10 };
    });
    for (const l of spread(labels, 15, m.t + 8, H - m.b)) el("text", { class: "direct", x: l.x, y: l.y, text: l.text }, svg);

    // Crosshair: snap to the nearest x and list every tooltip series there.
    const hair = el("line", { class: "hair", y1: m.t, y2: H - m.b, visibility: "hidden" }, svg);
    const hit = el("rect", { x: m.l - 10, y: m.t, width: W - m.l - m.r + 20, height: H - m.t - m.b, fill: "transparent" }, svg);
    const move = evt => {
      const box = svg.getBoundingClientRect();
      const px = (evt.clientX - box.left) * (W / box.width);
      let best = 0;
      xs.forEach((v, i) => { if (Math.abs(X(v) - px) < Math.abs(X(xs[best]) - px)) best = i; });
      hair.setAttribute("x1", X(xs[best]));
      hair.setAttribute("x2", X(xs[best]));
      hair.setAttribute("visibility", "visible");
      const rows = opts.series
        .filter(s => s.tooltip !== false && !dimmed.has(s.group) && s.values[best] != null)
        .map(s => ({ color: s.color, value: fmt(s.values[best]), label: s.label, v: s.values[best] }))
        .sort((a, b) => (opts.tooltipDesc ? b.v - a.v : a.v - b.v));
      Tip.show(evt, opts.xTicks ? opts.xTicks[best] : `${xs[best]}${opts.xUnit || ""}`, rows);
    };
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerleave", () => { hair.setAttribute("visibility", "hidden"); Tip.hide(); });
  };
  draw();
  return { draw, set(next) { Object.assign(opts, next); draw(); } };
}

/* Slope chart: categories on x, one grey line per seed, dots coloured by category.
   opts: {cats, catColors, catNames, seeds: [{label, dash, values: {cat: v}}], clipMax, fmt, height, yTitle} */
function slopeChart(container, opts) {
  const draw = () => {
    container.replaceChildren();
    const W = Math.max(300, container.clientWidth);
    const H = opts.height || 320;
    const m = { l: 46, r: 70, t: 42, b: 30 };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": opts.label || "chart" }, container);
    const clip = opts.clipMax ?? Infinity;
    const vals = opts.seeds.flatMap(s => opts.cats.map(c => s.values[c])).filter(v => v <= clip);
    const ticks = niceTicks(Math.min(...vals), Math.max(...vals), 5);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const X = i => m.l + 30 + i / (opts.cats.length - 1) * (W - m.l - m.r - 60);
    const Y = v => H - m.b - (Math.min(v, y1 + (y1 - y0) * 0.06) - y0) / (y1 - y0) * (H - m.t - m.b);
    const fmt = opts.fmt || (v => v.toFixed(2));

    for (const t of ticks) {
      el("line", { class: "grid-line", x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }, svg);
      el("text", { class: "axis-label", x: m.l - 8, y: Y(t) + 4, "text-anchor": "end", text: opts.yTickFmt ? opts.yTickFmt(t) : t }, svg);
    }
    opts.cats.forEach((c, i) => el("text", { class: "axis-label", x: X(i), y: H - m.b + 18, "text-anchor": "middle",
                                            style: { fontWeight: 700, fill: "var(--ink-2)" }, text: c }, svg));
    if (opts.yTitle) el("text", { class: "axis-title", x: 0, y: 12, text: opts.yTitle }, svg);

    const labels = [];
    for (const s of opts.seeds) {
      const pts = opts.cats.map((c, i) => [X(i), Y(s.values[c]), s.values[c] > clip]);
      for (let i = 1; i < pts.length; i++) {
        const faint = pts[i][2] || pts[i - 1][2];
        el("line", { x1: pts[i - 1][0], y1: pts[i - 1][1], x2: pts[i][0], y2: pts[i][1],
                     style: { stroke: "var(--ink-3)", strokeWidth: 1.6, strokeDasharray: s.dash || "none", opacity: faint ? 0.3 : 0.9 } }, svg);
      }
      labels.push({ text: s.label, y: pts[pts.length - 1][1] + 4, x: pts[pts.length - 1][0] + 14 });
    }
    for (const s of opts.seeds) {
      opts.cats.forEach((c, i) => {
        const v = s.values[c], off = v > clip;
        const cx = X(i), cy = Y(v);
        if (off) {
          el("path", { d: `M${cx - 6},${cy + 4}L${cx},${cy - 6}L${cx + 6},${cy + 4}Z`, style: { fill: opts.catColors[c] } }, svg);
          el("text", { class: "direct", x: cx + 10, y: cy + 4, text: `${fmt(v)}, diverged` }, svg);
        } else {
          el("circle", { cx, cy, r: 5.5, style: { fill: opts.catColors[c], stroke: "var(--bg)", strokeWidth: 2 } }, svg);
        }
        const hit = el("circle", { cx, cy, r: 14, fill: "transparent", tabindex: 0 }, svg);
        const show = evt => Tip.show(evt, s.label, [{ color: opts.catColors[c], value: fmt(v), label: opts.catNames[c] }]);
        hit.addEventListener("pointermove", show);
        hit.addEventListener("focus", () => { const b = hit.getBoundingClientRect(); show({ clientX: b.right, clientY: b.top }); });
        hit.addEventListener("pointerleave", () => Tip.hide());
        hit.addEventListener("blur", () => Tip.hide());
      });
    }
    for (const l of spread(labels, 15, m.t, H - m.b)) el("text", { class: "direct", x: l.x, y: l.y, text: l.text }, svg);
  };
  draw();
  return { draw, set(next) { Object.assign(opts, next); draw(); } };
}

window.Charts = { lineChart, slopeChart, Tip };
})();
