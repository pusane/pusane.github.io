// Seven bits form a Hamming (7,4) codeword. A cat peeks out, flips one with its paw and ducks;
// the decoder then works out the syndrome and corrects the bit. Clicking a bit calls the cat there.
(function () {
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const ramp = (t, a, b) => ease((t - a) / (b - a));
  const mix = (a, b, t) => a + (b - a) * t;
  const FONT = '"JetBrains Mono", ui-monospace, Menlo, monospace';

  function fit(cv) {
    const d = Math.min(devicePixelRatio || 1, 3), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    return { c, w, h };
  }
  // a digit that spins about its vertical axis: p 0..1 goes from `a` to `b` in three half turns
  function digit(c, x, base, size, a, b, p, color) {
    const ang = (1 - Math.pow(1 - clamp(p), 2.4)) * Math.PI * 3, k = Math.cos(ang);
    c.save(); c.translate(x, base - Math.sin(clamp(p) * Math.PI) * size * .18);
    c.rotate(Math.sin(clamp(p) * Math.PI * 4) * .16 * (1 - clamp(p)));
    c.scale(Math.max(.05, Math.abs(k)), 1);
    c.font = `500 ${size}px ${FONT}`; c.textAlign = 'center'; c.fillStyle = color; c.fillText(k > 0 ? a : b, 0, 0); c.restore();
  }

  // ---- the cat: seen from the front, origin on the edge it hides behind ------
  // The bit is on its left at -o.reach. up 0..1 how far it is out, look -1..1 / -1..1 where the eyes point.
  function cat(c, o) {
    const { ink, paper, acc } = o, hy = 18 - o.up * 28, f = o.look[0] * 1.3;
    c.fillStyle = c.strokeStyle = ink; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.ellipse(0, hy + 17, 12.5, 11, 0, 0, 7); c.fill();
    c.save(); c.translate(0, hy + 4); c.rotate(o.tilt); c.translate(0, -4);
    for (const s of [-1, 1]) {
      c.save(); c.translate(s * 6.4 - f * .3, -5); c.rotate(s * -.16 * o.flat + (s > 0 ? o.twitch : 0)); c.scale(1, 1 - .22 * o.flat);
      c.fillStyle = ink; c.beginPath(); c.moveTo(s * -4.6, -2.6); c.quadraticCurveTo(s, -7, s * 2.9, -10.4); c.quadraticCurveTo(s * 4.9, -5, s * 3.6, 2.5); c.closePath(); c.fill();
      c.fillStyle = paper; c.globalAlpha = .28; c.beginPath(); c.moveTo(s * -1.2, -3); c.lineTo(s * 2.2, -7.2); c.lineTo(s * 2.5, -.8); c.closePath(); c.fill(); c.restore();
    }
    c.fillStyle = ink; c.beginPath(); c.ellipse(0, 0, 11.4, 9.3, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, 3.4, 9.9, 6.5, 0, 0, 7); c.fill();
    for (const s of [-1, 1]) {
      const ex = s * 4.6 + f, ey = -.6 + o.look[1] * .5, open = 1 - o.blink;
      if (open < .25) { c.strokeStyle = paper; c.lineWidth = 1.1; c.beginPath(); c.arc(ex, ey - 1, 2.2, .3, Math.PI - .3); c.stroke(); continue; }
      const e = (y, rx, ry, col, x = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex + x, ey + y, rx, ry * open, 0, 0, 7); c.fill(); };
      e(0, 3.1, 3.1, paper); e(0, 2.55, 2.55, acc); e(o.look[1] * .7, o.pupil, 1.75, paper, o.look[0] * 1.1);
    }
    c.fillStyle = paper; c.beginPath(); c.moveTo(f - 1.2, 3); c.lineTo(f + 1.2, 3); c.lineTo(f, 4.3); c.fill();
    c.strokeStyle = paper; c.lineWidth = .7; c.beginPath(); for (const s of [-1, 1]) { c.moveTo(f, 4.3); c.quadraticCurveTo(f + s * .4, 6, f + s * 2, 5.7); } c.stroke();
    c.restore();
    if (o.paw <= 0) return;
    const px = -o.reach + mix(6.5, .5, o.swing), py = mix(9, mix(-25, -8, o.swing), o.paw);
    c.strokeStyle = ink; c.lineWidth = 6; c.beginPath(); c.moveTo(-9, 9); c.quadraticCurveTo(-13, mix(6, -15, o.paw), px + 1, py + 1); c.stroke();
    c.save(); c.translate(px, py); c.rotate(mix(-.15, -.95, o.swing)); c.fillStyle = ink; c.beginPath(); c.ellipse(0, 0, 4.7, 4.3, 0, 0, 7); c.fill();
    c.strokeStyle = paper; c.lineWidth = .7; c.beginPath(); c.moveTo(-1.5, -4); c.lineTo(-1.2, -1.9); c.moveTo(1.5, -4); c.lineTo(1.2, -1.9); c.stroke(); c.restore();
  }

  const TR = document.documentElement.lang === 'tr';
  function codeword() { // Hamming (7,4), parity bits at positions 1, 2 and 4; never all 0 or all 1
    const v = 1 + Math.floor(Math.random() * 14), [a, b, e, f] = [v >> 3 & 1, v >> 2 & 1, v >> 1 & 1, v & 1];
    return [a ^ b ^ f, a ^ e ^ f, a, b ^ e ^ f, b, e, f];
  }
  const syndrome = w => w.reduce((s, b, i) => b ? s ^ (i + 1) : s, 0);
  // seconds: ears, eyes over the edge looking about, head up, swat, a guilty glance at the decoder, gone
  const HIT = 2.75, DET = HIT + .8, GONE = HIT + 1.75, FIX = DET + 2.2, END = FIX + 2.6;
  const plan = (L, word, n) => ({ L, word: word || codeword(), n: n || 1 + Math.floor(Math.random() * 7), hit: HIT, det: DET, gone: GONE, fix: FIX, end: END, duck: 1 });
  function scene(cv, t, P, wake, hop) { // wake 0..1: how lit the bits are; hop: whether they bounce as they light up
    const { c, w, h } = fit(cv), L = P.L, k = L.k, g = h - 1, ink = css('--ink'), soft = css('--ink-2'), acc = css('--accent'), red = '#e5484d';
    const z = syndrome(P.word.map((b, i) => i === P.n - 1 ? 1 - b : b));
    P.word.forEach((b, i) => {
      if (i !== P.n - 1 || t <= P.hit) {
        const e = ramp(wake, i * .07, i * .07 + .55);
        c.globalAlpha = mix(.36, 1, e); digit(c, L.xs[i], g - L.lift - (hop ? Math.sin(e * Math.PI) * L.size * .22 : 0), L.size, b, b, 0, soft); c.globalAlpha = 1; return;
      }
      if (t < P.fix) digit(c, L.xs[i], g - L.lift, L.size, b, 1 - b, (t - P.hit) / .6, red);
      else digit(c, L.xs[i], g - L.lift, L.size, 1 - b, b, (t - P.fix) / .6, t < P.fix + 2.4 ? acc : soft);
    });
    const say = (s, col, a, b) => { c.globalAlpha = clamp(Math.min((t - a) / .2, (b - t) / .3)); c.font = `400 11px ${FONT}`; c.textAlign = L.side; c.fillStyle = col; c.fillText(s, L.say, g - L.lift - 1); c.globalAlpha = 1; };
    const s3 = z.toString(2).padStart(3, '0');
    if (t > P.det && t < P.fix) say(TR ? `sendrom ${s3} → ${P.n}. bit${L.room > 190 ? ' hatalı' : ''}` : `syndrome ${s3} → bit ${P.n}${L.room > 215 ? ' in error' : ''}`, red, P.det, P.fix);
    if (t >= P.fix && t < P.end) say(TR ? `${P.n}. bit düzeltildi` : `bit ${P.n} corrected`, acc, P.fix, P.end);
    if (t <= 0 || t >= P.gone) return;

    const go = (...k) => { let v = k[0]; for (let i = 1; i < k.length; i += 3) v = mix(v, k[i + 2], ramp(t, k[i], k[i + 1])); return v; };
    const side = L.flip && P.n > 4 ? -1 : 1; // drawn mirrored when it stands left of the bit
    c.save(); c.translate(L.xs[P.n - 1] + side * L.reach * k, g); c.scale(k * side, k);
    cat(c, { ink, paper: css('--paper'), acc, reach: L.reach,
      up: P.duck * go(0, 0, .28, .42, .5, .75, .8, 1.75, 1.95, 1, P.hit + 1.4, P.gone, -.1),
      look: [go(0, .8, .92, -1, 1.2, 1.35, 1, 1.68, 1.85, -.9, P.det + .02, P.det + .14, side > 0 ? -1 : 1, P.det + .4, P.det + .5, 0),
        go(-.2, 1.68, 1.85, .7, P.det + .02, P.det + .14, -.1)],
      pupil: go(.7, 1.68, 1.95, 1.45, P.det, P.det + .12, .55),
      tilt: go(0, 1.8, 2.05, -.12, P.hit + .1, P.hit + .3, -.2, P.det, P.det + .15, 0), flat: go(0, P.det, P.det + .15, 1),
      twitch: Math.sin(clamp((t - .38) / .22) * Math.PI) * .16, blink: Math.max(...[1.52, P.hit + .5].map(b => 1 - clamp(Math.abs(t - b) / .08))),
      paw: go(0, P.hit - .6, P.hit - .2, 1, P.hit + .25, P.hit + .5, 0), swing: ramp(t, P.hit - .1, P.hit + .04) });
    c.restore();
  }

  function stage(host, name, layout) {
    const cv = document.createElement('canvas'), strip = document.createElement('div');
    cv.className = `bits-cv ${name}`; strip.className = `bits-hit ${name}`; cv.setAttribute('aria-hidden', 'true'); strip.setAttribute('aria-hidden', 'true');
    host.append(cv, strip);
    const hits = [1, 2, 3, 4, 5, 6, 7].map(n => { const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.addEventListener('click', () => call(n)); strip.append(b); return b; });
    let L = null, P = null, word = codeword(), t0 = 0, next = 0, quit = 0, wake = 0, hover = false, raf = 0, last = 0;

    const awake = () => hover || !!P;
    const draw = (t, p) => L ? scene(cv, t, p || plan(L, word, 1), wake, awake() && !still) : fit(cv);
    function start(n, lead) { P = plan(L, word, n); t0 = performance.now() + lead * 1000; next = quit = 0; run(); }
    function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    function tick(now) {
      raf = 0; const goal = awake() ? 1 : 0, dt = Math.min(.2, (now - last) / 1000); last = now;
      wake = still ? goal : goal ? Math.min(1, wake + dt / .5) : Math.max(0, wake - dt / .8);
      let t = (now - t0) / 1000;
      if (P && quit) { // called elsewhere before the swat: duck, then come up at the new bit
        P.duck = 1 - ramp(now, quit, quit + 200); t = P.frozen;
        if (now >= quit + 200) { start(next, .05); t = -.05; }
      } else if (P && next && t > P.gone && t < P.fix) { t0 = now - P.fix * 1000; t = P.fix; } // correct at once if another call waits
      else if (P && next && t > P.fix + .7) { start(next, 0); t = 0; }
      else if (P && t >= P.end) P = null;
      draw(P ? t : 0, P);
      if (P || wake !== (awake() ? 1 : 0)) run();
    }
    function call(n) { // a click on bit n
      if (still || !L) return;
      if (!P) return start(n, wake > .5 ? .1 : .4);
      const t = (performance.now() - t0) / 1000;
      if (quit) next = n;
      else if (t < P.hit - .6) { if (n !== P.n) { next = n; P.frozen = t; quit = performance.now(); } }
      else next = n;
    }
    function place() {
      L = layout(); strip.style.display = L ? '' : 'none';
      if (L) {
        strip.style.left = L.xs[0] - L.hit / 2 + 'px'; strip.style.width = L.xs[6] - L.xs[0] + L.hit + 'px';
        // each target reaches halfway to its neighbours, so a click near a bit counts
        const edge = i => i < 0 ? L.xs[0] - L.hit / 2 : i > 5 ? L.xs[6] + L.hit / 2 : (L.xs[i] + L.xs[i + 1]) / 2;
        hits.forEach((b, i) => { b.style.left = edge(i - 1) - edge(-1) + 'px'; b.style.width = edge(i) - edge(i - 1) + 'px'; });
        if (P) P.L = L;
      } else { P = null; hover = false; }
      if (!raf) draw(0);
    }
    strip.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hover = true; run(); } });
    strip.addEventListener('pointerleave', () => { hover = false; run(); });
    addEventListener('resize', place);
    new MutationObserver(() => { if (!raf) draw(0); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    place(); document.fonts.ready.then(place);
    // unprompted visit: the bits light up first, then the cat comes
    return { cv, call, visit: () => { if (L && !P && !still && !document.hidden) start(0, .9); }, state: () => ({ n: P && P.n, t: P && (performance.now() - t0) / 1000, wake, word }) };
  }

  const collapsed = () => getComputedStyle(document.querySelector('.nav')).position === 'fixed';
  // wide screens: one bit under each of the seven menu items
  const menu = stage(document.querySelector('.site-header'), 'in-menu', () => {
    const r = [...document.querySelectorAll('.nav a')].map(a => a.getBoundingClientRect());
    if (r.length !== 7 || collapsed()) return null;
    const b = document.querySelector('.brand').getBoundingClientRect();
    return { xs: r.map(q => q.left + q.width / 2), k: 1.08, size: 13, lift: 3, reach: 21, hit: 48, side: 'left', say: b.left, room: r[0].left - b.left - 10 };
  });
  // small screens, where the menu is collapsed: on the top edge of the footer
  const foot = stage(document.querySelector('.site-footer'), 'on-footer', () => {
    if (!collapsed()) return null;
    const e = document.querySelector('.site-footer .wrap'), right = e.getBoundingClientRect().right - parseFloat(getComputedStyle(e).paddingRight), xs = [0, 1, 2, 3, 4, 5, 6].map(i => right - 9 - (6 - i) * 25);
    return { xs, k: 1.5, size: 21, lift: 2, reach: 21, hit: 25, flip: true, side: 'right', say: xs[0] - 22, room: xs[0] - 30 };
  });
  window.BitCat = { menu, foot };
  if (still) return;
  setTimeout(function again() { menu.visit(); setTimeout(again, 25000 + Math.random() * 15000); }, 2500);
  new IntersectionObserver(es => { if (es[es.length - 1].isIntersecting) foot.visit(); }, { threshold: .9 }).observe(foot.cv);
})();
