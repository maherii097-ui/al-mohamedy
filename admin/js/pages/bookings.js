'use strict';
Pages.bookings = {
  title: 'الحجوزات',
  filters: { q: '', status: '' }, rows: [],
  async render(root, ctx) {
    this.root = root; this.open = ctx.q.get('open');
    root.innerHTML = '<div class="toolbar"><div class="search">' + icon('search') + '<input id="bq" placeholder="بحث بالاسم أو الهاتف أو رقم الحجز" value="' + esc(this.filters.q) + '"></div></div><div id="bchips"></div><div class="card flush" id="btable"></div>';
    this.table = dataTable($('#btable'), { cols: this.cols(), rows: [], sortKey: 'when', sortDir: -1, pageSize: 12, empty: 'لا توجد حجوزات', emptyIcon: 'calendar', rowClass: (r) => (r.status === 'new' ? 'row-new' : '') });
    $('#bq').oninput = debounce((e) => { this.filters.q = e.target.value; this.apply(); }, 200);
    $('#btable').addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      await this.setStatus(b.closest('tr').dataset.id, b.dataset.a);
    });
    await this.refresh();
    if (this.open) { const r = this.rows.find((x) => x.id === this.open); if (r) this.details(r); history.replaceState(null, '', '#/bookings'); }
  },
  cols() {
    const acts = (r) => {
      const a = []; const B = (s, t, c) => a.push('<button class="btn sm ' + (c || 'ghost') + '" data-a="' + s + '">' + t + '</button>');
      if (r.status === 'new') { B('accepted', 'قبول', ''); B('rejected', 'رفض', 'danger'); }
      if (r.status === 'accepted') { B('confirmed', 'تأكيد', ''); B('canceled', 'إلغاء', 'danger'); }
      if (r.status === 'confirmed') B('canceled', 'إلغاء', 'danger');
      if (['rejected', 'canceled'].includes(r.status)) B('new', 'إعادة فتح');
      return '<div class="row-acts">' + a.join('') + '</div>';
    };
    return [
      { key: 'id', label: 'رقم', html: (r) => '<b class="gold">#' + esc(r.id) + '</b>', sort: (r) => +r.id },
      { key: 'name', label: 'العميل', html: (r) => esc(r.name), sort: (r) => r.name },
      { key: 'phone', label: 'الهاتف', html: (r) => '<span dir="ltr">' + esc(r.phone) + '</span>' },
      { key: 'guests', label: 'عدد الأشخاص', html: (r) => num(r.guests), sort: (r) => r.guests },
      { key: 'when', label: 'تاريخ وتوقيت الحجز', html: (r) => fd(r.date) + ' · ' + esc(r.time), sort: (r) => r.date + r.time },
      { key: 'note', label: 'ملاحظات', html: (r) => (r.note ? '<span class="clip">' + esc(r.note) + '</span>' : '—') },
      { key: 'st', label: 'الحالة', html: (r) => badge(r.status, STATUS_BOOKING) },
      { key: 'act', label: 'إجراء', html: acts },
    ];
  },
  async refresh() {
    const r = await GET('/bookings'); this.rows = r.rows;
    $('#bchips').innerHTML = statusTabs(STATUS_BOOKING, this.filters.status, 'كل الحالات');
    $$('#bchips [data-chip]').forEach((b) => b.onclick = () => { this.filters.status = b.dataset.chip; $$('#bchips .chip').forEach((c) => c.classList.toggle('on', c === b)); this.apply(); });
    this.apply();
  },
  apply() { const q = this.filters.q.trim().toLowerCase(); this.table.set(this.rows.filter((r) => (!this.filters.status || r.status === this.filters.status) && (!q || ('#' + r.id + ' ' + r.name + ' ' + r.phone).toLowerCase().includes(q)))); },
  async setStatus(id, status) {
    try { const r = await PATCH('/bookings/' + id + '/status', { status }); const i = this.rows.findIndex((x) => x.id === id); if (i >= 0) this.rows[i] = r.row; this.apply(); toast('تم تحديث الحجز #' + id + ': ' + STATUS_BOOKING[status]); } catch (e) { fail(e); }
  },
  details(r) { openModal('حجز #' + r.id, '<div class="kv"><span>العميل</span><b>' + esc(r.name) + '</b><span>الهاتف</span><b dir="ltr" class="ltr-r">' + esc(r.phone) + '</b><span>عدد الأشخاص</span><b>' + num(r.guests) + '</b><span>الموعد</span><b>' + fd(r.date) + ' ' + esc(r.time) + '</b><span>الحالة</span><b>' + badge(r.status, STATUS_BOOKING) + '</b></div>' + (r.note ? '<div class="note-box"><b>ملاحظات:</b> ' + esc(r.note) + '</div>' : ''), { size: 'sm' }); },
};
