/* Bale Studios: the Cinematic kit. Pairs with cine.css. No dependencies.
   Everything here adds to a page that already reads without it. */
(function () {
  var doc = document, root = doc.documentElement;
  /* ?still shows the page at rest, as reduced motion does: used for screenshots */
  var still = /[?&]still\b/.test(location.search);
  var reduce = still || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) document.documentElement.classList.add('is-still');
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  root.classList.remove('no-js');
  function $$(s, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(s)); }

  /* a photograph that has not been made yet folds its frame away */
  $$('.frame img').forEach(function (img) {
    function gone() { var f = img.closest('.frame'); if (f && !f.querySelector('canvas')) f.classList.add('is-missing'); img.remove(); }
    if (img.complete && !img.naturalWidth) gone(); else img.addEventListener('error', gone);
  });

  /* 1. curtain */
  var curtain = doc.querySelector('.curtain');
  function lift() {
    root.classList.add('is-ready');
    if (!curtain) return;
    curtain.classList.add('is-done');
    setTimeout(function () { curtain.classList.add('is-gone'); }, 1000);
  }
  if (reduce || !curtain) lift(); else setTimeout(lift, 850);

  /* 2. split headlines into lines */
  function split(el) {
    var words = el.textContent.trim().split(/\s+/), html = el.innerHTML;
    /* keep inline markup: wrap each top-level word-ish token */
    var tmp = doc.createElement('div'); tmp.innerHTML = html;
    var out = [];
    (function walk(node, wrap) {
      node.childNodes.forEach(function (n) {
        if (n.nodeType === 3) n.textContent.split(/(\s+)/).forEach(function (t) { if (t.trim()) out.push(wrap ? wrap(t) : t); });
        else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n, function (t) { var c = n.cloneNode(false); c.textContent = t; return c.outerHTML; });
      });
    })(tmp);
    el.innerHTML = out.map(function (w) { return '<span class="wd" style="display:inline-block">' + w + '</span>'; }).join(' ');
    var lines = [], top = null;
    $$('.wd', el).forEach(function (w) {
      if (top === null || Math.abs(w.offsetTop - top) > 4) { lines.push([]); top = w.offsetTop; }
      lines[lines.length - 1].push(w.innerHTML);
    });
    el.setAttribute('aria-label', words.join(' '));
    el.innerHTML = lines.map(function (l, i) { return '<span class="ln" aria-hidden="true"><span style="--i:' + i + '">' + l.join(' ') + '</span></span>'; }).join('');
  }
  var lineEls = $$('[data-lines]');
  function splitAll() { lineEls.forEach(function (el) { if (!el._src) el._src = el.innerHTML; else el.innerHTML = el._src; split(el); }); }
  if (!reduce && lineEls.length) {
    (doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()).then(function () {
      splitAll();
      var w = innerWidth, t;
      addEventListener('resize', function () { if (innerWidth === w) return; w = innerWidth; clearTimeout(t); t = setTimeout(splitAll, 200); });
    });
  }

  /* shared "came on screen" observer for headlines and frames */
  var seen = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); seen.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -12% 0px' }) : null;
  $$('[data-lines],[data-reveal]').forEach(function (el) { if (seen && !reduce) seen.observe(el); else el.classList.add('is-in'); });

  /* 3/8/10. one scroll loop: frame drift, reading statement, header, rail bars */
  var frames = reduce ? [] : $$('.frame:not([data-still])');
  var reads = $$('[data-read]');
  reads.forEach(function (el) {
    el.innerHTML = el.textContent.trim().split(/\s+/).map(function (w) { return '<span class="w">' + w + '</span>'; }).join(' ');
    if (reduce) $$('.w', el).forEach(function (w) { w.classList.add('is-lit'); });
  });
  var hide = doc.querySelector('[data-hide]'), lastY = scrollY, ticking = false;
  function onScroll() {
    ticking = false;
    var vh = innerHeight, y = scrollY;
    frames.forEach(function (f) {
      var r = f.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var p = ((r.top + r.height / 2) - vh / 2) / vh;           /* -1..1 through the screen */
      f.style.setProperty('--py', (p * -r.height * 0.06).toFixed(1));
    });
    if (!reduce) reads.forEach(function (el) {
      var r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) return;
      var ws = el._w || (el._w = $$('.w', el));
      var p = (vh * 0.82 - r.top) / (r.height + vh * 0.35), n = Math.round(Math.max(0, Math.min(1, p)) * ws.length);
      ws.forEach(function (w, i) { w.classList.toggle('is-lit', i < n); });
    });
    if (hide) { hide.classList.toggle('is-away', y > lastY && y > 160); hide.classList.toggle('is-stuck', y > 40); }
    lastY = y;
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll); onScroll();

  /* 5. magnets removed (25 Nov 2026): buttons that chased the pointer looked shaky. Hover scale in CSS stays. */

  /* 6. drag rails with momentum */
  $$('.rail').forEach(function (rail) {
    var bar = rail.parentElement.querySelector('.rail-bar i');
    function prog() { if (bar) bar.style.setProperty('--p', (rail.scrollLeft / Math.max(1, rail.scrollWidth - rail.clientWidth)).toFixed(4)); }
    rail.addEventListener('scroll', prog, { passive: true }); prog();
    if (!fine) return;
    var down = false, sx = 0, sl = 0, v = 0, lx = 0, raf = 0, moved = 0;
    rail.addEventListener('pointerdown', function (e) { if (e.button) return; down = true; moved = 0; sx = lx = e.clientX; sl = rail.scrollLeft; v = 0; cancelAnimationFrame(raf); });
    addEventListener('pointermove', function (e) {
      if (!down) return;
      moved += Math.abs(e.clientX - lx);
      if (moved > 6) rail.classList.add('is-drag');
      v = e.clientX - lx; lx = e.clientX; rail.scrollLeft = sl - (e.clientX - sx);
    });
    addEventListener('pointerup', function () {
      if (!down) return; down = false;
      (function glide() { if (Math.abs(v) < 0.4) { rail.classList.remove('is-drag'); return; } rail.scrollLeft -= v; v *= 0.94; raf = requestAnimationFrame(glide); })();
    });
    rail.addEventListener('click', function (e) { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
    rail.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { rail.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * rail.clientWidth * 0.6, behavior: reduce ? 'auto' : 'smooth' }); e.preventDefault(); }
    });
  });

  /* 7. chapters: the picture follows the paragraph nearest the middle of the screen */
  $$('.chapters').forEach(function (ch) {
    var pics = $$('.chapters__pics .frame', ch), texts = $$('.chapters__text > [data-chapter]', ch);
    if (!pics.length) return;
    pics[0].classList.add('is-on');
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var i = +e.target.getAttribute('data-chapter');
        pics.forEach(function (p, j) { p.classList.toggle('is-on', j === i); });
      });
    }, { rootMargin: matchMedia('(max-width:900px)').matches ? '-68% 0px -31% 0px' : '-45% 0px -45% 0px' });
    texts.forEach(function (t) { io.observe(t); });
  });

  /* hover a row, see its picture (lists that name a frame with data-shows="#id") */
  $$('[data-shows]').forEach(function (row) {
    var f = doc.querySelector(row.getAttribute('data-shows')); if (!f) return;
    function on() { $$('.frame', f.parentElement).forEach(function (o) { o.classList.toggle('is-on', o === f); }); }
    row.addEventListener('pointerenter', on); row.addEventListener('focusin', on);
  });

  /* switches: <button data-switch="tod" data-value="dusk"> sets html[data-tod="dusk"],
     marks its group, swaps any [data-swap="tod"] text, and plays only the film on show */
  function films() {
    $$('video[data-is]').forEach(function (v) {
      var key = v.getAttribute('data-key'), on = root.getAttribute('data-' + key) === v.getAttribute('data-is');
      if (on && !reduce && !root.classList.contains('is-paused')) v.play().catch(function () {}); else v.pause();
    });
  }
  $$('[data-switch]').forEach(function (b) {
    b.addEventListener('click', function () {
      var key = b.getAttribute('data-switch'), val = b.getAttribute('data-value');
      root.setAttribute('data-' + key, val);
      $$('[data-switch="' + key + '"]').forEach(function (o) { o.setAttribute('aria-pressed', String(o.getAttribute('data-value') === val)); });
      $$('[data-swap="' + key + '"]').forEach(function (el) { var t = el.getAttribute('data-' + val); if (t !== null) el.textContent = t; });
      films();
    });
  });
  films();
  $$('[data-pause]').forEach(function (b) {
    if (reduce || !doc.querySelector('video[data-is],.band')) { b.hidden = true; return; }
    b.addEventListener('click', function () {
      var p = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(p)); b.textContent = p ? b.getAttribute('data-play') : b.getAttribute('data-pause');
      root.classList.toggle('is-paused', p); films();
    });
  });

  /* films inside the page play only while they are on screen */
  if (!reduce && 'IntersectionObserver' in window) {
    var vio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting && !root.classList.contains('is-paused')) e.target.play().catch(function () {}); else e.target.pause(); });
    }, { threshold: 0.25 });
    $$('video[data-inview]').forEach(function (v) { vio.observe(v); });
  }

  /* objects that lean with the pointer: [data-tilt] gets --tx/--ty in -1..1 */
  if (fine && !reduce) $$('[data-tilt]').forEach(function (el) {
    var host = el.closest('section,header') || el;
    host.addEventListener('pointermove', function (e) {
      var r = host.getBoundingClientRect();
      el.style.setProperty('--tx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
      el.style.setProperty('--ty', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
    }, { passive: true });
  });

  /* a hairline along the top shows how far down the page you are */
  if (!reduce) {
    var bar = doc.createElement('div'); bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true'); doc.body.appendChild(bar);
    var pt = false;
    addEventListener('scroll', function () { if (pt) return; pt = true; requestAnimationFrame(function () { pt = false; bar.style.setProperty('--p', (scrollY / Math.max(1, doc.documentElement.scrollHeight - innerHeight)).toFixed(4)); }); }, { passive: true });
  }

  /* leaving for another page of the site: the curtain falls first */
  if (curtain && !reduce) doc.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
    var href = a.getAttribute('href');
    if (!/^[\w-]+\.html(#.*)?$/.test(href)) return;
    e.preventDefault();
    curtain.classList.remove('is-gone'); void curtain.offsetWidth; curtain.classList.add('is-leaving');
    setTimeout(function () { location.href = href; }, 420);
  });
  addEventListener('pageshow', function (e) { if (e.persisted && curtain) { curtain.classList.remove('is-leaving'); curtain.classList.add('is-done', 'is-gone'); } });

  window.Cine = { reduce: reduce, pause: function (p) { root.classList.toggle('is-paused', p); $$('video[data-loop]').forEach(function (v) { p ? v.pause() : v.play().catch(function () {}); }); } };
})();
