/* App shell: login/setup, sidebar, routing, notifications bell, live stream */
'use strict';
window.Pages = window.Pages || {};
const NAV = [
  ['home', 'الرئيسية', 'home', 'dashboard'], ['orders', 'الطلبات', 'orders', 'orders'], ['bookings', 'الحجوزات', 'calendar', 'bookings'],
  ['menu', 'قائمة الطعام', 'menu', 'menu'], ['categories', 'تصنيفات الطعام', 'tags', 'categories'], ['offers', 'العروض والخصومات', 'percent', 'offers'],
  ['gallery', 'معرض الصور', 'image', 'gallery'], ['content', 'محتوى الموقع', 'edit', 'content'], ['restaurant', 'بيانات المطعم', 'store', 'restaurant'],
  ['reports', 'التقارير', 'chart', 'reports'], ['users', 'المستخدمون والصلاحيات', 'users', 'users'], ['activity', 'سجل النشاطات', 'history', 'activity'],
  ['settings', 'الإعدادات', 'settings', 'settings'],
];
const ROLE_NAME = { admin: 'مدير النظام', orders: 'موظف الطلبات', bookings: 'موظف الحجوزات', custom: 'صلاحيات مخصصة' };
let current = null, counts = { orders: 0, bookings: 0 }, unread = 0, seen = new Set(), es = null, poll = null, titleTimer = null;

function showOnly(id) { ['boot', 'login', 'app'].forEach((x) => { $('#' + x).hidden = x !== id; }); }

/* ---------- login / setup ---------- */
function loginView(needsSetup) {
  showOnly('login');
  const box = $('#login');
  box.innerHTML = '<div class="login-card"><img class="login-logo" src="../img/logo.jpg" alt="المحمدي للمشويات"><h2>' + (needsSetup ? 'إنشاء حساب المدير' : 'تسجيل الدخول') + '</h2><p class="muted">' + (needsSetup ? 'أول مرة؟ أنشئ حساب مدير النظام. اختار كلمة مرور قوية (8 أحرف على الأقل).' : 'لوحة تحكم المحمدي للمشويات') + '</p>' +
    '<form id="loginForm" novalidate>' + (needsSetup ? '<div class="field" data-field="name"><label>الاسم</label><input name="name" maxlength="60" autocomplete="name"><small class="err"></small></div>' : '') +
    '<div class="field" data-field="username"><label>اسم المستخدم</label><input name="username" maxlength="30" dir="ltr" autocomplete="username" autofocus><small class="err"></small></div>' +
    '<div class="field" data-field="password"><label>كلمة المرور</label><div class="pw"><input name="password" type="password" dir="ltr" autocomplete="' + (needsSetup ? 'new-password' : 'current-password') + '"><button type="button" class="icon-btn" data-eye aria-label="إظهار كلمة المرور">' + icon('eye') + '</button></div><small class="err"></small></div>' +
    (needsSetup ? '<div class="field" data-field="password2"><label>تأكيد كلمة المرور</label><input name="password2" type="password" dir="ltr" autocomplete="new-password"><small class="err"></small></div>' : '<label class="switch"><input type="checkbox" name="remember"><i></i><span>تذكرني</span></label>') +
    '<button class="btn block" type="submit">' + (needsSetup ? 'إنشاء الحساب والدخول' : 'دخول') + '</button><p class="login-err" role="alert"></p></form></div>';
  bindFields(box);
  const form = $('#loginForm');
  form.onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(form), btn = $('button[type=submit]', form), er = $('.login-err', form); er.textContent = ''; showErrors(form, {});
    const v = Object.fromEntries(f.entries()); v.remember = !!f.get('remember');
    if (needsSetup && v.password !== v.password2) { showErrors(form, { password2: 'غير متطابقة' }); return; }
    btn.disabled = true; btn.classList.add('busy');
    try { const r = await api('POST', needsSetup ? '/auth/setup' : '/auth/login', v); await enter(r.user); }
    catch (err) { er.textContent = err.message; showErrors(form, err.fields); btn.disabled = false; btn.classList.remove('busy'); }
  };
}

