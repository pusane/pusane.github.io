/* Soft background of slowly cross-fading portraits.
   <div data-portraits='["a.jpg","b.jpg"]' data-blur="3">  real images (paths relative to the site root)
   <div data-portraits data-silhouettes="14" data-blur="1"> generated head-and-shoulder silhouettes, each in a
       random (slightly silly) disguise: glasses, hats, ties, moustaches. A click on the header re-rolls everyone. */
(function () {
  const box = document.querySelector('[data-portraits]');
  if (!box) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base = window.BASE || '';
  const blur = +(box.dataset.blur || 3);
  const sil = !!box.dataset.silhouettes;
  const host = box.closest('.page-hero, .hero') || box.parentElement;

  // ---- generated silhouettes -------------------------------------------------
  const COLORS = ['#e5484d', '#f5a524', '#12a594', '#3e63dd', '#d6409f', '#8e4ec6', '#30a46c', '#f76b15'];
  const isDark = () => document.documentElement.dataset.theme === 'dark';
  function rng(seed) {                       // mulberry32
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function silhouette(seed) {
    const r = rng(seed), pickOf = a => a[(r() * a.length) | 0], col = () => pickOf(COLORS);
    const f = n => +n.toFixed(1);
    const hx = 50 + (r() - .5) * 6, hy = 42 + r() * 6, rx = 15 + r() * 5, ry = 19 + r() * 5;
    const sw = 34 + r() * 12, neck = hy + ry - 2, body = isDark() ? '#7b8494' : '#3a4250';
    const ink = '#111';
    let hair = '';
    const h = r();
    if (h < .35) hair = `<ellipse cx="${f(hx)}" cy="${f(hy - ry * .45)}" rx="${f(rx * 1.12)}" ry="${f(ry * .7)}"/>`;
    else if (h < .65) hair = `<path d="M${f(hx - rx * 1.15)},${f(hy)} Q${f(hx - rx * 1.2)},${f(hy - ry * 1.25)} ${f(hx)},${f(hy - ry * 1.2)} Q${f(hx + rx * 1.2)},${f(hy - ry * 1.25)} ${f(hx + rx * 1.15)},${f(hy)} L${f(hx + rx * 1.2)},${f(hy + ry * 1.4)} L${f(hx - rx * 1.2)},${f(hy + ry * 1.4)} Z"/>`;
    const person = `<g fill="${body}">${hair}<ellipse cx="${f(hx)}" cy="${f(hy)}" rx="${f(rx)}" ry="${f(ry)}"/><rect x="${f(hx - 7)}" y="${f(neck - 4)}" width="14" height="14"/><path d="M${f(50 - sw)},126 Q${f(50 - sw + 4)},${f(neck + 16)} 50,${f(neck + 8)} Q${f(50 + sw - 4)},${f(neck + 16)} ${f(50 + sw)},126 Z"/></g>`;

    const ey = hy - ry * .08, ex = rx * .42;
    let acc = '';
    // --- neckwear
    const nw = r();
    if (nw < .45) {                                         // necktie with a collar
      const c = col(), y0 = neck + 9;
      acc += `<path d="M${f(hx - 10)},${f(y0 - 4)} L${f(hx)},${f(y0 + 3)} L${f(hx - 5)},${f(y0 + 8)} Z M${f(hx + 10)},${f(y0 - 4)} L${f(hx)},${f(y0 + 3)} L${f(hx + 5)},${f(y0 + 8)} Z" fill="#f4f4f4"/>`;
      acc += `<path d="M${f(hx - 3.5)},${f(y0)} L${f(hx + 3.5)},${f(y0)} L${f(hx + 2.6)},${f(y0 + 5)} L${f(hx - 2.6)},${f(y0 + 5)} Z M${f(hx - 2.6)},${f(y0 + 5)} L${f(hx + 2.6)},${f(y0 + 5)} L${f(hx + 6.5)},${f(y0 + 40)} L${f(hx)},${f(y0 + 47)} L${f(hx - 6.5)},${f(y0 + 40)} Z" fill="${c}"/>`;
      if (r() < .6) acc += `<path d="M${f(hx - 4)},${f(y0 + 14)} L${f(hx + 5)},${f(y0 + 9)} M${f(hx - 5)},${f(y0 + 24)} L${f(hx + 6)},${f(y0 + 18)} M${f(hx - 6)},${f(y0 + 34)} L${f(hx + 6.5)},${f(y0 + 27)}" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>`;
    } else if (nw < .8) {                                   // bow tie, sometimes with polka dots
      const c = col(), y0 = neck + 11, w = 11 + r() * 5;
      acc += `<path d="M${f(hx)},${f(y0)} L${f(hx - w)},${f(y0 - 6)} L${f(hx - w)},${f(y0 + 6)} Z M${f(hx)},${f(y0)} L${f(hx + w)},${f(y0 - 6)} L${f(hx + w)},${f(y0 + 6)} Z" fill="${c}"/><rect x="${f(hx - 2.5)}" y="${f(y0 - 3)}" width="5" height="6" rx="1.2" fill="${c}" stroke="${ink}" stroke-opacity=".35"/>`;
      if (r() < .5) acc += [[-.65, -.15], [-.4, .3], [.45, -.2], [.7, .25]].map(([a, b]) => `<circle cx="${f(hx + a * w)}" cy="${f(y0 + b * 9)}" r="1.3" fill="#fff"/>`).join('');
    }
    // --- headwear
    const hw = r(), top = hy - ry * .82;
    if (hw < .18) {                                         // top hat
      const c = col();
      acc += `<rect x="${f(hx - rx * .82)}" y="${f(top - 30)}" width="${f(rx * 1.64)}" height="31" rx="1.5" fill="${ink}"/><rect x="${f(hx - rx * .82)}" y="${f(top - 7)}" width="${f(rx * 1.64)}" height="5" fill="${c}"/><ellipse cx="${f(hx)}" cy="${f(top + 1)}" rx="${f(rx * 1.45)}" ry="3.2" fill="${ink}"/>`;
    } else if (hw < .34) {                                  // beret
      const c = col();
      acc += `<ellipse cx="${f(hx + 3)}" cy="${f(top - 2)}" rx="${f(rx * 1.18)}" ry="${f(ry * .38)}" transform="rotate(-12 ${f(hx + 3)} ${f(top - 2)})" fill="${c}"/><rect x="${f(hx + 1)}" y="${f(top - ry * .38 - 5)}" width="2.2" height="5" fill="${c}"/>`;
    } else if (hw < .5) {                                   // party hat
      const c1 = col(), c2 = col(), b = top + 3, tipx = hx + 5, tipy = top - 30;
      acc += `<path d="M${f(hx - rx * .62)},${f(b)} L${f(hx + rx * .62)},${f(b)} L${f(tipx)},${f(tipy)} Z" fill="${c1}"/>`;
      acc += [.3, .55, .78].map(k => `<path d="M${f(hx - rx * .62 + (tipx - hx + rx * .62) * k)},${f(b + (tipy - b) * k)} L${f(hx + rx * .62 + (tipx - hx - rx * .62) * k)},${f(b + (tipy - b) * k)}" stroke="${c2}" stroke-width="2.2"/>`).join('');
      acc += `<circle cx="${f(tipx)}" cy="${f(tipy)}" r="3.4" fill="${c2}"/>`;
    } else if (hw < .64) {                                  // bowler
      acc += `<path d="M${f(hx - rx * .9)},${f(top + 1)} Q${f(hx - rx * .9)},${f(top - 20)} ${f(hx)},${f(top - 20)} Q${f(hx + rx * .9)},${f(top - 20)} ${f(hx + rx * .9)},${f(top + 1)} Z" fill="${ink}"/><ellipse cx="${f(hx)}" cy="${f(top + 1.5)}" rx="${f(rx * 1.3)}" ry="2.6" fill="${ink}"/>`;
    } else if (hw < .78) {                                  // propeller beanie
      const cs = [col(), col(), col()];
      acc += `<path d="M${f(hx - rx * .95)},${f(top + 3)} Q${f(hx - rx * .95)},${f(top - 14)} ${f(hx)},${f(top - 14)} Q${f(hx + rx * .95)},${f(top - 14)} ${f(hx + rx * .95)},${f(top + 3)} Z" fill="${cs[0]}"/><path d="M${f(hx)},${f(top - 14)} L${f(hx)},${f(top + 3)}" stroke="${cs[1]}" stroke-width="4"/><rect x="${f(hx - .8)}" y="${f(top - 21)}" width="1.6" height="7" fill="${ink}"/><ellipse cx="${f(hx - 7)}" cy="${f(top - 21)}" rx="7" ry="2" fill="${cs[2]}"/><ellipse cx="${f(hx + 7)}" cy="${f(top - 21)}" rx="7" ry="2" fill="${cs[1]}"/>`;
    }
    // --- eyewear
    const gw = r(), gl = { w: rx * .78, h: ry * .36 };
    const thick = () => `<g fill="rgba(255,255,255,.16)" stroke="${ink}" stroke-width="2.8"><rect x="${f(hx - ex - gl.w / 2)}" y="${f(ey - gl.h / 2)}" width="${f(gl.w)}" height="${f(gl.h)}" rx="2"/><rect x="${f(hx + ex - gl.w / 2)}" y="${f(ey - gl.h / 2)}" width="${f(gl.w)}" height="${f(gl.h)}" rx="2"/></g><path d="M${f(hx - ex + gl.w / 2)},${f(ey - 1)} L${f(hx + ex - gl.w / 2)},${f(ey - 1)} M${f(hx - ex - gl.w / 2)},${f(ey - 2)} L${f(hx - rx)},${f(ey - 3)} M${f(hx + ex + gl.w / 2)},${f(ey - 2)} L${f(hx + rx)},${f(ey - 3)}" stroke="${ink}" stroke-width="2.4"/>`;
    let groucho = false;
    if (gw < .3) acc += thick();
    else if (gw < .55) {                                    // round tinted glasses
      const c = col(), rr = rx * .36;
      acc += `<g stroke="${ink}" stroke-width="1.5"><circle cx="${f(hx - ex)}" cy="${f(ey)}" r="${f(rr)}" fill="${c}" fill-opacity=".9"/><circle cx="${f(hx + ex)}" cy="${f(ey)}" r="${f(rr)}" fill="${c}" fill-opacity=".9"/><path d="M${f(hx - ex + rr)},${f(ey)} Q${f(hx)},${f(ey - 4)} ${f(hx + ex - rr)},${f(ey)}" fill="none"/></g><circle cx="${f(hx - ex - rr * .35)}" cy="${f(ey - rr * .35)}" r="1.4" fill="#fff" fill-opacity=".7"/><circle cx="${f(hx + ex - rr * .35)}" cy="${f(ey - rr * .35)}" r="1.4" fill="#fff" fill-opacity=".7"/>`;
    } else if (gw < .67) {                                  // monocle on a chain
      const rr = rx * .36;
      acc += `<circle cx="${f(hx + ex)}" cy="${f(ey)}" r="${f(rr)}" fill="rgba(255,255,255,.22)" stroke="#d4a72c" stroke-width="1.8"/><path d="M${f(hx + ex + rr * .7)},${f(ey + rr * .7)} Q${f(hx + rx * 1.3)},${f(hy + ry * 1.1)} ${f(hx + rx * .8)},${f(neck + 22)}" fill="none" stroke="#d4a72c" stroke-width="1" stroke-dasharray="1.6 1.2"/>`;
    } else if (gw < .8) {                                   // nose-and-moustache glasses
      groucho = true;
      acc += thick() + `<path d="M${f(hx - ex - gl.w / 2)},${f(ey - gl.h / 2 - 3)} q${f(gl.w / 2)},-4 ${f(gl.w)},0 M${f(hx + ex - gl.w / 2)},${f(ey - gl.h / 2 - 3)} q${f(gl.w / 2)},-4 ${f(gl.w)},0" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/><ellipse cx="${f(hx)}" cy="${f(ey + ry * .3)}" rx="4.6" ry="6" fill="#e8a587"/>`;
    }
    // --- face extras
    if (groucho || r() < .3) {                              // handlebar moustache
      const my = hy + ry * .38;
      acc += `<path d="M${f(hx)},${f(my - 1)} C${f(hx - 4)},${f(my - 4)} ${f(hx - 10)},${f(my - 3)} ${f(hx - 12)},${f(my + 1)} C${f(hx - 13)},${f(my - 4)} ${f(hx - 16)},${f(my - 5)} ${f(hx - 16)},${f(my - 8)} C${f(hx - 17)},${f(my - 2)} ${f(hx - 13)},${f(my + 4)} ${f(hx - 8)},${f(my + 3)} C${f(hx - 4)},${f(my + 2.5)} ${f(hx)},${f(my + 1.5)} ${f(hx)},${f(my + 1.5)} C${f(hx)},${f(my + 1.5)} ${f(hx + 4)},${f(my + 2.5)} ${f(hx + 8)},${f(my + 3)} C${f(hx + 13)},${f(my + 4)} ${f(hx + 17)},${f(my - 2)} ${f(hx + 16)},${f(my - 8)} C${f(hx + 16)},${f(my - 5)} ${f(hx + 13)},${f(my - 4)} ${f(hx + 12)},${f(my + 1)} C${f(hx + 10)},${f(my - 3)} ${f(hx + 4)},${f(my - 4)} ${f(hx)},${f(my - 1)} Z" fill="${ink}"/>`;
    } else if (r() < .2) {                                  // clown nose
      acc += `<circle cx="${f(hx)}" cy="${f(ey + ry * .3)}" r="4" fill="#e5484d"/><circle cx="${f(hx - 1.3)}" cy="${f(ey + ry * .3 - 1.3)}" r="1.1" fill="#fff" fill-opacity=".7"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -24 100 150">${person}${acc}</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  const newSil = () => silhouette((Math.random() * 2 ** 31) | 0);

  // ---- tiles -------------------------------------------------------------------
  let srcs = [];
  if (!sil) { try { srcs = JSON.parse(box.dataset.portraits).map(p => base + p); } catch (e) { return; } }

  const layer = document.createElement('div');
  layer.className = 'pt-layer';
  layer.style.setProperty('--pt-blur', blur + 'px');
  if (sil) layer.classList.add('pt-sil');
  box.appendChild(layer);

  let tiles = [], shown = new Set(), visible = true;
  const pick = () => {
    if (sil) return newSil();
    const free = srcs.filter(s => !shown.has(s)); const pool = free.length ? free : srcs; return pool[(Math.random() * pool.length) | 0];
  };

  function build() {
    layer.innerHTML = ''; tiles = []; shown.clear();
    const W = box.clientWidth, H = box.clientHeight, narrow = W < 700;
    const n = narrow ? 3 : 5, h = H * (narrow ? .62 : .74), w = h * .78;
    const x0 = W * (narrow ? .36 : .42), span = W - x0 - w * .6;
    for (let i = 0; i < n; i++) {
      const t = document.createElement('div');
      t.className = 'pt-tile';
      const x = x0 + span * (i / (n - 1 || 1)), y = (H - h) / 2 + (i % 2 ? .08 : -.06) * H;
      Object.assign(t.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      const a = document.createElement('img'), b = document.createElement('img');
      a.alt = b.alt = ''; a.decoding = b.decoding = 'async';
      const src = pick(); shown.add(src); a.src = src; a.className = 'on';
      t.append(a, b); layer.appendChild(t);
      tiles.push({ t, a, b, src });
    }
  }
  function swapTile(tile, next) {
    const [front, back] = tile.a.classList.contains('on') ? [tile.a, tile.b] : [tile.b, tile.a];
    back.onload = () => { back.classList.add('on'); front.classList.remove('on'); shown.delete(tile.src); tile.src = next; shown.add(next); };
    back.src = next;
  }
  function swap() {
    if (visible && !document.hidden && tiles.length) swapTile(tiles[(Math.random() * tiles.length) | 0], pick());
    setTimeout(swap, 2600 + Math.random() * 2200);
  }
  // a click on the header puts everyone in a new disguise
  function rerollAll() { tiles.forEach((tile, i) => setTimeout(() => swapTile(tile, pick()), i * 90)); }
  if (sil) {
    host.addEventListener('click', e => { if (!e.target.closest('a, button, input, select, textarea')) rerollAll(); });
    document.addEventListener('themechange', rerollAll);   // silhouette colour follows the theme
  }

  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(box);
  let lastW = 0;
  new ResizeObserver(() => { if (Math.abs(box.clientWidth - lastW) > 40) { lastW = box.clientWidth; build(); } }).observe(box);
  lastW = box.clientWidth; build();
  if (!reduce) setTimeout(swap, 2000);
})();
