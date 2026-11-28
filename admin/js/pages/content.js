'use strict';
/* محتوى الموقع + بيانات المطعم: صفحات نماذج مقسمة لأقسام */
function sectionForm(root, sections, values, onSave, note) {
  const all = sections.flatMap((s) => s.fields);
  root.innerHTML = '<form class="sec-form" novalidate>' + (note || '') + sections.map((s) => '<section class="card"><div class="card-head"><h3>' + esc(s.title) + '</h3></div>' + (s.desc ? '<p class="muted mb">' + esc(s.desc) + '</p>' : '') + '<div class="form-grid">' + s.fields.map((f) => fieldHtml(f, values[f.k])).join('') + '</div></section>').join('') +
    '<div class="savebar"><button class="btn" type="submit">' + icon('check') + ' حفظ التغييرات</button><span class="muted">أي تعديل بيتحفظ ويظهر على الموقع مباشرة</span></div></form>';
  const form = $('form', root); bindFields(form);
  form.onsubmit = async (e) => {
    e.preventDefault(); const b = $('[type=submit]', form); b.disabled = true; b.classList.add('busy'); showErrors(form, {});
    try { await onSave(readForm(form, all)); toast('تم الحفظ. التغييرات ظاهرة على الموقع'); }
    catch (er) { showErrors(form, er.fields); fail(er); }
    b.disabled = false; b.classList.remove('busy');
  };
}

Pages.content = {
  title: 'محتوى الموقع',
  async render(root) {
    const c = (await GET('/content')).content;
    const feat = (i) => ({ k: 'f' + i, label: 'الميزة ' + num(i + 1), max: 50 });
    const vals = Object.assign({}, c); (c.features || []).forEach((t, i) => { vals['f' + i] = t; });
    sectionForm(root, [
      { title: 'الهوية والصفحة الرئيسية', fields: [{ k: 'logo', label: 'اللوجو', type: 'image' }, { k: 'heroImage', label: 'صورة الصفحة الرئيسية (الخلفية)', type: 'image' }, { k: 'heroTitle', label: 'العنوان الرئيسي', req: 1, max: 40 }, { k: 'heroSub', label: 'العنوان الفرعي', max: 40 }, { k: 'tagline', label: 'العبارة التسويقية', max: 120, full: 1 }] },
      { title: 'مميزات المطعم', desc: 'الأربع مميزات اللي تحت الصفحة الرئيسية', fields: [0, 1, 2, 3].map(feat) },
      { title: 'من نحن', fields: [{ k: 'aboutTitle', label: 'عنوان القسم', max: 60 }, { k: 'aboutImage', label: 'صورة القسم', type: 'image' }, { k: 'aboutText', label: 'النص', type: 'textarea', rows: 4, max: 800, full: 1 }, { k: 'aboutChefImage', label: 'صورة الشيف', type: 'image' }] },
      { title: 'عناوين الأقسام', desc: 'أطباقنا الشهية بتتحدد من الأصناف المميزة في قائمة الطعام', fields: [{ k: 'dishesTitle', label: 'عنوان الأطباق الشهية', max: 60 }, { k: 'menuTitle', label: 'عنوان القائمة', max: 60 }, { k: 'offersTitle', label: 'عنوان العروض', max: 60 }, { k: 'galleryTitle', label: 'عنوان المعرض', max: 60 }, { k: 'contactTitle', label: 'عنوان الحجز والتواصل', max: 60 }] },
      { title: 'الفوتر والبيانات التعريفية', desc: 'أرقام التواصل والعنوان وروابط السوشيال وخرائط Google بتتعدل من "بيانات المطعم" وبتظهر في الفوتر تلقائيًا', fields: [{ k: 'footerAddrTitle', label: 'عنوان خانة العنوان', max: 60 }, { k: 'footerPhoneLabel', label: 'عنوان خانة الهاتف', max: 60 }, { k: 'copyright', label: 'نص الحقوق', max: 150, full: 1 }, { k: 'metaDescription', label: 'وصف الموقع في جوجل', type: 'textarea', max: 300, full: 1 }] },
    ], vals, async (v) => { v.features = [0, 1, 2, 3].map((i) => v['f' + i]); [0, 1, 2, 3].forEach((i) => delete v['f' + i]); await PUT('/content', v); },
    can('restaurant') ? '<a class="card linkcard" href="#/restaurant">' + icon('store') + '<div><b>أرقام التواصل والعنوان والسوشيال وخريطة Google</b><small>تتعدل من صفحة بيانات المطعم</small></div></a>' : '');
  },
};

const DAYS = [['sat', 'السبت'], ['sun', 'الأحد'], ['mon', 'الإثنين'], ['tue', 'الثلاثاء'], ['wed', 'الأربع'], ['thu', 'الخميس'], ['fri', 'الجمعة']];
Pages.restaurant = {
  title: 'بيانات المطعم',
  async render(root) {
    const s = (await GET('/settings')).settings; st.settings = s;
    sectionForm(root, [
      { title: 'حالة الاستقبال', desc: 'لو أوقفت الطلبات أو الحجوزات، العميل بيشوف رسالة إن الاستقبال متوقف', fields: [{ k: 'acceptOrders', label: 'استقبال الطلبات من الموقع', type: 'check' }, { k: 'acceptBookings', label: 'استقبال الحجوزات من الموقع', type: 'check' }] },
      { title: 'البيانات الأساسية', fields: [{ k: 'name', label: 'اسم المطعم', req: 1, max: 80 }, { k: 'nameEn', label: 'الاسم بالإنجليزي', max: 80, ltr: 1 }, { k: 'phone', label: 'رقم الهاتف', type: 'tel', max: 20, ltr: 1, hint: 'يظهر في الموقع وزر الاتصال' }, { k: 'whatsapp', label: 'رقم واتساب', max: 16, ltr: 1, hint: 'بالصيغة الدولية بدون +، مثال: 2010XXXXXXXX' }, { k: 'address', label: 'عنوان المطعم', max: 200, full: 1 }, { k: 'currency', label: 'العملة', req: 1, max: 12 }] },
      { title: 'مواعيد العمل', fields: [{ k: 'hours', label: 'مواعيد العمل', max: 200, full: 1, placeholder: 'مثال: يوميًا من 12 ظهرًا حتى 2 بعد منتصف الليل' }, { k: 'holidays', label: 'أيام الإجازة', type: 'checks', opts: DAYS.map(([k, l]) => [l, l]), full: 1 }] },
      { title: 'الموقع وروابط التواصل', fields: [{ k: 'mapLink', label: 'رابط الموقع على خرائط Google', max: 400, ltr: 1, full: 1, placeholder: 'https://maps.google.com/...' }, { k: 'mapEmbed', label: 'رابط تضمين الخريطة (Embed src)', max: 600, ltr: 1, full: 1, hint: 'من Google Maps: مشاركة ← تضمين خريطة ← انسخ قيمة src فقط' },
        { k: 'facebook', label: 'فيسبوك', max: 300, ltr: 1 }, { k: 'instagram', label: 'إنستجرام', max: 300, ltr: 1 }, { k: 'tiktok', label: 'تيك توك', max: 300, ltr: 1 }, { k: 'youtube', label: 'يوتيوب', max: 300, ltr: 1 }] },
    ], s, async (v) => { st.settings = (await PUT('/settings', v)).settings; });
  },
};
