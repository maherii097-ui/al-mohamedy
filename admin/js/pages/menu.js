'use strict';
/* قائمة الطعام + تصنيفات الطعام */
const toggleBtn = (on, key, label) => '<button class="tg' + (on ? ' on' : '') + '" data-tg="' + key + '" role="switch" aria-checked="' + !!on + '" aria-label="' + label + '"><i></i></button>';
const reorderBtns = () => '<div class="reorder"><button class="icon-btn sm" data-mv="-1" aria-label="أعلى">' + icon('up') + '</button><button class="icon-btn sm" data-mv="1" aria-label="أسفل">' + icon('down') + '</button></div>';

Pages.menu = {
  title: 'قائمة الطعام',
  f: { q: '', cat: '' }, items: [], cats: [],
  async render(root, ctx) {
    this.root = root;
    root.innerHTML = '<div class="toolbar"><div class="search">' + icon('search') + '<input id="mq" placeholder="ابحث عن صنف" value="' + esc(this.f.q) + '"></div><select id="mc" aria-label="التصنيف"></select><button class="btn" id="madd">' + icon('plus') + ' إضافة صنف</button></div><div class="card flush" id="mtable"></div>';
    this.table = dataTable($('#mtable'), { cols: this.cols(), rows: [], pageSize: 12, empty: 'لا توجد أصناف مطابقة', emptyIcon: 'menu' });
    $('#mq').oninput = debounce((e) => { this.f.q = e.target.value; this.apply(); }, 150);
    $('#mc').onchange = (e) => { this.f.cat = e.target.value; this.apply(); };
    $('#madd').onclick = () => this.form();
    $('#mtable').addEventListener('click', (e) => this.click(e));
    await this.refresh();
    if (ctx.q.get('add')) { history.replaceState(null, '', '#/menu'); this.form(); }
  },
  cols() {
    return [
      { key: 'img', label: 'الصورة', html: (r) => '<div class="thumb">' + (r.image ? '<img src="' + esc(url(r.image)) + '" alt="" loading="lazy">' : icon('image')) + '</div>' },
      { key: 'name', label: 'الصنف', html: (r) => '<b>' + esc(r.name) + '</b><small class="sub">' + esc(r.desc).slice(0, 60) + '</small>', sort: (r) => r.name },
      { key: 'cat', label: 'التصنيف', html: (r) => esc((this.cats.find((c) => c.id === r.cat) || {}).name || '—'), sort: (r) => r.cat },
      { key: 'price', label: 'السعر', html: (r) => (r.price == null ? '<span class="warn">بدون سعر</span>' : money(r.price)), sort: (r) => (r.price == null ? -1 : r.price) },
      { key: 'active', label: 'يظهر بالموقع', html: (r) => toggleBtn(r.active, 'active', 'يظهر بالموقع') },
      { key: 'available', label: 'متاح', html: (r) => toggleBtn(r.available, 'available', 'متاح') },
      { key: 'featured', label: 'مميز', html: (r) => '<button class="star' + (r.featured ? ' on' : '') + '" data-tg="featured" aria-label="مميز">' + icon('star') + '</button>' },
      { key: 'ord', label: 'الترتيب', html: reorderBtns },
      { key: 'act', label: '', html: () => '<div class="row-acts"><button class="icon-btn" data-edit aria-label="تعديل">' + icon('edit') + '</button><button class="icon-btn danger" data-del aria-label="حذف">' + icon('trash') + '</button></div>' },
    ];
  },
  async refresh() {
    const [a, b] = await Promise.all([GET('/items'), GET('/categories')]); this.items = a.rows; this.cats = b.rows;
    $('#mc').innerHTML = '<option value="">كل التصنيفات</option>' + this.cats.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === this.f.cat ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
    this.apply();
  },
  apply() { const q = this.f.q.trim().toLowerCase(); this.table.set(this.items.filter((i) => (!this.f.cat || i.cat === this.f.cat) && (!q || (i.name + ' ' + i.desc).toLowerCase().includes(q)))); },
  async click(e) {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return; const it = this.items.find((x) => x.id === tr.dataset.id); if (!it) return;
    const tg = e.target.closest('[data-tg]');
    if (tg) { const k = tg.dataset.tg; try { const r = await PATCH('/items/' + it.id, { [k]: !it[k] }); Object.assign(it, r.row); this.apply(); } catch (er) { fail(er); } return; }
    if (e.target.closest('[data-edit]')) return this.form(it);
    if (e.target.closest('[data-del]')) { if (await confirmBox('حذف "' + it.name + '" نهائيًا من القائمة؟', 'حذف', true)) { try { await DEL('/items/' + it.id); toast('تم حذف الصنف'); await this.refresh(); } catch (er) { fail(er); } } return; }
    const mv = e.target.closest('[data-mv]');
    if (mv) {
      const view = this.table.rows.slice().sort((a, b) => a.sort - b.sort), i = view.findIndex((x) => x.id === it.id), j = i + +mv.dataset.mv;
      if (j < 0 || j >= view.length) return;
      const all = this.items.slice().sort((a, b) => a.sort - b.sort), ai = all.findIndex((x) => x.id === view[i].id), aj = all.findIndex((x) => x.id === view[j].id);
      [all[ai], all[aj]] = [all[aj], all[ai]];
      try { await POST('/items/reorder', { ids: all.map((x) => x.id) }); await this.refresh(); } catch (er) { fail(er); }
    }
  },
  form(it) {
    const edit = !!it;
    formModal({
      title: edit ? 'تعديل الصنف' : 'إضافة صنف جديد', size: 'lg', values: it || { active: true, available: true, cat: this.f.cat || (this.cats[0] || {}).id },
      fields: [
        { k: 'name', label: 'اسم الصنف', req: 1, max: 80 },
        { k: 'cat', label: 'التصنيف', type: 'select', req: 1, opts: this.cats.map((c) => [c.id, c.name]) },
        { k: 'price', label: 'السعر (' + cur() + ')', type: 'number', hint: 'اتركه فاضي لو السعر لسه ما اتحددش' },
        { k: 'image', label: 'صورة الصنف', type: 'image' },
        { k: 'desc', label: 'الوصف', type: 'textarea', max: 400, full: 1 },
        { k: 'active', label: 'يظهر في الموقع', type: 'check' }, { k: 'available', label: 'متاح للطلب', type: 'check', hint: 'لو غير متاح يظهر بالموقع لكن العميل ما يقدرش يطلبه' },
        { k: 'featured', label: 'صنف مميز (يظهر في "أطباقنا الشهية" بالصفحة الرئيسية، ويلزم له صورة)', type: 'check' },
      ],
      onSubmit: async (v) => { if (edit) await PATCH('/items/' + it.id, v); else await POST('/items', v); toast(edit ? 'تم حفظ التعديل' : 'تمت إضافة الصنف'); await this.refresh(); },
    });
  },
};

