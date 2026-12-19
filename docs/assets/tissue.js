// About page: a tissue field of cell outlines around the portrait. Every few seconds the
// cells round up into circles and glide into clusters (an embedding view), then return.
// Self-contained: no libraries, no network. Visitors who ask for reduced motion get one still frame.
(function () {
  const entity = document.querySelector('.about-entity');
  const portrait = entity && entity.querySelector('.about-image');
  if (!entity || !portrait) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // gentle fade-in of the text columns
  if (!still) {
    document.querySelectorAll('.about-contents .lede, .about-main > p, .about-contents h2, .edu-item, .news-item, .news-more')
      .forEach((el, i) => { el.classList.add('rv'); el.style.transitionDelay = (120 + i * 60) + 'ms'; });
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('rv-on')));
  }

  entity.classList.add('has-bg');
  const cv = document.createElement('canvas');
  cv.className = 'bg-canvas'; cv.setAttribute('aria-hidden', 'true');
  entity.prepend(cv);
  const ctx = cv.getContext('2d');

  const PAL = [[15, 77, 146], [58, 120, 194], [46, 140, 133], [127, 167, 214]];
  const BLUE = PAL[0];
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const field = (x, y) => Math.sin(x * 0.011 + 1.3) + Math.sin(y * 0.013 - 0.4) + 0.8 * Math.sin((x + y) * 0.007 + 2.1);
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

  let W, H, cx, cy, r, pts = [];
  const w = (x, y) => { const d = Math.hypot(x - cx, y - cy);           // where the field is visible
    return sm(r * 1.0, r * 1.1, d) * (1 - sm(r * 1.3, r * 2.0, d)) * (1 - sm(cy + r * 0.95, cy + r * 1.45, y)); };

  function init() {
    const d = window.devicePixelRatio || 1, cr = cv.getBoundingClientRect(), pr = portrait.getBoundingClientRect();
    W = cr.width; H = cr.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0);
    cx = pr.left + pr.width / 2 - cr.left; cy = pr.top + pr.height / 2 - cr.top; r = pr.width / 2;
    const R = rng(7), s = 28, sd = r * 0.13;
    const ctr = [-165, -118, -62, -15].map(a => a * Math.PI / 180).map(a => [cx + r * 1.5 * Math.cos(a), cy + r * 1.18 * Math.sin(a)]);
    pts = [];
    for (let y = cy - r * 2.1; y < cy + r * 1.6; y += s * 0.87)
      for (let x = cx - r * 2.1; x < cx + r * 2.1; x += s) {
        const hx = x + (Math.round(y / s) % 2 ? s / 2 : 0) + (R() - .5) * s * .5, hy = y + (R() - .5) * s * .5;
        const f = field(hx * 1.6, hy * 1.6), k = f > 1.0 ? 0 : f > .1 ? 1 : f > -.8 ? 2 : 3;
        const u = Math.max(1e-6, R()), v = R(), z = Math.sqrt(-2 * Math.log(u));
        pts.push({ hx, hy, k, ph: R() * 6.28, sp: 1.0 + R() * .6, dl: R() * .3, dark: f > 1.0,
                   ex: ctr[k][0] + sd * z * Math.cos(6.28 * v), ey: ctr[k][1] + sd * z * Math.sin(6.28 * v) });
      }
    pts.forEach(p => { p.nb = pts.filter(o => o !== p && Math.hypot(o.hx - p.hx, o.hy - p.hy) < s * 2.2); });
  }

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
  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

  // 12 s cycle: 4 s tissue, 2 s to embedding (round up, then glide), 4 s embedding, 2 s back
  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    const c = t % 12, g = c < 4 ? 0 : c < 6 ? (c - 4) / 2 : c < 10 ? 1 : 1 - (c - 10) / 2;
    pts.forEach(p => { p.x = p.hx + 5 * Math.sin(t * p.sp + p.ph); p.y = p.hy + 5 * Math.cos(t * p.sp * .8 + p.ph); });
    pts.forEach(p => {
      const gg = Math.min(1, Math.max(0, (g - p.dl * (1 - g)) / (1 - p.dl * (1 - g))));
      const round = ease(Math.min(1, gg / .45)), move = ease(Math.max(0, (gg - .3) / .7));
      const X = p.x + (p.ex - p.x) * move, Y = p.y + (p.ey - p.y) * move;
      const a = Math.max(w(p.x, p.y) * (1 - move), w(X, Y)); if (a < .02) return;
      const col = PAL[p.k].map((v, i) => Math.round(BLUE[i] + (v - BLUE[i]) * round));
      ctx.globalAlpha = a;
      ctx.beginPath();
      if (round < 1) {
        let poly = [[p.x - 40, p.y - 40], [p.x + 40, p.y - 40], [p.x + 40, p.y + 40], [p.x - 40, p.y + 40]];
        for (const o of p.nb) poly = clip(poly, p.x, p.y, o.x, o.y);
        if (poly.length < 3) { ctx.globalAlpha = 1; return; }
        const rc = 3.4, sh = poly.map(v => { const dx = (v[0] - p.x) * .84, dy = (v[1] - p.y) * .84, L = Math.hypot(dx, dy) || 1;
          return [X + dx + (dx / L * rc - dx) * round, Y + dy + (dy / L * rc - dy) * round]; });
        for (let i = 0; i <= sh.length; i++) {
          const A = sh[i % sh.length], B = sh[(i + 1) % sh.length], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
          i === 0 ? ctx.moveTo(m[0], m[1]) : ctx.quadraticCurveTo(A[0], A[1], m[0], m[1]);
        }
      } else ctx.arc(X, Y, 3.4, 0, 6.28);
      ctx.fillStyle = rgba(col, (p.dark ? .09 : .04) * (1 - round) + .3 * round); ctx.fill();
      ctx.strokeStyle = rgba(col, .32 + .3 * round); ctx.lineWidth = 1; ctx.stroke();
      if (round < 1) { ctx.beginPath(); ctx.ellipse(X, Y, 4.5 * (1 - round) + .01, 3.4 * (1 - round) + .01, p.ph, 0, 6.28);
        ctx.fillStyle = rgba(BLUE, (p.dark ? .45 : .22) * (1 - round)); ctx.fill(); }
      ctx.globalAlpha = 1;
    });
  }

  init();
  addEventListener('resize', () => { init(); if (still) draw(0); });
  if (still) { draw(0); return; }
  let on = true; const t0 = performance.now();
  new IntersectionObserver(es => { on = es[0].isIntersecting; }).observe(cv);
  (function f(now) { if (on && !document.hidden) draw((now - t0) / 1000); requestAnimationFrame(f); })(t0);
})();
