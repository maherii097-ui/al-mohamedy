'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const { buildSeed } = require('./seed');

const ROOT = path.join(__dirname, '..');
const PORT = +process.env.PORT || 3000;
let db;

/* ---------- constants ---------- */
const PERMS = ['dashboard', 'orders', 'bookings', 'menu', 'categories', 'offers', 'gallery', 'content', 'restaurant', 'reports', 'users', 'activity', 'settings'];
const ROLE_PERMS = {
  admin: PERMS,
  orders: ['dashboard', 'orders'],
  bookings: ['dashboard', 'bookings'],
};
const ORDER_STATUS = { new: 'طلب جديد', accepted: 'تم قبول الطلب', preparing: 'قيد التجهيز', ready: 'جاهز للتسليم', delivered: 'تم التسليم', canceled: 'ملغي' };
const BOOKING_STATUS = { new: 'حجز جديد', accepted: 'تم القبول', confirmed: 'مؤكد', rejected: 'مرفوض', canceled: 'ملغي' };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };

/* ---------- helpers ---------- */
const clean = (s) => String(s).replace(/[<>]/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
const nid = (col) => String(++db.seq[col]);
const now = () => new Date().toISOString();
const persist = () => store.save(db);
class HttpError extends Error { constructor(code, msg, fields) { super(msg); this.code = code; this.fields = fields; } }
const bad = (msg, fields) => new HttpError(400, msg, fields);

function hashPw(pw) { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex'); }
function checkPw(pw, stored) {
  const [salt, h] = String(stored).split(':');
  const a = crypto.scryptSync(pw, salt, 64), b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

function validate(fields, body, partial) {
  const out = {}, err = {};
  for (const [k, f] of Object.entries(fields)) {
    let v = body[k];
    if (v === undefined) {
      if (partial) continue;
      if (f.req) { err[k] = 'مطلوب'; continue; }
      out[k] = f.def !== undefined ? f.def : f.t === 'b' ? false : f.t === 's' || f.t === 'img' ? '' : f.t === 'arr' ? [] : null;
      continue;
    }
    switch (f.t) {
      case 's':
        if (v === null) v = '';
        if (typeof v !== 'string') { err[k] = 'نص غير صالح'; break; }
        v = clean(v);
        if (f.req && !v) { err[k] = 'مطلوب'; break; }
        if (v.length > (f.max || 200)) { err[k] = 'أطول من المسموح (' + (f.max || 200) + ' حرف)'; break; }
        if (f.re && v && !f.re.test(v)) { err[k] = f.msg || 'قيمة غير صالحة'; break; }
        out[k] = v; break;
      case 'n':
        if (v === null || v === '') { if (f.req) err[k] = 'مطلوب'; else out[k] = null; break; }
        v = Number(v);
        if (!isFinite(v) || v < (f.min ?? 0) || v > (f.max ?? 1e8)) { err[k] = 'رقم غير صالح'; break; }
        out[k] = Math.round(v * 100) / 100; break;
      case 'b': out[k] = v === true || v === 'true' || v === 1; break;
      case 'd':
        if (v === null || v === '') { if (f.req) err[k] = 'مطلوب'; else out[k] = null; break; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) { err[k] = 'تاريخ غير صالح'; break; }
        out[k] = v; break;
      case 'img':
        if (v === null || v === '') { if (f.req) err[k] = 'الصورة مطلوبة'; else out[k] = ''; break; }
        if (typeof v !== 'string' || !/^(img\/[\w\-./]+|media\/[\w.]+|https:\/\/[^\s<>"']+)$/.test(v) || v.includes('..')) { err[k] = 'مسار صورة غير صالح'; break; }
        out[k] = v; break;
      case 'ref':
        if (!db[f.col].some((x) => x.id === String(v))) { err[k] = 'اختيار غير موجود'; break; }
        out[k] = String(v); break;
      case 'arr':
        if (!Array.isArray(v) || v.length > (f.len || 20) || v.some((x) => typeof x !== 'string' || clean(x).length > (f.max || 100))) { err[k] = 'قائمة غير صالحة'; break; }
        out[k] = v.map(clean); break;
      case 'enum':
        if (!f.values.includes(v)) { err[k] = 'قيمة غير صالحة'; break; }
        out[k] = v; break;
    }
  }
  if (Object.keys(err).length) throw bad('راجع الحقول المحددة', err);
  return out;
}

const PHONE = /^\+?[\d\s\-()]{7,20}$/;
const SCHEMAS = {
  items: { perm: 'menu', fields: {
    name: { t: 's', req: 1, max: 80 }, desc: { t: 's', max: 400 }, price: { t: 'n', min: 0 },
    cat: { t: 'ref', col: 'categories', req: 1 }, image: { t: 'img' },
    active: { t: 'b', def: true }, available: { t: 'b', def: true }, featured: { t: 'b' } },
    label: 'صنف', title: 'name' },
  categories: { perm: 'categories', fields: { name: { t: 's', req: 1, max: 60 }, image: { t: 'img' }, active: { t: 'b', def: true } }, label: 'تصنيف', title: 'name' },
  offers: { perm: 'offers', fields: {
    title: { t: 's', req: 1, max: 80 }, desc: { t: 's', max: 400 }, oldPrice: { t: 'n', min: 0 }, price: { t: 'n', min: 0 },
    image: { t: 'img' }, start: { t: 'd' }, end: { t: 'd' }, active: { t: 'b', def: true }, home: { t: 'b', def: true } },
    label: 'عرض', title: 'title' },
  gallery: { perm: 'gallery', fields: { src: { t: 'img', req: 1 }, title: { t: 's', max: 80 }, desc: { t: 's', max: 300 }, visible: { t: 'b', def: true } }, label: 'صورة', title: 'title' },
};
const SETTINGS_F = {
  name: { t: 's', req: 1, max: 80 }, nameEn: { t: 's', max: 80 },
  phone: { t: 's', max: 20, re: PHONE, msg: 'رقم هاتف غير صالح' },
  whatsapp: { t: 's', max: 20, re: /^\d{8,16}$/, msg: 'أرقام فقط بالصيغة الدولية بدون +' },
  address: { t: 's', max: 200 }, hours: { t: 's', max: 200 }, holidays: { t: 'arr', len: 7, max: 20 },
  mapEmbed: { t: 's', max: 600, re: /^https:\/\/www\.google\.com\/maps\/embed\?[^\s"'<>]+$/, msg: 'لازم رابط Embed من Google Maps' },
  mapLink: { t: 's', max: 400, re: /^https:\/\/[^\s"'<>]+$/, msg: 'رابط غير صالح' },
  facebook: { t: 's', max: 300, re: /^https:\/\/[^\s"'<>]+$/, msg: 'رابط غير صالح' },
  instagram: { t: 's', max: 300, re: /^https:\/\/[^\s"'<>]+$/, msg: 'رابط غير صالح' },
  tiktok: { t: 's', max: 300, re: /^https:\/\/[^\s"'<>]+$/, msg: 'رابط غير صالح' },
  youtube: { t: 's', max: 300, re: /^https:\/\/[^\s"'<>]+$/, msg: 'رابط غير صالح' },
  currency: { t: 's', req: 1, max: 12 }, acceptOrders: { t: 'b' }, acceptBookings: { t: 'b' },
};
const CONTENT_F = {
  logo: { t: 'img' }, heroImage: { t: 'img' }, heroTitle: { t: 's', req: 1, max: 40 }, heroSub: { t: 's', max: 40 }, tagline: { t: 's', max: 120 },
  features: { t: 'arr', len: 4, max: 50 }, dishesTitle: { t: 's', max: 60 }, aboutTitle: { t: 's', max: 60 }, aboutText: { t: 's', max: 800 },
  aboutImage: { t: 'img' }, aboutChefImage: { t: 'img' }, menuTitle: { t: 's', max: 60 }, offersTitle: { t: 's', max: 60 }, galleryTitle: { t: 's', max: 60 },
  contactTitle: { t: 's', max: 60 }, footerAddrTitle: { t: 's', max: 60 }, footerPhoneLabel: { t: 's', max: 60 }, copyright: { t: 's', max: 150 }, metaDescription: { t: 's', max: 300 },
};

/* ---------- activity / notifications / live events ---------- */
const adminClients = new Set(), publicClients = new Set();
function sse(set, ev, data, filter) {
  const msg = 'event: ' + ev + '\ndata: ' + JSON.stringify(data) + '\n\n';
  for (const c of set) { if (!filter || filter(c)) { try { c.res.write(msg); } catch (e) { set.delete(c); } } }
}
let pubTimer;
const publicChanged = () => { clearTimeout(pubTimer); pubTimer = setTimeout(() => sse(publicClients, 'public', { ts: Date.now() }), 250); };
function log(user, action, detail) {
  db.activity.unshift({ id: nid('activity'), user: user ? user.name || user.username : 'زائر', username: user ? user.username : '', action, detail: detail || '', at: now() });
  if (db.activity.length > 3000) db.activity.length = 3000;
}
const NOTIF_PERM = { order_new: 'orders', order_status: 'orders', booking_new: 'bookings', booking_status: 'bookings' };
function notify(type, title, body, ref) {
  const n = { id: nid('notifications'), type, title, body, ref: ref || '', read: [], at: now() };
  db.notifications.unshift(n);
  if (db.notifications.length > 1000) db.notifications.length = 1000;
  sse(adminClients, 'notify', { n, sound: type === 'order_new' || type === 'booking_new' }, (c) => can(c.user, NOTIF_PERM[type]));
  return n;
}
function can(user, perm) { return !!user && (user.role === 'admin' || (Array.isArray(user.perms) && user.perms.includes(perm))); }
const effPerms = (u) => (u.role === 'admin' ? PERMS : (u.perms || []).filter((p) => PERMS.includes(p)));
const publicUser = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, perms: effPerms(u), active: u.active, createdAt: u.createdAt, lastLogin: u.lastLogin || null, mustChange: false });

/* ---------- http plumbing ---------- */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new HttpError(413, 'الملف أكبر من المسموح')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJSON(req) {
  const buf = await readBody(req, 200 * 1024);
  if (!buf.length) return {};
  try { const j = JSON.parse(buf.toString('utf8')); if (j === null || typeof j !== 'object') throw 0; return j; } catch (e) { throw bad('بيانات غير صالحة'); }
}
const send = (res, code, obj, headers) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers)); res.end(JSON.stringify(obj)); };
const cookieOf = (req, name) => { const m = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(name + '=')); return m ? decodeURIComponent(m.slice(name.length + 1)) : null; };
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

const buckets = new Map();
function limit(key, max, ms) {
  const t = Date.now(); const b = (buckets.get(key) || []).filter((x) => t - x < ms);
  if (b.length >= max) { buckets.set(key, b); throw new HttpError(429, 'محاولات كثيرة. حاول بعد قليل'); }
  b.push(t); buckets.set(key, b);
}
setInterval(() => { const t = Date.now(); for (const [k, v] of buckets) if (!v.some((x) => t - x < 3600e3)) buckets.delete(k); for (const [h, s] of Object.entries(db ? db.sessions : {})) if (s.exp < t) delete db.sessions[h]; }, 600e3).unref();

function sessionUser(req) {
  const tok = cookieOf(req, 'mg_sid'); if (!tok) return null;
  const s = db.sessions[sha(tok)]; if (!s || s.exp < Date.now()) return null;
  const u = db.users.find((x) => x.id === s.uid);
  return u && u.active ? u : null;
}
function startSession(req, res, user, remember) {
  const tok = crypto.randomBytes(32).toString('hex');
  const ttl = remember ? 30 * 864e5 : 12 * 36e5;
  db.sessions[sha(tok)] = { uid: user.id, exp: Date.now() + ttl };
  user.lastLogin = now();
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return 'mg_sid=' + tok + '; HttpOnly; SameSite=Strict; Path=/' + secure + (remember ? '; Max-Age=' + ttl / 1000 : '');
}

/* ---------- public data ---------- */
const inRange = (o, today) => (!o.start || o.start <= today) && (!o.end || o.end >= today);
const cairoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
function publicData() {
  const s = db.settings, today = cairoToday();
  const cats = db.categories.filter((c) => c.active).sort((a, b) => a.sort - b.sort);
  const ids = new Set(cats.map((c) => c.id));
  return {
    settings: s, content: db.content, categories: cats,
    items: db.items.filter((i) => i.active && ids.has(i.cat)).sort((a, b) => a.sort - b.sort),
    offers: db.offers.filter((o) => o.active && o.home && inRange(o, today)).sort((a, b) => a.sort - b.sort),
    gallery: db.gallery.filter((g) => g.visible).sort((a, b) => a.sort - b.sort),
  };
}

/* ---------- routes ---------- */
const routes = [];
const R = (m, p, perm, h) => routes.push({ m, perm, h, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$') });

R('GET', '/api/public', false, () => [200, publicData()]);
R('GET', '/api/health', false, () => [200, { ok: true }]);

R('POST', '/api/orders', false, async (ctx) => {
  limit('ord:' + ctx.ip, 8, 10 * 60e3);
  if (!db.settings.acceptOrders) throw new HttpError(403, 'استقبال الطلبات متوقف حاليًا');
  const b = ctx.body;
  const v = validate({
    name: { t: 's', req: 1, max: 60 }, phone: { t: 's', req: 1, max: 20, re: PHONE, msg: 'رقم الموبايل غير صالح' },
    address: { t: 's', req: 1, max: 200 }, note: { t: 's', max: 300 },
  }, b);
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30) throw bad('الطلب فاضي');
  const lines = []; let total = 0, unpriced = false;
  for (const l of b.items) {
    const it = db.items.find((x) => x.id === String(l && l.id) && x.active);
    const qty = Math.floor(Number(l && l.qty));
    if (!it || !(qty >= 1 && qty <= 50)) throw bad('صنف غير صالح في الطلب');
    if (!it.available) throw bad('"' + it.name + '" غير متاح حاليًا');
    lines.push({ id: it.id, name: it.name, price: it.price, qty });
    if (it.price == null) unpriced = true; else total += it.price * qty;
  }
  const o = { id: nid('orders'), name: v.name, phone: v.phone, address: v.address, note: v.note, items: lines, total, unpriced, status: 'new', createdAt: now(), history: [{ status: 'new', at: now(), by: 'العميل' }] };
  db.orders.unshift(o);
  notify('order_new', 'طلب جديد #' + o.id, o.name + ' - ' + lines.reduce((n, l) => n + l.qty, 0) + ' صنف', o.id);
  log(null, 'طلب جديد', '#' + o.id);
  sse(adminClients, 'data', { col: 'orders' }, (c) => can(c.user, 'orders') || can(c.user, 'dashboard') || can(c.user, 'reports'));
  await persist();
  return [201, { ok: true, id: o.id }];
});

R('POST', '/api/bookings', false, async (ctx) => {
  limit('bk:' + ctx.ip, 8, 10 * 60e3);
  if (!db.settings.acceptBookings) throw new HttpError(403, 'استقبال الحجوزات متوقف حاليًا');
  const v = validate({
    name: { t: 's', req: 1, max: 60 }, phone: { t: 's', req: 1, max: 20, re: PHONE, msg: 'رقم الموبايل غير صالح' },
    guests: { t: 'n', req: 1, min: 1, max: 100 }, date: { t: 'd', req: 1 },
    time: { t: 's', req: 1, max: 5, re: /^([01]\d|2[0-3]):[0-5]\d$/, msg: 'وقت غير صالح' }, note: { t: 's', max: 300 },
  }, ctx.body);
  if (v.date < cairoToday()) throw bad('تاريخ الحجز لازم يكون النهارده أو بعده', { date: 'تاريخ قديم' });
  v.guests = Math.floor(v.guests);
  const b = Object.assign({ id: nid('bookings') }, v, { status: 'new', createdAt: now(), history: [{ status: 'new', at: now(), by: 'العميل' }] });
  db.bookings.unshift(b);
  notify('booking_new', 'حجز جديد #' + b.id, b.name + ' - ' + b.guests + ' أفراد - ' + b.date + ' ' + b.time, b.id);
  log(null, 'حجز جديد', '#' + b.id);
  sse(adminClients, 'data', { col: 'bookings' }, (c) => can(c.user, 'bookings') || can(c.user, 'dashboard') || can(c.user, 'reports'));
  await persist();
  return [201, { ok: true, id: b.id }];
});

/* auth */
R('GET', '/api/auth/state', false, (ctx) => [200, { needsSetup: db.users.length === 0, user: ctx.user ? publicUser(ctx.user) : null }]);
R('POST', '/api/auth/setup', false, async (ctx) => {
  if (db.users.length) throw new HttpError(403, 'تم إنشاء المدير بالفعل');
  limit('setup:' + ctx.ip, 10, 600e3);
  const v = validate({ username: { t: 's', req: 1, max: 30, re: /^[a-zA-Z0-9_.-]{3,30}$/, msg: 'حروف إنجليزية وأرقام فقط (3 على الأقل)' }, name: { t: 's', req: 1, max: 60 } }, ctx.body);
  const pw = String(ctx.body.password || '');
  if (pw.length < 8) throw bad('كلمة المرور 8 أحرف على الأقل', { password: 'قصيرة' });
  const u = { id: nid('users'), username: v.username.toLowerCase(), name: v.name, role: 'admin', perms: [], active: true, pw: hashPw(pw), createdAt: now() };
  db.users.push(u);
  const cookie = startSession(ctx.req, ctx.res, u, false);
  log(u, 'إنشاء حساب المدير', u.username);
  await persist();
  return [200, { user: publicUser(u) }, { 'Set-Cookie': cookie }];
});
R('POST', '/api/auth/login', false, async (ctx) => {
  const un = String(ctx.body.username || '').toLowerCase().trim();
  limit('login:' + ctx.ip, 15, 10 * 60e3); limit('loginu:' + un, 6, 10 * 60e3);
  const u = db.users.find((x) => x.username === un);
  if (!u || !u.active || !checkPw(String(ctx.body.password || ''), u.pw)) { await new Promise((r) => setTimeout(r, 400)); throw new HttpError(401, 'اسم المستخدم أو كلمة المرور غير صحيحة'); }
  const cookie = startSession(ctx.req, ctx.res, u, !!ctx.body.remember);
  log(u, 'تسجيل دخول');
  await persist();
  return [200, { user: publicUser(u) }, { 'Set-Cookie': cookie }];
});
R('POST', '/api/auth/logout', false, async (ctx) => {
  const tok = cookieOf(ctx.req, 'mg_sid');
  if (tok) delete db.sessions[sha(tok)];
  if (ctx.user) log(ctx.user, 'تسجيل خروج');
  await persist();
  return [200, { ok: true }, { 'Set-Cookie': 'mg_sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' }];
});
R('POST', '/api/me/password', null, async (ctx) => {
  const { current, next } = ctx.body;
  if (!checkPw(String(current || ''), ctx.user.pw)) throw bad('كلمة المرور الحالية غير صحيحة', { current: 'غير صحيحة' });
  if (String(next || '').length < 8) throw bad('كلمة المرور الجديدة 8 أحرف على الأقل', { next: 'قصيرة' });
  ctx.user.pw = hashPw(String(next));
  const keep = sha(cookieOf(ctx.req, 'mg_sid'));
  for (const [h, s] of Object.entries(db.sessions)) if (s.uid === ctx.user.id && h !== keep) delete db.sessions[h];
  log(ctx.user, 'تغيير كلمة المرور');
  await persist();
  return [200, { ok: true }];
});

/* live stream */
R('GET', '/api/stream', null, (ctx) => {
  ctx.res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  ctx.res.write('retry: 4000\n\n');
  const c = { res: ctx.res, user: ctx.user }; adminClients.add(c);
  const hb = setInterval(() => ctx.res.write(': hb\n\n'), 20000);
  ctx.req.on('close', () => { clearInterval(hb); adminClients.delete(c); });
  return null;
});
R('GET', '/api/public-stream', false, (ctx) => {
  ctx.res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  ctx.res.write('retry: 5000\n\n');
  const c = { res: ctx.res }; publicClients.add(c);
  const hb = setInterval(() => ctx.res.write(': hb\n\n'), 20000);
  ctx.req.on('close', () => { clearInterval(hb); publicClients.delete(c); });
  return null;
});

R('GET', '/api/dashboard', 'dashboard', () => {
  const today = cairoToday();
  return [200, {
    itemsCount: db.items.length, itemsActive: db.items.filter((i) => i.active).length, unpriced: db.items.filter((i) => i.price == null).length,
    offersActive: db.offers.filter((o) => o.active && inRange(o, today)).length, currency: db.settings.currency,
    orders: db.orders.map((o) => ({ id: o.id, name: o.name, total: o.total, unpriced: o.unpriced, status: o.status, createdAt: o.createdAt, items: o.items.map((l) => ({ name: l.name, qty: l.qty })) })),
    bookings: db.bookings.map((b) => ({ id: b.id, status: b.status, date: b.date, createdAt: b.createdAt })),
    acceptOrders: db.settings.acceptOrders, acceptBookings: db.settings.acceptBookings,
  }];
});
/* orders & bookings (admin) */
const anyOf = (...p) => p;
R('GET', '/api/orders', anyOf('orders', 'dashboard', 'reports'), () => [200, { rows: db.orders, statuses: ORDER_STATUS }]);
R('GET', '/api/bookings', anyOf('bookings', 'dashboard', 'reports'), () => [200, { rows: db.bookings, statuses: BOOKING_STATUS }]);
function statusRoute(col, label, statuses, perm, notifType) {
  R('PATCH', '/api/' + col + '/:id/status', perm, async (ctx) => {
    const o = db[col].find((x) => x.id === ctx.params.id); if (!o) throw new HttpError(404, 'غير موجود');
    const st = ctx.body.status; if (!statuses[st]) throw bad('حالة غير صالحة');
    if (o.status === st) return [200, { row: o }];
    const old = o.status; o.status = st; o.history.push({ status: st, at: now(), by: ctx.user.name });
    notify(notifType, label + ' #' + o.id + ': ' + statuses[st], o.name, o.id);
    log(ctx.user, 'تغيير حالة ' + label, '#' + o.id + ' من "' + statuses[old] + '" إلى "' + statuses[st] + '"');
    sse(adminClients, 'data', { col }, (c) => c.user.id !== ctx.user.id);
    await persist();
    return [200, { row: o }];
  });
}
statusRoute('orders', 'طلب', ORDER_STATUS, 'orders', 'order_status');
statusRoute('bookings', 'حجز', BOOKING_STATUS, 'bookings', 'booking_status');

/* generic CRUD collections */
for (const [col, sc] of Object.entries(SCHEMAS)) {
  R('GET', '/api/' + col, sc.perm, () => [200, { rows: db[col].slice().sort((a, b) => a.sort - b.sort) }]);
  R('POST', '/api/' + col, sc.perm, async (ctx) => {
    const v = validate(sc.fields, ctx.body);
    if (col === 'offers' && v.start && v.end && v.end < v.start) throw bad('تاريخ النهاية قبل البداية', { end: 'قبل البداية' });
    if (col === 'items') { if (db.items.length >= 500) throw bad('وصلت للحد الأقصى للأصناف'); }
    const row = Object.assign({ id: nid(col), sort: Math.max(0, ...db[col].map((x) => x.sort || 0)) + 1 }, v);
    db[col].push(row);
    log(ctx.user, 'إضافة ' + sc.label, row[sc.title] || row.id);
    publicChanged(); await persist();
    return [201, { row }];
  });
  R('PATCH', '/api/' + col + '/:id', sc.perm, async (ctx) => {
    const row = db[col].find((x) => x.id === ctx.params.id); if (!row) throw new HttpError(404, 'غير موجود');
    const v = validate(sc.fields, ctx.body, true);
    const s2 = Object.assign({}, row, v);
    if (col === 'offers' && s2.start && s2.end && s2.end < s2.start) throw bad('تاريخ النهاية قبل البداية', { end: 'قبل البداية' });
    if (col === 'items' && 'price' in v && v.price !== row.price) log(ctx.user, 'تعديل سعر', row.name + ': ' + (row.price ?? 'بدون') + ' ← ' + (v.price ?? 'بدون'));
    else log(ctx.user, 'تعديل ' + sc.label, row[sc.title] || row.id);
    Object.assign(row, v);
    publicChanged(); await persist();
    return [200, { row }];
  });
  R('DELETE', '/api/' + col + '/:id', sc.perm, async (ctx) => {
    const i = db[col].findIndex((x) => x.id === ctx.params.id); if (i < 0) throw new HttpError(404, 'غير موجود');
    const row = db[col][i];
    if (col === 'categories' && db.items.some((x) => x.cat === row.id)) throw bad('التصنيف فيه أصناف. انقلها أو احذفها الأول');
    db[col].splice(i, 1);
    log(ctx.user, 'حذف ' + sc.label, row[sc.title] || row.id);
    publicChanged(); await persist();
    return [200, { ok: true }];
  });
  R('POST', '/api/' + col + '/reorder', sc.perm, async (ctx) => {
    const ids = ctx.body.ids; if (!Array.isArray(ids)) throw bad('ترتيب غير صالح');
    ids.forEach((id, n) => { const r = db[col].find((x) => x.id === String(id)); if (r) r.sort = n + 1; });
    publicChanged(); await persist();
    return [200, { ok: true }];
  });
}

/* settings & content */
R('GET', '/api/settings', anyOf('restaurant', 'settings', 'dashboard', 'orders', 'bookings'), () => [200, { settings: db.settings }]);
R('PUT', '/api/settings', 'restaurant', async (ctx) => {
  const v = validate(SETTINGS_F, ctx.body, true);
  if (v.holidays) v.holidays = [...new Set(v.holidays)];
  Object.assign(db.settings, v);
  log(ctx.user, 'تعديل بيانات المطعم', Object.keys(v).join('، '));
  publicChanged(); await persist();
  return [200, { settings: db.settings }];
});
R('GET', '/api/content', 'content', () => [200, { content: db.content }]);
R('PUT', '/api/content', 'content', async (ctx) => {
  const v = validate(CONTENT_F, ctx.body, true);
  Object.assign(db.content, v);
  log(ctx.user, 'تعديل محتوى الموقع', Object.keys(v).join('، '));
  publicChanged(); await persist();
  return [200, { content: db.content }];
});

/* notifications */
R('GET', '/api/notifications', null, (ctx) => {
  const rows = db.notifications.filter((n) => can(ctx.user, NOTIF_PERM[n.type])).slice(0, 300).map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, ref: n.ref, at: n.at, read: n.read.includes(ctx.user.id) }));
  return [200, { rows, unread: rows.filter((r) => !r.read).length }];
});
R('POST', '/api/notifications/read', null, async (ctx) => {
  const ids = ctx.body.all ? null : (Array.isArray(ctx.body.ids) ? ctx.body.ids.map(String) : []);
  for (const n of db.notifications) if (can(ctx.user, NOTIF_PERM[n.type]) && (!ids || ids.includes(n.id)) && !n.read.includes(ctx.user.id)) n.read.push(ctx.user.id);
  await persist();
  return [200, { ok: true }];
});

/* users */
R('GET', '/api/users', 'users', () => [200, { rows: db.users.map(publicUser), roles: ROLE_PERMS, perms: PERMS }]);
const USER_F = {
  username: { t: 's', req: 1, max: 30, re: /^[a-zA-Z0-9_.-]{3,30}$/, msg: 'حروف إنجليزية وأرقام فقط (3 على الأقل)' },
  name: { t: 's', req: 1, max: 60 }, role: { t: 'enum', values: ['admin', 'orders', 'bookings', 'custom'], req: 1 },
  perms: { t: 'arr', len: 20, max: 20 }, active: { t: 'b', def: true },
};
function userPerms(v) {
  if (v.role === 'custom') { if ((v.perms || []).some((p) => !PERMS.includes(p))) throw bad('صلاحية غير صالحة'); return v.perms; }
  return v.role === 'admin' ? [] : ROLE_PERMS[v.role];
}
const adminsLeft = (exceptId) => db.users.filter((u) => u.role === 'admin' && u.active && u.id !== exceptId).length;
R('POST', '/api/users', 'users', async (ctx) => {
  const v = validate(USER_F, ctx.body);
  v.username = v.username.toLowerCase();
  if (db.users.some((u) => u.username === v.username)) throw bad('اسم المستخدم مستخدم', { username: 'مستخدم بالفعل' });
  const pw = String(ctx.body.password || ''); if (pw.length < 8) throw bad('كلمة المرور 8 أحرف على الأقل', { password: 'قصيرة' });
  const u = { id: nid('users'), username: v.username, name: v.name, role: v.role, perms: userPerms(v), active: v.active, pw: hashPw(pw), createdAt: now() };
  db.users.push(u); log(ctx.user, 'إضافة مستخدم', u.username); await persist();
  return [201, { row: publicUser(u) }];
});
R('PATCH', '/api/users/:id', 'users', async (ctx) => {
  const u = db.users.find((x) => x.id === ctx.params.id); if (!u) throw new HttpError(404, 'غير موجود');
  const v = validate(USER_F, ctx.body, true);
  if (v.username) { v.username = v.username.toLowerCase(); if (db.users.some((x) => x.username === v.username && x.id !== u.id)) throw bad('اسم المستخدم مستخدم', { username: 'مستخدم بالفعل' }); }
  const next = Object.assign({}, u, v);
  if (u.role === 'admin' && (next.role !== 'admin' || !next.active) && !adminsLeft(u.id)) throw bad('لازم يفضل مدير نظام واحد فعال على الأقل');
  if (u.id === ctx.user.id && !next.active) throw bad('مينفعش توقف حسابك');
  if ('role' in v || 'perms' in v) next.perms = userPerms(next);
  if (ctx.body.password) { if (String(ctx.body.password).length < 8) throw bad('كلمة المرور 8 أحرف على الأقل', { password: 'قصيرة' }); next.pw = hashPw(String(ctx.body.password)); for (const [h, s] of Object.entries(db.sessions)) if (s.uid === u.id) delete db.sessions[h]; }
  if (!next.active) for (const [h, s] of Object.entries(db.sessions)) if (s.uid === u.id) delete db.sessions[h];
  Object.assign(u, next); log(ctx.user, 'تعديل مستخدم', u.username); await persist();
  return [200, { row: publicUser(u) }];
});
R('DELETE', '/api/users/:id', 'users', async (ctx) => {
  const u = db.users.find((x) => x.id === ctx.params.id); if (!u) throw new HttpError(404, 'غير موجود');
  if (u.id === ctx.user.id) throw bad('مينفعش تحذف حسابك');
  if (u.role === 'admin' && !adminsLeft(u.id)) throw bad('لازم يفضل مدير نظام واحد فعال على الأقل');
  db.users = db.users.filter((x) => x !== u);
  for (const [h, s] of Object.entries(db.sessions)) if (s.uid === u.id) delete db.sessions[h];
  log(ctx.user, 'حذف مستخدم', u.username); await persist();
  return [200, { ok: true }];
});

R('GET', '/api/activity', 'activity', () => [200, { rows: db.activity.slice(0, 1000) }]);
R('GET', '/api/backup', 'users', (ctx) => {
  const { users, sessions, ...rest } = db;
  log(ctx.user, 'تنزيل نسخة احتياطية'); persist();
  return [200, rest, { 'Content-Disposition': 'attachment; filename="mohamedy-backup-' + cairoToday() + '.json"' }];
});

/* image upload: raw bytes, type checked by file signature, stored in the DB (Postgres online / files locally) */
function sniff(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.length > 12 && b.slice(0, 3).toString() === 'GIF') return 'image/gif';
  return null;
}
R('POST', '/api/upload', null, async (ctx) => {
  if (!['menu', 'offers', 'gallery', 'content', 'restaurant', 'categories'].some((p) => can(ctx.user, p))) throw new HttpError(403, 'غير مسموح');
  limit('up:' + ctx.user.id, 60, 10 * 60e3);
  const buf = await readBody(ctx.req, 4 * 1024 * 1024);
  const mime = sniff(buf); if (!mime) throw bad('الملف لازم يكون صورة JPG أو PNG أو WEBP أو GIF');
  const id = crypto.randomBytes(12).toString('hex');
  await store.putMedia(id, mime, buf);
  log(ctx.user, 'رفع صورة', Math.round(buf.length / 1024) + ' KB');
  await persist();
  return [201, { path: 'media/' + id + '.' + store.EXT[mime] }];
});

/* ---------- dispatcher ---------- */
async function api(req, res, url) {
  const route = routes.find((r) => r.m === req.method && r.re.test(url.pathname));
  if (!route) {
    if (routes.some((r) => r.re.test(url.pathname))) throw new HttpError(405, 'طريقة غير مسموحة');
    throw new HttpError(404, 'غير موجود');
  }
  const user = sessionUser(req);
  if (route.perm !== false) {
    if (!user) throw new HttpError(401, 'سجّل الدخول أولًا');
    if (route.perm && ![].concat(route.perm).some((p) => can(user, p))) throw new HttpError(403, 'ليس لديك صلاحية لهذا الإجراء');
  }
  if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'mg') throw new HttpError(403, 'طلب غير مصرح به');
  const isRaw = url.pathname === '/api/upload';
  const body = req.method === 'GET' || req.method === 'DELETE' || isRaw ? {} : await readJSON(req);
  const params = route.re.exec(url.pathname).groups || {};
  const r = await route.h({ req, res, user, body, params, ip: ipOf(req), query: url.searchParams });
  if (r === null) return;
  send(res, r[0], r[1], r[2]);
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/admin') { res.writeHead(301, { Location: '/admin/' }); return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const full = path.join(ROOT, p);
  const top = p.split('/')[1] || '';
  if (!full.startsWith(ROOT + path.sep) || ['server', 'node_modules', 'uploads'].includes(top) || top.startsWith('.') || /^(package(-lock)?\.json|render\.yaml|README.*|\.env.*)$/i.test(top)) { res.writeHead(404); return res.end('Not found'); }
  fs.stat(full, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ['.html', '.js', '.css'].includes(ext) ? 'no-cache' : 'public, max-age=3600' });
    fs.createReadStream(full).pipe(res);
  });
}

async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const m = /^\/media\/([a-f0-9]{24})\.(jpg|png|webp|gif)$/.exec(url.pathname);
    if (m) {
      const f = await store.getMedia(m[1]);
      if (!f) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': f.mime, 'Cache-Control': 'public, max-age=31536000, immutable' });
      return res.end(f.buf);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    serveStatic(req, res, url);
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (res.headersSent) return res.end();
    const code = e instanceof HttpError ? e.code : 500;
    send(res, code, { error: e instanceof HttpError ? e.message : 'حصل خطأ في السيرفر', fields: e.fields });
  }
}

(async () => {
  await store.init();
  db = await store.load();
  if (!db) { db = buildSeed(); await persist(); await store.flush(); console.log('تم إنشاء قاعدة البيانات من بيانات الموقع'); }
  const srv = http.createServer(handler);
  srv.listen(PORT, () => console.log('المحمدي يعمل على http://localhost:' + PORT + '  (التخزين: ' + store.kind() + ')  لوحة التحكم: /admin/'));
  const stop = async () => { await store.flush(); process.exit(0); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
})().catch((e) => { console.error('تعذر التشغيل:', e.message); process.exit(1); });
