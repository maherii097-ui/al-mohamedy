'use strict';
Pages.reports = {
  title: 'التقارير',
  tab: 'sales', range: 'month', from: '', to: '', orders: [], bookings: [], group: 'day',
  async render(root) {
    this.root = root;
    const [o, b] = await Promise.all([can('orders') || can('reports') ? GET('/orders') : { rows: [] }, can('bookings') || can('reports') ? GET('/bookings') : { rows: [] }]);
    this.orders = o.rows; this.bookings = b.rows; this.draw();
  },
  period() {
    const t = todayKey(), d = (n) => dayKey(new Date(Date.now() - n * 864e5).toISOString());
    if (this.range === 'today') return [t, t];
    if (this.range === 'week') return [d(6), t];
    if (this.range === 'month') return [t.slice(0, 8) + '01', t];
    if (this.range === '30') return [d(29), t];
    if (this.range === 'all') return ['0000-01-01', '9999-12-31'];
    return [this.from || '0000-01-01', this.to || '9999-12-31'];
  },
  draw() {
    const [a, b] = this.period();
    const ord = this.orders.filter((x) => { const k = dayKey(x.createdAt); return k >= a && k <= b; });
    const bk = this.bookings.filter((x) => { const k = dayKey(x.createdAt); return k >= a && k <= b; });
    this.ord = ord; this.bk = bk;
    const tabs = [['sales', 'المبيعات'], ['orders', 'الطلبات'], ['top', 'الأصناف الأكثر طلبًا'], ['bookings', 'الحجوزات']];
    this.root.innerHTML = '<div class="toolbar wrap"><div class="chips">' + [['today', 'اليوم'], ['week', 'آخر 7 أيام'], ['month', 'هذا الشهر'], ['30', 'آخر 30 يوم'], ['all', 'الكل'], ['custom', 'فترة محددة']].map(([k, l]) => '<button class="chip' + (this.range === k ? ' on' : '') + '" data-r="' + k + '">' + l + '</button>').join('') + '</div>' +
      (this.range === 'custom' ? '<label class="dt">من <input type="date" id="rf" value="' + this.from + '"></label><label class="dt">إلى <input type="date" id="rt" value="' + this.to + '"></label>' : '') +
      '<div class="spacer"></div><button class="btn ghost sm" id="rx">' + icon('download') + ' Excel</button><button class="btn ghost sm" id="rp">' + icon('print') + ' PDF / طباعة</button></div>' +
      '<div class="tabs">' + tabs.map(([k, l]) => '<button class="tab' + (this.tab === k ? ' on' : '') + '" data-t="' + k + '">' + l + '</button>').join('') + '</div><div id="rbody"></div>';
    $$('[data-r]', this.root).forEach((x) => x.onclick = () => { this.range = x.dataset.r; this.draw(); });
    $$('[data-t]', this.root).forEach((x) => x.onclick = () => { this.tab = x.dataset.t; this.draw(); });
    if ($('#rf')) { $('#rf').onchange = (e) => { this.from = e.target.value; this.draw(); }; $('#rt').onchange = (e) => { this.to = e.target.value; this.draw(); }; }
    this.body();
    $('#rx').onclick = () => this.exportX(); $('#rp').onclick = () => this.print();
  },
  data() {
    const t = this.tab, done = this.ord.filter((x) => x.status === 'delivered');
    if (t === 'sales') {
      const g = this.group, map = {};
      const key = (iso) => { const k = dayKey(iso); if (g === 'day') return k; if (g === 'month') return k.slice(0, 7); const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 1) % 7)); return 'أسبوع من ' + dayKey(d.toISOString()); };
      done.forEach((x) => { const k = key(x.createdAt); (map[k] = map[k] || { k, n: 0, s: 0 }); map[k].n++; map[k].s += x.total || 0; });
      const rows = Object.values(map).sort((a, b) => (a.k < b.k ? -1 : 1));
      return { head: ['الفترة', 'عدد الطلبات المسلمة', 'المبيعات (' + cur() + ')'], rows: rows.map((r) => [r.k, r.n, r.s]), chart: rows.map((r) => ({ label: r.k.replace('أسبوع من ', '').slice(g === 'month' ? 0 : 5), value: r.s })), total: ['الإجمالي', done.length, done.reduce((s, x) => s + (x.total || 0), 0)] };
    }
    if (t === 'orders') return { head: ['رقم', 'العميل', 'التاريخ', 'الحالة', 'الإجمالي (' + cur() + ')'], rows: this.ord.map((x) => [x.id, x.name, fdt(x.createdAt), STATUS_ORDER[x.status], x.total == null ? '' : x.total]), total: ['الإجمالي', this.ord.length, ''] };
    if (t === 'top') {
      const c = {}; this.ord.filter((x) => x.status !== 'canceled').forEach((x) => x.items.forEach((l) => { const e = (c[l.name] = c[l.name] || { n: l.name, q: 0, s: 0 }); e.q += l.qty; e.s += (l.price || 0) * l.qty; }));
      const rows = Object.values(c).sort((a, b) => b.q - a.q); return { head: ['الصنف', 'الكمية المطلوبة', 'القيمة (' + cur() + ')'], rows: rows.map((r) => [r.n, r.q, r.s]), chart: rows.slice(0, 10).map((r) => ({ label: r.n.slice(0, 10), value: r.q })) };
    }
    return { head: ['رقم', 'العميل', 'الهاتف', 'الأشخاص', 'الموعد', 'الحالة'], rows: this.bk.map((x) => [x.id, x.name, x.phone, x.guests, x.date + ' ' + x.time, STATUS_BOOKING[x.status]]), total: ['الإجمالي', this.bk.length, '', '', '', ''] };
  },
  body() {
    const d = (this.cache = this.data()), box = $('#rbody');
    const sum = this.tab === 'sales' ? '<div class="stats sm"><div class="stat"><span class="stat-ic">' + icon('money') + '</span><div><small>إجمالي المبيعات</small><b>' + money(d.total[2]) + '</b></div></div><div class="stat"><span class="stat-ic">' + icon('check') + '</span><div><small>طلبات مسلّمة</small><b>' + num(d.total[1]) + '</b></div></div><div class="stat"><span class="stat-ic">' + icon('cart') + '</span><div><small>متوسط الطلب</small><b>' + money(d.total[1] ? Math.round(d.total[2] / d.total[1]) : 0) + '</b></div></div></div>' : '';
    box.innerHTML = sum + (d.chart ? '<div class="card"><div class="card-head"><h3>' + (this.tab === 'sales' ? 'المبيعات' : 'الأكثر طلبًا') + '</h3>' + (this.tab === 'sales' ? '<div class="chips sm">' + [['day', 'يومي'], ['week', 'أسبوعي'], ['month', 'شهري']].map(([k, l]) => '<button class="chip' + (this.group === k ? ' on' : '') + '" data-g="' + k + '">' + l + '</button>').join('') + '</div>' : '') + '</div><div id="rchart"></div></div>' : '') + '<div class="card flush" id="rtable"></div>' + (this.tab === 'sales' ? '<p class="note-s">المبيعات تحسب الطلبات اللي حالتها "تم التسليم" بأسعارها وقت الطلب.</p>' : '');
    if (d.chart) barChart($('#rchart'), d.chart.slice(-24), { fmt: (v) => String(v), id: 'r' });
    $$('[data-g]', box).forEach((x) => x.onclick = () => { this.group = x.dataset.g; this.draw(); });
    dataTable($('#rtable'), { cols: d.head.map((h, i) => ({ key: 'c' + i, label: h, html: (r) => esc(r.v[i] == null ? '' : typeof r.v[i] === 'number' ? num(r.v[i]) : r.v[i]), sort: (r) => r.v[i] })), rows: d.rows.map((v, i) => ({ id: i, v })), pageSize: 20, empty: 'لا توجد بيانات في هذه الفترة', emptyIcon: 'chart' });
  },
  title2() { const names = { sales: 'تقرير المبيعات', orders: 'تقرير الطلبات', top: 'الأصناف الأكثر طلبًا', bookings: 'تقرير الحجوزات' }; const [a, b] = this.period(); return names[this.tab] + (this.range === 'all' ? '' : ' (' + a + ' إلى ' + b + ')'); },
  exportX() { const d = this.cache; exportXls('mohamedy-' + this.tab + '-' + todayKey(), [{ title: this.title2(), head: d.head, rows: d.rows.concat(d.total ? [d.total] : []) }]); },
  print() { const d = this.cache; printHtml(this.title2(), '<h2>' + esc((st.settings || {}).name || 'المحمدي للمشويات') + '</h2><h3>' + esc(this.title2()) + '</h3><div class="muted">' + fdt(new Date().toISOString()) + '</div><table><tr>' + d.head.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr>' + d.rows.concat(d.total ? [d.total] : []).map((r) => '<tr>' + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</table>'); },
};
