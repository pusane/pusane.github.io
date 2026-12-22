/* Publications page: citation chart, search & filters, grouped list. */
(function () {
  const TR = document.documentElement.lang === 'tr';
  const PUBS = (window.PUBS || []).map((p, i) => ({ ...p, i }));
  const KINDS = TR ? { journal: 'Dergi', intl: 'Uluslararası konferans', natl: 'Ulusal konferans' } : { journal: 'Journal', intl: 'International conference', natl: 'National conference' };
  const TOPICS = TR ? { molecular: 'Moleküler hab.', coding: 'Kodlama', wireless: 'Kablosuz', optical: 'Görünür ışık', security: 'Güvenlik', ml: 'Makine öğrenmesi' } : { molecular: 'Molecular comm.', coding: 'Coding', wireless: 'Wireless', optical: 'Visible light', security: 'Security', ml: 'Machine learning' };
    const state = { q: '', kind: null, topic: null, year: null };
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const count = k => PUBS.filter(p => p.k === k).length;

  // ---- citations chart (Google Scholar) --------------------------------
  const C = window.CITES;
  const svg = $('[data-cite-chart]'), tip = $('[data-cite-tip]'), fig = svg && svg.closest('.cite');
  const fmt = n => n.toLocaleString(TR ? 'tr-TR' : 'en-US');
  if (fig && C && C.years) {
    const GS = C.years, ys = Object.keys(GS).map(Number), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
    const partial = new Date(C.updated).getFullYear() === Y1 ? Y1 : null;  // the current year is still running
    const maxN = Math.max(...ys.map(y => GS[y] || 0)), step = maxN > 400 ? 200 : 100;
    function drawCites() {
      const W = svg.clientWidth || 800, H = 220, padB = 22, top = 10, n = Y1 - Y0 + 1, bw = W / n, gap = Math.max(2, bw * 0.24);
      const yv = v => H - padB - v / maxN * (H - padB - top);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      let out = '';
      for (let g = step; g <= maxN; g += step) out += `<line x1="0" x2="${W}" y1="${yv(g)}" y2="${yv(g)}" stroke="var(--rule-soft)"/><text class="ax" x="0" y="${yv(g) - 4}">${g}</text>`;
      for (let y = Y0; y <= Y1; y++) {
        const x = (y - Y0) * bw + gap / 2, v = GS[y] || 0;
        out += `<g class="bar" data-y="${y}"><rect x="${x - gap / 2}" y="0" width="${bw}" height="${H}" fill="transparent"/>`;
        if (v) out += `<rect x="${x}" y="${yv(v)}" width="${bw - gap}" height="${H - padB - yv(v)}" rx="1" fill="var(--ink)" fill-opacity="${y === partial ? .3 : .78}"/>`;
        if ((y - Y0) % (W < 640 ? 4 : 2) === 0 || y === Y1) out += `<text class="ax" x="${x + (bw - gap) / 2}" y="${H - 6}" text-anchor="middle">${W < 640 ? "'" + String(y).slice(2) : y}</text>`;
        out += '</g>';
      }
      svg.innerHTML = out;
    }
    svg.addEventListener('mousemove', e => {
      const g = e.target.closest('.bar'); if (!g) { tip.hidden = true; return; }
      const y = +g.dataset.y, r = fig.getBoundingClientRect(), b = g.getBoundingClientRect(), bar = g.querySelector('rect + rect');
      tip.innerHTML = `<b>${y}</b>${y === partial ? (TR ? ' (şu ana kadar)' : ' (so far)') : ''} · ${fmt(GS[y] || 0)} ${TR ? 'atıf' : 'citations'}`;
      tip.hidden = false; const half = tip.offsetWidth / 2, sr = svg.getBoundingClientRect();
      tip.style.left = Math.min(Math.max(b.left - r.left + b.width / 2, sr.left - r.left + half), sr.right - r.left - half) + 'px';
      tip.style.top = ((bar ? bar.getBoundingClientRect().top : svg.getBoundingClientRect().top + 120) - r.top - 8) + 'px'; tip.hidden = false;
    });
    svg.addEventListener('mouseleave', () => tip.hidden = true);
    new ResizeObserver(drawCites).observe(svg);

    const S = C.since || {}, sy = S.year ? (TR ? S.year + ' sonrası' : 'Since ' + S.year) : '';
    const row = (label, k) => `<tr><th scope="row">${label}</th><td>${fmt(C[k])}</td>${sy ? `<td>${fmt(S[k])}</td>` : ''}</tr>`;
    $('[data-cite-table]').innerHTML = `<thead><tr><th></th><th>${TR ? 'Tümü' : 'All'}</th>${sy ? `<th>${sy}</th>` : ''}</tr></thead><tbody>` +
      row(TR ? 'Atıf' : 'Citations', 'cites') + row(TR ? 'h-indeksi' : 'h-index', 'h') + row(TR ? 'i10-indeksi' : 'i10-index', 'i10') + '</tbody>';
    $('[data-cite-date]').textContent = new Date(C.updated).toLocaleDateString(TR ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  } else if (fig) fig.hidden = true;

  // ---- chips -------------------------------------------------------------
  function chips(sel, map, key, counter) {
    const box = $(sel);
    box.innerHTML = Object.entries(map).map(([k, label]) =>
      `<button class="chip" data-k="${k}" aria-pressed="false">${label} <span class="n">${counter(k)}</span></button>`).join('');
    box.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      state[key] = state[key] === b.dataset.k ? null : b.dataset.k; update();
    });
  }
  chips('[data-pub-kinds]', KINDS, 'kind', k => count(k));
  chips('[data-pub-topics]', TOPICS, 'topic', t => PUBS.filter(p => (p.tp || []).includes(t)).length);

  let qTimer;
  $('[data-pub-search]').addEventListener('input', e => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value.trim(); update(); }, 120); });

  // ---- list --------------------------------------------------------------
  // mark matches the way the search finds them: "gorcin" also marks "Görçin"
  const highlight = (s, q) => {
    s = s.normalize('NFC'); q = fold(q || '');
    const f = fold(s);
    if (!q || f.length !== s.length) return esc(s);
    let h = '', at = 0;
    for (let i; (i = f.indexOf(q, at)) >= 0; at = i + q.length) h += esc(s.slice(at, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>';
    return h + esc(s.slice(at));
  };
  const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').toLowerCase();

  function update() {
    document.querySelectorAll('[data-pub-kinds] .chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === state.kind));
    document.querySelectorAll('[data-pub-topics] .chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === state.topic));
    const q = fold(state.q);
    const list = PUBS.filter(p =>
      (!state.kind || p.k === state.kind) &&
      (!state.topic || (p.tp || []).includes(state.topic)) &&
      (!state.year || p.y === state.year) &&
      (!q || fold(p.t + ' ' + p.a + ' ' + p.v).includes(q)));

    const filtered = state.q || state.kind || state.topic || state.year;
    $('[data-pub-count]').innerHTML = (TR ? `${PUBS.length} yayından ${list.length} tanesi` : `${list.length} of ${PUBS.length} papers`) + (state.year ? ` · ${state.year}` : '') + (filtered ? ` <button data-clear>${TR ? 'Filtreleri temizle' : 'Clear filters'}</button>` : '');

    const groups = new Map();
    list.sort((a, b) => (b.y || 9999) - (a.y || 9999) || ['journal', 'intl', 'natl'].indexOf(a.k) - ['journal', 'intl', 'natl'].indexOf(b.k) || a.i - b.i)
      .forEach(p => { const k = p.y || (TR ? 'Baskıda' : 'In press'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });

    let h = '';
    groups.forEach((ps, y) => {
      const j = ps.filter(p => p.k === 'journal').length;
      h += `<section class="pub-year"><h3${typeof y === 'string' ? ' class="word"' : ''}>${y}<small>${TR ? ps.length + ' yayın' : ps.length + ' paper' + (ps.length > 1 ? 's' : '')}${j ? ` · ${j} ${TR ? 'dergi' : 'journal'}` : ''}</small></h3><div>`;
      ps.forEach(p => {
        const authors = highlight(p.a, state.q).replace(/A\. E\. Pusane/g, '<b>A. E. Pusane</b>');
        const scholar = 'https://scholar.google.com/scholar?q=' + encodeURIComponent('"' + p.t + '"');
        h += `<article class="pub"><h4 class="t">${highlight(p.t, state.q)}</h4><p class="a">${authors}</p><p class="v">${highlight(p.v, state.q)}</p>
          <div class="m"><span class="pill${p.k === 'journal' ? ' cool' : ''}">${p.k === 'journal' ? (TR ? 'Dergi' : 'Journal') : p.k === 'intl' ? (TR ? 'Uluslararası konf.' : 'Intl. conf.') : (TR ? 'Ulusal konf.' : 'Natl. conf.')}</span>
          ${p.doi ? `<a href="https://doi.org/${esc(p.doi)}" rel="noopener">DOI ↗</a>` : ''}
          <a href="${scholar}" rel="noopener">Scholar ↗</a>
          <button data-cite="${p.i}">${TR ? 'Künyeyi kopyala' : 'Copy citation'}</button></div></article>`;
      });
      h += '</div></section>';
    });
    $('[data-pub-list]').innerHTML = h || `<p class="empty">${TR ? 'Bu filtrelere uyan yayın yok.' : 'No papers match these filters.'}</p>`;
  }

  document.addEventListener('click', e => {
    if (e.target.matches('[data-clear]')) {
      Object.assign(state, { q: '', kind: null, topic: null, year: null }); $('[data-pub-search]').value = ''; update();
    }
    const c = e.target.closest('[data-cite]');
    if (c) {
      const p = PUBS[+c.dataset.cite];
      const txt = `${p.a}, “${p.t},” ${p.v}.` + (p.doi ? ` doi: ${p.doi}` : '');
      const done = () => { c.textContent = TR ? 'Kopyalandı' : 'Copied'; setTimeout(() => c.textContent = TR ? 'Künyeyi kopyala' : 'Copy citation', 1400); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, () => prompt('Citation', txt));
      else prompt('Citation', txt);
    }
  });

  update();
})();
