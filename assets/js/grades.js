// Teaching page: grade distributions on the course rows, and dots moving from one course grade to the next.
// Data: assets/data/grades.js
document.addEventListener('DOMContentLoaded', function () {
  var TR = document.documentElement.lang === 'tr', still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var X = TR ? { btn: 'Notlar', show: 'Not dağılımı', all: 'Tüm dönemler, öğrencilerin yüzdesi', terms: 'Dönemlere göre, %', S: 'Bahar', F: 'Güz', k: ['BB ve üstü', 'CB–CC', 'DC ve altı'],
      sum: function (d) { return d.since + "'" + ['dan', 'den', 'den', 'ten', 'ten', 'ten', 'dan', 'den', 'den', 'dan'][d.since % 10] + " bugüne yaklaşık " + d.n + ' öğrenci. Ortanca not ' + d.med + ', BB ve üstü alanların oranı %' + d.bb + '.'; }, pc: function (v) { return '%' + v; },
      from: function (c) { return c + ' notunuz'; }, to: function (c) { return c + ' notu'; }, of: ' / 20',
      say: function (f, r) { var p = 20 - r[1][3]; return f.a + ' notu ' + r[0] + ' olan ' + (p === 20 ? 'öğrencilerin neredeyse tamamı' : 'her 20 öğrenciden yaklaşık ' + p + ' tanesi') + ' ' + f.b + ' dersinden ilk alışında geçti.'; } }
    : { btn: 'Grades', show: 'Grade distribution', all: 'All terms, % of students', terms: 'By term, %', S: 'Spring', F: 'Fall', k: ['BB or better', 'CB–CC', 'DC or below'],
      sum: function (d) { return 'About ' + d.n + ' students since ' + d.since + '. Median grade ' + d.med + '; ' + d.bb + '% received BB or better.'; }, pc: function (v) { return v + '%'; },
      from: function (c) { return 'Your ' + c + ' grade'; }, to: function (c) { return c + ' grade'; }, of: ' / 20',
      say: function (f, r) { var p = 20 - r[1][3]; return (p === 20 ? 'Nearly all students with ' + r[0] + ' in ' + f.a : 'Of every 20 students with ' + r[0] + ' in ' + f.a + ', about ' + p) + ' passed ' + f.b + ' the first time.'; } };

  // ---- totals: a row of figures and students per year
  (function () {
    var rep = GRADES.report, box = document.querySelector('[data-report]'), top = Math.max.apply(0, rep.years.map(function (y) { return y[1] + y[2]; }));
    var num = function (v) { return v.toLocaleString(TR ? 'tr-TR' : 'en-US'); };
    var L = TR ? [['terms', 'dönem'], ['classes', 'açılan ders'], ['courses', 'farklı ders'], ['enrol', 'ders kaydı'], ['students', 'farklı öğrenci']]
      : [['terms', 'semesters'], ['classes', 'classes taught'], ['courses', 'different courses'], ['enrol', 'enrolments'], ['students', 'different students']];
    box.innerHTML = '<dl class="rep-nums">' + L.map(function (l) { return '<div><dt>' + l[1] + '</dt><dd>' + num(rep[l[0]]) + '</dd></div>'; }).join('') + '</dl>' +
      '<div class="rep-chart"><div class="rep-head"><h4>' + (TR ? 'Yıllara göre ders kaydı' : 'Enrolments by year') + '</h4><div class="g-key"><span style="--k:var(--cool)">' + X.S + '</span><span style="--k:var(--accent)">' + X.F + '</span></div></div><div class="rep-bars">' +
      rep.years.map(function (y) { var t = y[1] + y[2], tip = y[0] + ': ' + X.S + ' ' + y[1] + ', ' + X.F + ' ' + y[2];
        return '<div title="' + tip + '"><span class="v">' + t + '</span><i class="f" style="height:' + 110 * y[2] / top + 'px"></i><i class="s" style="height:' + 110 * y[1] / top + 'px"></i><span class="yr">\'' + String(y[0]).slice(2) + '</span></div>'; }).join('') + '</div></div>';
    document.querySelector('[data-multi]').textContent = num(rep.multi);
  })();

  // ---- grade distributions on the course rows
  document.querySelectorAll('.course').forEach(function (row, i) {
    var code = row.querySelector('.code').textContent, d = GRADES.dist[code]; if (!d) return;
    var top = Math.max.apply(0, d.pct), b = document.createElement('button'), p = document.createElement('div');
    b.type = 'button'; b.className = 'chip eval g-btn'; b.title = X.show; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'gp' + i);
    b.innerHTML = X.btn + ' <span class="g-mini" aria-hidden="true">' + d.pct.map(function (v) { return '<i style="height:' + Math.max(8, 100 * v / top) + '%"></i>'; }).join('') + '</span>';
    row.querySelector('.act').prepend(b);
    p.className = 'g-panel'; p.id = 'gp' + i;
    p.innerHTML = '<div><div class="g-in"><div><h4>' + X.all + '</h4><div class="g-bars">' + d.pct.map(function (v, j) { return '<div>' + X.pc(v) + '<i style="height:' + 128 * v / top + 'px;transition-delay:' + j * 35 + 'ms"></i>' + d.labs[j] + '</div>'; }).join('') + '</div><p class="g-sum">' + X.sum(d) + '</p></div>' +
      (d.terms.length > 1 ? '<div><h4>' + X.terms + '</h4><div class="g-key">' + X.k.map(function (k, j) { return '<span style="--k:' + ['var(--accent)', 'color-mix(in srgb, var(--accent) 38%, var(--paper))', 'var(--rule)'][j] + '">' + k + '</span>'; }).join('') + '</div><div class="g-terms">' +
        d.terms.map(function (t) { return '<div class="g-term"' + (t[3] ? ' title="' + t[3] + '"' : '') + '><span>' + (TR ? t[0] + ' ' + X[t[1]] : X[t[1]] + ' ' + t[0]) + '</span><span class="g-stack">' + t[2].map(function (v, j) { return '<span class="b' + j + '" style="flex:' + v + '">' + v + '</span>'; }).join('') + '</span></div>'; }).join('') + '</div></div>' : '') + '</div></div>';
    row.after(p);
    b.onclick = function () { var o = p.classList.toggle('open'); b.setAttribute('aria-expanded', o); };
  });

  // ---- from one course to the next
  var el = document.querySelector('[data-flow]'), cv = el.querySelector('canvas'), from = el.querySelector('.flow-from > div'), pairs = document.querySelector('[data-pairs]'), say = document.querySelector('[data-say]');
  var BINS = ['AA–BA', 'BB–CB', 'CC–DD', 'F'], F = null, sel = 0, dots = [], old = [], t0 = 0, raf = 0, shown = false;
  el.querySelector('.flow-to').insertAdjacentHTML('beforeend', BINS.map(function (b) { return '<div class="flow-bin"><span class="lb">' + b + '</span><span class="slot"></span><span class="ct"></span></div>'; }).join(''));
  var slots = el.querySelectorAll('.slot'), cts = el.querySelectorAll('.ct');
  pairs.innerHTML = GRADES.flow.map(function (f, i) { return '<button class="chip" data-p="' + i + '">' + f.a + ' → ' + f.b + '</button>'; }).join('');
  function css(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t < .5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2; }
  function layout() { // where each dot starts and lands
    var o = el.getBoundingClientRect(), b = from.children[sel].getBoundingClientRect(), down = b.bottom < slots[0].getBoundingClientRect().top;
    var s = down ? [b.left + b.width / 2 - o.left, b.bottom - o.top + 6] : [b.right - o.left + 6, b.top + b.height / 2 - o.top], k = 0, order = [];
    F.rows[sel][1].forEach(function (n, bin) {
      var r = slots[bin].getBoundingClientRect(), step = Math.min(22, r.width / 10);
      for (var j = 0; j < n; j++) order.push({ bin: bin, s: s, down: down, r: Math.min(8, step * .4), e: [r.left - o.left + step * (j % 10 + .5), r.top - o.top + r.height / 2 + (n > 10 ? (j < 10 ? -11 : 11) : 0)], key: (j + .5) / n });
    });
    order.sort(function (a, b) { return a.key - b.key; }).forEach(function (d) { d.delay = k++ * .075; }); // bins fill side by side
    return order;
  }
  var DUR = 1.15;
  function draw(now) {
    raf = 0; var t = still ? 99 : (now - t0) / 1000, d = Math.min(devicePixelRatio || 1, 3), w = cv.clientWidth, h = cv.clientHeight, c = cv.getContext('2d'), n = [0, 0, 0, 0], busy = false;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    var A = css('--accent'), col = [A, 'color-mix(in srgb, ' + A + ' 55%, ' + css('--paper') + ')', css('--muted'), '#e5484d'];
    function dot(x, y, r, f) { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    if (t < .25) { c.globalAlpha = 1 - t / .25; old.forEach(function (q) { dot(q.e[0], q.e[1], q.r, col[q.bin]); }); c.globalAlpha = 1; busy = true; }
    dots.forEach(function (q) {
      var u = (t - .15 - q.delay) / DUR; if (u <= 0) { busy = true; return; }
      if (u >= 1) n[q.bin]++; else busy = true;
      var e = ease(u), v = 1 - e, a = q.s, z = q.e, m = q.down ? [[a[0], (a[1] + z[1]) / 2], [z[0], (a[1] + z[1]) / 2]] : [[(a[0] + z[0]) / 2, a[1]], [(a[0] + z[0]) / 2, z[1]]];
      function at(i) { return v * v * v * a[i] + 3 * v * v * e * m[0][i] + 3 * v * e * e * m[1][i] + e * e * e * z[i]; }
      dot(at(0), at(1), q.r, col[q.bin]);
    });
    cts.forEach(function (e, i) { e.textContent = n[i] + X.of; });
    if (busy) raf = requestAnimationFrame(draw);
  }
  function go(keep) { if (!keep) { old = dots; t0 = performance.now(); } dots = layout(); if (!raf) raf = requestAnimationFrame(draw); }
  function pick(i) { sel = i; [].forEach.call(from.children, function (b, j) { b.setAttribute('aria-pressed', j === i); }); say.textContent = X.say(F, F.rows[i]); if (shown) go(); }
  function pair(i) {
    F = GRADES.flow[i]; [].forEach.call(pairs.children, function (b, j) { b.setAttribute('aria-pressed', j === i); });
    el.querySelector('.flow-from h4').textContent = X.from(F.a); el.querySelector('.flow-to h4').textContent = X.to(F.b);
    from.innerHTML = F.rows.map(function (r, j) { return '<button data-g="' + j + '">' + r[0] + '</button>'; }).join(''); pick(Math.min(1, F.rows.length - 1));
  }
  pairs.onclick = function (e) { var b = e.target.closest('[data-p]'); if (b) pair(+b.dataset.p); };
  from.onclick = function (e) { var b = e.target.closest('[data-g]'); if (b) pick(+b.dataset.g); };
  addEventListener('resize', function () { if (shown) { old = []; go(true); } });
  new MutationObserver(function () { if (shown) go(true); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  pair(0);
  new IntersectionObserver(function (es, io) { if (es[0].isIntersecting) { shown = true; io.disconnect(); go(); } }, { threshold: .4 }).observe(el);
});
