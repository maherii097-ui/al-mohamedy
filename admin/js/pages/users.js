'use strict';
const PERM_LABEL = { dashboard: 'الرئيسية', orders: 'الطلبات', bookings: 'الحجوزات', menu: 'قائمة الطعام', categories: 'التصنيفات', offers: 'العروض', gallery: 'المعرض', content: 'محتوى الموقع', restaurant: 'بيانات المطعم', reports: 'التقارير', users: 'المستخدمون', activity: 'سجل النشاطات', settings: 'الإعدادات' };
Pages.users = {
  title: 'المستخدمون والصلاحيات', rows: [], perms: [],
  async render(root) {
    this.root = root;
    root.innerHTML = '<div class="toolbar"><span class="muted">مدير النظام: كل الصلاحيات · موظف الطلبات: الطلبات · موظف الحجوزات: الحجوزات · أو حدد صلاحيات مخصصة</span><button class="btn" id="uadd">' + icon('plus') + ' إضافة مستخدم</button></div><div class="card flush" id="utable"></div>';
    $('#uadd').onclick = () => this.form();
    this.table = dataTable($('#utable'), { cols: [
      { key: 'n', label: 'المستخدم', html: (r) => '<b>' + esc(r.name) + '</b><small class="sub" dir="ltr">@' + esc(r.username) + '</small>', sort: (r) => r.name },
      { key: 'r', label: 'الدور', html: (r) => esc(ROLE_NAME[r.role] || r.role) },
      { key: 'p', label: 'الصلاحيات', html: (r) => '<span class="clip">' + (r.role === 'admin' ? 'كل الصلاحيات' : esc(r.perms.map((p) => PERM_LABEL[p]).join('، '))) + '</span>' },
      { key: 'a', label: 'الحالة', html: (r) => (r.active ? '<span class="st st-delivered">فعّال</span>' : '<span class="st st-canceled">موقوف</span>') },
      { key: 'l', label: 'آخر دخول', html: (r) => fdt(r.lastLogin) },
      { key: 'x', label: '', html: () => '<div class="row-acts"><button class="icon-btn" data-edit aria-label="تعديل">' + icon('edit') + '</button><button class="icon-btn danger" data-del aria-label="حذف">' + icon('trash') + '</button></div>' },
    ], rows: [], pageSize: 20, emptyIcon: 'users' });
    $('#utable').addEventListener('click', async (e) => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return; const u = this.rows.find((x) => x.id === tr.dataset.id); if (!u) return;
      if (e.target.closest('[data-edit]')) this.form(u);
      if (e.target.closest('[data-del]') && await confirmBox('حذف المستخدم "' + u.name + '"؟', 'حذف', true)) { try { await DEL('/users/' + u.id); toast('تم حذف المستخدم'); await this.refresh(); } catch (er) { fail(er); } }
    });
    await this.refresh();
  },
  async refresh() { const r = await GET('/users'); this.rows = r.rows; this.perms = r.perms; this.table.set(this.rows); },
  form(u) {
    const edit = !!u;
    formModal({ title: edit ? 'تعديل المستخدم' : 'إضافة مستخدم', size: 'lg', values: u || { role: 'orders', active: true, perms: ['dashboard', 'orders'] },
      fields: [
        { k: 'name', label: 'الاسم', req: 1, max: 60 }, { k: 'username', label: 'اسم المستخدم (إنجليزي)', req: 1, max: 30, ltr: 1 },
        { k: 'role', label: 'الدور', type: 'select', opts: [['admin', 'مدير النظام'], ['orders', 'موظف الطلبات'], ['bookings', 'موظف الحجوزات'], ['custom', 'صلاحيات مخصصة']] },
        { k: 'password', label: edit ? 'كلمة مرور جديدة (اتركها فاضية لو مش هتغير)' : 'كلمة المرور', type: 'password', hint: '8 أحرف على الأقل' },
        { k: 'perms', label: 'الصلاحيات المخصصة', type: 'checks', opts: this.perms.map((p) => [p, PERM_LABEL[p]]), full: 1 },
        { k: 'active', label: 'الحساب فعّال', type: 'check' },
      ],
      onReady: (form) => { const sel = $('[name=role]', form), box = $('[data-field=perms]', form), t = () => { box.hidden = sel.value !== 'custom'; }; sel.onchange = t; t(); },
      onSubmit: async (v) => { if (!v.password) delete v.password; if (edit) await PATCH('/users/' + u.id, v); else await POST('/users', v); toast('تم الحفظ'); await this.refresh(); } });
  },
};
