// Title band for the News and Publications pages: a strip of living tissue behind the page title,
// drawn like the About page (soft cell outlines that drift gently).
//   data-mode="segment"     (News): stained nuclei; a model sweeps across the tile and
//                            outlines each nucleus and its cell, coloured by predicted class.
//   data-mode="transcripts" (Publications): spatial transcriptomics; transcript dots appear,
//                            cell boundaries grow around them, then cells take their type colour.
// Self-contained: no libraries, no network. Visitors who ask for reduced motion get one still frame.
(function () {
  const me = document.currentScript;
  const mode = (me && me.dataset.mode) || 'segment';
  const head = document.querySelector('#title-block-header');
  if (!head) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // gentle fade-in of the page content
  if (!still) {
    const sel = mode === 'segment' ? '.news-item' : '.pub-list h2, .pub-list li';
    document.querySelectorAll(sel).forEach((el, i) => {
      el.classList.add('rv'); el.style.transitionDelay = (150 + Math.min(i, 12) * 60) + 'ms'; });
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('rv-on')));
  }

  head.classList.add('has-band');
  const cv = document.createElement('canvas');
  cv.className = 'band-canvas'; cv.setAttribute('aria-hidden', 'true');
  head.prepend(cv);
  const ctx = cv.getContext('2d');

  const PAL = [[15, 77, 146], [58, 120, 194], [46, 140, 133], [127, 167, 214]];
  const BLUE = PAL[0];
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const field = (x, y) => Math.sin(x * 0.011 + 1.3) + Math.sin(y * 0.013 - 0.4) + 0.8 * Math.sin((x + y) * 0.007 + 2.1);
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
  function clip(poly, ax, ay, bx, by) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2, nx = bx - ax, ny = by - ay, out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const dp = (p[0] - mx) * nx + (p[1] - my) * ny, dq = (q[0] - mx) * nx + (q[1] - my) * ny;
      if (dp <= 0) out.push(p);
      if ((dp < 0) !== (dq < 0)) { const t = dp / (dp - dq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
    return out;
  }
  function blob(p, k) {                      // smooth closed path through the cell polygon, scaled by k
    if (!p.poly || p.poly.length < 3) return false;
    const sh = p.poly.map(v => [p.x + (v[0] - p.x) * k, p.y + (v[1] - p.y) * k]);
    ctx.beginPath();
    for (let i = 0; i <= sh.length; i++) {
      const A = sh[i % sh.length], B = sh[(i + 1) % sh.length], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      i === 0 ? ctx.moveTo(m[0], m[1]) : ctx.quadraticCurveTo(A[0], A[1], m[0], m[1]);
    }
    return true;
  }

  let W, H, cells = [];
  // visible on the right, fading out under the title on the left and at the top and bottom edges;
  // on phones the subtitle wraps under the title, so the band keeps to the top-right corner
  const vis = (x, y) => { const narrow = W < 600, lo = narrow ? 0.55 : 0.44;
    return sm(W * lo, W * (lo + 0.3), x) * sm(0, 16, y) * (1 - sm(H - 20, H, y)) *
           (narrow ? 1 - sm(H * 0.36, H * 0.56, y) : 1); };

  function init() {
    const d = window.devicePixelRatio || 1, cr = cv.getBoundingClientRect();
    W = cr.width; H = cr.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0);
    const R = rng(mode === 'segment' ? 11 : 23), s = 24;
    cells = [];
    for (let y = -s; y < H + s; y += s * 0.87)
      for (let x = -s; x < W + s; x += s) {
        const hx = x + (Math.round(y / (s * 0.87)) % 2 ? s / 2 : 0) + (R() - .5) * s * .55, hy = y + (R() - .5) * s * .55;
        const f = field(hx * 1.6, hy * 1.6), k = f > 1.0 ? 0 : f > .1 ? 1 : f > -.8 ? 2 : 3;
        const c = { hx, hy, x: hx, y: hy, k, dark: f > 1.0, ph: R() * 6.28, sp: .5 + R() * .4,
                    rx: 3.4 + R() * 1.8, ry: 2.5 + R() * 1.3, dl: R() };
        const n = 3 + Math.floor(R() * 4);       // transcripts: mostly the cell's own marker genes, some background
        c.tx = Array.from({ length: n }, () => { const a = R() * 6.28, rr = Math.sqrt(R()) * s * 0.3;
          return { dx: rr * Math.cos(a), dy: rr * Math.sin(a), c: R() < .78 ? k : Math.floor(R() * 4), t: R() * 2.6 }; });
        cells.push(c);
      }
    cells.forEach(p => { p.nb = cells.filter(o => o !== p && Math.hypot(o.hx - p.hx, o.hy - p.hy) < s * 2.2); });
  }

  function move(t) {                         // gentle drift, as on the About page; cells re-tile each frame
    for (const p of cells) { p.x = p.hx + 3 * Math.sin(t * p.sp + p.ph); p.y = p.hy + 3 * Math.cos(t * p.sp * .8 + p.ph); }
    for (const p of cells) {
      if (vis(p.hx, p.hy) < .02) { p.poly = null; continue; }
      let poly = [[p.x - 40, p.y - 40], [p.x + 40, p.y - 40], [p.x + 40, p.y + 40], [p.x - 40, p.y + 40]];
      for (const o of p.nb) poly = clip(poly, p.x, p.y, o.x, o.y);
      p.poly = poly;
    }
  }

  // News: 9 s cycle, sweep 0-6 s, hold, outlines fade 7.5-9 s
  function drawSegment(t) {
    const c = t % 9, scan = c < 6 ? c / 6 * (W + 80) - 40 : W + 80, fade = c < 7.5 ? 1 : 1 - (c - 7.5) / 1.5;
    for (const p of cells) {
      const a = vis(p.x, p.y); if (a < .02) continue;
      if (blob(p, .86)) { ctx.fillStyle = rgba(BLUE, (p.dark ? .07 : .035) * a); ctx.fill();         // cytoplasm
        ctx.strokeStyle = rgba(BLUE, .16 * a); ctx.lineWidth = 1; ctx.stroke(); }                  // membrane
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, p.ph, 0, 6.28);
      ctx.fillStyle = rgba(BLUE, (p.dark ? .4 : .24) * a); ctx.fill();                            // stained nucleus
      const q = sm(0, 50, scan - p.hx) * fade; if (q <= 0) continue;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx + 1.6, p.ry + 1.6, p.ph, 0, 6.28);
      ctx.strokeStyle = rgba(PAL[p.k], .8 * q * a); ctx.lineWidth = 1.2; ctx.stroke();            // nucleus contour, class colour
      if (blob(p, .86)) { ctx.strokeStyle = rgba(PAL[p.k], .28 * q * a); ctx.lineWidth = 1; ctx.stroke(); } // cell boundary
    }
    if (c < 6) {                                                                                   // the sweep line
      const g = ctx.createLinearGradient(scan - 26, 0, scan, 0);
      g.addColorStop(0, rgba(PAL[1], 0)); g.addColorStop(1, rgba(PAL[1], .08 * vis(scan, H / 2)));
      ctx.fillStyle = g; ctx.fillRect(scan - 26, 0, 26, H);
      ctx.fillStyle = rgba(PAL[1], .4 * vis(scan, H / 2)); ctx.fillRect(scan, 0, 1, H);
    }
  }

  // Publications: 10 s cycle, transcripts 0-3 s, boundaries 3-5 s, cell types 5-6.5 s, fade 8.5-10 s
  function drawTranscripts(t) {
    const c = t % 10, fade = c < 8.5 ? 1 : 1 - (c - 8.5) / 1.5;
    for (const p of cells) {
      const a = vis(p.x, p.y); if (a < .02) continue;
      const b = sm(3 + p.dl * .8, 4.2 + p.dl * .8, c) * fade, f = sm(5 + p.dl * .8, 6 + p.dl * .8, c) * fade;
      if (blob(p, .86)) {                                                                          // faint tissue, always there
        ctx.strokeStyle = rgba(BLUE, .08 * a); ctx.lineWidth = 1; ctx.stroke();
        if (b > 0 && blob(p, .3 + .56 * b)) {
          if (f > 0) { ctx.fillStyle = rgba(PAL[p.k], .15 * f * a); ctx.fill(); }
          ctx.strokeStyle = rgba(f > 0 ? PAL[p.k] : BLUE, (.26 + .22 * f) * b * a); ctx.stroke();
        }
      }
      for (const d of p.tx) {
        const o = sm(d.t, d.t + .3, c) * fade; if (o <= 0) continue;
        ctx.beginPath(); ctx.arc(p.x + d.dx, p.y + d.dy, 1.4, 0, 6.28);
        ctx.fillStyle = rgba(PAL[d.c], .8 * o * a); ctx.fill();
      }
    }
  }

  const draw = t => { ctx.clearRect(0, 0, W, H); move(t); (mode === 'segment' ? drawSegment : drawTranscripts)(t); };
  const STILL_T = mode === 'segment' ? 6.5 : 7;

  init();
  addEventListener('resize', () => { init(); if (still) draw(STILL_T); });
  if (still) { draw(STILL_T); return; }
  let on = true; const t0 = performance.now();
  new IntersectionObserver(es => { on = es[0].isIntersecting; }).observe(cv);
  (function f(now) { if (on && !document.hidden) draw((now - t0) / 1000); requestAnimationFrame(f); })(t0);
})();
