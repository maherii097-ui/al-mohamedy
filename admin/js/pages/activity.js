'use strict';
Pages.activity = {
  title: 'سجل النشاطات', rows: [], q: '',
  async render(root) {
    this.root = root;
    root.innerHTML = '<div class="toolbar"><div class="search">' + icon('search') + '<input id="aq" placeholder="ابحث في السجل (مستخدم، عملية، تفاصيل)"></div></div><div class="card flush" id="atable"></div>';
    this.table = dataTable($('#atable'), { cols: [
      { key: 'at', label: 'التاريخ والوقت', html: (r) => fdt(r.at), sort: (r) => r.at }, { key: 'u', label: 'المستخدم', html: (r) => esc(r.user), sort: (r) => r.user },
      { key: 'a', label: 'العملية', html: (r) => '<b>' + esc(r.action) + '</b>', sort: (r) => r.action }, { key: 'd', label: 'التفاصيل', html: (r) => esc(r.detail) },
    ], rows: [], sortKey: 'at', sortDir: -1, pageSize: 20, empty: 'السجل فاضي', emptyIcon: 'history' });
    $('#aq').oninput = debounce((e) => { this.q = e.target.value.trim().toLowerCase(); this.apply(); }, 200);
    await this.refresh();
  },
  async refresh() { this.rows = (await GET('/activity')).rows; this.apply(); },
  apply() { this.table.set(this.q ? this.rows.filter((r) => (r.user + ' ' + r.action + ' ' + r.detail).toLowerCase().includes(this.q)) : this.rows); },
};

Pages.notifications = {
  title: 'سجل الإشعارات',
  async render(root) {
    this.root = root; await this.refresh();
  },
  async refresh() {
    const r = await GET('/notifications'), root = this.root;
    root.innerHTML = '<div class="toolbar"><span class="muted">' + num(r.unread) + ' غير مقروء</span><button class="btn ghost" id="nall">' + icon('check') + ' تحديد الكل كمقروء</button></div><div class="card flush">' +
      (r.rows.length ? '<ul class="nlist">' + r.rows.map((n) => '<li class="' + (n.read ? '' : 'unread') + '"><a href="' + notifHref(n) + '" data-nid="' + n.id + '">' + icon(NICON[n.type] || 'bell') + '<div><b>' + esc(n.title) + '</b><small>' + esc(n.body) + '</small></div><time>' + fdt(n.at) + '</time></a>' + (n.read ? '' : '<button class="link" data-read="' + n.id + '">مقروء</button>') + '</li>').join('') + '</ul>' : '<div class="empty">' + icon('bell') + '<p>لا توجد إشعارات</p></div>') + '</div>';
    $('#nall').onclick = async () => { await POST('/notifications/read', { all: true }); await loadNotifs(true); this.refresh(); };
    $$('[data-read]', root).forEach((b) => b.onclick = async () => { await POST('/notifications/read', { ids: [b.dataset.read] }); await loadNotifs(true); this.refresh(); });
    $$('[data-nid]', root).forEach((a) => a.addEventListener('click', () => { POST('/notifications/read', { ids: [a.dataset.nid] }).then(() => loadNotifs(true)); }));
  },
};
