/* Results site: state, image grids, hero, mechanism demo, charts. */
"use strict";

const { lineChart, slopeChart, Tip } = window.Charts;

const CONFIGS = {
  A: "baseline",
  B: "adaptive (AKS)",
  C: "widened",
  D: "random mix",
  Cx: "widened, seed 1 (diverged)",
};
const color = c => `var(--${c === "Cx" ? "C" : c})`;
const letter = c => (c === "Cx" ? "C" : c);
const SNAPS = [201, 403, 604, 806, 1000];
const CHIPS = ["apple", "sunflower", "sea", "mountain", "castle", "bicycle"];
const MECH_CYCLE = ["sunflower", "sea", "apple", "rose", "mountain", "orange", "cloud", "tulip"];
const SEED_DASH = { 1: "none", 2: "6 4", 3: "1.5 4" };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = { cls: 0, latSet: 0, showReal: true, showCx: false, snap: 4, metric: "fid_train", other: "c100c", otherCls: 0 };
let D = {};  // loaded data

const $ = id => document.getElementById(id);
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const std = a => (a.length > 1 ? Math.sqrt(a.reduce((s, v) => s + (v - mean(a)) ** 2, 0) / (a.length - 1)) : 0);

function layerTick(name) {
  const [b, conv] = name.split(".");
  return `${b.slice(1)}${conv === "conv0" ? " ↑" : ""}`;
}
function layerName(name) {
  const [b, conv] = name.split(".");
  return `${b.slice(1)} px, ${conv === "conv0" ? "upsampling" : "refinement"} conv`;
}

/* ---------- data helpers ---------- */

function runsFor(data, cfg) { return D.results.runs.filter(r => r.data === data && r.cfg === cfg); }
function finalOf(run) { return run.snapshots[String(Math.max(...Object.keys(run.snapshots).map(Number)))]; }
function runById(id) { return D.results.runs.find(r => r.id === id); }

/* ---------- image grids ---------- */

const loaded = new Map();
function sheetUrl(set, cls) { return `img/${set}/${cls}.webp`; }
function whenLoaded(url) {
  if (!loaded.has(url)) {
    loaded.set(url, new Promise(res => { const im = new Image(); im.onload = im.onerror = () => res(); im.src = url; }));
  }
  return loaded.get(url);
}

function tileSize(grid, cols) {
  const host = grid.parentElement, cs = getComputedStyle(host);
  const w = host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  return Math.max(34, Math.min(104, Math.floor((w - 34 - 4 * cols) / cols)));
}

/* rows: [{key, cfg}] where key is a row name in images.json ("A-1000", "real"); cols: latent indices. */
async function renderGrid(grid, set, cls, rows, cols, tooltipFor) {
  const url = sheetUrl(set, cls);
  await whenLoaded(url);
  const layout = D.images.sets[set];
  const T = tileSize(grid, cols.length);
  grid.style.setProperty("--tile", `${T}px`);
  grid.style.setProperty("--cols", cols.length);
  const frag = document.createDocumentFragment();
  rows.forEach(row => {
    if (row.key === "real") {
      const gap = document.createElement("div");
      gap.className = "row-gap";
      frag.appendChild(gap);
    }
    const label = document.createElement("div");
    label.className = "row-label" + (row.key === "real" ? " real" : "");
    if (row.key === "real") label.textContent = "real";
    else {
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.setProperty("--c", color(row.cfg));
      label.append(dot, letter(row.cfg));
      label.addEventListener("pointermove", e => Tip.show(e, null, tooltipFor ? tooltipFor(row.cfg)
        : [{ color: color(row.cfg), value: letter(row.cfg), label: CONFIGS[row.cfg] }]));
      label.addEventListener("pointerleave", () => Tip.hide());
    }
    frag.appendChild(label);
    const r = layout.rows.indexOf(row.key);
    cols.forEach(c => {
      const t = document.createElement("div");
      t.className = "tile";
      t.style.backgroundImage = `url(${url})`;
      t.style.backgroundSize = `${D.images.latents * T}px ${layout.rows.length * T}px`;
      t.style.backgroundPosition = `-${c * T}px -${r * T}px`;
      t.addEventListener("pointermove", e => lens(e, url, layout.rows.length, c, r));
      t.addEventListener("pointerleave", () => { $("lens").hidden = true; });
      frag.appendChild(t);
    });
  });
  grid.replaceChildren(frag);
}

