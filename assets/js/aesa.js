/* Quiet beamforming scene for the Research page header.
   A linear AESA face sits along the bottom right. Each element radiates a
   cylindrical wave with its own phase; the field shown is their actual sum,
   so the steered beam and its sidelobes come out of the interference.
   The beam hops between a raster search and dwells on a few slow targets;
   the array factor is drawn as a polar lobe over the array, and each
   element shows its phase as a small needle. */
(function () {
  const box = document.querySelector('[data-aesa]');
  if (!box) return;
  const canvas = box.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const field = document.createElement('canvas'), fctx = field.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;

  let W = 0, H = 0, dpr = 1, colors = {}, visible = true, last = 0, acc = 0;
  let N = 20, lam = 30, d = 15, ax0 = 0, ay = 0, elems = [], amp = [];
  let gw = 0, gh = 0, cell = 4, gx0 = 0, C = null, S = null, fade = null, img = null;
  let theta = 0, thetaFrom = 0, thetaTo = 0, slew = 1, dwell = 0, plan = [], targets = [], label = '';
  const rand = (a, b) => a + Math.random() * (b - a);

  function rgb(hex) {
    const h = (hex || '#3346b8').replace('#', '');
    const v = h.length === 3 ? h.split('').map(c => parseInt(c + c, 16)) : [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    return v.some(isNaN) ? [51, 70, 184] : v;
  }
  function readColors() {
    colors = { rule: cssVar('--rule'), soft: cssVar('--rule-soft'), cool: cssVar('--cool'), accent: cssVar('--accent'), muted: cssVar('--muted'), ink: cssVar('--ink-2') };
    colors.coolRGB = rgb(colors.cool);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
    canvas.width = Math.max(1, W * dpr); canvas.height = Math.max(1, H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const narrow = W < 700;
    N = narrow ? 12 : 20; lam = narrow ? 22 : 30; d = lam / 2; cell = narrow ? 5 : 4;
    const span = d * (N - 1);
    const cx = W * (narrow ? 0.66 : 0.72);
    ax0 = cx - span / 2; ay = H * 0.70;             // the header fades out below ~70 %
    elems = Array.from({ length: N }, (_, n) => ax0 + n * d);
    // Hamming taper: lower sidelobes, as a real array would use
    amp = elems.map((_, n) => 0.54 - 0.46 * Math.cos(TAU * n / (N - 1)));
    // field grid covers the right part of the header only
    gx0 = Math.floor(W * (narrow ? 0.28 : 0.42));
    gw = Math.max(1, Math.ceil((W - gx0) / cell)); gh = Math.max(1, Math.ceil(ay / cell));
    field.width = gw; field.height = gh; img = fctx.createImageData(gw, gh);
    const k = TAU / lam, M = gw * gh;
    C = new Float32Array(M * N); S = new Float32Array(M * N); fade = new Float32Array(M);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = gx0 + (i + .5) * cell, y = (j + .5) * cell, m = j * gw + i;
      for (let n = 0; n < N; n++) {
        const rr = Math.hypot(x - elems[n], y - ay), inv = amp[n] / Math.sqrt(rr + lam);
        C[m * N + n] = Math.cos(k * rr) * inv; S[m * N + n] = Math.sin(k * rr) * inv;
      }
      // soften the far field and the edges so the beam dissolves into the page
      const dist = Math.hypot(x - (ax0 + span / 2), y - ay) / Math.max(H, 1);
      fade[m] = Math.max(0, 1 - dist * 0.9) * Math.min(1, (x - gx0) / (W * 0.12));
    }
    readColors();
    if (!targets.length) for (let i = 0; i < 3; i++) targets.push(spawnTarget(i));
  }

  // targets live in angle/range space above the array and drift slowly
  function spawnTarget(i) {
    return { id: i + 1, th: rand(-55, 55) * DEG, rg: rand(0.45, 0.85), vth: rand(-1, 1) * 0.012 * DEG, vrg: rand(-1, 1) * 0.00002, lit: 0 };
  }
  function targetXY(t) {
    const R = (ay - 14) * t.rg, cx = ax0 + d * (N - 1) / 2;
    return [cx + Math.sin(t.th) * R, ay - Math.cos(t.th) * R];
  }

  // scan schedule: a short raster across the sector, then one dwell per target
  function nextDwell() {
    if (!plan.length) {
      for (let a = -50; a <= 50; a += 25) plan.push({ th: a * DEG, ms: 520, kind: 'search' });
      targets.forEach(t => plan.push({ t, ms: 1900, kind: 'track' }));
    }
    const p = plan.shift();
    thetaFrom = theta; thetaTo = p.t ? p.t.th : p.th; slew = 0; dwell = p.ms;
    label = p.kind === 'track' ? 'TRK ' + String(p.t.id).padStart(2, '0') : 'SRCH';
    return p;
  }
  let cur = null;

  function arrayFactor(th) {
    const k = TAU / lam; let re = 0, im = 0, sum = 0;
    for (let n = 0; n < N; n++) {
      const ps = k * d * n * (Math.sin(th) - Math.sin(theta));
      re += amp[n] * Math.cos(ps); im += amp[n] * Math.sin(ps); sum += amp[n];
    }
    return Math.hypot(re, im) / sum;
  }

  function step(now, dt) {
    for (const t of targets) {
      t.th += t.vth * dt; t.rg += t.vrg * dt; t.lit = Math.max(0, t.lit - dt / 1400);
      if (Math.abs(t.th) > 62 * DEG) t.vth *= -1;
      if (t.rg < 0.4 || t.rg > 0.9) t.vrg *= -1;
    }
    if (!cur || (dwell -= dt) <= 0) cur = nextDwell();
    // electronic steering is fast; a 250 ms ease keeps it readable
    slew = Math.min(1, slew + dt / 250);
    const e = slew < 1 ? slew * slew * (3 - 2 * slew) : 1;
    const target = cur.t ? cur.t.th : thetaTo;
    theta = thetaFrom + (target - thetaFrom) * e;
    if (cur.t && slew >= 1) cur.t.lit = 1;
  }

  function drawField(now) {
    const k = TAU / lam, omega = TAU / 900;          // one wave period ≈ 0.9 s
    const ca = new Float32Array(N), sa = new Float32Array(N);
    for (let n = 0; n < N; n++) {
      const a = omega * now - k * d * n * Math.sin(theta);   // progressive phase steers the beam
      ca[n] = Math.cos(a); sa[n] = Math.sin(a);
    }
    let norm = 0; for (let n = 0; n < N; n++) norm += amp[n];
    norm /= Math.sqrt(lam * 2.2);
    const px = img.data, [r, g, b] = colors.coolRGB, M = gw * gh;
    for (let m = 0; m < M; m++) {
      let e = 0; const o = m * N;
      for (let n = 0; n < N; n++) e += ca[n] * C[o + n] + sa[n] * S[o + n];
      e = e / norm;
      const v = e > 0 ? Math.min(1, e * 1.5) : 0;
      const q = m * 4; px[q] = r; px[q + 1] = g; px[q + 2] = b; px[q + 3] = 255 * v * fade[m] * 0.85;
    }
    fctx.putImageData(img, 0, 0);
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(field, gx0, 0, gw * cell, gh * cell); ctx.restore();
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    drawField(now);
    const cx = ax0 + d * (N - 1) / 2, R = Math.min(ay - 12, W * 0.3);
    ctx.font = '10px ' + cssVar('--mono');

    // angle grid: a few faint spokes and range arcs above the array
    ctx.strokeStyle = colors.muted; ctx.lineWidth = 1; ctx.globalAlpha = 0.22;
    for (let a = -60; a <= 60; a += 30) {
      ctx.beginPath(); ctx.moveTo(cx, ay); ctx.lineTo(cx + Math.sin(a * DEG) * R, ay - Math.cos(a * DEG) * R); ctx.stroke();
    }
    for (const f of [0.5, 1]) { ctx.beginPath(); ctx.arc(cx, ay, R * f, Math.PI + 0.2, TAU - 0.2); ctx.stroke(); }
    ctx.globalAlpha = 1;

    // array factor, dB scale (0 … −35 dB) as a polar lobe
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const th = (-90 + i) * DEG, db = Math.max(-35, 20 * Math.log10(arrayFactor(th) + 1e-6));
      const rr = R * 0.92 * (1 + db / 35);
      const x = cx + Math.sin(th) * rr, y = ay - Math.cos(th) * rr;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = colors.accent; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = colors.accent; ctx.globalAlpha = 0.06; ctx.fill(); ctx.globalAlpha = 1;
    // boresight of the steered beam
    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = colors.accent; ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.moveTo(cx, ay); ctx.lineTo(cx + Math.sin(theta) * R, ay - Math.cos(theta) * R); ctx.stroke(); ctx.restore();

    // targets
    for (const t of targets) {
      const [x, y] = targetXY(t), lit = t.lit;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = lit > 0.05 ? colors.accent : colors.muted; ctx.globalAlpha = 0.45 + 0.55 * lit; ctx.lineWidth = 1.2;
      ctx.strokeRect(-3.5, -3.5, 7, 7); ctx.restore();
      if (lit > 0.05) {
        ctx.globalAlpha = lit; ctx.fillStyle = colors.accent; ctx.textAlign = 'left';
        ctx.fillText('T' + String(t.id).padStart(2, '0'), x + 9, y - 6); ctx.globalAlpha = 1;
      }
    }
    ctx.globalAlpha = 1;

    // the array face: T/R modules with a phase needle each
    const k = TAU / lam;
    ctx.strokeStyle = colors.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ax0 - d * 0.6, ay + 0.5); ctx.lineTo(ax0 + d * (N - 1) + d * 0.6, ay + 0.5); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
    for (let n = 0; n < N; n++) {
      const x = elems[n], ph = ((-k * d * n * Math.sin(theta)) % TAU + TAU) % TAU;
      ctx.fillStyle = colors.cool; ctx.globalAlpha = 0.35 + 0.6 * amp[n];
      ctx.fillRect(x - 2.5, ay - 2.5, 5, 5);
      ctx.globalAlpha = 0.7; ctx.strokeStyle = colors.muted; ctx.beginPath();
      ctx.moveTo(x, ay + 10); ctx.lineTo(x + Math.sin(ph) * 5, ay + 10 - Math.cos(ph) * 5); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // readout
    ctx.fillStyle = colors.muted; ctx.textAlign = 'left';
    const deg = theta / DEG, s = (deg >= 0 ? '+' : '−') + Math.abs(deg).toFixed(1) + '°';
    ctx.fillText(label + '  θ ' + s, cx + R * 0.62, ay - R * 0.98);
    ctx.textAlign = 'right';
    ctx.fillText('AESA · ' + N + ' el · d = λ/2', ax0 + d * (N - 1) + d, ay + 26);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!W || !visible || document.hidden) { last = now; return; }
    const dt = Math.min(60, now - last); last = now;
    step(now, dt);
    acc += dt; if (acc < 30) return; acc = 0;   // ~30 fps is plenty for a background
    draw(now);
  }

  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(box);
  new ResizeObserver(() => { const r = canvas.getBoundingClientRect(); if (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) resize(); }).observe(box);
  document.addEventListener('themechange', readColors);
  resize();
  cur = nextDwell(); theta = thetaTo; slew = 1;
  if (reduce) draw(performance.now());
  else requestAnimationFrame(t => { last = t; frame(t); });
})();
