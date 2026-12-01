/* Quiet LEO scene for the Publications page header.
   A slowly turning globe with a Walker-type constellation (6 planes × 8
   satellites, 53° inclination). A ground station in İstanbul links to the
   highest satellite in view, keeps it until it drops below 10° elevation,
   then hands over. The link's Doppler shift is plotted live: the familiar
   S-curve of a satellite pass. Clicking (or tapping) near a satellite
   switches the link to it by hand; one below the station's horizon is
   refused with "NO LOS". */
(function () {
  const box = document.querySelector('[data-leo]');
  if (!box) return;
  const canvas = box.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const PLANES = 6, PER = 8, INC = 53 * DEG, ALT = 1.13;     // orbit radius in Earth radii (exaggerated for legibility)
  const T_ORBIT = 90000, T_EARTH = 240000, TILT = 24 * DEG;  // ms per orbit / per Earth turn; view tilt
  const MIN_EL = 10 * DEG, GS_LAT = 41 * DEG, GS_LON = 29 * DEG;

  let W = 0, H = 0, dpr = 1, colors = {}, visible = true, last = 0, acc = 0, t = 0;
  let cx = 0, cy = 0, Re = 0, link = -1, prevRange = null, dop = [], hoAt = -1e9, hoFrom = -1, sampleAcc = 0;
  let P = [], hover = -1, manual = false, hoManual = false, noLos = null;   // noLos: {i, at}
  const host = box.closest('.page-hero, .hero') || box.parentElement;
  const sats = [];
  for (let p = 0; p < PLANES; p++) for (let s = 0; s < PER; s++)
    sats.push({ id: p * PER + s + 1, raan: p * TAU / PLANES, u0: s * TAU / PER + p * TAU / (PLANES * PER) * 2 });

  function readColors() { colors = { rule: cssVar('--rule'), soft: cssVar('--rule-soft'), cool: cssVar('--cool'), accent: cssVar('--accent'), muted: cssVar('--muted'), ink: cssVar('--ink-2'), paper: cssVar('--paper-2') }; }
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
    canvas.width = Math.max(1, W * dpr); canvas.height = Math.max(1, H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const narrow = W < 700;
    Re = Math.min(H * (narrow ? 0.28 : 0.3), W * (narrow ? 0.22 : 0.125));
    cx = W * (narrow ? 0.7 : 0.715); cy = H * 0.48;
    readColors();
    buildMap();
  }

  // ---- country outlines (assets/data/world.js, Natural Earth 1:110m) ----------
  // The camera follows the ground station, so the map is fixed on screen and its
  // paths are built once per resize.
  let world = null, landPath = null, coastPath = null, borderPath = null;
  function loadWorld() {
    const D = window.WORLD; if (!D) return;
    const arcs = D.arcs.map(str => {
      if (!str) return [];
      const n = str.split(',').map(v => parseInt(v, 36)), pts = []; let x = 0, y = 0;
      for (let i = 0; i < n.length; i += 2) {
        x += n[i]; y += n[i + 1];
        const lo = x / D.q * DEG, la = y / D.q * DEG;
        pts.push([Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]);
      }
      return pts;
    });
    world = { arcs, rings: D.rings, border: new Set(D.border) };
  }
  // Earth-fixed point → screen (same as view(rotZ(v, earthRot())), without the time dependence)
  function proj(v) {
    const a = rotX(rotZ(v, -GS_LON + 90 * DEG + 0.35), 90 * DEG - TILT);
    return { x: cx - a[0] * Re, y: cy + a[1] * Re, z: a[2] };
  }
  function buildMap() {
    if (!world) return;
    landPath = new Path2D(); coastPath = new Path2D(); borderPath = new Path2D();
    for (const ring of world.rings) {
      let first = true;
      for (const ref of ring) {
        const pts = ref >= 0 ? world.arcs[ref] : world.arcs[~ref].slice().reverse();
        for (const v of pts) {
          let p = proj(v);
          // points on the far side are pushed onto the limb so the fill closes cleanly
          if (p.z < 0) { const dx = p.x - cx, dy = p.y - cy, l = Math.hypot(dx, dy) || 1; p = { x: cx + dx / l * Re, y: cy + dy / l * Re }; }
          first ? landPath.moveTo(p.x, p.y) : landPath.lineTo(p.x, p.y); first = false;
        }
      }
      landPath.closePath();
    }
    world.arcs.forEach((pts, i) => {
      const path = world.border.has(i) ? borderPath : coastPath;
      let prev = null;
      for (const v of pts) {
        const p = proj(v);
        if (p.z > 0 && prev && prev.z > 0) path.lineTo(p.x, p.y); else if (p.z > 0) path.moveTo(p.x, p.y);
        prev = p;
      }
    });
  }

  // ---- geometry (unit sphere = Earth; z = north) ---------------------------
  const rotZ = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
  const rotX = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.sqrt(dot(a, a));
  const earthRot = () => TAU * t / T_EARTH;
  function satPos(s, time) {
    const u = s.u0 + TAU * time / T_ORBIT;
    return rotZ(rotX([ALT * Math.cos(u), ALT * Math.sin(u), 0], INC), s.raan);
  }
  function gsPos() {
    const v = [Math.cos(GS_LAT) * Math.cos(GS_LON), Math.cos(GS_LAT) * Math.sin(GS_LON), Math.sin(GS_LAT)];
    return rotZ(v, earthRot());
  }
  // view: turn the scene so the station's longitude faces the viewer most of the time, tilt the pole towards us
  function view(v) {
    const a = rotX(rotZ(v, -earthRot() - GS_LON + 90 * DEG + 0.35), 90 * DEG - TILT);
    return { x: cx - a[0] * Re, y: cy + a[1] * Re, z: a[2] };   // north up; z > 0 faces the viewer
  }
  const hidden = p => p.z < 0 && Math.hypot(p.x - cx, p.y - cy) < Re;   // behind the globe
  function elevation(s, g) { const d = sub(s, g); return Math.asin(dot(d, g) / len(d)); }

  // ---- link, handover, Doppler ----------------------------------------------
  function updateLink(dt) {
    const g = gsPos();
    const el = sats.map(s => elevation(satPos(s, t), g));
    if (link < 0 || el[link] < MIN_EL) {
      // prefer a rising satellite (it will stay in view longest); fall back to the highest one
      const rising = i => len(sub(satPos(sats[i], t + 500), g)) < len(sub(satPos(sats[i], t), g));
      const pick = ok => { let b = -1; el.forEach((e, i) => { if (e >= MIN_EL && ok(i) && (b < 0 || e > el[b])) b = i; }); return b; };
      let best = pick(rising); if (best < 0) best = pick(() => true);
      if (best !== link) { if (link >= 0) { hoAt = t; hoFrom = link; hoManual = false; } link = best; manual = false; prevRange = null; dop.push(null); }
    }
    if (link >= 0) {
      const range = len(sub(satPos(sats[link], t), g));
      sampleAcc += dt;
      if (prevRange === null) { prevRange = range; sampleAcc = 0; }
      else if (sampleAcc >= 100) { dop.push(-(range - prevRange) / sampleAcc); prevRange = range; sampleAcc = 0; }   // closing → positive shift
    }
    if (dop.length > 260) dop.splice(0, dop.length - 260);
    box.dataset.link = link >= 0 ? sats[link].id : '';
  }

  // ---- pointer: hover highlight and click-to-link ----------------------------
  function nearest(e, radius) {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = -1, bd = radius;
    P.forEach((p, i) => { if (hidden(p)) return; const dd = Math.hypot(p.x - x, p.y - y); if (dd < bd) { bd = dd; best = i; } });
    return best;
  }
  function choose(i) {
    const g = gsPos();
    if (elevation(satPos(sats[i], t), g) < MIN_EL) { noLos = { i, at: t }; return; }   // below the horizon: no line of sight
    if (i !== link) { hoAt = t; hoFrom = link; hoManual = true; link = i; prevRange = null; dop.push(null); }
    manual = true; noLos = null;
    if (reduce) draw(performance.now());
  }
  host.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    hover = nearest(e, 26);
    host.style.cursor = hover >= 0 ? 'pointer' : '';
  }, { passive: true });
  host.addEventListener('pointerleave', () => { hover = -1; host.style.cursor = ''; }, { passive: true });
  host.addEventListener('click', e => {
    if (e.target.closest('a, button, input, select, textarea')) return;
    const i = nearest(e, e.pointerType === 'touch' ? 70 : 48);
    if (i >= 0) choose(i);
  });

  // ---- drawing ----------------------------------------------------------------
  function drawGlobe() {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, Re, 0, TAU);
    ctx.fillStyle = colors.paper; ctx.globalAlpha = 0.55; ctx.fill();
    ctx.globalAlpha = 0.5; ctx.strokeStyle = colors.muted; ctx.lineWidth = 1; ctx.stroke();
    ctx.clip();
    if (landPath) {
      ctx.fillStyle = colors.ink; ctx.globalAlpha = 0.07; ctx.fill(landPath);
      ctx.strokeStyle = colors.muted; ctx.lineWidth = 0.8; ctx.globalAlpha = 0.42; ctx.stroke(coastPath);
      ctx.lineWidth = 0.5; ctx.globalAlpha = 0.2; ctx.stroke(borderPath);
    }
    // graticule: front half only
    ctx.strokeStyle = colors.muted; ctx.globalAlpha = landPath ? 0.06 : 0.13; ctx.lineWidth = 0.7;
    const line = pts => { ctx.beginPath(); let on = false; for (const v of pts) { const p = view(v); if (p.z > 0) { on ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); on = true; } else on = false; } ctx.stroke(); };
    for (let lat = -60; lat <= 60; lat += 30) line(Array.from({ length: 73 }, (_, i) => { const lo = i * 5 * DEG, la = lat * DEG; return rotZ([Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], earthRot()); }));
    for (let lon = 0; lon < 360; lon += 30) line(Array.from({ length: 37 }, (_, i) => { const la = (-90 + i * 5) * DEG, lo = lon * DEG; return rotZ([Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], earthRot()); }));
    ctx.restore();
  }

  function drawOrbits() {
    ctx.save(); ctx.lineWidth = 0.9; ctx.strokeStyle = colors.cool;
    for (let p = 0; p < PLANES; p++) {
      const raan = p * TAU / PLANES;
      let prev = null;
      for (let i = 0; i <= 120; i++) {
        const u = i * TAU / 120, q = view(rotZ(rotX([ALT * Math.cos(u), ALT * Math.sin(u), 0], INC), raan));
        if (prev && !hidden(q) && !hidden(prev)) {
          ctx.globalAlpha = q.z > 0 ? 0.28 : 0.1;
          ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
        prev = q;
      }
    }
    ctx.restore();
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    ctx.font = '10px ' + cssVar('--mono');
    drawGlobe(); drawOrbits();

    P = sats.map(s => view(satPos(s, t)));
    // intra-plane neighbours: faint inter-satellite links
    ctx.save(); ctx.strokeStyle = colors.cool; ctx.lineWidth = 0.7; ctx.globalAlpha = 0.18; ctx.setLineDash([2, 3]);
    for (let i = 0; i < sats.length; i++) {
      const j = (i % PER === PER - 1) ? i - PER + 1 : i + 1;
      if (hidden(P[i]) || hidden(P[j]) || P[i].z < 0 || P[j].z < 0) continue;
      ctx.beginPath(); ctx.moveTo(P[i].x, P[i].y); ctx.lineTo(P[j].x, P[j].y); ctx.stroke();
    }
    ctx.restore();
    // satellites
    for (let i = 0; i < sats.length; i++) {
      const p = P[i]; if (hidden(p)) continue;
      ctx.globalAlpha = p.z > 0 ? 0.9 : 0.35; ctx.fillStyle = i === link ? colors.accent : colors.cool;
      ctx.fillRect(p.x - (i === link ? 2.5 : 1.6), p.y - (i === link ? 2.5 : 1.6), i === link ? 5 : 3.2, i === link ? 5 : 3.2);
    }
    ctx.globalAlpha = 1;
    if (hover >= 0 && !hidden(P[hover])) {
      ctx.save(); ctx.strokeStyle = colors.accent; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(P[hover].x, P[hover].y, 7, 0, TAU); ctx.stroke();
      ctx.fillStyle = colors.accent; ctx.textAlign = 'left';
      if (hover !== link) ctx.fillText('S' + String(sats[hover].id).padStart(2, '0'), P[hover].x + 9, P[hover].y + 12);
      ctx.restore();
    }

    // ground station and its link
    const g = view(gsPos());
    if (g.z > 0) {
      if (link >= 0 && !hidden(P[link])) {
        const s = P[link];
        ctx.save(); ctx.strokeStyle = colors.accent; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(s.x, s.y); ctx.stroke();
        // packets travelling up and down the link
        ctx.fillStyle = colors.accent;
        for (let k = 0; k < 3; k++) {
          const f = ((now / 1400) + k / 3) % 1, b = 1 - f;
          ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(g.x + (s.x - g.x) * f, g.y + (s.y - g.y) * f, 1.6, 0, TAU); ctx.fill();
          ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(g.x + (s.x - g.x) * b, g.y + (s.y - g.y) * b, 1.3, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 0.9; ctx.textAlign = 'left';
        ctx.fillText('S' + String(sats[link].id).padStart(2, '0') + (manual ? ' · FORCED' : ''), s.x + 7, s.y - 5);
        ctx.restore();
      }
      ctx.save(); ctx.fillStyle = colors.accent; ctx.strokeStyle = colors.accent;
      ctx.beginPath(); ctx.arc(g.x, g.y, 1.6, 0, TAU); ctx.fill();   // a small dot marks the station
      ctx.fillStyle = colors.muted; ctx.textAlign = 'right'; ctx.fillText('GS İstanbul', g.x - 8, g.y + 12);
      ctx.restore();
      // a refused request: dashed line to the satellite and a short note
      const nl = noLos && (t - noLos.at) / 1600;
      if (nl !== null && nl >= 0 && nl < 1 && !hidden(P[noLos.i])) {
        const s = P[noLos.i];
        ctx.save(); ctx.globalAlpha = 1 - nl; ctx.strokeStyle = colors.muted; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(s.x, s.y); ctx.stroke();
        ctx.fillStyle = colors.muted; ctx.textAlign = 'left';
        ctx.fillText('S' + String(sats[noLos.i].id).padStart(2, '0') + ' · NO LOS', s.x + 8, s.y + 12);
        ctx.restore();
      }
    }
    // handover note
    const ho = (t - hoAt) / 2200;
    if (ho >= 0 && ho < 1 && link >= 0) {
      ctx.save(); ctx.globalAlpha = 1 - ho; ctx.fillStyle = colors.accent; ctx.textAlign = 'left';
      const w = Math.min(170, W * 0.15), xs = W - w - Math.max(20, W * 0.03), y = Math.max(H * 0.17, 52);
      if (W >= 700) ctx.fillText((hoManual ? 'FORCED HANDOVER  S' : 'HANDOVER  S') + String(sats[hoFrom].id).padStart(2, '0') + ' → S' + String(sats[link].id).padStart(2, '0'), xs, y + 46 + 15);
      ctx.restore();
    }
    drawDoppler();
    ctx.fillStyle = colors.muted; ctx.textAlign = 'left'; ctx.globalAlpha = 0.9;
    ctx.fillText('LEO · ' + PLANES + '×' + PER + ' Walker · 53°', cx - Re * 0.9, cy + Re * 1.32);
    ctx.globalAlpha = 1;
  }

  // Doppler of the current link: the S-curve of each pass, with gaps at handovers
  function drawDoppler() {
    if (W < 700) return;     // too busy on a phone
    const w = Math.min(170, W * 0.15), h = 46, xs = W - w - Math.max(20, W * 0.03), y = Math.max(H * 0.17, 52);
    ctx.save();
    ctx.strokeStyle = colors.rule; ctx.lineWidth = 1; ctx.globalAlpha = 0.9;
    ctx.strokeRect(xs + .5, y + .5, w, h);
    ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(xs, y + h / 2); ctx.lineTo(xs + w, y + h / 2); ctx.stroke(); ctx.setLineDash([]);
    const vmax = ALT * TAU / T_ORBIT * 1.05;
    ctx.strokeStyle = colors.cool; ctx.lineWidth = 1.2; ctx.beginPath();
    let on = false;
    dop.forEach((v, i) => {
      if (v === null) { on = false; return; }
      const px = xs + w * i / 259, py = y + h / 2 - Math.max(-1, Math.min(1, v / vmax)) * (h / 2 - 4);
      on ? ctx.lineTo(px, py) : ctx.moveTo(px, py); on = true;
    });
    ctx.stroke();
    ctx.fillStyle = colors.muted; ctx.textAlign = 'left';
    ctx.fillText('Doppler f_D' + (link >= 0 ? ' · S' + String(sats[link].id).padStart(2, '0') : ''), xs, y - 6);
    ctx.restore();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!W || !visible || document.hidden) { last = now; return; }
    const dt = Math.min(60, now - last); last = now;
    acc += dt; if (acc < 33) return;
    t += acc; updateLink(acc); acc = 0;
    draw(now);
  }

  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(box);
  new ResizeObserver(() => { const r = canvas.getBoundingClientRect(); if (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) resize(); }).observe(box);
  document.addEventListener('themechange', readColors);
  loadWorld();
  resize();
  // pre-roll so the Doppler plot already shows a pass
  for (let k = 0; k < 800; k++) { t += 33; updateLink(33); }
  if (reduce) draw(performance.now());
  else requestAnimationFrame(n => { last = n; frame(n); });
})();
