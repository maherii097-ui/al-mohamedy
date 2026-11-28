'use strict';
Pages.gallery = {
  title: 'معرض الصور', rows: [],
  async render(root) {
    this.root = root;
    root.innerHTML = '<div class="toolbar"><span class="muted">الصور بتظهر في معرض الموقع بنفس الترتيب</span><label class="btn">' + icon('upload') + ' رفع صور<input type="file" id="gup" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden></label></div><div id="ggrid"></div>';
    $('#gup').onchange = async (e) => {
      const files = [...e.target.files]; let ok = 0;
      for (const f of files) { try { const p = await uploadImage(f); await POST('/gallery', { src: p, title: f.name.replace(/\.[^.]+$/, '').slice(0, 60), visible: true }); ok++; } catch (er) { toast(f.name + ': ' + er.message, 'err'); } }
      e.target.value = ''; if (ok) { toast('تم رفع ' + num(ok) + ' صورة'); await this.refresh(); }
    };
    $('#ggrid').addEventListener('click', (e) => this.click(e));
    await this.refresh();
  },
  async refresh() { this.rows = (await GET('/gallery')).rows; this.draw(); },
  draw() {
    const g = $('#ggrid');
    if (!this.rows.length) { g.className = ''; g.innerHTML = '<div class="empty big">' + icon('image') + '<p>المعرض فاضي. ارفع أول صورة.</p></div>'; return; }
    g.className = 'gal-admin';
    g.innerHTML = this.rows.map((r, i) => '<figure class="gitem' + (r.visible ? '' : ' hidden') + '" data-id="' + esc(r.id) + '"><img src="' + esc(url(r.src)) + '" alt="" loading="lazy"><figcaption><b>' + esc(r.title || 'بدون عنوان') + '</b><small>' + esc(r.desc) + '</small></figcaption><div class="gbar"><button class="icon-btn sm" data-mv="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="تقديم">' + icon('up') + '</button><button class="icon-btn sm" data-mv="1"' + (i === this.rows.length - 1 ? ' disabled' : '') + ' aria-label="تأخير">' + icon('down') + '</button><button class="icon-btn sm" data-vis aria-label="إظهار أو إخفاء">' + icon(r.visible ? 'eye' : 'eyeoff') + '</button><button class="icon-btn sm" data-edit aria-label="تعديل">' + icon('edit') + '</button><button class="icon-btn sm danger" data-del aria-label="حذف">' + icon('trash') + '</button></div></figure>').join('');
  },
  async click(e) {
    const f = e.target.closest('.gitem'); if (!f) return; const r = this.rows.find((x) => x.id === f.dataset.id); if (!r) return;
    try {
      if (e.target.closest('[data-vis]')) { Object.assign(r, (await PATCH('/gallery/' + r.id, { visible: !r.visible })).row); this.draw(); }
      else if (e.target.closest('[data-edit]')) this.form(r);
      else if (e.target.closest('[data-del]')) { if (await confirmBox('حذف الصورة من المعرض؟', 'حذف', true)) { await DEL('/gallery/' + r.id); toast('تم حذف الصورة'); await this.refresh(); } }
      else { const mv = e.target.closest('[data-mv]'); if (mv && !mv.disabled) { const a = this.rows.slice(), i = a.findIndex((x) => x.id === r.id), j = i + +mv.dataset.mv; [a[i], a[j]] = [a[j], a[i]]; await POST('/gallery/reorder', { ids: a.map((x) => x.id) }); await this.refresh(); } }
    } catch (er) { fail(er); }
  },
  form(r) {
    formModal({ title: 'تعديل الصورة', size: 'md', values: r, fields: [{ k: 'src', label: 'الصورة', type: 'image', req: 1 }, { k: 'title', label: 'العنوان', max: 80 }, { k: 'desc', label: 'الوصف', type: 'textarea', max: 300, full: 1 }, { k: 'visible', label: 'تظهر في الموقع', type: 'check' }],
      onSubmit: async (v) => { await PATCH('/gallery/' + r.id, v); toast('تم الحفظ'); await this.refresh(); } });
  },
};
