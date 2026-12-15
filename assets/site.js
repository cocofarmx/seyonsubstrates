(function () {
  'use strict';
  var body = document.body;
  var BLOCKS_PER_CONTAINER = 4400;
  var BLOCK_KG = 5;
  var litresPerBlock = parseFloat(body.getAttribute('data-litres-per-block')) || 0;
  var lang = document.documentElement.lang || 'en';
  var nf = function (n, d) { return n.toLocaleString(lang, { maximumFractionDigits: d || 0 }); };

  // WhatsApp button and links: only point at WhatsApp once a number is set
  var wa = (body.getAttribute('data-whatsapp') || '').replace(/\D/g, '');
  if (wa) {
    var waText = body.getAttribute('data-msg-wa') || '';
    var waUrl = 'https://wa.me/' + wa + (waText ? '?text=' + encodeURIComponent(waText) : '');
    document.querySelectorAll('#wa-fab, a[href="https://wa.me/"]').forEach(function (a) {
      a.href = waUrl; a.target = '_blank'; a.rel = 'noopener';
    });
  }

  // Order calculator
  var qty = document.getElementById('calc-qty');
  if (qty) {
    var volTile = document.querySelector('[data-tile="volume"]');
    if (litresPerBlock && volTile) volTile.hidden = false;
    var calc = function () {
      var unit = (document.querySelector('input[name="calc-unit"]:checked') || {}).value || 'containers';
      var q = Math.max(0, Math.floor(parseFloat(qty.value) || 0));
      var blocks = unit === 'containers' ? q * BLOCKS_PER_CONTAINER : q;
      var containers = blocks / BLOCKS_PER_CONTAINER;
      document.getElementById('out-containers').textContent = nf(Math.ceil(containers * 100) / 100, 2);
      document.getElementById('out-blocks').textContent = nf(blocks);
      document.getElementById('out-weight').textContent = nf(blocks * BLOCK_KG / 1000, 1);
      if (litresPerBlock) document.getElementById('out-volume').textContent = nf(blocks * litresPerBlock / 1000, 0);
    };
    qty.addEventListener('input', calc);
    document.querySelectorAll('input[name="calc-unit"]').forEach(function (r) {
      r.addEventListener('change', function () { qty.value = r.value === 'blocks' ? BLOCKS_PER_CONTAINER : 1; calc(); });
    });
    calc();
  }

  // Before / after comparison
  document.querySelectorAll('.cmp').forEach(function (box) {
    var r = box.querySelector('.cmp-range');
    var set = function () { box.style.setProperty('--pos', r.value + '%'); };
    r.addEventListener('input', set); set();
    // hide "photo coming soon" labels once real photos load
    [['.cmp-before', '/assets/expansion-dry.jpg'], ['.cmp-after', '/assets/expansion-wet.jpg']].forEach(function (p) {
      var img = new Image();
      img.onload = function () { var ph = box.querySelector(p[0] + ' .cmp-ph'); if (ph) ph.remove(); };
      img.src = p[1];
    });
  });

  // Reveal on scroll
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var els = document.querySelectorAll('section, footer');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (el) {
      if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('reveal'); io.observe(el); }
    });
  }

  // Real-time 3D hero, loaded after the page is ready and only where WebGL works
  var hero = document.getElementById('hero3d');
  if (hero) {
    var gl = false;
    try { var c = document.createElement('canvas'); gl = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) {}
    if (gl) {
      var go = function () { import('/assets/hero3d.js?v=42323f1b').then(function (m) { m.start(hero); }).catch(function () {}); };
      if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
    }
  }

  // Subtle 3D tilt on cards (mouse and pen only)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('[data-tilt]').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = 'perspective(900px) rotateX(' + (-y * 7).toFixed(2) + 'deg) rotateY(' + (x * 7).toFixed(2) + 'deg) translateY(-3px)';
      });
      card.addEventListener('pointerleave', function () { card.style.transform = ''; });
    });
  }

  // Enquiry form
  var form = document.getElementById('enquiry');
  if (form) {
    var status = document.getElementById('form-status');
    var loadedAt = Date.now();
    var btn = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = String(v).trim(); });
      data.lang = lang;
      data.ts = loadedAt;
      status.textContent = form.getAttribute('data-msg-sending');
      btn.disabled = true;
      fetch('/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function () { status.textContent = form.getAttribute('data-msg-ok'); form.reset(); })
        .catch(function () { status.textContent = form.getAttribute('data-msg-err'); })
        .finally(function () { btn.disabled = false; });
    });
  }
})();