function lens(evt, url, nRows, c, r) {
  if (matchMedia("(hover: none)").matches) return;
  const L = $("lens"), S = 192;
  L.style.backgroundImage = `url(${url})`;
  L.style.backgroundSize = `${D.images.latents * S}px ${nRows * S}px`;
  L.style.backgroundPosition = `-${c * S}px -${r * S}px`;
  let x = evt.clientX + 18, y = evt.clientY - S / 2;
  if (x + S > innerWidth - 8) x = evt.clientX - S - 18;
  y = Math.max(8, Math.min(innerHeight - S - 8, y));
  L.style.left = `${x}px`;
  L.style.top = `${y}px`;
  L.hidden = false;
}

/* ---------- hero ---------- */

function initHero() {
  const canvas = $("hero-canvas"), ctx = canvas.getContext("2d");
  const n = D.images.hero.classes.length, frames = D.images.hero.frames;
  canvas.width = n * 32;
  canvas.height = 32;
  const img = new Image();
  img.src = "img/hero.webp";
  let visible = true, start = performance.now();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  const draw = t => {
    const f = reduceMotion ? 0 : ((t - start) / 1000) * 6;
    const a = Math.floor(f) % frames, b = (a + 1) % frames, frac = f - Math.floor(f);
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < n; i++) {
      ctx.globalAlpha = 1;
      ctx.drawImage(img, a * 32, i * 32, 32, 32, i * 32, 0, 32, 32);
      ctx.globalAlpha = frac;
      ctx.drawImage(img, b * 32, i * 32, 32, 32, i * 32, 0, 32, 32);
    }
  };
  img.onload = () => {
    const loop = t => { if (visible) draw(t); if (!reduceMotion) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  };
  const legend = $("config-legend");
  for (const c of ["A", "B", "C", "D"]) {
    const k = document.createElement("span");
    k.className = "key";
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.setProperty("--c", color(c));
    const b = document.createElement("b");
    b.textContent = c;
    k.append(dot, b, CONFIGS[c]);
    legend.appendChild(k);
  }
}

/* ---------- mechanism ---------- */

function cssRGB(name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const h = v.replace("#", "");
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}

/* values: size x size, made of 3x3 filters; drawn with a 1 px gap between filters. */
function paintKernel(canvas, values, size) {
  const ctx = canvas.getContext("2d");
  const S = (size / 3) * 4 - 1;
  canvas.width = canvas.height = S;
  const neg = cssRGB("--div-neg"), mid = cssRGB("--div-mid"), pos = cssRGB("--div-pos"), gap = cssRGB("--surface");
  const img = ctx.createImageData(S, S);
  for (let p = 0; p < S * S; p++) { gap.forEach((v, ch) => { img.data[p * 4 + ch] = v; }); img.data[p * 4 + 3] = 255; }
  const peak = Math.max(1e-6, ...values.map(Math.abs));
  values.forEach((v, i) => {
    const row = Math.floor(i / size), col = i % size;
    const p = (Math.floor(row / 3) * 4 + row % 3) * S + Math.floor(col / 3) * 4 + col % 3;
    const t = Math.max(-1, Math.min(1, v / peak)), end = t < 0 ? neg : pos, a = Math.abs(t);
    for (let ch = 0; ch < 3; ch++) img.data[p * 4 + ch] = mid[ch] + (end[ch] - mid[ch]) * a;
  });
  ctx.putImageData(img, 0, 0);
}

