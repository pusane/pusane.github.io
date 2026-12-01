/* Quiet beamforming scene for the Research page header.
   A linear AESA face sits along the bottom right. Each element radiates a
   cylindrical wave with its own phase; the field shown is their actual sum,
   so the beam and its sidelobes come out of the interference.
   By default the array runs a raster search and dwells on a few slow
   targets. When a mouse enters the header (or the header is touched) the
   array focuses on that point (near-field phases, φn = k·rn) and tracks it
   with a little lag; when the pointer leaves it goes back to searching.
   The array factor is drawn as a polar lobe and each element shows its
   phase as a small needle. */
(function () {
  const box = document.querySelector('[data-aesa]');
  if (!box) return;
  const canvas = box.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const field = document.createElement('canvas'), fctx = field.getContext('2d');
  const host = box.closest('.page-hero, .hero') || box.parentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2, DEG = Math.PI / 180, FAR = 1e5, MAXTH = 65 * DEG;

  let W = 0, H = 0, dpr = 1, colors = {}, visible = true, last = 0, acc = 0;
  let N = 20, lam = 30, d = 15, ax0 = 0, ay = 0, cx = 0, elems = [], amp = [], phi = new Float32Array(20);
  let gw = 0, gh = 0, cell = 4, gx0 = 0, C = null, S = null, fade = null, img = null;
  // beam state in polar form around the array centre: angle and (log) focal range
  let bTh = 0, bLogR = Math.log(FAR), tTh = 0, tLogR = Math.log(FAR);
  let dwell = 0, plan = [], cur = null, targets = [], label = 'SRCH';
  // pointer lock: ptr is the raw pointer, trk the smoothed track point
  let ptr = null, trk = null, holdUntil = 0, locked = false, lockAmt = 0, lockStart = 0;
  const RED = '#e5484d';                               // lock warning colour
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
    phi = new Float32Array(N);
    const span = d * (N - 1);
    cx = W * (narrow ? 0.66 : 0.72);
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
      const dist = Math.hypot(x - cx, y - ay) / Math.max(H, 1);
      fade[m] = Math.max(0, 1 - dist * 0.9) * Math.min(1, (x - gx0) / (W * 0.12));
    }
    readColors();
    if (!targets.length) for (let i = 0; i < 3; i++) targets.push(spawnTarget(i));
  }

  // targets live in angle/range space above the array and drift slowly
  function spawnTarget(i) {
    return { id: i + 1, th: rand(-55, 55) * DEG, rg: rand(0.45, 0.85), vth: rand(-1, 1) * 0.012 * DEG, vrg: rand(-1, 1) * 0.00002, lit: 0 };
  }
  const scopeR = () => Math.min(ay - 12, W * 0.3);
  function targetXY(t) { const R = (ay - 14) * t.rg; return [cx + Math.sin(t.th) * R, ay - Math.cos(t.th) * R]; }

  // scan schedule: a short raster across the sector, then one dwell per target
  function nextDwell() {
    if (!plan.length) {
      for (let a = -50; a <= 50; a += 25) plan.push({ th: a * DEG, ms: 520, kind: 'search' });
      targets.forEach(t => plan.push({ t, ms: 1900, kind: 'track' }));
    }
    const p = plan.shift(); dwell = p.ms; return p;
  }

  // ---- pointer: lock on and follow ----------------------------------------
  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function polar(p) {
    // keep the point in front of the array and inside the steerable sector
    let th = Math.atan2(p.x - cx, ay - Math.min(p.y, ay - 6));
    th = Math.max(-MAXTH, Math.min(MAXTH, th));
    const r = Math.max(3 * lam, Math.min(Math.hypot(p.x - cx, ay - p.y), scopeR() * 1.15));
    return { th, r };
  }
  if (!reduce) {
    host.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' && !e.isPrimary) return;
      ptr = toLocal(e); holdUntil = e.pointerType === 'mouse' ? Infinity : performance.now() + 3500;
    }, { passive: true });
    host.addEventListener('pointerdown', e => { ptr = toLocal(e); holdUntil = e.pointerType === 'mouse' ? Infinity : performance.now() + 3500; }, { passive: true });
    host.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') holdUntil = performance.now() + 900; }, { passive: true });
  }

  function step(now, dt) {
    for (const t of targets) {
      t.th += t.vth * dt; t.rg += t.vrg * dt; t.lit = Math.max(0, t.lit - dt / 1400);
      if (Math.abs(t.th) > 62 * DEG) t.vth *= -1;
      if (t.rg < 0.4 || t.rg > 0.9) t.vrg *= -1;
    }
    const was = locked;
    locked = !!ptr && now < holdUntil;
    if (locked && !was) lockStart = now;
    if (!locked) ptr = null;
    lockAmt += ((locked ? 1 : 0) - lockAmt) * (1 - Math.exp(-dt / 250));

    let tau;
    if (locked) {
      // the track point chases the pointer with a short lag, like a tracking filter
      if (!trk) trk = { x: ptr.x, y: ptr.y };
      const a = 1 - Math.exp(-dt / 160);
      trk.x += (ptr.x - trk.x) * a; trk.y += (ptr.y - trk.y) * a;
      const p = polar(trk); tTh = p.th; tLogR = Math.log(p.r); tau = 60;
      label = 'LOCK'; cur = null;
    } else {
      trk = null;
      if (!cur || (dwell -= dt) <= 0) cur = nextDwell();
      tTh = cur.t ? cur.t.th : cur.th; tLogR = Math.log(FAR); tau = 70;
      label = cur.t ? 'TRK ' + String(cur.t.id).padStart(2, '0') : 'SRCH';
      if (cur.t && Math.abs(bTh - tTh) < 0.5 * DEG) cur.t.lit = 1;
    }
    // electronic steering is fast; a short exponential ease keeps it readable
    const a = 1 - Math.exp(-dt / tau);
    bTh += (tTh - bTh) * a; bLogR += (tLogR - bLogR) * (1 - Math.exp(-dt / 180));

    // element phases: focus on the point (bTh, R); a far point is plain steering
    const k = TAU / lam, R = Math.exp(bLogR), fx = cx + Math.sin(bTh) * R, fy = ay - Math.cos(bTh) * R;
    const r0 = Math.hypot(fx - cx, fy - ay);
    for (let n = 0; n < N; n++) phi[n] = k * (Math.hypot(fx - elems[n], fy - ay) - r0);
  }

  function arrayFactor(th) {
    const k = TAU / lam, s = Math.sin(th); let re = 0, im = 0, sum = 0;
    for (let n = 0; n < N; n++) {
      const ps = phi[n] + k * (elems[n] - cx) * s;
      re += amp[n] * Math.cos(ps); im += amp[n] * Math.sin(ps); sum += amp[n];
    }
    return Math.hypot(re, im) / sum;
  }

  function drawField(now) {
    const omega = TAU / 900;                          // one wave period ≈ 0.9 s
    const ca = new Float32Array(N), sa = new Float32Array(N);
    for (let n = 0; n < N; n++) { const a = omega * now + phi[n]; ca[n] = Math.cos(a); sa[n] = Math.sin(a); }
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
    const R = scopeR();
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
    // beam axis
    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = colors.accent; ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.moveTo(cx, ay); ctx.lineTo(cx + Math.sin(bTh) * R, ay - Math.cos(bTh) * R); ctx.stroke(); ctx.restore();

    // targets fade back while the array is locked on the pointer
    for (const t of targets) {
      const [x, y] = targetXY(t), lit = t.lit * (1 - lockAmt);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = lit > 0.05 ? colors.accent : colors.muted; ctx.globalAlpha = (0.45 + 0.55 * lit) * (1 - 0.6 * lockAmt); ctx.lineWidth = 1.2;
      ctx.strokeRect(-3.5, -3.5, 7, 7); ctx.restore();
      if (lit > 0.05) {
        ctx.globalAlpha = lit; ctx.fillStyle = colors.accent; ctx.textAlign = 'left';
        ctx.fillText('T' + String(t.id).padStart(2, '0'), x + 9, y - 6);
      }
    }
    ctx.globalAlpha = 1;

    // focal point: a tracking gate with corner brackets
    if (lockAmt > 0.02) {
      const Rf = Math.exp(bLogR), fx = cx + Math.sin(bTh) * Rf, fy = ay - Math.cos(bTh) * Rf, g = 11, c = 4;
      ctx.save(); ctx.globalAlpha = lockAmt; ctx.strokeStyle = RED; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(fx + sx * g, fy + sy * (g - c)); ctx.lineTo(fx + sx * g, fy + sy * g); ctx.lineTo(fx + sx * (g - c), fy + sy * g);
      }
      ctx.stroke();
      ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, TAU); ctx.fill();
      ctx.textAlign = 'left'; ctx.fillText('r ' + (Rf / lam).toFixed(1) + 'λ', fx + g + 5, fy + 3);
      ctx.restore();
    }

    // the array face: T/R modules with a phase needle each
    ctx.strokeStyle = colors.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ax0 - d * 0.6, ay + 0.5); ctx.lineTo(ax0 + d * (N - 1) + d * 0.6, ay + 0.5); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
    for (let n = 0; n < N; n++) {
      const x = elems[n], ph = ((phi[n] % TAU) + TAU) % TAU;
      ctx.fillStyle = colors.cool; ctx.globalAlpha = 0.35 + 0.6 * amp[n];
      ctx.fillRect(x - 2.5, ay - 2.5, 5, 5);
      ctx.globalAlpha = 0.7; ctx.strokeStyle = colors.muted; ctx.beginPath();
      ctx.moveTo(x, ay + 10); ctx.lineTo(x + Math.sin(ph) * 5, ay + 10 - Math.cos(ph) * 5); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // readout
    const deg = bTh / DEG, s = (deg >= 0 ? '+' : '−') + Math.abs(deg).toFixed(1) + '°';
    if (lockAmt < 0.98) {
      ctx.globalAlpha = 1 - lockAmt; ctx.fillStyle = colors.muted; ctx.textAlign = 'left';
      ctx.fillText(label + '  θ ' + s, cx + R * 0.62, ay - R * 0.98); ctx.globalAlpha = 1;
    }
    if (lockAmt > 0.02) splash(now, s);
    ctx.fillStyle = colors.muted; ctx.textAlign = 'right';
    ctx.fillText('AESA · ' + N + ' el · d = λ/2', ax0 + d * (N - 1) + d, ay + 26);
  }

  // top-right warning box: blinks three times when the lock is acquired, then holds
  function splash(now, s) {
    const t = now - lockStart, blink = t < 720 ? (Math.floor(t / 120) % 2 === 0 ? 1 : 0.25) : 1;
    const w = Math.min(232, W * 0.42), h = 40, x = W - w - Math.max(16, W * 0.03), y = Math.max(H * 0.15, 46);
    ctx.save(); ctx.globalAlpha = lockAmt * blink;
    ctx.fillStyle = RED; ctx.globalAlpha *= 0.12; ctx.fillRect(x, y, w, h); ctx.globalAlpha = lockAmt * blink;
    ctx.strokeStyle = RED; ctx.lineWidth = 1.2; ctx.strokeRect(x + .5, y + .5, w, h);
    ctx.fillRect(x, y, 4, h + 1);                                         // left bar
    ctx.fillStyle = RED; ctx.textAlign = 'left';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
    ctx.font = '600 10.5px ' + cssVar('--mono');
    ctx.fillText('HIGH-PRIORITY TARGET LOCKED', x + 14, y + 17);
    ctx.font = '10px ' + cssVar('--mono');
    ctx.fillText('θ ' + s + '   r ' + (Math.exp(bLogR) / lam).toFixed(1) + 'λ   PRI 1', x + 14, y + 31);
    ctx.restore();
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
  cur = nextDwell(); bTh = tTh = cur.th || 0; step(performance.now(), 0);
  if (reduce) draw(performance.now());
  else requestAnimationFrame(t => { last = t; frame(t); });
})();
