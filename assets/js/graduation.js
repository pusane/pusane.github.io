/* Header scene for the genealogy page: two silhouettes graduate each other, forever.
   One hands the other a diploma and shakes hands; then the giver puts on a
   mortarboard, the new graduate takes theirs off, and the diploma goes back
   the other way. Each half of the loop swaps the roles — every advisor was
   once a student.
   Figures use the same simple skeleton as the marathon page: hand positions
   are keyframed and the arms follow by two-bone IK. */
(function () {
  const box = document.querySelector('[data-graduation]');
  if (!box) return;
  const canvas = box.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const host = box.closest('.page-hero, .hero') || box.parentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2, HALF = 7000;            // ms for one handover (a full loop is two)

  let W = 0, H = 0, dpr = 1, k = 1, ground = 0, colors = {}, visible = true, last = 0, acc = 0, t0 = 0;
  let X = [0, 0], confetti = [];
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

  function readColors() {
    const dark = document.documentElement.dataset.theme === 'dark';
    colors = { body: dark ? '#7b8494' : '#3a4250', muted: cssVar('--muted'), accent: cssVar('--accent'), cap: '#111', paper: dark ? '#e9e4d6' : '#f6f1e3' };
  }

  // ---- skeleton (local units, +x points towards the other person, y down, feet at 0) ----
  const L = { thigh: 17, shin: 17, torso: 23, upper: 13, fore: 12, head: 6.2 };
  const HIP = [0, -33], SH = [0, -53], HEAD = [0.6, -62.5];
  function ik(a, b, l1, l2, up) {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - 1e-3);
    const base = Math.atan2(dy, dx), c = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const ang = base + (up ? -c : c);
    return [a[0] + Math.cos(ang) * l1, a[1] + Math.sin(ang) * l1];
  }

  // keyframed tracks: [[time, x, y], ...] in local units; MID is replaced by the meeting point
  const REST_F = [5, -31], REST_B = [-4, -31], CHEST = [7, -44], HEADTOP = [1, -75];
  function track(keys, t) {
    if (t <= keys[0][0]) return [keys[0][1], keys[0][2]];
    for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
      const [ta, xa, ya] = keys[i - 1], [tb, xb, yb] = keys[i], e = ease((t - ta) / (tb - ta));
      return [lerp(xa, xb, e), lerp(ya, yb, e)];
    }
    const z = keys[keys.length - 1]; return [z[1], z[2]];
  }
  // giver: diploma in the front hand, reaches out, shakes hands, then puts a cap on
  const giverF = m => [[0, ...CHEST], [1100, ...CHEST], [1900, m - 3, -45], [2300, m - 3, -45], [2650, m - 1, -42], [3850, m - 1, -42], [4400, ...REST_F], [HALF, ...REST_F]];
  const giverB = () => [[0, ...REST_B], [4300, ...REST_B], [4700, -6, -40], [5250, ...HEADTOP], [5500, ...HEADTOP], [6000, ...REST_B], [HALF, ...REST_B]];
  // receiver: takes the diploma, moves it to the other hand, shakes, waves it, takes the cap off,
  // and ends holding the diploma in front, ready to give it back
  const recvF = m => [[0, ...REST_F], [1500, ...REST_F], [1950, m - 3, -44], [2250, m - 3, -44], [2450, 6, -45], [2650, m - 1, -42], [3850, m - 1, -42], [4300, ...REST_F],
                      [4700, ...REST_F], [5150, ...HEADTOP], [5350, ...HEADTOP], [5900, 9, -33], [6300, 9, -33], [6600, ...CHEST], [HALF, ...CHEST]];
  const recvB = () => [[0, ...REST_B], [2250, ...REST_B], [2450, 5, -45], [3850, 4, -46], [4150, -1, -82], [4450, -1, -82], [4750, 4, -46], [6350, 4, -46], [6600, 6, -44], [HALF, ...REST_B]];

  // state of one half-cycle as a function of time: hands, who holds what, caps
  function scene(t, mid) {
    const g = { f: track(giverF(mid), t), b: track(giverB(), t) };
    const r = { f: track(recvF(mid), t), b: track(recvB(), t) };
    if (t > 2650 && t < 3850) { const s = Math.sin((t - 2650) / 85) * 2.2 * (1 - ease((t - 3500) / 350)); g.f[1] += s; r.f[1] += s; }   // handshake
    // diploma: giver front → receiver front (2150) → receiver back (2450) → receiver front (6500)
    const dip = t < 2150 ? ['g', 'f'] : t < 2450 ? ['r', 'f'] : t < 6500 ? ['r', 'b'] : ['r', 'f'];
    // caps: receiver's is on until 5250, then in hand, then gone; giver's appears in hand at 4400 and is on from 5300
    const gCap = t < 4400 ? null : t < 5300 ? { where: 'b', a: ease((t - 4400) / 300) } : { where: 'head', a: 1 };
    const rCap = t < 5250 ? { where: 'head', a: 1 } : t < 6400 ? { where: 'f', a: 1 - ease((t - 6000) / 400) } : null;
    const lean = Math.max(ease((t - 1500) / 400) * (1 - ease((t - 3900) / 400)), 0) * 0.12;
    return { g, r, dip, gCap, rCap, lean };
  }

  // ---- drawing --------------------------------------------------------------------------------
  function figure(x, face, hands, lean, sc) {
    const toW = p => [x + face * p[0] * sc, ground + p[1] * sc];
    const hip = HIP, sh = [SH[0] + lean * 20, SH[1] + lean * 3], head = [HEAD[0] + lean * 24, HEAD[1] + lean * 4];
    const legs = [[[2.5, -16.5], [3, 0]], [[-2.5, -16.5], [-3, 0]]];
    const fe = ik(sh, hands.f, L.upper, L.fore, false), be = ik(sh, hands.b, L.upper, L.fore, false);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = colors.body; ctx.fillStyle = colors.body;
    const seg = (a, b, w) => { const A = toW(a), B = toW(b); ctx.lineWidth = w * sc; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); };
    ctx.globalAlpha = 0.72;
    seg(hip, legs[1][0], 6); seg(legs[1][0], legs[1][1], 5.2); seg(sh, be, 4.6); seg(be, hands.b, 4);
    ctx.globalAlpha = 1;
    seg(hip, sh, 10);
    const hw = toW(head); ctx.beginPath(); ctx.arc(hw[0], hw[1], L.head * sc, 0, TAU); ctx.fill();
    seg(hip, legs[0][0], 6.4); seg(legs[0][0], legs[0][1], 5.4); seg(sh, fe, 4.8); seg(fe, hands.f, 4.2);
    ctx.restore();
    return { head: hw, f: toW(hands.f), b: toW(hands.b) };
  }
  function diploma(p, sc) {
    ctx.save(); ctx.translate(p[0], p[1] - 1 * sc); ctx.rotate(-0.35);
    ctx.fillStyle = colors.paper; ctx.strokeStyle = colors.muted; ctx.lineWidth = 0.6 * sc;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-9 * sc, -2.3 * sc, 18 * sc, 4.6 * sc, 2.3 * sc) : ctx.rect(-9 * sc, -2.3 * sc, 18 * sc, 4.6 * sc); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c8323a'; ctx.fillRect(-1.2 * sc, -2.6 * sc, 2.4 * sc, 5.2 * sc);
    ctx.restore();
  }
  function mortarboard(p, sc, a, face, onHead) {
    if (a <= 0.01) return;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(p[0], p[1] - (onHead ? 6.2 * sc : 3 * sc));
    ctx.fillStyle = colors.cap;
    ctx.fillRect(-4.6 * sc, -1 * sc, 9.2 * sc, 3.6 * sc);                       // skull cap
    ctx.beginPath(); ctx.moveTo(-10 * sc, -1.6 * sc); ctx.lineTo(0, -4.4 * sc); ctx.lineTo(10 * sc, -1.6 * sc); ctx.lineTo(0, 1.2 * sc); ctx.closePath(); ctx.fill();   // board
    ctx.strokeStyle = '#d4a72c'; ctx.lineWidth = 1 * sc; ctx.beginPath();                  // tassel
    ctx.moveTo(0, -2.2 * sc); ctx.lineTo(-face * 8 * sc, -1.8 * sc); ctx.lineTo(-face * 8.6 * sc, 4.6 * sc); ctx.stroke();
    ctx.fillStyle = '#d4a72c'; ctx.fillRect(-face * 8.6 * sc - 1 * sc, 4.2 * sc, 2 * sc, 2.4 * sc);
    ctx.restore();
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    const T = (now - t0) % (2 * HALF), half = T < HALF ? 0 : 1, t = T % HALF;
    const gi = half, ri = 1 - half;                         // figure 0 gives first, then figure 1
    const sc = k, D = (X[1] - X[0]) / sc, mid = D / 2;
    const s = scene(t, mid);
    // stage
    ctx.strokeStyle = colors.muted; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(X[0] - 40 * k, ground + 0.5); ctx.lineTo(X[1] + 40 * k, ground + 0.5); ctx.stroke(); ctx.globalAlpha = 1;
    const face = i => i === 0 ? 1 : -1;
    const hands = [], fig = [];
    hands[gi] = s.g; hands[ri] = s.r;
    for (const i of [0, 1]) fig[i] = figure(X[i], face(i), hands[i], s.lean, sc);
    // caps and the diploma on top
    const capAt = (cap, i) => cap && mortarboard(cap.where === 'head' ? fig[i].head : fig[i][cap.where], sc, cap.a, face(i), cap.where === 'head');
    capAt(s.gCap, gi); capAt(s.rCap, ri);
    const who = s.dip[0] === 'g' ? gi : ri; diploma(fig[who][s.dip[1]], sc);
    // a little confetti at the handshake
    if (t > 2700 && t < 2760 && !confetti.length) for (let i = 0; i < 18; i++)
      confetti.push({ x: (X[0] + X[1]) / 2, y: ground - 62 * k, vx: (Math.random() - .5) * 0.09, vy: -0.08 - Math.random() * 0.07, c: ['#f5a524', '#12a594', '#d6409f', '#3e63dd', '#e5484d'][i % 5], at: now });
    confetti = confetti.filter(c => now - c.at < 1500);
    for (const c of confetti) {
      const e = now - c.at; ctx.fillStyle = c.c; ctx.globalAlpha = 1 - e / 1500;
      ctx.fillRect(c.x + c.vx * e * k, c.y + (c.vy * e + 0.00018 * e * e) * k, 2.2 * k, 2.2 * k);
    }
    ctx.globalAlpha = 1;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
    canvas.width = Math.max(1, W * dpr); canvas.height = Math.max(1, H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // stand to the right of the title when there is room, otherwise underneath it
    const h1 = host.querySelector('h1'), hr = h1 ? h1.getBoundingClientRect() : null;
    const textRight = hr ? (h1.firstChild && document.createRange ? (() => { const rg = document.createRange(); rg.selectNodeContents(h1); return rg.getBoundingClientRect().right; })() : hr.right) - r.left : W * 0.5;
    const room = W - textRight - 40;
    if (room > 230) {
      k = Math.max(0.8, Math.min(1.9, H * 0.74 / 80));
      ground = H * 0.9;
      const c = textRight + 40 + room * 0.5;
      X = [c - 23 * k, c + 23 * k];
    } else {
      const below = hr ? H - (hr.bottom - r.top) : H * 0.4;
      k = Math.max(0.6, Math.min(1.35, (below - 30) / 80));
      ground = H - 14 * k;
      const c = W * 0.68;
      X = [c - 23 * k, c + 23 * k];
    }
    readColors();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!W || !visible || document.hidden) { last = now; return; }
    acc += now - last; last = now; if (acc < 30) return; acc = 0;
    draw(now);
  }

  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(box);
  new ResizeObserver(() => { const r = canvas.getBoundingClientRect(); if (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) resize(); }).observe(box);
  document.addEventListener('themechange', readColors);
  resize();
  t0 = performance.now() - 2900;                          // open on the handshake
  if (reduce) draw(t0 + 2900);
  else requestAnimationFrame(n => { last = n; frame(n); });
})();
