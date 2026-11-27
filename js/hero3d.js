/* Hero background: a slowly rotating 3D network sphere drawn on a canvas,
   plus a gentle mouse tilt shared with the headline (CSS vars --tilt-x/--tilt-y).
   No libraries. Pauses when the hero is off-screen or the tab is hidden, and
   draws a single still frame for visitors who prefer reduced motion. */
(function () {
  "use strict";

  const canvas = document.getElementById("hero-canvas");
  const hero = document.getElementById("top");
  if (!canvas || !hero || !canvas.getContext) return;

  const ctx = canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(pointer: fine)");
  const headline = document.getElementById("hero-headline");

  let width = 0, height = 0, dpr = 1;
  let points = [];
  let edges = [];
  let accent = "#60a5fa";
  let spin = 0;
  let tiltX = 0, tiltY = 0, targetX = 0, targetY = 0;
  let inView = true;
  let frame = 0;

  /* ---------- geometry ---------- */

  // Evenly spread points on a sphere (Fibonacci lattice), each linked to its 3 nearest neighbours.
  function build(count) {
    points = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const t = golden * i;
      points.push([Math.cos(t) * r, y, Math.sin(t) * r]);
    }
    const seen = new Set();
    edges = [];
    for (let i = 0; i < count; i++) {
      const near = [];
      for (let j = 0; j < count; j++) {
        if (i === j) continue;
        const a = points[i], b = points[j];
        near.push([(a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, j]);
      }
      near.sort((p, q) => p[0] - q[0]);
      for (let k = 0; k < 3; k++) {
        const j = near[k][1];
        const key = i < j ? i + "-" + j : j + "-" + i;
        if (!seen.has(key)) { seen.add(key); edges.push([i, j]); }
      }
    }
  }

  function readAccent() {
    const value = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    if (value) accent = value;
  }

  // Called by the ResizeObserver, i.e. after layout, so reading sizes here
  // doesn't force an extra synchronous layout.
  let builtCount = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth || window.innerWidth;
    height = hero.offsetHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.height = height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Rebuilding the sphere is the expensive part; only redo it when the point count changes.
    const count = width < 700 ? 140 : 240;
    if (count !== builtCount) { build(count); builtCount = count; }
    readAccent();
    draw();
  }

  /* ---------- drawing ---------- */

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const narrow = width < 900;
    const cx = narrow ? width * 0.62 : width * 0.5 + Math.min(width * 0.3, 440);
    const cy = height * (narrow ? 0.42 : 0.45);
    const radius = narrow ? Math.min(width, height) * 0.36 : Math.min(height * 0.34, 280);
    const fov = 3.2;

    const ay = spin + tiltY;
    const ax = -0.35 + tiltX;
    const sinY = Math.sin(ay), cosY = Math.cos(ay);
    const sinX = Math.sin(ax), cosX = Math.cos(ax);

    // Rotate and project every point once per frame.
    const projected = points.map(([x, y, z]) => {
      const x1 = x * cosY + z * sinY;
      const z1 = -x * sinY + z * cosY;
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      const scale = fov / (fov + z2);
      return { x: cx + x1 * radius * scale, y: cy + y2 * radius * scale, depth: (1 - z2) / 2, scale };
    });

    ctx.globalAlpha = narrow ? 0.35 : 1;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    for (const [i, j] of edges) {
      const a = projected[i], b = projected[j];
      const depth = (a.depth + b.depth) / 2; // 0 = back, 1 = front
      ctx.globalAlpha = (narrow ? 0.35 : 1) * (0.06 + depth * 0.34);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    ctx.fillStyle = accent;
    for (const p of projected) {
      ctx.globalAlpha = (narrow ? 0.35 : 1) * (0.25 + p.depth * 0.75);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 0.8 + p.depth * 1.9 * p.scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // A tilted orbit ring around the sphere for extra depth.
    ctx.globalAlpha = narrow ? 0.12 : 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * 1.35, radius * 0.32, -0.35 + tiltY * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* ---------- animation ---------- */

  // The rotation starts once the page has loaded (see the end of this file),
  // so it doesn't compete with first paint, and runs at about 30 fps.
  let ready = false;
  let lastFrame = 0;
  const FRAME_MS = 1000 / 30;

  function tick(now) {
    frame = 0;
    if (!inView || document.hidden || reducedMotion.matches) return;
    if (now - lastFrame < FRAME_MS) { frame = requestAnimationFrame(tick); return; }
    lastFrame = now;
    spin += 0.0044; // same visual speed as before at half the frame rate
    tiltX += (targetX - tiltX) * 0.12;
    tiltY += (targetY - tiltY) * 0.12;
    if (headline) {
      headline.style.setProperty("--tilt-x", (-tiltX * 18).toFixed(2) + "deg");
      headline.style.setProperty("--tilt-y", (tiltY * 22).toFixed(2) + "deg");
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (ready && !frame && inView && !document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(tick);
  }

  /* ---------- events ---------- */

  window.addEventListener("pointermove", (event) => {
    if (!finePointer.matches || reducedMotion.matches) return;
    const rect = hero.getBoundingClientRect();
    if (event.clientY > rect.bottom) return;
    // -0.5 … 0.5 across the viewport, scaled to a small angle.
    targetY = (event.clientX / window.innerWidth - 0.5) * 0.5;
    targetX = (event.clientY / window.innerHeight - 0.5) * 0.3;
  }, { passive: true });

  new IntersectionObserver((entries) => {
    inView = entries[0].isIntersecting;
    start();
  }).observe(hero);

  document.addEventListener("visibilitychange", start);
  reducedMotion.addEventListener("change", () => { draw(); start(); });

  // Redraw in the new colour when the theme changes.
  new MutationObserver(() => { readAccent(); draw(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { readAccent(); draw(); });

  // The ResizeObserver's first callback draws the initial (still) frame.
  if (window.ResizeObserver) new ResizeObserver(resize).observe(hero);
  else { window.addEventListener("resize", resize); requestAnimationFrame(resize); }

  // Start rotating once the page has loaded and the browser is idle.
  const begin = () => { ready = true; start(); };
  const whenIdle = () => (window.requestIdleCallback ? requestIdleCallback(begin, { timeout: 2000 }) : setTimeout(begin, 600));
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
})();
