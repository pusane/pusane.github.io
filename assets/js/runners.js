/* Header scene for the marathon page: kilometre 41, and nobody is doing well.
   Shadow silhouettes on a road: a few runners still running (badly), one
   limping, one with hands on knees gasping, one checking a pulse that should
   not be that high, one being sick at the roadside, one crawling.
   Clicking a figure makes it do something unfortunate: a faceplant, sitting
   down in the road, or a dizzy stagger.
   Figures are drawn from a simple skeleton; poses are joint positions, so two
   poses can be blended smoothly. */
(function () {
  const box = document.querySelector('[data-runners]');
  if (!box) return;
  const canvas = box.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const host = box.closest('.page-hero, .hero') || box.parentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;

  let W = 0, H = 0, dpr = 1, k = 1, ground = 0, colors = {}, visible = true, last = 0, acc = 0, now0 = 0;
  let people = [], fx = [];                       // fx: little particles (breath puffs, drops, stars)
  const rand = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

  function readColors() {
    const dark = document.documentElement.dataset.theme === 'dark';
    colors = { body: dark ? '#7b8494' : '#3a4250', muted: cssVar('--muted'), rule: cssVar('--rule'), accent: cssVar('--accent'), red: '#e5484d' };
  }

  // ---- skeleton ------------------------------------------------------------------
  // lengths in "units"; k converts to pixels
  const L = { thigh: 17, shin: 17, torso: 23, upper: 13, fore: 12, head: 6.2, neck: 3 };
  const at = (p, ang, len) => [p[0] + Math.sin(ang) * len, p[1] + Math.cos(ang) * len];   // angle from straight down, + = forward
  function ik(a, b, l1, l2, bendFwd) {             // two-bone IK: elbow/knee position
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - 1e-3);
    const base = Math.atan2(dy, dx), c = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const ang = base + (bendFwd ? -c : c);
    return [a[0] + Math.cos(ang) * l1, a[1] + Math.sin(ang) * l1];
  }
  // a pose: hip position (relative to the figure's foot point), torso lean, legs [hipAng, kneeBend],
  // arms either [shoulderAng, elbowBend] or a hand target {x, y} (relative to the hip)
  function joints(p) {
    const hip = [p.hx, p.hy];
    const neck = at(hip, Math.PI - p.torso, L.torso);          // torso points up; + leans forward
    const head = at(neck, Math.PI - p.torso - (p.headTilt || 0), L.neck + L.head);
    const legs = p.legs.map(([a1, a2]) => { const kn = at(hip, a1, L.thigh); return [kn, at(kn, a1 - a2, L.shin)]; });
    const sh = at(hip, Math.PI - p.torso, L.torso - 3);
    const arms = p.arms.map(a => {
      if (a.x !== undefined) { const hand = [a.x, a.y]; return [ik(sh, hand, L.upper, L.fore, a.fwd !== false), hand]; }
      const el = at(sh, a[0], L.upper); return [el, at(el, a[0] + a[1], L.fore)];
    });
    return { hip, neck, head, sh, legs, arms };
  }
  const mixJ = (A, B, t) => {
    const m = (a, b) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    return { hip: m(A.hip, B.hip), neck: m(A.neck, B.neck), head: m(A.head, B.head), sh: m(A.sh, B.sh),
      legs: A.legs.map((l, i) => [m(l[0], B.legs[i][0]), m(l[1], B.legs[i][1])]),
      arms: A.arms.map((a, i) => [m(a[0], B.arms[i][0]), m(a[1], B.arms[i][1])]) };
  };

  // ---- poses per type -------------------------------------------------------------
  const STANDH = -(L.thigh + L.shin) + 1;
  function runPose(ph, lean, stiff) {
    const s = Math.sin(ph), s2 = Math.sin(ph + Math.PI);
    const legA = [0.62 * s, 0.25 + 0.95 * Math.max(0, -Math.cos(ph))];
    const legB = stiff ? [0.3 * s2, 0.12] : [0.62 * s2, 0.25 + 0.95 * Math.max(0, -Math.cos(ph + Math.PI))];
    const bob = Math.abs(Math.cos(ph)) * 2.2 * (stiff ? 2 : 1);
    return { hx: 0, hy: STANDH + 2 - bob + (stiff ? Math.max(0, s) * 3 : 0), torso: lean + (stiff ? 0.12 * s : 0.03 * s),
      legs: [legA, legB], arms: [[-0.65 * s, 1.7], [-0.65 * s2, 1.7]] };
  }
  function standPose(t) { return { hx: 0, hy: STANDH, torso: 0.04, legs: [[0.08, 0.05], [-0.08, 0.05]], arms: [[0.15, 0.25], [-0.1, 0.25]] }; }
  function kneesPose(t) {
    const heave = Math.sin(t / 380) * 0.07;
    const p = { hx: -2, hy: STANDH + 5, torso: 1.0 + heave, headTilt: -0.5, legs: [[0.32, 0.45], [0.05, 0.4]] };
    const j = joints({ ...p, arms: [[0, 0], [0, 0]] });
    p.arms = [{ x: j.legs[0][0][0] + 1, y: j.legs[0][0][1] - 1 }, { x: j.legs[1][0][0] + 1, y: j.legs[1][0][1] - 1 }];
    return p;
  }
  function pukePose(t) {
    const heave = Math.max(0, Math.sin(t / 520)) ** 6 * 0.25;
    const p = { hx: -4, hy: STANDH + 6, torso: 1.35 + heave, headTilt: 0.2, legs: [[0.25, 0.4], [-0.1, 0.35]] };
    const j = joints({ ...p, arms: [[0, 0], [0, 0]] });
    p.arms = [{ x: j.legs[0][0][0] + 1, y: j.legs[0][0][1] }, [0.9, 0.3]];
    return p;
  }
  function pulsePose(t) {
    const p = standPose(t); p.torso = 0.02; p.headTilt = 0.35;
    const j = joints({ ...p, arms: [[0, 0], [0, 0]] });
    // one hand on the neck, the other wrist raised in front to read the watch
    p.arms = [{ x: j.neck[0] + 3, y: j.neck[1] + 2, fwd: true }, { x: j.sh[0] + 12, y: j.sh[1] + 4 }];
    return p;
  }
  function crawlPose(t) {
    const ph = t / 520, s = Math.sin(ph);
    const p = { hx: -18, hy: -5, torso: 1.42 + 0.05 * s, headTilt: -0.9, legs: [[-1.35 + 0.08 * s, -0.2], [-1.45 - 0.08 * s, -0.1]] };
    const j = joints({ ...p, arms: [[0, 0], [0, 0]] });
    p.arms = [{ x: j.sh[0] + 10 + 7 * s, y: -1 }, { x: j.sh[0] + 10 - 7 * s, y: -1 }];
    return p;
  }
  // reactions
  function pronePose() { return { hx: -16, hy: -4, torso: 1.57, headTilt: 0, legs: [[-1.5, 0], [-1.52, 0.1]], arms: [[1.5, 0.1], [1.62, 0.05]] }; }
  function sitPose() { return { hx: -6, hy: -6, torso: -0.15, headTilt: 0.5, legs: [[1.45, 0.25], [1.35, 0.6]], arms: [[-0.4, 0.2], [-0.6, 0.3]] }; }

  // ---- people ------------------------------------------------------------------------
  const MOVING = { run: [0.024, 0.032], limp: [0.011, 0.015], crawl: [0.0035, 0.005] };
  function make(type, x) {
    const sp = MOVING[type];
    return { type, x, v: sp ? rand(sp[0], sp[1]) : 0, s: rand(0.88, 1.08), ph: rand(0, TAU), t0: rand(0, 5000),
      face: 1, react: null, hr: Math.round(rand(186, 214)) };
  }
  function build() {
    const narrow = W < 700, xmin = W * (narrow ? 0.3 : 0.46), xmax = W - 20 * k;
    const still = ['knees', 'pulse', 'puke'].sort(() => Math.random() - .5);
    const roster = narrow ? ['run', still[0], 'limp'] : ['run', 'run', 'limp', 'crawl', still[0], still[1]];
    const n = roster.length;
    people = roster.map((type, i) => make(type, xmin + (xmax - xmin) * (i + 0.5) / n + rand(-12, 12) * k));
    people.sort((a, b) => (a.type === 'puke') - (b.type === 'puke'));      // the roadside one sits a bit behind
  }

  function basePose(p, t) {
    switch (p.type) {
      case 'run': return runPose(p.ph, 0.16, false);
      case 'limp': return runPose(p.ph, 0.1, true);
      case 'knees': return kneesPose(t + p.t0);
      case 'puke': return pukePose(t + p.t0);
      case 'pulse': return pulsePose(t + p.t0);
      case 'crawl': return crawlPose(t + p.t0);
    }
  }
  function poseOf(p, t) {
    let J = joints(basePose(p, t));
    if (!p.react) return J;
    const r = p.react, e = t - r.at;
    const tgt = r.kind === 'fall' ? joints(pronePose()) : r.kind === 'sit' ? joints(sitPose()) : null;
    if (r.kind === 'dizzy') {
      // wobble around the feet
      const w = Math.sin(e / 140) * 0.22 * (1 - ease((e - 1600) / 600));
      const rot = q => { const x = q[0], y = q[1]; return [x * Math.cos(w) - y * Math.sin(w), x * Math.sin(w) + y * Math.cos(w)]; };
      J = { hip: rot(J.hip), neck: rot(J.neck), head: rot(J.head), sh: rot(J.sh), legs: J.legs.map(l => l.map(rot)), arms: J.arms.map(a => a.map(rot)) };
      return J;
    }
    const down = ease(e / (r.kind === 'fall' ? 320 : 600)), up = ease((e - r.hold) / 700);
    return mixJ(J, tgt, down * (1 - up));
  }

  // ---- update & draw --------------------------------------------------------------------
  function react(p, t) {
    if (p.react) return;
    const kinds = p.type === 'crawl' ? ['dizzy', 'fall'] : ['fall', 'fall', 'sit', 'dizzy'];
    const kind = kinds[(Math.random() * kinds.length) | 0];
    p.react = { kind, at: t, hold: kind === 'dizzy' ? 2200 : rand(2200, 3200) };
    if (kind === 'fall') fx.push({ kind: 'thud', x: p.x + 14 * k * p.s, y: ground, t0: t + 300 });
  }

  function step(t, dt) {
    for (const p of people) {
      if (p.react && t - p.react.at > p.react.hold + 800) p.react = null;
      const stopped = p.react && p.react.kind !== 'dizzy';
      if (p.v && !stopped) {
        p.x += p.v * dt * k * (p.type === 'limp' ? (Math.sin(p.ph) > 0 ? 1.35 : 0.65) : 1);
        p.ph += dt * (p.type === 'run' ? 0.0105 : p.type === 'limp' ? 0.0062 : 0) ;
        if (p.x > W + 40 * k) p.x = W * (W < 700 ? 0.3 : 0.44) - 30 * k;
      }
      // breath puffs, drops, heartbeat
      if (p.type === 'knees' && !p.react && Math.random() < dt / 700) fx.push({ kind: 'puff', p, t0: t });
      if (p.type === 'puke' && !p.react && Math.sin((t + p.t0) / 520) > 0.97 && Math.random() < dt / 60) fx.push({ kind: 'drop', p, t0: t, vx: rand(-0.01, 0.02), vy: rand(0, 0.02) });
      if ((p.type === 'run' || p.type === 'limp') && !p.react && Math.random() < dt / 2600) fx.push({ kind: 'sweat', p, t0: t, vx: rand(-0.03, -0.01), vy: rand(-0.05, -0.02) });
    }
    fx = fx.filter(f => t - f.t0 < 1400);
  }

  function limb(a, b, w) { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
  function drawFigure(p, t) {
    const J = poseOf(p, t), sc = k * p.s;
    ctx.save(); ctx.translate(p.x, ground - (p.type === 'puke' ? 4 * k : 0)); ctx.scale(sc * p.face, sc);
    ctx.strokeStyle = colors.body; ctx.fillStyle = colors.body; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // far limbs slightly lighter
    ctx.globalAlpha = 0.72;
    limb(J.hip, J.legs[1][0], 6); limb(J.legs[1][0], J.legs[1][1], 5.2);
    limb(J.sh, J.arms[1][0], 4.6); limb(J.arms[1][0], J.arms[1][1], 4);
    ctx.globalAlpha = 1;
    limb(J.hip, J.sh, 10);
    ctx.beginPath(); ctx.arc(J.head[0], J.head[1], L.head, 0, TAU); ctx.fill();
    limb(J.hip, J.legs[0][0], 6.4); limb(J.legs[0][0], J.legs[0][1], 5.4);
    limb(J.sh, J.arms[0][0], 4.8); limb(J.arms[0][0], J.arms[0][1], 4.2);
    // race bib
    ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.55;
    const bx = lerp(J.hip[0], J.sh[0], 0.55), by = lerp(J.hip[1], J.sh[1], 0.55);
    ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.atan2(J.sh[1] - J.hip[1], J.sh[0] - J.hip[0]) + Math.PI / 2); ctx.fillRect(-3.2, -2.6, 6.4, 5.2); ctx.restore();
    ctx.restore();
    p.box = { x: p.x - 22 * sc, y: ground - 62 * sc, w: 44 * sc, h: 64 * sc };
    return J;
  }

  function drawScene(t) {
    ctx.clearRect(0, 0, W, H);
    const x0 = W * (W < 700 ? 0.26 : 0.42);
    // road
    ctx.strokeStyle = colors.muted; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x0, ground + 0.5); ctx.lineTo(W, ground + 0.5); ctx.stroke();
    ctx.setLineDash([14 * k, 12 * k]); ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.moveTo(x0, ground + 14 * k); ctx.lineTo(W, ground + 14 * k); ctx.stroke(); ctx.setLineDash([]);
    // the kilometre sign
    const sx = W - 46 * k, sy = ground;
    ctx.globalAlpha = 0.6; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 52 * k); ctx.stroke();
    ctx.fillStyle = colors.muted; ctx.globalAlpha = 0.18; ctx.fillRect(sx - 15 * k, sy - 70 * k, 30 * k, 19 * k);
    ctx.globalAlpha = 0.8; ctx.font = `600 ${Math.round(10 * k)}px ` + cssVar('--mono'); ctx.textAlign = 'center';
    ctx.fillText('KM 41', sx, sy - 57 * k);
    ctx.globalAlpha = 1;

    for (const p of people) {
      const J = drawFigure(p, t), sc = k * p.s;
      // pulse readout over the pulse checker
      if (p.type === 'pulse' && !p.react) {
        const beat = ((t + p.t0) % 300) < 90;
        ctx.fillStyle = colors.red; ctx.globalAlpha = beat ? 0.95 : 0.6; ctx.textAlign = 'left';
        ctx.font = `600 ${Math.round(10 * k)}px ` + cssVar('--mono');
        ctx.fillText('♥ ' + p.hr, p.x + 10 * sc, ground - 66 * sc); ctx.globalAlpha = 1;
      }
      if (p.react && p.react.kind === 'dizzy') {           // stars around the head
        const hx = p.x + J.head[0] * sc * p.face, hy = ground + J.head[1] * sc;
        ctx.fillStyle = '#f5a524';
        for (let i = 0; i < 3; i++) { const a = (t - p.react.at) / 260 + i * TAU / 3; ctx.font = `${Math.round(9 * k)}px sans-serif`; ctx.fillText('✦', hx + Math.cos(a) * 11 * sc, hy - 9 * sc + Math.sin(a) * 3.5 * sc); }
      }
      p.headXY = [p.x + J.head[0] * sc * p.face, ground + J.head[1] * sc];
    }
    // particles
    for (const f of fx) {
      const e = t - f.t0; if (e < 0) continue;
      const a = 1 - e / 1400;
      if (f.kind === 'puff' && f.p.headXY) {
        ctx.strokeStyle = colors.muted; ctx.globalAlpha = a * 0.6; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(f.p.headXY[0] + (6 + e / 70) * k, f.p.headXY[1] + 4 * k - e / 120 * k, (1.5 + e / 300) * k, 0, TAU); ctx.stroke();
      } else if (f.kind === 'drop' && f.p.headXY) {
        const y = f.p.headXY[1] + 4 * k + (f.vy * e + 0.00012 * e * e) * k;
        if (y < ground - 2) { ctx.fillStyle = '#9ab04a'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(f.p.headXY[0] + (3 + f.vx * e) * k, y, 1.4 * k, 0, TAU); ctx.fill(); }
      } else if (f.kind === 'sweat' && f.p.headXY) {
        ctx.fillStyle = '#7fb3ff'; ctx.globalAlpha = a * 0.7;
        ctx.beginPath(); ctx.arc(f.p.headXY[0] + f.vx * e * k * 6, f.p.headXY[1] + (f.vy * e + 0.0001 * e * e) * k * 6, 1.3 * k, 0, TAU); ctx.fill();
      } else if (f.kind === 'thud') {
        ctx.strokeStyle = colors.muted; ctx.globalAlpha = a * 0.7; ctx.lineWidth = 1;
        for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(f.x + d * (8 + e / 40) * k, f.y - 2); ctx.lineTo(f.x + d * (14 + e / 30) * k, f.y - (6 + e / 120) * k); ctx.stroke(); }
      }
    }
    ctx.globalAlpha = 1;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
    canvas.width = Math.max(1, W * dpr); canvas.height = Math.max(1, H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // the road runs along the bottom of the header, under the title; figures are sized to the room left
    const h1 = host.querySelector('h1'), below = h1 ? H - (h1.getBoundingClientRect().bottom - r.top) : H * 0.4;
    k = Math.max(0.6, Math.min(1.35, (below - 26) / 66));
    ground = H - 18 * k;
    readColors(); build();
  }

  // ---- clicks ----------------------------------------------------------------------------
  const hit = e => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    return people.find(p => p.box && x > p.box.x - 6 && x < p.box.x + p.box.w + 6 && y > p.box.y - 6 && y < p.box.y + p.box.h + 6);
  };
  host.addEventListener('click', e => { if (e.target.closest('a, button')) return; const p = hit(e); if (p) { react(p, performance.now() - now0); if (reduce) drawScene(performance.now() - now0); } });
  host.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') host.style.cursor = hit(e) ? 'pointer' : ''; }, { passive: true });

  function frame(now) {
    requestAnimationFrame(frame);
    if (!W || !visible || document.hidden) { last = now; return; }
    const dt = Math.min(60, now - last); last = now;
    const t = now - now0;
    step(t, dt);
    acc += dt; if (acc < 30) return; acc = 0;
    drawScene(t);
  }

  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(box);
  new ResizeObserver(() => { const r = canvas.getBoundingClientRect(); if (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) resize(); }).observe(box);
  document.addEventListener('themechange', readColors);
  now0 = performance.now();
  resize();
  if (reduce) drawScene(0);
  else requestAnimationFrame(n => { last = n; frame(n); });
})();
