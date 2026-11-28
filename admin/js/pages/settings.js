'use strict';
Pages.settings = {
  title: 'الإعدادات',
  async render(root) {
    root.innerHTML = '<div class="grid2"><section class="card"><div class="card-head"><h3>حسابي</h3></div><div class="kv"><span>الاسم</span><b>' + esc(st.user.name) + '</b><span>اسم المستخدم</span><b dir="ltr" class="ltr-r">' + esc(st.user.username) + '</b><span>الدور</span><b>' + esc(ROLE_NAME[st.user.role] || '') + '</b></div><button class="btn" id="pwBtn">' + icon('lock') + ' تغيير كلمة المرور</button></section>' +
      '<section class="card"><div class="card-head"><h3>إشعارات الطلبات</h3></div><label class="switch field-check"><input type="checkbox" id="sndTog"' + (soundOn() ? ' checked' : '') + '><i></i><span>تشغيل الصوت عند وصول طلب أو حجز جديد (على هذا الجهاز)</span></label><button class="btn ghost" id="sndTest">' + icon('bell') + ' تجربة الصوت</button><p class="note-s">المتصفح لازم يكون مفتوح على اللوحة عشان يسمع الصوت. أول مرة ممكن يطلب منك تضغط في أي مكان بالصفحة.</p></section></div>' +
      '<section class="card"><div class="card-head"><h3>الموقع واللوحة</h3></div><div class="quick"><a class="quick-btn" href="../" target="_blank" rel="noopener">' + icon('link') + '<span>فتح الموقع</span></a>' + (can('users') ? '<a class="quick-btn" href="/api/backup">' + icon('download') + '<span>تنزيل نسخة احتياطية (JSON)</span></a>' : '') + '</div><p class="note-s">النسخة الاحتياطية فيها الإعدادات والمحتوى والأصناف والطلبات والحجوزات وسجل النشاطات. مفيهاش كلمات المرور.</p></section>';
    $('#sndTog').onchange = (e) => { localStorage.setItem('mg_sound', e.target.checked ? 'on' : 'off'); toast(e.target.checked ? 'تم تشغيل الصوت' : 'تم إيقاف الصوت'); };
    $('#sndTest').onclick = () => beep();
    $('#pwBtn').onclick = () => formModal({ title: 'تغيير كلمة المرور', size: 'sm', submitText: 'تغيير',
      fields: [{ k: 'current', label: 'كلمة المرور الحالية', type: 'password', req: 1 }, { k: 'next', label: 'كلمة المرور الجديدة', type: 'password', req: 1, hint: '8 أحرف على الأقل' }, { k: 'again', label: 'تأكيد الجديدة', type: 'password', req: 1 }],
      onSubmit: async (v) => { if (v.next !== v.again) { const e = new ApiError('كلمتا المرور غير متطابقتين', 400, { again: 'غير متطابقة' }); throw e; } await POST('/me/password', { current: v.current, next: v.next }); toast('تم تغيير كلمة المرور'); } });
  },
};