function initMechanism() {
  const K = D.mixing.kernels, size = K.size;
  const layerIdx = D.mixing.layers.indexOf(K.layer);
  const bank = $("bank"), mech = document.querySelector(".mech");
  const kernels = K.values.map((vals, n) => {
    const fig = document.createElement("figure");
    fig.className = "kernel";
    const cv = document.createElement("canvas");
    cv.width = cv.height = size;
    const bar = document.createElement("div");
    bar.className = "weight";
    const fill = document.createElement("i");
    bar.appendChild(fill);
    const num = document.createElement("span");
    fig.append(cv, bar, num);
    bank.appendChild(fig);
    return { cv, fill, num, vals, n };
  });
  const mixed = $("mixed-kernel");
  mixed.width = mixed.height = size;

  let mode = "learned", alpha = [0.25, 0.25, 0.25, 0.25], target = alpha, cycle = 0, visible = false;
  const paintAll = () => {
    kernels.forEach(k => paintKernel(k.cv, k.vals, size));
    paintMixed();
  };
  const paintMixed = () => {
    const mix = K.values[0].map((_, i) => K.values.reduce((s, vals, n) => s + alpha[n] * vals[i], 0));
    paintKernel(mixed, mix, size);
    kernels.forEach(k => { k.fill.style.width = `${alpha[k.n] * 100}%`; k.num.textContent = alpha[k.n].toFixed(2); });
  };
  const dirichlet = () => { const e = [0, 1, 2, 3].map(() => -Math.log(1 - Math.random())); const s = e.reduce((a, b) => a + b); return e.map(v => v / s); };
  const tween = () => {
    const from = alpha;
    let t0 = null;
    const step = t => {
      t0 ??= t;
      const p = Math.max(0, Math.min(1, (t - t0) / 600)), e = p * p * (3 - 2 * p);
      alpha = from.map((v, i) => v + (target[i] - v) * e);
      paintMixed();
      if (p < 1) requestAnimationFrame(step);
    };
    const finish = () => { alpha = target; paintMixed(); };
    if (reduceMotion) return finish();
    const goal = target;
    requestAnimationFrame(step);
    setTimeout(() => { if (target === goal) finish(); }, 700);  // in case frames are throttled
  };
  const label = $("mech-class");
  const next = () => {
    const name = MECH_CYCLE[cycle % MECH_CYCLE.length];
    cycle++;
    label.replaceChildren();
    if (mode === "learned") {
      const b = document.createElement("b");
      b.textContent = name;
      label.append("class ", b);
      target = D.mixing.B[D.classes.c100f.indexOf(name)][layerIdx];
    } else {
      label.textContent = "fresh random weights, whatever the class";
      target = dirichlet();
    }
    tween();
  };
  document.querySelectorAll("#mechanism .seg button").forEach(btn => btn.addEventListener("click", () => {
    mode = btn.dataset.mode;
    mech.dataset.mode = mode;
    document.querySelectorAll("#mechanism .seg button").forEach(b => b.setAttribute("aria-pressed", b === btn));
    next();
  }));
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(mech);
  setInterval(() => { if (visible && !reduceMotion && !document.hidden) next(); }, 2600);
  paintAll();
  next();
  return paintAll;
}

/* ---------- compare and training ---------- */

function setClass(i) {
  state.cls = i;
  try { history.replaceState(null, "", `#class=${encodeURIComponent(D.classes.c100f[i])}`); } catch (e) { /* file:// */ }
  $("class-input").value = D.classes.c100f[i];
  document.querySelectorAll("#class-chips .chip").forEach(c => c.setAttribute("aria-pressed", c.dataset.name === D.classes.c100f[i]));
  renderCompare();
  renderLearn();
  renderHeat();
}

function initCompare() {
  const list = $("class-list");
  D.classes.c100f.forEach(n => { const o = document.createElement("option"); o.value = n; list.appendChild(o); });
  const input = $("class-input");
  const pick = () => { const i = D.classes.c100f.indexOf(input.value.trim().toLowerCase().replace(/\s+/g, "_")); if (i >= 0 && i !== state.cls) setClass(i); };
  input.addEventListener("input", pick);
  input.addEventListener("change", pick);
  for (const name of CHIPS) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.dataset.name = name;
    chip.textContent = name;
    chip.addEventListener("click", () => setClass(D.classes.c100f.indexOf(name)));
    $("class-chips").appendChild(chip);
  }
  $("shuffle").addEventListener("click", () => { state.latSet = 1 - state.latSet; renderCompare(); renderLearn(); });
  $("show-real").addEventListener("change", e => { state.showReal = e.target.checked; renderCompare(); });
  $("show-diverged").addEventListener("change", e => { state.showCx = e.target.checked; renderCompare(); renderLearn(); });
}

function cfgRows(snap, withCx, withReal) {
  const rows = ["A", "B", "C", "D"].map(c => ({ key: `${c}-${snap}`, cfg: c }));
  if (withCx) rows.push({ key: `Cx-${snap}`, cfg: "Cx" });
  if (withReal) rows.push({ key: "real" });
  return rows;
}
const latents = n => Array.from({ length: n }, (_, i) => state.latSet * 8 + i);

function renderCompare() {
  renderGrid($("compare-grid"), "c100f", state.cls, cfgRows(1000, state.showCx, state.showReal), latents(8));
}

