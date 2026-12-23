// أبو راويه — المنيو والطلب على واتساب
(function () {
  'use strict';

  var CART_KEY = 'ar_cart_v2';
  var state = { menu: null, cart: loadCart(), current: null, qty: 1, variant: 0 };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return Number(n).toLocaleString('en-US') + ' ج.م'; }
  function label(v) { return String(v || '').replace(/\u2153/g, '1/3'); }
  function digits(s) { return String(s || '').replace(/[^\d+]/g, ''); }
  function waNumber(raw) {
    var d = digits(raw).replace(/^\+/, '');
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.indexOf('0') === 0) d = '20' + d.slice(1);
    return d;
  }

  // ---------- السلة ----------
  function loadCart() {
    try {
      var raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (l) { return l && l.id && l.qty > 0; }) : [];
    } catch (e) { return []; }
  }
  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (e) {}
  }
  function cartTotals() {
    var count = 0, total = 0;
    state.cart.forEach(function (l) { count += l.qty; total += l.qty * l.price; });
    return { count: count, total: total };
  }
  function addToCart(item, variant, qty) {
    var key = item.id + '|' + (variant.label || '');
    var found = null;
    state.cart.forEach(function (l) { if (l.key === key) found = l; });
    if (found) found.qty += qty;
    else state.cart.push({ key: key, id: item.id, name: item.name, label: label(variant.label), price: variant.price, qty: qty });
    saveCart();
    renderCart();
  }

  // ---------- تحميل المنيو ----------
  function loadMenu() {
    return fetch('./menu-fallback.json', { headers: { accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('api'); return r.json(); })
      .catch(function () {
        return fetch('./menu-fallback.json', { cache: 'no-cache' }).then(function (r) { return r.json(); });
      });
  }

  function applySettings(menu) {
    var s = menu.settings || {};
    var name = s.name_ar || 'أبو راويه';
    document.title = name + ' — المنيو';
    if (s.tagline) { $('#heroTagline').textContent = s.tagline; }

    var wa = waNumber(s.whatsapp1 || '');
    var tel = digits(s.phone1 || '');
    if (wa) $('#heroWa').href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('السلام عليكم، عايز أطلب من منيو ' + name);
    if (tel) $('#heroCall').href = 'tel:' + tel;

    if (s.address) {
      $('#factAddress').lastElementChild.textContent = s.address;
      $('#footAddress').textContent = s.address;
    }
    var phones = [s.phone1, s.phone2].filter(Boolean);
    if (phones.length) $('#factPhones').lastElementChild.textContent = phones.join(' / ');

    if (s.map_url) { $('#footMap').href = s.map_url; }
    else if (s.address) {
      $('#footMap').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name + ' ' + s.address);
    }
    [['#footPhone1', s.phone1], ['#footPhone2', s.phone2]].forEach(function (pair) {
      var el = $(pair[0]);
      if (!pair[1]) { el.remove(); return; }
      el.textContent = pair[1];
      el.href = 'tel:' + digits(pair[1]);
    });
    [['#footWa1', s.whatsapp1], ['#footWa2', s.whatsapp2]].forEach(function (pair) {
      var el = $(pair[0]);
      if (!pair[1]) { el.remove(); return; }
      el.textContent = 'واتساب ' + pair[1];
      el.href = 'https://wa.me/' + waNumber(pair[1]);
    });

    if (s.note_cover) { $('#noteCover').textContent = s.note_cover; $('#notes').hidden = false; }
    if (s.delivery_note) { $('#deliveryHint').textContent = s.delivery_note; $('#deliveryHint').hidden = false; }

    var ld = $('#ldjson');
    if (ld) {
      ld.textContent = JSON.stringify({
        '@context': 'https://schema.org', '@type': 'Restaurant',
        name: name, alternateName: s.name_en || undefined,
        servesCuisine: 'مشويات ومطبخ شرقي', priceRange: '$$',
        telephone: phones[0] || undefined,
        address: s.address ? { '@type': 'PostalAddress', streetAddress: s.address, addressLocality: 'الإسكندرية', addressCountry: 'EG' } : undefined,
        hasMenu: { '@type': 'Menu', name: 'المنيو', hasMenuSection: (menu.sections || []).map(function (sec) {
          return {
            '@type': 'MenuSection', name: sec.name,
            hasMenuItem: sec.items.map(function (it) {
              return {
                '@type': 'MenuItem', name: it.name,
                offers: (it.variants || []).map(function (v) {
                  return { '@type': 'Offer', price: v.price, priceCurrency: 'EGP', name: v.label || undefined };
                })
              };
            })
          };
        }) }
      });
    }
  }

  function lowestPrice(item) {
    if (!item.variants || !item.variants.length) return null;
    return item.variants.reduce(function (a, b) { return b.price < a.price ? b : a; });
  }

  function renderMenu() {
    var menu = state.menu;
    if (!menu) return;
    var host = $('#menu');
    host.innerHTML = '';
    var chips = $('#chips');
    chips.innerHTML = '';

    (menu.sections || []).forEach(function (sec, idx) {
      if (!sec.items.length) return;
      var chip = document.createElement('a');
      chip.className = 'chip';
      chip.href = '#sec-' + sec.id;
      chip.textContent = sec.name;
      chip.dataset.target = 'sec-' + sec.id;
      if (idx === 0) chip.setAttribute('aria-current', 'true');
      chips.appendChild(chip);

      var section = document.createElement('section');
      section.className = 'section';
      section.id = 'sec-' + sec.id;
      section.innerHTML = '<div class="section-head"><h2>' + esc(sec.name) + '</h2></div>';
      var grid = document.createElement('div');
      grid.className = 'items';
      sec.items.forEach(function (item) {
        var low = lowestPrice(item);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'item';
        btn.dataset.id = item.id;
        btn.dataset.search = (item.name + ' ' + (item.desc || '') + ' ' + sec.name).toLowerCase();
        if (!item.available) { btn.setAttribute('aria-disabled', 'true'); }
        var priceHtml = low
          ? money(low.price) + (item.variants.length > 1 ? '<small>يبدأ من</small>' : '')
          : '';
        btn.innerHTML =
          (item.img ? '<img class="item-thumb" src="' + esc(item.img) + '" alt="" loading="lazy" width="64" height="64">' : '') +
          '<div class="item-main">' +
            '<p class="item-name">' + esc(item.name) + (item.featured ? '<span class="badge">الأكثر طلبًا</span>' : '') +
              (item.available ? '' : '<span class="badge">مش متاح</span>') + '</p>' +
            (item.desc ? '<p class="item-desc">' + esc(item.desc) + '</p>' : '') +
          '</div>' +
          '<div class="item-price">' + priceHtml + '</div>';
        grid.appendChild(btn);
      });
      section.appendChild(grid);
      host.appendChild(section);
    });
    watchSections();
  }

  function watchSections() {
    if (!('IntersectionObserver' in window)) return;
    var chips = $$('.chip');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        chips.forEach(function (c) { c.removeAttribute('aria-current'); });
        var active = chips.filter(function (c) { return c.dataset.target === entry.target.id; })[0];
        if (active) {
          active.setAttribute('aria-current', 'true');
          var nav = $('#chips');
          if (nav) nav.scrollTo({ left: active.offsetLeft - nav.clientWidth / 2 + active.clientWidth / 2, behavior: 'smooth' });
        }
      });
    }, { rootMargin: '-140px 0px -60% 0px', threshold: 0 });
    $$('.section').forEach(function (s) { io.observe(s); });
  }

  function findItem(id) {
    var found = null;
    (state.menu.sections || []).forEach(function (sec) {
      sec.items.forEach(function (it) { if (it.id === id) found = it; });
    });
    return found;
  }

  // ---------- شيت الصنف ----------
  function openItem(id) {
    var item = findItem(id);
    if (!item) return;
    if (!item.available) return;
    state.current = item;
    state.qty = 1;
    state.variant = 0;
    $('#sheetTitle').textContent = item.name;
    var desc = $('#sheetDesc');
    if (item.desc) { desc.textContent = item.desc; desc.hidden = false; } else { desc.hidden = true; }
    var wrap = $('#sheetImgWrap');
    if (item.img) { $('#sheetImg').src = item.img; wrap.hidden = false; } else { wrap.hidden = true; }

    var host = $('#sheetVariants');
    host.innerHTML = '';
    (item.variants || []).forEach(function (v, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'variant';
      b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      b.innerHTML = esc(label(v.label) || 'السعر') + ' <small>' + money(v.price) + '</small>';
      b.addEventListener('click', function () {
        state.variant = i;
        $$('.variant', host).forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
      });
      host.appendChild(b);
    });
    $('#qVal').textContent = '1';
    $('#itemSheet').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheets() {
    $('#itemSheet').hidden = true;
    $('#cartSheet').hidden = true;
    document.body.style.overflow = '';
  }

  // ---------- السلة ----------
  function renderCart() {
    var t = cartTotals();
    var bar = $('#cartbar');
    if (t.count > 0) {
      bar.hidden = false;
      $('#cartCount').textContent = t.count;
      $('#cartTotal').textContent = money(t.total);
    } else {
      bar.hidden = true;
    }
    $('#cartSum').textContent = money(t.total);
    $('#cartEmpty').hidden = t.count > 0;
    $('#orderForm').hidden = t.count === 0;
    $('#sendWa').disabled = t.count === 0;

    var host = $('#cartLines');
    host.innerHTML = '';
    state.cart.forEach(function (line, idx) {
      var row = document.createElement('div');
      row.className = 'cart-line';
      row.innerHTML =
        '<div class="cl-main"><p class="cl-name">' + esc(line.name) + '</p>' +
        (line.label ? '<span class="cl-label">' + esc(line.label) + '</span>' : '') + '</div>' +
        '<div class="cl-qty"><button type="button" data-act="minus" aria-label="قلل">−</button>' +
        '<span>' + line.qty + '</span>' +
        '<button type="button" data-act="plus" aria-label="زود">+</button></div>' +
        '<span class="cl-price">' + money(line.qty * line.price) + '</span>';
      row.querySelector('[data-act="minus"]').addEventListener('click', function () {
        line.qty -= 1;
        if (line.qty <= 0) state.cart.splice(idx, 1);
        saveCart(); renderCart();
      });
      row.querySelector('[data-act="plus"]').addEventListener('click', function () {
        line.qty += 1; saveCart(); renderCart();
      });
      host.appendChild(row);
    });
  }

  function orderText() {
    var s = (state.menu && state.menu.settings) || {};
    var t = cartTotals();
    var mode = ($('input[name="mode"]:checked') || {}).value || 'pickup';
    var name = ($('#cName').value || '').trim();
    var phone = ($('#cPhone').value || '').trim();
    var addr = ($('#cAddr').value || '').trim();
    var note = ($('#cNote').value || '').trim();
    var lines = ['أوردر جديد من منيو أبو راويه', ''];
    lines.push('الاسم: ' + (name || '—'));
    lines.push('التليفون: ' + (phone || '—'));
    lines.push('الاستلام: ' + (mode === 'delivery' ? 'توصيل' : 'استلام من المطعم'));
    if (mode === 'delivery' && addr) lines.push('العنوان: ' + addr);
    lines.push('');
    lines.push('الأصناف:');
    state.cart.forEach(function (l) {
      lines.push('• ' + l.name + (l.label ? ' (' + l.label + ')' : '') + ' × ' + l.qty + ' = ' + money(l.qty * l.price));
    });
    lines.push('');
    lines.push('الإجمالي: ' + money(t.total));
    if (note) lines.push('ملاحظات: ' + note);
    if (mode === 'delivery') lines.push('(رسوم التوصيل تتحدد على واتساب)');
    return lines.join('\n');
  }

  function sendOrder() {
    var s = (state.menu && state.menu.settings) || {};
    var mode = ($('input[name="mode"]:checked') || {}).value || 'pickup';
    var name = ($('#cName').value || '').trim();
    var phone = ($('#cPhone').value || '').trim();
    var addr = ($('#cAddr').value || '').trim();
    if (!name) { $('#cName').focus(); return; }
    if (!/^0?1\d{8,10}$/.test(digits(phone))) { $('#cPhone').focus(); return; }
    if (mode === 'delivery' && !addr) { $('#cAddr').focus(); return; }
    var target = waNumber(s.whatsapp1 || s.whatsapp2 || '');
    if (!target) return;
    window.open('https://wa.me/' + target + '?text=' + encodeURIComponent(orderText()), '_blank', 'noopener');
  }

  // ---------- ربط الأحداث ----------
  function bind() {
    $('#menu').addEventListener('click', function (e) {
      var btn = e.target.closest('.item');
      if (btn) openItem(btn.dataset.id);
    });
    $$('[data-close]').forEach(function (el) { el.addEventListener('click', closeSheets); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheets(); });

    $('#qMinus').addEventListener('click', function () {
      state.qty = Math.max(1, state.qty - 1); $('#qVal').textContent = state.qty;
    });
    $('#qPlus').addEventListener('click', function () {
      state.qty = Math.min(30, state.qty + 1); $('#qVal').textContent = state.qty;
    });
    $('#sheetAdd').addEventListener('click', function () {
      var item = state.current;
      if (!item) return;
      addToCart(item, item.variants[state.variant], state.qty);
      closeSheets();
      renderCart();
    });

    $('#cartOpen').addEventListener('click', function () {
      renderCart();
      $('#cartSheet').hidden = false;
      document.body.style.overflow = 'hidden';
    });
    $('#sendWa').addEventListener('click', sendOrder);

    $$('input[name="mode"]').forEach(function (r) {
      r.addEventListener('change', function () {
        var delivery = ($('input[name="mode"]:checked') || {}).value === 'delivery';
        $('#addrWrap').hidden = !delivery;
        var hint = $('#deliveryHint');
        if (hint.textContent) hint.hidden = !delivery;
      });
    });

    var timer = null;
    $('#q').addEventListener('input', function (e) {
      clearTimeout(timer);
      var term = e.target.value.trim().toLowerCase();
      timer = setTimeout(function () { filter(term); }, 90);
    });
    $('#year').textContent = new Date().getFullYear();
  }

  function filter(term) {
    var any = false;
    $$('.section').forEach(function (sec) {
      var shown = 0;
      $$('.item', sec).forEach(function (btn) {
        var hit = !term || btn.dataset.search.indexOf(term) !== -1;
        btn.style.display = hit ? '' : 'none';
        if (hit) shown++;
      });
      sec.style.display = shown ? '' : 'none';
      if (shown) any = true;
    });
    $('#empty').hidden = any;
  }

  // ---------- الإقلاع ----------
  bind();
  renderCart();
  loadMenu().then(function (menu) {
    state.menu = menu;
    applySettings(menu);
    renderMenu();
    renderCart();
  }).catch(function () {
    $('#menu').innerHTML = '<p class="empty">المنيو مش راضي يحمّل. جرب تحدّث الصفحة أو كلمنا على واتساب.</p>';
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
    });
  }
})();