/* ---------- shell ---------- */
async function enter(user) {
  st.user = user;
  try { st.settings = (await GET('/settings')).settings; } catch (e) { st.settings = null; }
  showOnly('app');
  $('#side').innerHTML = '<div class="side-brand"><img src="../img/logo.jpg" alt=""><div><b>المحمدي للمشويات</b><small>لوحة التحكم</small></div></div><nav id="nav"></nav>';
  const nav = $('#nav');
  nav.innerHTML = NAV.filter((n) => can(n[3])).map((n) => '<a href="#/' + n[0] + '" data-r="' + n[0] + '">' + icon(n[2]) + '<span>' + n[1] + '</span><em class="cnt" data-cnt="' + n[0] + '" hidden></em></a>').join('') +
    '<button class="nav-out" id="logoutBtn">' + icon('logout') + '<span>تسجيل الخروج</span></button>';
  $('#logoutBtn').onclick = logout;
  $('#menuBtn').innerHTML = icon('menuBars'); $('#bellBtn').insertAdjacentHTML('afterbegin', icon('bell')); $('#viewSite').innerHTML = icon('link') + ' عرض الموقع';
  $('#meBox').innerHTML = '<span class="av">' + esc((user.name || '?').trim().charAt(0)) + '</span><div><b>' + esc(user.name) + '</b><small>' + esc(ROLE_NAME[user.role] || '') + '</small></div>';
  $('#menuBtn').onclick = () => document.body.classList.toggle('side-open'); $('#scrim').onclick = () => document.body.classList.remove('side-open');
  $('#bellBtn').onclick = (e) => { e.stopPropagation(); toggleBell(); };
  document.addEventListener('click', (e) => { if (!e.target.closest('#bellPanel') && !e.target.closest('#bellBtn')) $('#bellPanel').hidden = true; });
  await loadNotifs(true);
  startLive();
  if (!location.hash || location.hash === '#') location.hash = '#/' + (NAV.find((n) => can(n[3])) || ['settings'])[0];
  route();
}
async function logout() {
  try { await POST('/auth/logout'); } catch (e) {}
  stopLive(); st.user = null; current = null; location.hash = ''; const s = await GET('/auth/state'); loginView(s.needsSetup);
}
window.addEventListener('mg-unauth', () => { if (st.user) { st.user = null; stopLive(); toast('انتهت الجلسة. سجّل الدخول تاني', 'err'); loginView(false); } });

/* ---------- routing ---------- */
const parseHash = () => { const h = location.hash.replace(/^#\/?/, ''); const [name, q] = h.split('?'); return { name: name || '', q: new URLSearchParams(q || '') }; };
async function route() {
  if (!st.user) return;
  document.body.classList.remove('side-open'); $('#modals').innerHTML = '';
  const { name, q } = parseHash();
  const page = Pages[name];
  const navItem = NAV.find((n) => n[0] === name);
  const allowed = name === 'notifications' || (page && (!navItem || can(navItem[3])));
  const view = $('#view');
  if (!page || !allowed) {
    $('#pageTitle').textContent = 'غير متاح'; current = null;
    view.innerHTML = '<div class="empty big">' + icon('lock') + '<p>' + (page ? 'ليس لديك صلاحية لهذه الصفحة' : 'الصفحة غير موجودة') + '</p></div>'; return;
  }
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === name));
  $('#pageTitle').textContent = page.title;
  document.title = page.title + ' | لوحة المحمدي';
  current = { name, page };
  loading(view, 4);
  try { await page.render(view, { q }); } catch (e) { if (e.code !== 401) view.innerHTML = '<div class="empty big">' + icon('x') + '<p>' + esc(e.message) + '</p><button class="btn" onclick="route()">إعادة المحاولة</button></div>'; }
  view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
}
window.addEventListener('hashchange', route);
const refreshCurrent = debounce(() => { if (current && current.page.refresh) current.page.refresh().catch(() => {}); }, 300);

