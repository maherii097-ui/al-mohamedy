/* Loads the live data (settings, texts, menu, offers, gallery) from the server, then starts the page.
   If the server is not reachable the page falls back to the static files in data/ so it never breaks. */
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const start = () => { const s = document.createElement('script'); s.src = 'js/main.js'; document.body.appendChild(s); };

  function apply(d) {
    const c = d.content || {};
    window.SITE = Object.assign({}, window.SITE, d.settings);
    window.CATEGORIES = d.categories.map((x) => ({ id: x.id, name: x.name }));
    window.ITEMS = d.items.map((i) => ({ id: i.id, cat: i.cat, name: i.name, desc: i.desc, price: i.price, image: i.image, available: i.available, featured: i.featured }));
    window.OFFERS = d.offers.map((o) => ({ id: o.id, title: o.title, desc: o.desc, oldPrice: o.oldPrice, price: o.price, image: o.image }));
    window.GALLERY = d.gallery.map((g) => ({ src: g.src, alt: g.title || g.desc || 'صورة من المحمدي' }));
    $$('[data-c]').forEach((e) => { if (c[e.dataset.c]) e.textContent = c[e.dataset.c]; });
    $$('[data-ci]').forEach((e) => { if (c[e.dataset.ci]) e.src = c[e.dataset.ci]; });
    $$('[data-cf]').forEach((e) => { const t = (c.features || [])[+e.dataset.cf]; if (t) e.textContent = t; });
    if (!c.heroSub) document.querySelector('.hero').classList.add('no-sub');
    if (d.settings.name) document.title = d.settings.name + (d.settings.nameEn ? ' | ' + d.settings.nameEn : '');
    const md = $('meta[name=description]'); if (md && c.metaDescription) md.content = c.metaDescription;
    /* featured dishes row (the dishes marked "مميز" in the dashboard) */
    const row = $('#dishRow'), feat = window.ITEMS.filter((i) => i.featured && i.image).slice(0, 8);
    if (row && feat.length) {
      const chev = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';
      row.innerHTML = feat.map((i) => '<a class="dcard reveal" data-go="' + esc(i.cat) + '" href="#menu"><img src="' + esc(i.image) + '" alt="' + esc(i.name) + '" loading="lazy"><span class="pill">' + esc(i.name) + '<i>' + chev + '</i></span></a>').join('');
      row.style.setProperty('--n', feat.length);
    }
  }

  async function load() {
    const r = await fetch('/api/public', { cache: 'no-store' });
    if (!r.ok) throw new Error('api');
    return r.json();
  }
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000));
  Promise.race([load(), timeout]).then(apply).catch(() => {}).then(() => {
    start();
    /* live updates: when the owner saves a change in the dashboard the page refreshes itself */
    if (!('EventSource' in window) || location.protocol === 'file:') return;
    try {
      const es = new EventSource('/api/public-stream');
      es.addEventListener('public', () => {
        const busy = ($('#cart') && $('#cart').classList.contains('on')) || ((+$('#cartCount').textContent) > 0);
        if (!busy) location.reload();
        else { const n = document.createElement('div'); n.className = 'live-note'; n.textContent = 'تم تحديث المنيو. هيظهر بعد إتمام طلبك أو تحديث الصفحة'; document.body.appendChild(n); setTimeout(() => n.remove(), 6000); }
      });
    } catch (e) {}
  });
})();