Pages.categories = {
  title: 'تصنيفات الطعام', rows: [], items: [],
  async render(root, ctx) {
    this.root = root;
    root.innerHTML = '<div class="toolbar"><span class="muted">التصنيفات بتظهر كتبويبات في قائمة الموقع بنفس الترتيب</span><button class="btn" id="cadd">' + icon('plus') + ' إضافة تصنيف</button></div><div class="card flush" id="ctable"></div>';
    $('#cadd').onclick = () => this.form();
    this.table = dataTable($('#ctable'), { cols: this.cols(), rows: [], pageSize: 30, empty: 'لا توجد تصنيفات', emptyIcon: 'tags' });
    $('#ctable').addEventListener('click', (e) => this.click(e));
    await this.refresh();
  },
  cols() {
    return [
      { key: 'n', label: 'الاسم', html: (r) => '<b>' + esc(r.name) + '</b>' },
      { key: 'c', label: 'عدد الأصناف', html: (r) => num(this.items.filter((i) => i.cat === r.id).length) },
      { key: 'a', label: 'يظهر بالموقع', html: (r) => toggleBtn(r.active, 'active', 'يظهر بالموقع') },
      { key: 'o', label: 'الترتيب', html: reorderBtns },
      { key: 'x', label: '', html: () => '<div class="row-acts"><button class="icon-btn" data-edit aria-label="تعديل">' + icon('edit') + '</button><button class="icon-btn danger" data-del aria-label="حذف">' + icon('trash') + '</button></div>' },
    ];
  },
  async refresh() { const [a, b] = await Promise.all([GET('/categories'), GET('/items')]); this.rows = a.rows; this.items = b.rows; this.table.set(this.rows); },
  async click(e) {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return; const c = this.rows.find((x) => x.id === tr.dataset.id); if (!c) return;
    if (e.target.closest('[data-tg]')) { try { const r = await PATCH('/categories/' + c.id, { active: !c.active }); Object.assign(c, r.row); this.table.set(this.rows); } catch (er) { fail(er); } return; }
    if (e.target.closest('[data-edit]')) return this.form(c);
    if (e.target.closest('[data-del]')) { if (await confirmBox('حذف تصنيف "' + c.name + '"؟', 'حذف', true)) { try { await DEL('/categories/' + c.id); toast('تم حذف التصنيف'); await this.refresh(); } catch (er) { fail(er); } } return; }
    const mv = e.target.closest('[data-mv]');
    if (mv) { const a = this.rows.slice().sort((x, y) => x.sort - y.sort), i = a.findIndex((x) => x.id === c.id), j = i + +mv.dataset.mv; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; try { await POST('/categories/reorder', { ids: a.map((x) => x.id) }); await this.refresh(); } catch (er) { fail(er); } }
  },
  form(c) {
    formModal({ title: c ? 'تعديل التصنيف' : 'إضافة تصنيف', size: 'sm', values: c || { active: true }, fields: [{ k: 'name', label: 'اسم التصنيف', req: 1, max: 60 }, { k: 'active', label: 'يظهر في الموقع', type: 'check' }],
      onSubmit: async (v) => { if (c) await PATCH('/categories/' + c.id, v); else await POST('/categories', v); toast('تم الحفظ'); await this.refresh(); } });
  },
};