let learnChart;
function renderLearn() {
  renderGrid($("learn-grid"), "c100f", state.cls, cfgRows(SNAPS[state.snap], state.showCx, false), latents(4));
  $("snap-label").textContent = `${SNAPS[state.snap]} kimg`;
  const ids = { A: "t1-1080-c100f-A-s2", B: "t1-1080-c100f-B-s2", C: "t1-1080-c100f-C-s2", D: "t1-1080-c100f-D-s2", Cx: "t1-1080-c100f-C-s1" };
  const cfgs = ["A", "B", "C", "D"].concat(state.showCx ? ["Cx"] : []);
  const series = cfgs.map(c => ({
    id: c, group: c, label: `${letter(c)} ${CONFIGS[c]}`, color: color(c), width: 2, points: true,
    dash: c === "Cx" ? "5 4" : "none", direct: c === "Cx" ? "C, diverged" : letter(c),
    values: SNAPS.map(k => runById(ids[c]).snapshots[k].fid_train),
  }));
  const opts = { x: SNAPS, series, height: 240, marker: state.snap, yTitle: "FID, lower is better", xUnit: " kimg",
                 directWidth: 74, label: "FID across training for the runs shown", yTickCount: 4 };
  if (learnChart) learnChart.set(opts); else learnChart = lineChart($("learn-chart"), opts);
}

function initLearn() {
  const slider = $("snap");
  slider.addEventListener("input", () => { state.snap = +slider.value; renderLearn(); });
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; $("play").textContent = "▶"; $("play").setAttribute("aria-label", "Play"); };
  $("play").addEventListener("click", () => {
    if (timer) return stop();
    $("play").textContent = "❚❚";
    $("play").setAttribute("aria-label", "Pause");
    if (state.snap === 4) { state.snap = 0; slider.value = 0; renderLearn(); }
    timer = setInterval(() => {
      if (state.snap >= 4) return stop();
      state.snap++;
      slider.value = state.snap;
      renderLearn();
    }, 1300);
  });
}

/* ---------- numbers ---------- */

let seedChart, curveChart;
function renderNumbers() {
  const acc = state.metric === "cls_acc";
  const seeds = [1, 2, 3].map(s => ({
    label: `seed ${s}`, dash: SEED_DASH[s],
    values: Object.fromEntries(["A", "B", "C", "D"].map(c => {
      const v = finalOf(runsFor("c100f", c).find(r => r.seed === s))[state.metric];
      return [c, acc ? v * 100 : v];
    })),
  }));
  const opts = {
    cats: ["A", "B", "C", "D"], catColors: { A: color("A"), B: color("B"), C: color("C"), D: color("D") }, catNames: CONFIGS,
    seeds, clipMax: acc ? Infinity : 56, height: 320, label: "Final score per seed and config",
    yTitle: acc ? "Class accuracy (%), higher is better" : "FID, lower is better",
    fmt: acc ? v => `${v.toFixed(1)}%` : v => v.toFixed(2),
  };
  if (seedChart) seedChart.set(opts); else seedChart = slopeChart($("seed-chart"), opts);
}

function initNumbers() {
  document.querySelectorAll("#metric-seg button").forEach(btn => btn.addEventListener("click", () => {
    state.metric = btn.dataset.metric;
    document.querySelectorAll("#metric-seg button").forEach(b => b.setAttribute("aria-pressed", b === btn));
    renderNumbers();
  }));
  renderNumbers();

  // FID curves: thin per-seed lines, bold means; the legend isolates a config.
  const dimmed = new Set();
  const series = [];
  for (const c of ["A", "B", "C", "D"]) {
    const runs = runsFor("c100f", c);
    runs.forEach(r => series.push({ id: r.id, group: c, label: `${c} seed ${r.seed}`, color: color(c), width: 1.2, opacity: 0.4,
                                    tooltip: false, values: SNAPS.map(k => r.snapshots[k].fid_train) }));
    const m = SNAPS.map(k => mean(runs.map(r => r.snapshots[k].fid_train)));
    series.push({ id: `${c}-mean`, group: c, label: `${c} ${CONFIGS[c]}`, color: color(c), width: 3, points: true,
                  direct: `${c} ${m[m.length - 1].toFixed(1)}`, values: m });
  }
  const legend = document.createElement("div");
  legend.className = "chart-legend";
  const curveBox = $("curve-chart");
  curveBox.before(legend);
  const opts = { x: SNAPS, series, dimmed, height: 320, yTitle: "FID, lower is better (bold: mean of 3 seeds)",
                 xTitle: "training images seen (kimg)", xUnit: " kimg", label: "FID across training, all CIFAR-100 runs" };
  const buttons = ["A", "B", "C", "D"].map(c => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-pressed", "true");
    const sw = document.createElement("span");
    sw.className = "swatch";
    sw.style.setProperty("--c", color(c));
    b.append(sw, `${c} ${CONFIGS[c]}`);
    b.addEventListener("click", () => {
      const isolated = dimmed.size === 3 && !dimmed.has(c);
      dimmed.clear();
      if (!isolated) ["A", "B", "C", "D"].filter(o => o !== c).forEach(o => dimmed.add(o));
      buttons.forEach(([bb, cc]) => bb.setAttribute("aria-pressed", !dimmed.has(cc)));
      curveChart.draw();
    });
    legend.appendChild(b);
    return [b, c];
  });
  curveChart = lineChart(curveBox, opts);
  renderTable();
}

