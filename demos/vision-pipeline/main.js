(function () {
  "use strict";
  const { $, el, rng, setStatus, busy } = window.Demo;
  const SVG = "http://www.w3.org/2000/svg";

  const SIZE = 16; // model input is 16×16 grayscale
  const CLASSES = ["Circle", "Square", "Triangle"];
  const NOISE_RATE = 0.1; // share of training labels deliberately flipped

  /* ---------- synthetic images ---------- */

  const scratch = document.createElement("canvas");
  scratch.width = scratch.height = 32;
  const sctx = scratch.getContext("2d", { willReadFrequently: true });

  // Draw a shape outline at 32×32 and average-pool to 16×16 (values 0..1).
  function renderShape(cls, rand) {
    sctx.fillStyle = "#000";
    sctx.fillRect(0, 0, 32, 32);
    sctx.strokeStyle = "#fff";
    sctx.lineWidth = 2 + rand() * 1.5;
    const r = 6 + rand() * 7;
    const cx = 16 + (rand() - 0.5) * (30 - 2 * r - 4);
    const cy = 16 + (rand() - 0.5) * (30 - 2 * r - 4);
    const rot = rand() * Math.PI * 2;
    sctx.beginPath();
    if (cls === 0) sctx.arc(cx, cy, r, 0, Math.PI * 2);
    else {
      const sides = cls === 1 ? 4 : 3;
      for (let k = 0; k <= sides; k++) {
        const a = rot + (k / sides) * Math.PI * 2;
        const px = cx + Math.cos(a) * r * (cls === 1 ? 1.2 : 1.25);
        const py = cy + Math.sin(a) * r * (cls === 1 ? 1.2 : 1.25);
        k ? sctx.lineTo(px, py) : sctx.moveTo(px, py);
      }
    }
    sctx.stroke();
    return normalize(scratch, sctx, (v) => Math.min(1, Math.max(0, v + (rand() - 0.5) * 0.12)));
  }

  // Preprocessing: crop to the shape's bounding box and rescale it to fill the
  // frame, so position and size don't dominate. Used for training and drawing.
  const norm = document.createElement("canvas");
  norm.width = norm.height = 32;
  const nctx = norm.getContext("2d", { willReadFrequently: true });
  function normalize(src, srcCtx, post) {
    const { width: w, height: h } = src;
    const px = srcCtx.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4] > 60) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    nctx.fillStyle = "#000";
    nctx.fillRect(0, 0, 32, 32);
    if (x1 >= 0) {
      const size = Math.max(x1 - x0, y1 - y0) + 1;
      const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
      nctx.imageSmoothingEnabled = true;
      nctx.drawImage(src, cx - size / 2, cy - size / 2, size, size, 3, 3, 26, 26);
    }
    return pool(nctx.getImageData(0, 0, 32, 32).data, 32, post);
  }

  function pool(rgba, srcSize, post) {
    const out = new Float32Array(SIZE * SIZE);
    const f = srcSize / SIZE;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      let s = 0;
      for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += rgba[((y * f + dy) * srcSize + (x * f + dx)) * 4];
      out[y * SIZE + x] = post ? post(s / (f * f * 255)) : s / (f * f * 255);
    }
    return out;
  }

  /* ---------- dataset ---------- */

  let seed = 7;
  let train = [], test = [];

  function makeDataset() {
    const rand = rng(seed);
    train = [];
    for (let i = 0; i < 360; i++) {
      const truth = i % 3;
      const noisy = rand() < NOISE_RATE;
      const label = noisy ? (truth + 1 + Math.floor(rand() * 2)) % 3 : truth;
      train.push({ x: renderShape(truth, rand), truth, label, noisy, flagged: false });
    }
    test = [];
    for (let i = 0; i < 150; i++) test.push({ x: renderShape(i % 3, rand), truth: i % 3 });
    const noisyCount = train.filter((d) => d.noisy).length;
    $("#dataset-info").textContent = `${train.length} training images (${noisyCount} have a wrong label on purpose, like real annotation errors) and ${test.length} correctly labelled test images. Showing the first 48 after preprocessing (cropped and rescaled to 16×16).`;
    setStatus($("#qc-status"), "");
    renderThumbs();
  }

  function renderThumbs() {
    $("#thumbs").replaceChildren(...train.slice(0, 48).map((d) => {
      const c = document.createElement("canvas");
      c.width = c.height = SIZE;
      const ctx = c.getContext("2d");
      const img = ctx.createImageData(SIZE, SIZE);
      d.x.forEach((v, i) => { const g = Math.round(v * 255); img.data.set([g, g, g, 255], i * 4); });
      ctx.putImageData(img, 0, 0);
      const cls = "thumb" + (d.flagged ? " flagged" : "") + (d.flagged && d.noisy ? " noisy" : "");
      return el("div", { class: cls, title: d.noisy ? "Label is wrong (truth: " + CLASSES[d.truth] + ")" : "" }, c,
        el("span", { class: "lbl", text: CLASSES[d.label] + (d.flagged ? " ⚑" : "") }));
    }));
  }

  /* ---------- quality control: k-NN label disagreement ---------- */

  function findMislabelled() {
    const k = 9;
    for (const d of train) {
      const near = train
        .filter((o) => o !== d)
        .map((o) => ({ o, dist: distance(d.x, o.x) }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, k);
      const votes = [0, 0, 0];
      near.forEach(({ o }) => votes[o.label]++);
      const top = votes.indexOf(Math.max(...votes));
      d.flagged = top !== d.label && votes[top] >= Math.ceil(k * 0.6);
    }
    const flagged = train.filter((d) => d.flagged);
    const correct = flagged.filter((d) => d.noisy).length;
    const noisy = train.filter((d) => d.noisy).length;
    setStatus($("#qc-status"),
      `Flagged ${flagged.length} images (⚑, orange border). ${correct} of them really are mislabelled (precision ${pct(correct / Math.max(flagged.length, 1))}), catching ${correct} of ${noisy} wrong labels (recall ${pct(correct / Math.max(noisy, 1))}). Red text marks a confirmed wrong label.`);
    renderThumbs();
  }

  function distance(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
    return s;
  }
  const pct = (x) => Math.round(x * 100) + "%";

  /* ---------- a tiny two-layer neural network ---------- */

  function createNet(rand, hidden = 32) {
    const init = (n, fanIn) => Float32Array.from({ length: n }, () => (rand() * 2 - 1) * Math.sqrt(6 / fanIn));
    return { W1: init(256 * hidden, 256), b1: new Float32Array(hidden), W2: init(hidden * 3, hidden), b2: new Float32Array(3), hidden };
  }

  function forward(net, x) {
    const h = new Float32Array(net.hidden);
    for (let j = 0; j < net.hidden; j++) {
      let s = net.b1[j];
      for (let i = 0; i < 256; i++) s += x[i] * net.W1[i * net.hidden + j];
      h[j] = s > 0 ? s : 0; // ReLU
    }
    const z = new Float32Array(3);
    for (let c = 0; c < 3; c++) {
      let s = net.b2[c];
      for (let j = 0; j < net.hidden; j++) s += h[j] * net.W2[j * 3 + c];
      z[c] = s;
    }
    const m = Math.max(...z);
    const e = z.map((v) => Math.exp(v - m));
    const sum = e.reduce((a, b) => a + b, 0);
    return { h, p: e.map((v) => v / sum) };
  }

  // One epoch of mini-batch SGD with cross-entropy loss; returns mean loss.
  function trainEpoch(net, data, rand, lr = 0.08, batch = 16) {
    const order = data.map((_, i) => i).sort(() => rand() - 0.5);
    let loss = 0;
    for (let start = 0; start < order.length; start += batch) {
      const idx = order.slice(start, start + batch);
      const gW1 = new Float32Array(net.W1.length), gb1 = new Float32Array(net.hidden);
      const gW2 = new Float32Array(net.W2.length), gb2 = new Float32Array(3);
      for (const i of idx) {
        const { x, label } = data[i];
        const { h, p } = forward(net, x);
        loss -= Math.log(Math.max(p[label], 1e-9));
        const dz = p.map((v, c) => v - (c === label ? 1 : 0));
        for (let c = 0; c < 3; c++) {
          gb2[c] += dz[c];
          for (let j = 0; j < net.hidden; j++) gW2[j * 3 + c] += h[j] * dz[c];
        }
        for (let j = 0; j < net.hidden; j++) {
          if (h[j] <= 0) continue;
          let dh = 0;
          for (let c = 0; c < 3; c++) dh += net.W2[j * 3 + c] * dz[c];
          gb1[j] += dh;
          for (let k = 0; k < 256; k++) if (x[k]) gW1[k * net.hidden + j] += x[k] * dh;
        }
      }
      const s = lr / idx.length;
      for (let i = 0; i < net.W1.length; i++) net.W1[i] -= s * gW1[i];
      for (let i = 0; i < net.b1.length; i++) net.b1[i] -= s * gb1[i];
      for (let i = 0; i < net.W2.length; i++) net.W2[i] -= s * gW2[i];
      for (let i = 0; i < 3; i++) net.b2[i] -= s * gb2[i];
    }
    return loss / data.length;
  }

  function accuracy(net, data) {
    let ok = 0;
    for (const d of data) {
      const { p } = forward(net, d.x);
      if (p.indexOf(Math.max(...p)) === d.truth) ok++;
    }
    return ok / data.length;
  }

  /* ---------- line charts (one measure per chart, no dual axes) ---------- */

  function lineChart(container, series, { max, format, label }) {
    const W = 520, H = 170, left = 38, right = 10, top = 8, bottom = 24;
    const pw = W - left - right, ph = H - top - bottom;
    const n = Math.max(...series.map((s) => s.values.length), 2);
    const x = (i) => left + (i / (n - 1)) * pw;
    const y = (v) => top + ph - (v / max) * ph;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
    const add = (tag, attrs, text) => {
      const node = document.createElementNS(SVG, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      if (text != null) node.textContent = text;
      svg.append(node);
      return node;
    };
    for (let t = 0; t <= 4; t++) {
      const v = (max * t) / 4;
      add("line", { x1: left, x2: W - right, y1: y(v), y2: y(v), stroke: t ? "var(--grid)" : "var(--axis)" });
      add("text", { x: left - 6, y: y(v) + 4, "text-anchor": "end" }, format(v));
    }
    add("text", { x: left, y: H - 6 }, "epoch 1");
    add("text", { x: W - right, y: H - 6, "text-anchor": "end" }, "epoch " + n);
    for (const s of series) {
      if (!s.values.length) continue;
      add("polyline", { points: s.values.map((v, i) => `${x(i)},${y(v)}`).join(" "), fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" });
      const last = s.values.length - 1;
      add("circle", { cx: x(last), cy: y(s.values[last]), r: 4, fill: s.color, stroke: "var(--surface)", "stroke-width": 2 });
    }
    // Crosshair + tooltip on hover.
    const cross = add("line", { y1: top, y2: top + ph, stroke: "var(--axis)", "stroke-dasharray": "3 3", visibility: "hidden" });
    const tip = el("div", { class: "tooltip", hidden: true });
    const hit = add("rect", { x: left, y: top, width: pw, height: ph, fill: "transparent" });
    hit.addEventListener("pointermove", (e) => {
      const box = svg.getBoundingClientRect();
      const px = ((e.clientX - box.left) / box.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - left) / pw) * (n - 1))));
      const parts = series.filter((s) => s.values[i] != null).map((s) => s.name + " " + format(s.values[i]));
      if (!parts.length) return;
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      tip.textContent = "Epoch " + (i + 1) + ": " + parts.join(" · ");
      tip.style.left = (x(i) / W) * 100 + "%";
      tip.style.top = "10%";
      tip.hidden = false;
    });
    hit.addEventListener("pointerleave", () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; });
    container.replaceChildren(svg, tip);
  }

  const history = { clean: { acc: [], loss: [] }, raw: { acc: [], loss: [] } };
  function drawCharts() {
    lineChart($("#acc-chart"), [
      { name: "Cleaned", color: "var(--s1)", values: history.clean.acc },
      { name: "Raw", color: "var(--s2)", values: history.raw.acc },
    ], { max: 1, format: (v) => Math.round(v * 100) + "%", label: "Test accuracy per epoch for the cleaned and raw models" });
    lineChart($("#loss-chart"), [
      { name: "Cleaned", color: "var(--s1)", values: history.clean.loss },
      { name: "Raw", color: "var(--s2)", values: history.raw.loss },
    ], { max: 1.2, format: (v) => v.toFixed(1), label: "Training loss per epoch for the cleaned and raw models" });
  }

  /* ---------- training run ---------- */

  let cleanNet = null;
  const EPOCHS = 25;
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

  $("#train").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (!train.some((d) => d.flagged)) findMislabelled();
    busy(button, true, "Training…");
    const rand = rng(99);
    const nets = { clean: createNet(rng(5)), raw: createNet(rng(5)) }; // same initial weights
    const sets = { clean: train.filter((d) => !d.flagged), raw: train };
    history.clean = { acc: [], loss: [] };
    history.raw = { acc: [], loss: [] };
    for (let epoch = 0; epoch < EPOCHS; epoch++) {
      for (const key of ["clean", "raw"]) {
        history[key].loss.push(Math.min(1.2, trainEpoch(nets[key], sets[key], rand)));
        history[key].acc.push(accuracy(nets[key], test));
      }
      drawCharts();
      setStatus($("#train-status"), `Epoch ${epoch + 1} of ${EPOCHS}…`);
      await nextFrame();
    }
    cleanNet = nets.clean;
    const a = history.clean.acc.at(-1), b = history.raw.acc.at(-1);
    setStatus($("#train-status"), `Done. Test accuracy: cleaned ${pct(a)} vs raw ${pct(b)} (${sets.clean.length} vs ${sets.raw.length} training images).`);
    busy(button, false);
    $("#probs").replaceChildren(el("p", { class: "muted small", text: "Now draw a shape on the pad." }));
  });

  /* ---------- drawing pad ---------- */

  const pad = $("#pad");
  const pctx = pad.getContext("2d", { willReadFrequently: true });
  function clearPad() {
    pctx.fillStyle = "#000";
    pctx.fillRect(0, 0, pad.width, pad.height);
  }
  clearPad();
  let drawing = false;
  const point = (e) => {
    const r = pad.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * pad.width, ((e.clientY - r.top) / r.height) * pad.height];
  };
  pad.addEventListener("pointerdown", (e) => {
    drawing = true;
    pad.setPointerCapture(e.pointerId);
    pctx.strokeStyle = "#fff";
    pctx.lineWidth = 18;
    pctx.lineCap = pctx.lineJoin = "round";
    pctx.beginPath();
    pctx.moveTo(...point(e));
  });
  pad.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    pctx.lineTo(...point(e));
    pctx.stroke();
  });
  pad.addEventListener("pointerup", () => {
    drawing = false;
    predict();
  });
  $("#clear-pad").addEventListener("click", () => {
    clearPad();
    $("#probs").replaceChildren(el("p", { class: "muted small", text: cleanNet ? "Draw a shape." : "Train the models first, then draw." }));
  });

  function predict() {
    if (!cleanNet) return;
    // Same preprocessing as training: crop, rescale to 32×32, pool to 16×16.
    const x = normalize(pad, pctx);
    const { p } = forward(cleanNet, x);
    const best = p.indexOf(Math.max(...p));
    $("#probs").replaceChildren(
      el("p", { style: "font-weight:650", text: "Prediction: " + CLASSES[best] }),
      ...CLASSES.map((c, i) => el("div", { class: "prob" },
        el("span", { text: c }),
        el("div", { class: "meter" }, el("span", { style: "width:" + Math.round(p[i] * 100) + "%" })),
        el("span", { class: "muted", text: Math.round(p[i] * 100) + "%" })
      ))
    );
  }

  /* ---------- wire up ---------- */

  $("#regen").addEventListener("click", () => { seed++; makeDataset(); history.clean = { acc: [], loss: [] }; history.raw = { acc: [], loss: [] }; drawCharts(); cleanNet = null; });
  $("#qc").addEventListener("click", findMislabelled);
  document.addEventListener("themechange", drawCharts);

  makeDataset();
  drawCharts();
})();
