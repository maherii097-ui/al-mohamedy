'use strict';
Pages.offers = {
  title: 'العروض والخصومات', rows: [],
  async render(root, ctx) {
    this.root = root;
    root.innerHTML = '<div class="toolbar"><span class="muted">العرض يظهر بالموقع لما يكون فعّال، وعليه علامة "يظهر في الموقع"، وفي فترة صلاحيته</span><button class="btn" id="oadd">' + icon('plus') + ' إضافة عرض</button></div><div id="ogrid"></div>';
    $('#oadd').onclick = () => this.form();
    $('#ogrid').addEventListener('click', (e) => this.click(e));
    await this.refresh();
    if (ctx.q.get('add')) { history.replaceState(null, '', '#/offers'); this.form(); }
  },
  async refresh() { this.rows = (await GET('/offers')).rows; this.draw(); },
  state(o) { const t = todayKey(); if (!o.active) return ['off', 'موقوف']; if (o.start && o.start > t) return ['soon', 'لم يبدأ']; if (o.end && o.end < t) return ['ended', 'منتهي']; return ['live', 'ساري']; },
  draw() {
    const g = $('#ogrid');
    if (!this.rows.length) { g.innerHTML = '<div class="empty big">' + icon('percent') + '<p>لا توجد عروض. أضف أول عرض.</p></div>'; return; }
    g.className = 'cards-grid';
    g.innerHTML = this.rows.map((o, i) => { const [k, l] = this.state(o); return '<article class="ocard" data-id="' + esc(o.id) + '"><div class="oimg">' + (o.image ? '<img src="' + esc(url(o.image)) + '" alt="" loading="lazy">' : icon('gift')) + '<span class="st st-o-' + k + '">' + l + '</span></div><div class="obody"><h4>' + esc(o.title) + '</h4><p>' + esc(o.desc) + '</p><div class="prices">' + (o.oldPrice != null ? '<s>' + money(o.oldPrice) + '</s>' : '') + '<b>' + (o.price == null ? '<span class="warn">بدون سعر</span>' : money(o.price)) + '</b></div><small class="muted">' + (o.start || o.end ? fd(o.start) + ' ← ' + fd(o.end) : 'بدون تاريخ محدد') + '</small>' +
      '<div class="ofoot"><label class="mini-sw">فعّال ' + toggleBtn(o.active, 'active', 'فعّال') + '</label><label class="mini-sw">بالموقع ' + toggleBtn(o.home, 'home', 'يظهر في الموقع') + '</label></div>' +
      '<div class="row-acts"><button class="icon-btn sm" data-mv="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="أعلى">' + icon('up') + '</button><button class="icon-btn sm" data-mv="1"' + (i === this.rows.length - 1 ? ' disabled' : '') + ' aria-label="أسفل">' + icon('down') + '</button><button class="icon-btn" data-edit aria-label="تعديل">' + icon('edit') + '</button><button class="icon-btn danger" data-del aria-label="حذف">' + icon('trash') + '</button></div></div></article>'; }).join('');
  },
  async click(e) {
    const c = e.target.closest('.ocard'); if (!c) return; const o = this.rows.find((x) => x.id === c.dataset.id); if (!o) return;
    const tg = e.target.closest('[data-tg]');
    if (tg) { try { const r = await PATCH('/offers/' + o.id, { [tg.dataset.tg]: !o[tg.dataset.tg] }); Object.assign(o, r.row); this.draw(); } catch (er) { fail(er); } return; }
    if (e.target.closest('[data-edit]')) return this.form(o);
    if (e.target.closest('[data-del]')) { if (await confirmBox('حذف عرض "' + o.title + '"؟', 'حذف', true)) { try { await DEL('/offers/' + o.id); toast('تم حذف العرض'); await this.refresh(); } catch (er) { fail(er); } } return; }
    const mv = e.target.closest('[data-mv]');
    if (mv && !mv.disabled) { const a = this.rows.slice(), i = a.findIndex((x) => x.id === o.id), j = i + +mv.dataset.mv; [a[i], a[j]] = [a[j], a[i]]; try { await POST('/offers/reorder', { ids: a.map((x) => x.id) }); await this.refresh(); } catch (er) { fail(er); } }
  },
  form(o) {
    formModal({ title: o ? 'تعديل العرض' : 'إضافة عرض جديد', size: 'lg', values: o || { active: true, home: true },
      fields: [
        { k: 'title', label: 'عنوان العرض', req: 1, max: 80 }, { k: 'image', label: 'صورة العرض', type: 'image' },
        { k: 'desc', label: 'وصف العرض', type: 'textarea', max: 400, full: 1 },
        { k: 'oldPrice', label: 'السعر الأصلي (' + cur() + ')', type: 'number' }, { k: 'price', label: 'سعر العرض (' + cur() + ')', type: 'number' },
        { k: 'start', label: 'تاريخ البداية', type: 'date' }, { k: 'end', label: 'تاريخ النهاية', type: 'date' },
        { k: 'active', label: 'العرض فعّال', type: 'check' }, { k: 'home', label: 'يظهر في الموقع', type: 'check' },
      ],
      onSubmit: async (v) => { if (o) await PATCH('/offers/' + o.id, v); else await POST('/offers', v); toast('تم الحفظ'); await this.refresh(); } });
  },
};