function renderTable() {
  const table = $("results-table");
  const head = ["Dataset", "Config", "Seeds", "FID (train)", "FID (test)", "Class acc.", "Precision", "Recall"];
  const tr = document.createElement("tr");
  head.forEach(h => { const th = document.createElement("th"); th.textContent = h; tr.appendChild(th); });
  const thead = document.createElement("thead");
  thead.appendChild(tr);
  const tbody = document.createElement("tbody");
  const names = { c100f: "CIFAR-100", c100c: "CIFAR-100 superclasses", c10: "CIFAR-10" };
  for (const data of ["c100f", "c100c", "c10"]) {
    for (const c of ["A", "B", "C", "D"]) {
      const runs = runsFor(data, c);
      if (!runs.length) continue;
      const f = runs.map(finalOf);
      const ms = (k, scale = 1, d = 2) => {
        const v = f.map(x => x[k] * scale);
        return v.length > 1 ? `${mean(v).toFixed(d)} ± ${std(v).toFixed(d)}` : v[0].toFixed(d);
      };
      const cells = [names[data], `${c} ${CONFIGS[c]}`, runs.length, ms("fid_train"), ms("fid_test"), `${ms("cls_acc", 100, 1)}%`,
                     ms("precision", 1, 3), ms("recall", 1, 3)];
      const row = document.createElement("tr");
      cells.forEach(v => { const td = document.createElement("td"); td.textContent = v; row.appendChild(td); });
      tbody.appendChild(row);
    }
  }
  table.replaceChildren(thead, tbody);
}

/* ---------- selector ---------- */

function renderHeat() {
  const box = $("heat-pair");
  box.replaceChildren();
  const name = D.classes.c100f[state.cls];
  for (const c of ["B", "D"]) {
    const alpha = D.mixing[c][state.cls];  // [layer][kernel]
    const wrap = document.createElement("div");
    wrap.className = "heat";
    const h = document.createElement("h4");
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.setProperty("--c", color(c));
    h.append(dot, `${c} ${CONFIGS[c]} · ${name.replace(/_/g, " ")}`);
    const grid = document.createElement("div");
    grid.className = "heat-grid";
    for (let k = 0; k < 4; k++) {
      const rl = document.createElement("div");
      rl.className = "rl";
      rl.textContent = `K${k + 1}`;
      grid.appendChild(rl);
      D.mixing.layers.forEach((layer, l) => {
        const v = alpha[l][k];
        const cell = document.createElement("div");
        cell.className = "cell";
        cell.style.background = `color-mix(in oklab, var(--ink) ${Math.round(Math.min(1, v / 0.75) * 100)}%, var(--surface))`;
        cell.addEventListener("pointermove", e => Tip.show(e, layerName(layer), [{ color: color(c), value: v.toFixed(2), label: `kernel ${k + 1}` }]));
        cell.addEventListener("pointerleave", () => Tip.hide());
        grid.appendChild(cell);
      });
    }
    grid.appendChild(document.createElement("div"));
    D.mixing.layers.forEach(layer => {
      const cl = document.createElement("div");
      cl.className = "cl";
      cl.textContent = layerTick(layer);
      grid.appendChild(cl);
    });
    wrap.append(h, grid);
    box.appendChild(wrap);
  }
}