/* ---------- notifications ---------- */
const NICON = { order_new: 'orders', order_status: 'orders', booking_new: 'calendar', booking_status: 'calendar' };
async function loadNotifs(first) {
  const r = await GET('/notifications'); unread = r.unread;
  const fresh = r.rows.filter((n) => !seen.has(n.id));
  r.rows.forEach((n) => seen.add(n.id));
  st.notifs = r.rows; paintBell();
  counts.orders = 0; counts.bookings = 0;
  r.rows.forEach((n) => { if (!n.read) { if (n.type === 'order_new') counts.orders++; if (n.type === 'booking_new') counts.bookings++; } });
  paintCounts();
  return first ? [] : fresh;
}
function paintBell() { const b = $('#bellCount'); b.hidden = !unread; b.textContent = unread > 99 ? '99+' : num(unread); }
function paintCounts() { ['orders', 'bookings'].forEach((k) => { const e = $('[data-cnt="' + k + '"]'); if (e) { e.hidden = !counts[k]; e.textContent = num(counts[k]); } }); }
function toggleBell() {
  const p = $('#bellPanel');
  p.hidden = !p.hidden; if (p.hidden) return;
  const rows = (st.notifs || []).slice(0, 8);
  p.innerHTML = '<div class="bp-head"><b>الإشعارات</b><button class="link" id="bpAll">تحديد الكل كمقروء</button></div>' +
    (rows.length ? rows.map((n) => '<a class="bp-row' + (n.read ? '' : ' unread') + '" href="' + notifHref(n) + '" data-nid="' + n.id + '">' + icon(NICON[n.type] || 'bell') + '<div><b>' + esc(n.title) + '</b><small>' + esc(n.body) + ' · ' + ago(n.at) + '</small></div></a>').join('') : '<div class="empty sm"><p>لا توجد إشعارات</p></div>') +
    '<a class="bp-foot" href="#/notifications">عرض كل الإشعارات</a>';
  $('#bpAll').onclick = async () => { await POST('/notifications/read', { all: true }); await loadNotifs(true); toggleBell(); toggleBell(); };
  $$('.bp-row', p).forEach((a) => a.onclick = async () => { POST('/notifications/read', { ids: [a.dataset.nid] }).then(() => loadNotifs(true)); p.hidden = true; });
}
function notifHref(n) { return (n.type.startsWith('booking') ? '#/bookings' : '#/orders') + '?open=' + encodeURIComponent(n.ref); }

function flashTitle(msg) {
  clearInterval(titleTimer); const base = document.title; let on = false;
  if (!document.hidden) return;
  titleTimer = setInterval(() => { on = !on; document.title = on ? '🔔 ' + msg : base; if (!document.hidden) { clearInterval(titleTimer); document.title = base; } }, 900);
}
function incoming(n, sound) {
  toast(n.title + (n.body ? ' - ' + n.body : ''), 'info');
  if (sound && soundOn()) beep();
  if (sound) flashTitle(n.title);
}
function startLive() {
  stopLive();
  try {
    es = new EventSource('/api/stream');
    es.addEventListener('notify', async (e) => {
      const d = JSON.parse(e.data); if (seen.has(d.n.id)) return; seen.add(d.n.id);
      incoming(d.n, d.sound); await loadNotifs(true); refreshCurrent();
    });
    es.addEventListener('data', () => refreshCurrent());
  } catch (e) {}
  /* fallback poll in case the connection is cut by a proxy or the server restarts */
  poll = setInterval(async () => {
    try { const fresh = await loadNotifs(false); fresh.filter((n) => !n.read && /_new$/.test(n.type)).forEach((n) => incoming(n, true)); if (fresh.length) refreshCurrent(); } catch (e) {}
  }, 25000);
}
function stopLive() { if (es) es.close(); es = null; clearInterval(poll); }

/* ---------- boot ---------- */
(async function init() {
  try {
    const s = await GET('/auth/state');
    if (s.user) await enter(s.user); else loginView(s.needsSetup);
  } catch (e) {
    showOnly('login'); $('#login').innerHTML = '<div class="login-card"><h2>تعذر الاتصال بالسيرفر</h2><p class="muted">' + esc(e.message) + '</p><button class="btn block" onclick="location.reload()">إعادة المحاولة</button></div>';
  }
})();
