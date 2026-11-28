'use strict';
/* First-run content: built from the site's own data/config.js + data/menu.js.
   No orders, bookings, users, prices or contact details are invented. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function readSite() {
  const w = {};
  for (const f of ['config.js', 'menu.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8'), { window: w });
  }
  return w;
}

function buildSeed() {
  const w = readSite();
  const S = w.SITE || {};
  const featured = new Set(['1', '2', '3', '4']);
  const doc = {
    version: 1,
    seq: {},
    users: [], sessions: {}, notifications: [], activity: [], orders: [], bookings: [],
    settings: {
      name: S.name || 'المحمدي للمشويات', nameEn: S.nameEn || 'AL MOHAMEDY GRILLS',
      phone: S.phone || '', whatsapp: S.whatsapp || '', address: S.address || '', hours: S.hours || '',
      holidays: [], mapEmbed: S.mapEmbed || '', mapLink: S.mapLink || '',
      facebook: S.facebook || '', instagram: S.instagram || '', tiktok: S.tiktok || '', youtube: S.youtube || '',
      currency: S.currency || 'ج.م', acceptOrders: true, acceptBookings: true,
    },
    content: {
      logo: 'img/logo.jpg', heroImage: 'img/heroA.jpg',
      heroTitle: 'المحمدي', heroSub: 'للمشويات', tagline: 'طعم أصيل .. بجودة عالية',
      features: ['خدمة توصيل سريعة', 'أيدي شيف محترفين', 'جودة مضمونة', 'مشويات على الفحم'],
      dishesTitle: 'أطباقنا الشهية',
      aboutTitle: 'من نحن',
      aboutText: 'في المحمدي للمشويات نحرص على تقديم أشهى الأطباق بأعلى معايير الجودة، مع أجواء عائلية مميزة وخدمة راقية ترضي جميع عملائنا.',
      aboutImage: 'img/about.jpg', aboutChefImage: 'img/chefart.jpg',
      menuTitle: 'قائمة الطعام', offersTitle: 'عروض المحمدي', galleryTitle: 'معرض الصور', contactTitle: 'احجز واطلب',
      footerAddrTitle: 'فرعنا الرئيسي', footerPhoneLabel: 'للطلب والاستفسار',
      copyright: 'المحمدي للمشويات. جميع الحقوق محفوظة.',
      metaDescription: 'المحمدي للمشويات: مشويات على الفحم، كفتة وكباب وفراخ وريش ضاني بطعم أصيل.',
    },
    categories: (w.CATEGORIES || []).map((c, i) => ({ id: c.id, name: c.name, image: '', active: true, sort: i + 1 })),
    items: (w.ITEMS || []).map((x, i) => ({
      id: String(x.id), cat: x.cat, name: x.name, desc: x.desc || '', price: x.price == null ? null : x.price,
      image: x.image || '', active: true, available: true, featured: featured.has(String(x.id)), sort: i + 1,
    })),
    offers: (w.OFFERS || []).map((o, i) => ({
      id: String(o.id), title: o.title, desc: o.desc || '', oldPrice: o.oldPrice == null ? null : o.oldPrice,
      price: o.price == null ? null : o.price, image: o.image || '', start: null, end: null, active: true, home: true, sort: i + 1,
    })),
    gallery: (w.GALLERY || []).map((g, i) => ({ id: 'g' + (i + 1), src: g.src, title: g.alt || '', desc: '', visible: true, sort: i + 1 })),
  };
  doc.seq = { items: doc.items.length + 100, categories: 100, offers: 100, gallery: doc.gallery.length + 100, orders: 1000, bookings: 0, users: 0, notifications: 0, activity: 0, media: 0 };
  return doc;
}
module.exports = { buildSeed };