let etaChart;
function initSelector() {
  renderHeat();
  const sel = D.results.selection;
  const layers = sel["c100f-B"].layers;
  const mk = (key, label, c, dash, direct) => ({
    id: key, group: key, label: `${label} · probe ${(100 * mean(sel[key].probe_acc)).toFixed(0)}% (chance ${(100 * sel[key].chance).toFixed(0)}%)`,
    color: color(c), dash, width: 2.2, points: true, direct, values: sel[key].eta2,
  });
  etaChart = lineChart($("eta-chart"), {
    x: layers.map((_, i) => i), xTicks: layers.map(layerTick), height: 280, yMin: 0, yMax: 0.8, directWidth: 120,
    tooltipDesc: true, fmt: v => v.toFixed(2), label: "Share of selection variance explained by class, per layer",
    yTitle: "η², share of mixing-weight variance explained by class",
    xTitle: "layer resolution (px); ↑ = upsampling conv",
    series: [mk("c100f-B", "B, 100 classes", "B", "none", "B, 100 classes"),
             mk("c100c-B", "B, 20 classes", "B", "6 4", "B, 20 classes"),
             mk("c10-B", "B, 10 classes (1 seed)", "B", "1.5 4", "B, 10 classes"),
             mk("c100f-D", "D, random", "D", "none", "D, random")],
  });
}

/* ---------- other datasets ---------- */

function renderOther() {
  const set = state.other, names = D.classes[set];
  const chips = $("other-chips");
  chips.replaceChildren();
  names.forEach((n, i) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = n.replace(/_/g, " ");
    chip.setAttribute("aria-pressed", i === state.otherCls);
    chip.addEventListener("click", () => { state.otherCls = i; renderOther(); });
    chips.appendChild(chip);
  });
  const stats = c => {
    const f = runsFor(set, c).map(finalOf);
    const seeds = f.length === 1 ? "1 seed" : `${f.length} seeds`;
    return [{ color: color(c), value: mean(f.map(x => x.fid_train)).toFixed(1), label: `FID · ${CONFIGS[c]}, ${seeds}` },
            { color: color(c), value: `${(100 * mean(f.map(x => x.cls_acc))).toFixed(1)}%`, label: "class accuracy" }];
  };
  renderGrid($("other-grid"), set, state.otherCls, [{ key: "A-1000", cfg: "A" }, { key: "B-1000", cfg: "B" }, { key: "real" }],
             Array.from({ length: 8 }, (_, i) => i), stats);
}

function initOther() {
  document.querySelectorAll("#dataset-seg button").forEach(btn => btn.addEventListener("click", () => {
    state.other = btn.dataset.set;
    state.otherCls = 0;
    document.querySelectorAll("#dataset-seg button").forEach(b => b.setAttribute("aria-pressed", b === btn));
    renderOther();
  }));
  renderOther();
}

/* ---------- page chrome ---------- */

function initChrome(repaintKernels) {
  const links = [...document.querySelectorAll(".dots a")];
  const targets = links.map(a => document.querySelector(a.getAttribute("href")));
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) links.forEach((a, i) => a.classList.toggle("on", targets[i] === e.target)); });
  }, { rootMargin: "-45% 0px -50% 0px" });
  targets.forEach(t => io.observe(t));

  const root = document.documentElement;
  document.querySelector(".theme-toggle").addEventListener("click", () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (e) { /* storage unavailable */ }
    repaintKernels();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", repaintKernels);

  let pending;
  addEventListener("resize", () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      renderCompare(); renderLearn(); renderOther();
      seedChart.draw(); curveChart.draw(); etaChart.draw();
    }, 150);
  });
}

/* ---------- boot ---------- */

async function main() {
  const get = f => fetch(`data/${f}.json`).then(r => r.json());
  const [results, mixing, classes, images] = await Promise.all(["results", "mixing", "classes", "images"].map(get));
  D = { results, mixing, classes, images };

  const fromHash = decodeURIComponent((location.hash.match(/class=([^&]+)/) || [])[1] || "");
  const start = classes.c100f.indexOf(fromHash);
  state.cls = start >= 0 ? start : classes.c100f.indexOf("sunflower");

  initHero();
  const repaint = initMechanism();
  initCompare();
  initLearn();
  initNumbers();
  initSelector();
  initOther();
  setClass(state.cls);
  initChrome(repaint);
}

main();
