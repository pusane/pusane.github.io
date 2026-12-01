/* The portrait on the home page goes through a noisy channel now and then.
   Every 10–15 s a burst error hits a run of 12×12 blocks (in raster order, as a
   burst would): salt-and-pepper noise, colour shifts, displaced blocks.
   An LDPC decoder then cleans it up over a few iterations, with a small
   readout of the iteration count and the bit error rate. Now and then one
   block refuses to converge — an error floor — until a retransmission
   fixes it. A click on the photo sends a burst at once.
   The <img> stays in place; a canvas on top is only drawn during an event. */
(function () {
  const fig = document.querySelector('.portrait');
  const img = fig && fig.querySelector('img');
  if (!img || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const B = 12;                                  // block size in image pixels (larger than JPEG's 8 so it reads on screen)
  let W = 0, H = 0, cols = 0, rows = 0, ctx = null, orig = null, canvas = null, label = null;
  let busy = false, timer = 0;

  function setup() {
    W = img.naturalWidth; H = img.naturalHeight; if (!W || !H) return false;
    cols = Math.ceil(W / B); rows = Math.ceil(H / B);
    canvas = document.createElement('canvas'); canvas.className = 'fx'; canvas.width = W; canvas.height = H;
    canvas.setAttribute('aria-hidden', 'true');
    label = document.createElement('div'); label.className = 'fx-label'; label.setAttribute('aria-hidden', 'true');
    fig.append(canvas, label);
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    try { ctx.drawImage(img, 0, 0, W, H); orig = ctx.getImageData(0, 0, W, H); } catch (e) { return false; }
    ctx.clearRect(0, 0, W, H);
    return true;
  }

  const rand = (a, b) => a + Math.random() * (b - a);
  const say = (txt, cls) => { label.textContent = txt; label.className = 'fx-label on' + (cls ? ' ' + cls : ''); };
  const hush = () => { label.className = 'fx-label'; };

  // one corrupted version of block (bx, by), by a randomly chosen mechanism
  function corrupt(bx, by, kind) {
    const w = Math.min(B, W - bx * B), h = Math.min(B, H - by * B);
    const out = ctx.createImageData(w, h), d = out.data, o = orig.data;
    const sx = kind === 'shift' ? Math.round(rand(-3, 3)) * B : 0, sy = kind === 'shift' ? Math.round(rand(-2, 2)) * B : 0;
    const tint = [rand(-90, 90), rand(-90, 90), rand(-90, 90)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = bx * B + x, Y = by * B + y, q = (y * w + x) * 4;
      let p = (Y * W + X) * 4;
      if (kind === 'shift') { const X2 = Math.min(W - 1, Math.max(0, X + sx)), Y2 = Math.min(H - 1, Math.max(0, Y + sy)); p = (Y2 * W + X2) * 4; }
      let r = o[p], g = o[p + 1], b = o[p + 2];
      if (kind === 'noise') { const n = Math.random(); if (n < .28) r = g = b = 0; else if (n < .56) r = g = b = 255; else { r += rand(-60, 60); g += rand(-60, 60); b += rand(-60, 60); } }
      else if (kind === 'tint') { r += tint[0]; g += tint[1]; b += tint[2]; }
      else if (kind === 'flip') { r = 255 - r; g = 255 - g; b = 255 - b; }   // inverted bits
      d[q] = r; d[q + 1] = g; d[q + 2] = b; d[q + 3] = 255;
    }
    return out;
  }

  function burst() {
    if (busy || !ctx) return;
    busy = true; clearTimeout(timer);
    // a burst is contiguous in transmission order: a run of blocks along the rows,
    // sometimes followed by a second, shorter one
    const hits = new Map(), add = (start, len) => { for (let k = 0; k < len; k++) { const i = (start + k) % (cols * rows); hits.set(i, true); } };
    const total = cols * rows, len = Math.round(rand(9, 22));
    const start = Math.floor(rand(cols * 2, total - len - cols * 2));
    add(start, len);
    if (Math.random() < .5) add(start + len + Math.round(rand(cols, cols * 4)), Math.round(rand(4, 9)));
    const kinds = ['noise', 'noise', 'tint', 'shift', 'flip'];
    const blocks = [...hits.keys()].map(i => {
      const bx = i % cols, by = (i / cols) | 0;
      return { bx, by, data: corrupt(bx, by, kinds[(Math.random() * kinds.length) | 0]), fixed: false };
    });
    const nbits = W * H * 24, berOf = () => blocks.filter(b => !b.fixed).length * B * B * 24 * 0.5 / nbits;
    const floor = Math.random() < 0.18;                       // an error floor, now and then
    const stubborn = floor ? blocks[(Math.random() * blocks.length) | 0] : null;

    const paint = () => {
      ctx.putImageData(orig, 0, 0);
      for (const b of blocks) if (!b.fixed) ctx.putImageData(b.data, b.bx * B, b.by * B);
    };
    paint(); canvas.classList.add('on');
    say('BURST · ' + blocks.length + ' blocks · BER ' + berOf().toExponential(1), 'err');

    // belief-propagation style clean-up: most blocks in the first iterations, the rest later
    const share = [0, .45, .75, .92, 1];
    let it = 0;
    const iterate = () => {
      it++;
      const want = Math.round(blocks.length * share[Math.min(it, share.length - 1)]);
      let done = blocks.filter(b => b.fixed).length;
      for (const b of blocks.slice().sort(() => Math.random() - .5)) {
        if (done >= want) break;
        if (b === stubborn || b.fixed) continue;
        b.fixed = true; done++;
      }
      paint();
      const left = blocks.filter(b => !b.fixed).length;
      if (left === 0) { say('LDPC · iter ' + it + ' · BER 0 ✓', 'ok'); return finish(1100); }
      if (stubborn && left === 1 && it >= 4) {
        say('iter 50 · stuck · error floor', 'err');
        return setTimeout(() => { stubborn.fixed = true; paint(); say('ARQ · retransmitted ✓', 'ok'); finish(1100); }, 1500);
      }
      say('LDPC · iter ' + it + ' · BER ' + berOf().toExponential(1));
      setTimeout(iterate, 300);
    };
    setTimeout(iterate, 650);
  }

  function finish(ms) {
    setTimeout(() => {
      canvas.classList.remove('on'); hush();
      setTimeout(() => { ctx.clearRect(0, 0, W, H); busy = false; schedule(); }, 400);
    }, ms);
  }
  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(() => (document.hidden ? schedule(3000) : burst()), ms || rand(10000, 15000));
  }

  function start() {
    if (!setup()) return;
    fig.addEventListener('click', burst);
    fig.style.cursor = 'pointer';
    schedule(3500);
  }
  if (img.complete && img.naturalWidth) start(); else img.addEventListener('load', start, { once: true });
})();
