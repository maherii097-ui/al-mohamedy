'use strict';
Pages.home = {
  title: 'الرئيسية',
  data: null, mode: 'day',
  async render(root) {
    this.data = await GET('/dashboard');
    st.settings = st.settings || {}; st.settings.currency = this.data.currency;
    this.root = root; this.draw();
  },
  async refresh() { if (!this.root || !this.root.isConnected) return; this.data = await GET('/dashboard'); this.draw(); },
  draw() {
    const d = this.data, root = this.root, o = d.orders, by = (s) => o.filter((x) => x.status === s).length;
    const sales = o.filter((x) => x.status === 'delivered').reduce((s, x) => s + (x.total || 0), 0);
    const cards = [
      ['cart', 'إجمالي الطلبات', num(o.length)], ['bell', 'الطلبات الجديدة', num(by('new')), by('new') ? 'hot' : ''], ['flame', 'قيد التجهيز', num(by('preparing'))],
      ['check', 'الطلبات المكتملة', num(by('delivered'))], ['money', 'إجمالي المبيعات', money(sales), '', 'من الطلبات المسلّمة'], ['menu', 'أصناف الطعام', num(d.itemsCount), '', d.unpriced ? num(d.unpriced) + ' بدون سعر' : ''],
      ['calendar', 'الحجوزات', num(d.bookings.length)], ['percent', 'العروض النشطة', num(d.offersActive)],
    ];
    const quick = [['menu', 'إضافة صنف', 'menu', '?add=1'], ['percent', 'إضافة عرض', 'offers', '?add=1'], ['orders', 'الطلبات', 'orders', ''], ['calendar', 'الحجوزات', 'bookings', ''], ['image', 'رفع صور للمعرض', 'gallery', ''], ['chart', 'التقارير', 'reports', ''], ['store', 'بيانات المطعم', 'restaurant', '']];
    root.innerHTML = (d.acceptOrders && d.acceptBookings ? '' : '<div class="alert">' + icon('bell') + '<span>' + (!d.acceptOrders ? 'استقبال الطلبات متوقف حاليًا. ' : '') + (!d.acceptBookings ? 'استقبال الحجوزات متوقف حاليًا. ' : '') + (can('restaurant') ? '<a href="#/restaurant">تغيير من بيانات المطعم</a>' : '') + '</span></div>') +
      '<section class="stats">' + cards.map((c) => '<div class="stat ' + (c[3] || '') + '"><span class="stat-ic">' + icon(c[0]) + '</span><div><small>' + c[1] + '</small><b>' + c[2] + '</b>' + (c[4] ? '<em>' + c[4] + '</em>' : '') + '</div></div>').join('') + '</section>' +
      '<section class="grid2"><div class="card"><div class="card-head"><h3>المبيعات</h3><div class="chips sm"><button class="chip ' + (this.mode === 'day' ? 'on' : '') + '" data-m="day">يومي (14 يوم)</button><button class="chip ' + (this.mode === 'month' ? 'on' : '') + '" data-m="month">شهري (6 شهور)</button></div></div><div id="salesChart"></div><p class="note-s">المبيعات = مجموع الطلبات اللي حالتها "تم التسليم" وليها سعر.</p></div>' +
      '<div class="card"><div class="card-head"><h3>حالة الطلبات</h3></div><div id="statusChart"></div></div></section>' +
      '<section class="grid2"><div class="card"><div class="card-head"><h3>أحدث الطلبات</h3>' + (can('orders') ? '<a class="link" href="#/orders">عرض الكل</a>' : '') + '</div><div id="latest"></div></div>' +
      '<div class="card"><div class="card-head"><h3>أكثر الأطباق طلبًا</h3></div><div id="top"></div></div></section>' +
      '<section class="card"><div class="card-head"><h3>إجراءات سريعة</h3></div><div class="quick">' +
      quick.filter((q) => can(q[2])).map((q) => '<a class="quick-btn" href="#/' + q[2] + q[3] + '">' + icon(q[0]) + '<span>' + q[1] + '</span></a>').join('') + '</div></section>';
    this.charts(); this.lists();
    $$('[data-m]', root).forEach((b) => b.onclick = () => { this.mode = b.dataset.m; this.draw(); });
  },
  charts() {
    const o = this.data.orders.filter((x) => x.status === 'delivered'), data = [];
    if (this.mode === 'day') {
      for (let i = 13; i >= 0; i--) { const dt = new Date(Date.now() - i * 864e5), k = dayKey(dt.toISOString()); data.push({ k, label: new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'numeric', timeZone: 'Africa/Cairo' }).format(dt), value: 0 }); }
      o.forEach((x) => { const e = data.find((d) => d.k === dayKey(x.createdAt)); if (e) e.value += x.total || 0; });
    } else {
      const now = new Date();
      for (let i = 5; i >= 0; i--) { const dt = new Date(now.getFullYear(), now.getMonth() - i, 15); data.push({ k: dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'), label: new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(dt), value: 0 }); }
      o.forEach((x) => { const e = data.find((d) => d.k === dayKey(x.createdAt).slice(0, 7)); if (e) e.value += x.total || 0; });
    }
    barChart($('#salesChart'), data, { fmt: (v) => money(v), short: (v) => (v >= 1000 ? Math.round(v / 100) / 10 + 'k' : v), label: 'المبيعات', id: 's' });
    const c = { new: '#f3d38a', accepted: '#6ec1e4', preparing: '#e8923a', ready: '#a98bf0', delivered: '#5fc58a', canceled: '#d9534f' };
    donut($('#statusChart'), Object.entries(STATUS_ORDER).map(([k, l]) => ({ label: l, value: this.data.orders.filter((x) => x.status === k).length, color: c[k] })));
  },
  lists() {
    const o = this.data.orders, last = o.slice(0, 6);
    $('#latest').innerHTML = last.length ? '<ul class="mini">' + last.map((x) => '<li><a href="#/orders?open=' + x.id + '"><b>#' + esc(x.id) + '</b><span>' + esc(x.name) + '</span><em>' + money(x.total, x.unpriced) + '</em>' + badge(x.status) + '</a></li>').join('') + '</ul>' : '<div class="empty sm">' + icon('cart') + '<p>لسه مفيش طلبات</p></div>';
    const cnt = {}; o.filter((x) => x.status !== 'canceled').forEach((x) => x.items.forEach((l) => { cnt[l.name] = (cnt[l.name] || 0) + l.qty; }));
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 6), mx = top.length ? top[0][1] : 1;
    $('#top').innerHTML = top.length ? '<ul class="rank">' + top.map(([n, q], i) => '<li><span class="rk">' + num(i + 1) + '</span><div><b>' + esc(n) + '</b><i style="width:' + Math.round((q / mx) * 100) + '%"></i></div><em>' + num(q) + '</em></li>').join('') + '</ul>' : '<div class="empty sm">' + icon('flame') + '<p>هتظهر هنا بعد أول الطلبات</p></div>';
  },
};
