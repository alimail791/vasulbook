// Growth engine for EMart: pages Google and AI search can find, self-serve shop sign-up
// from the website (no area admin needed), and payments that confirm themselves.
//
//   /near                   every area and shop type (hub page for search engines)
//   /near/:area             shops in one area
//   /near/:area/:type       one shop type in one area (e.g. /near/anna-nagar/grocery)
//   /s/:id                  shop page (existing) gets Store + price-list schema via shopSeo()
//   /add                    add your shop from the website -> finishes on WhatsApp
//   /sitemap.xml /robots.txt /llms.txt /<INDEXNOW_KEY>.txt
const crypto = require('crypto');
const express = require('express');
const cfg = require('./config');
const db = require('./db');
const bot = require('./bot');
const pay = require('./pay');
const catalog = require('./catalog');
const web = require('./web');

const r = express.Router();
r.use(web.langMw);
const { esc, waLink, typeIcon } = web;
const BASE = () => cfg.PUBLIC_URL || 'https://emart.vasulbook.com';
const slug = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';
const rs = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const km = (a, b) => {
  const R = 6371, q = (x) => (x * Math.PI) / 180;
  const h = Math.sin(q(b.lat - a.lat) / 2) ** 2 + Math.cos(q(a.lat)) * Math.cos(q(b.lat)) * Math.sin(q(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const seo = (path, extra = {}) => ({ ...extra, canonical: BASE() + path, alternates: ['en', 'ta', 'hi'].map((k) => [k, BASE() + path + (k === 'en' ? '' : '?lang=' + k)]) });
const pill = (href, label, on) => `<a href="${href}" style="text-decoration:none;font-size:13px;padding:6px 11px;border-radius:16px;border:1px solid ${on ? '#1b7f3b;background:#1b7f3b;color:#fff' : '#cfd8d2;background:#fff'}">${label}</a>`;

async function init() {
  await db.q(`create table if not exists joins(code text primary key, data jsonb not null, ip text, used_by text, used_at timestamptz, created_at timestamptz default now());`);
}

/* ------------------------------------------------------------------ helpers */
async function areaBySlug(s) { return (await db.areas.active()).find((a) => slug(a.name) === s) || null; }
// Shops in an area: shops assigned to it, plus live shops inside its radius
async function shopsIn(a) {
  const live = await db.shops.live();
  return live.filter((s) => s.area_id === a.id || (a.lat != null && s.lat != null && km(a, s) <= Number(a.radius_km || cfg.DEFAULT_RADIUS_KM)));
}
const itemCounts = async () => Object.fromEntries((await db.all('select shop_id, count(*)::int n from items where stock>0 group by shop_id')).map((x) => [x.shop_id, x.n]));
const shopRow = (s, tname, n, t) => `<a class="shop" href="/s/${s.id}"><span class="ic">${typeIcon(tname)}</span><span><b>${esc(s.name)}</b><span class="mt">${tname ? esc(tname) + ' · ' : ''}${esc(s.area || '')} · ${t((n || 0) + ' items')}<br>${s.delivery ? t(`🛵 Delivery ${rs(s.del_fee)} · 🏃 Pickup`) : t('🏃 Pickup only')}</span></span><span class="go">›</span></a>`;
const joinCta = (t, a) => `<a class="btn" href="/add${a ? '?area=' + a.id : ''}">${t('🏪 Add your shop')}</a>`;

/* -------------------------------------------------------------------- pages */
r.get('/near', async (req, res) => {
  const t = req.t, areas = await db.areas.active(), live = await db.shops.live();
  const counts = await Promise.all(areas.map(async (a) => (await shopsIn(a)).length));
  const body = `<h1 style="font-size:22px;margin:4px 4px 10px">${t(`${cfg.BRAND} – local shops by area`)}</h1>
<div class="box mt" style="font-size:14px">${t('Order groceries, vegetables, milk, meat and more from shops near you – on WhatsApp or here. Store pickup or home delivery.')} (${live.length} ${t('shops')})</div>
${areas.map((a, i) => `<a class="shop" href="/near/${slug(a.name)}"><span class="ic">📍</span><span><b>${esc(a.name)}</b><span class="mt">${counts[i]} ${t('shops')}</span></span><span class="go">›</span></a>`).join('') || `<div class="box">${t('Areas are coming soon.')}</div>`}
<p style="text-align:center">${joinCta(t)}</p>`;
  res.send(web.layout(req, `Order from local shops by area | ${cfg.BRAND}`, body, '', seo('/near', { desc: 'Order groceries, vegetables, milk and more from local shops near you on WhatsApp.' })));
});

async function areaPage(req, res, a, type) {
  const t = req.t, all = await shopsIn(a), counts = await itemCounts();
  const types = await catalog.types(false), tname = Object.fromEntries(types.map((x) => [x.id, x.name]));
  const list = type ? all.filter((s) => s.type_id === type.id) : all;
  const present = types.filter((x) => all.some((s) => s.type_id === x.id));
  const what = type ? type.name : 'Shops';
  const path = `/near/${slug(a.name)}${type ? '/' + slug(type.name) : ''}`;
  const title = `${what} in ${a.name} – order online, home delivery | ${cfg.BRAND}`;
  const n = list.length, del = list.filter((s) => s.delivery).length;
  const intro = n ? t(`${n} ${type ? type.name.toLowerCase() + ' ' : ''}${n === 1 ? 'shop' : 'shops'} in ${a.name} take orders on WhatsApp${del ? `, ${del} with home delivery` : ''}. See prices and order in a minute.`)
    : t(`No ${type ? type.name.toLowerCase() + ' ' : ''}shops in ${a.name} yet. Shop owners here can join and get orders on WhatsApp.`);
  const faq = [
    [`How do I order from shops in ${a.name}?`, `Open a shop below, add items and place the order – or send "Hi" to ${cfg.BRAND} on WhatsApp and share your location. Choose store pickup or home delivery and pay by UPI or cash.`],
    [`Is there home delivery in ${a.name}?`, del ? `Yes – ${del} of these shops deliver. The delivery charge is shown on each shop.` : 'Shops here offer store pickup now; home delivery is added as shops opt in.'],
    [`How can my shop in ${a.name} join ${cfg.BRAND}?`, `Use the "Add your shop" form. One-time setup fee ${rs(cfg.SETUP_FEE)}, then ${cfg.COMM * 100}% of monthly sales. You add items and prices from WhatsApp.`],
  ];
  const body = `<h1 style="font-size:22px;margin:4px 4px 10px">${type ? typeIcon(type.name) : '📍'} ${esc(t(what))} ${t('in')} ${esc(a.name)}</h1>
<div class="box"><p class="mt" style="font-size:14px;margin:0 0 8px">${esc(intro)}</p><a class="btn" href="${waLink('Hi')}">${t('💬 Order on WhatsApp')}</a> ${joinCta(t, a)}</div>
${present.length > 1 || type ? `<div class="box where">${pill(`/near/${slug(a.name)}`, t('All'), !type)}${present.map((x) => pill(`/near/${slug(a.name)}/${slug(x.name)}`, `${typeIcon(x.name)} ${esc(t(x.name))} (${all.filter((s) => s.type_id === x.id).length})`, type && type.id === x.id)).join('')}</div>` : ''}
${list.map((s) => shopRow(s, tname[s.type_id], counts[s.id], t)).join('') || `<div class="box">${t('Be the first shop here.')}<br><br>${joinCta(t, a)}</div>`}
<h2>${t('Questions')}</h2>${faq.map(([q, x]) => `<div class="box"><b>${esc(t(q))}</b><p class="mt" style="font-size:14px;margin:4px 0 0">${esc(t(x))}</p></div>`).join('')}
<p class="mt" style="text-align:center">${t('Other areas')}: ${(await db.areas.active()).filter((x) => x.id !== a.id).slice(0, 20).map((x) => `<a href="/near/${slug(x.name)}">${esc(x.name)}</a>`).join(' · ')}</p>`;
  const schema = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: BASE() + path, about: { '@type': 'Place', name: a.name, ...(a.lat != null ? { geo: { '@type': 'GeoCoordinates', latitude: a.lat, longitude: a.lng } } : {}) },
      mainEntity: { '@type': 'ItemList', numberOfItems: n, itemListElement: list.slice(0, 30).map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BASE()}/s/${s.id}`, name: s.name })) } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, x]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: x } })) },
  ];
  res.send(web.layout(req, title, body + ld(schema), '', seo(path, { noindex: !n, desc: intro })));
}
r.get('/near/:area', async (req, res, next) => { const a = await areaBySlug(req.params.area); if (!a) return next(); areaPage(req, res, a, null).catch(next); });
r.get('/near/:area/:type', async (req, res, next) => {
  const a = await areaBySlug(req.params.area), ty = (await catalog.types(false)).find((x) => slug(x.name) === req.params.type);
  if (!a || !ty) return next();
  areaPage(req, res, a, ty).catch(next);
});

// Extra <head> for the shop page: canonical, description and Store schema with its price list
function shopSeo(s, items, stype) {
  const inStock = items.filter((i) => i.stock > 0);
  const typ = /grocer|kirana|super/i.test(stype && stype.name) ? 'GroceryStore' : /veg|fruit/i.test(stype && stype.name) ? 'GroceryStore' : /meat|fish/i.test(stype && stype.name) ? 'Store' : /dairy|bakery/i.test(stype && stype.name) ? 'Bakery' : 'Store';
  const desc = `${s.name}${s.area ? ', ' + s.area : ''}: order ${inStock.slice(0, 4).map((i) => i.name).join(', ')}${inStock.length > 4 ? ' and more' : ''} on WhatsApp. ${s.delivery ? 'Home delivery or store pickup.' : 'Store pickup.'}`;
  return {
    ...seo(`/s/${s.id}`), desc, noindex: !inStock.length,
    ld: { '@context': 'https://schema.org', '@type': typ, name: s.name, url: `${BASE()}/s/${s.id}`,
      address: { '@type': 'PostalAddress', addressLocality: s.area || undefined, addressRegion: 'Tamil Nadu', addressCountry: 'IN' },
      ...(s.lat != null ? { geo: { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lng } } : {}),
      hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Price list', itemListElement: inStock.slice(0, 60).map((i) => ({ '@type': 'Offer', price: String(i.price), priceCurrency: 'INR', availability: 'https://schema.org/InStock', itemOffered: { '@type': 'Product', name: i.name, category: i.cat } })) } },
  };
}

/* ------------------------------------------------------------- web sign-up */
const mkCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (const b of crypto.randomBytes(6)) s += A[b % A.length]; return s; };
const hits = new Map();
function limited(ip) { const now = Date.now(), h = (hits.get(ip) || []).filter((x) => now - x < 3600e3); h.push(now); hits.set(ip, h); if (hits.size > 5000) hits.clear(); return h.length > 8; }

r.get('/add', async (req, res) => {
  const t = req.t, areas = await db.areas.active(), types = await catalog.types(false);
  const inp = 'style="width:100%;font:inherit;padding:9px;border:1px solid #cfd8d2;border-radius:8px"';
  const err = req.query.e ? `<p class="err">${esc(t({ loc: 'Please tap "Use my location" or pick your area.', name: 'Please enter your shop name.', many: 'Too many tries. Please try again later.' }[req.query.e] || 'Please check the form.'))}</p>` : '';
  const body = `<div class="box"><h1 style="font-size:21px;margin:4px 0">🏪 ${t(`Get your shop on ${cfg.BRAND}`)}</h1>
<p class="mt" style="font-size:14px">${t(`Customers near you order on WhatsApp and on your own shop page. You add items and prices from WhatsApp. One-time setup ${rs(cfg.SETUP_FEE)}, then only ${cfg.COMM * 100}% of monthly sales.`)}</p>${cfg.FREE_SETUP_SHOPS > 0 && (await bot.freeSetupLeft()) > 0 ? `<p style="font-size:15px;color:#15803d"><b>🎁 Launch offer: no setup fee for our first ${cfg.FREE_SETUP_SHOPS} shops.</b></p>` : ''}${err}
<form method="post" action="/add" style="display:flex;flex-direction:column;gap:10px">
<label>${t('Shop name')}<br><input name="name" required maxlength="60" ${inp}></label>
<label>${t('Shop type')}<br><select name="type" ${inp}>${types.map((x) => `<option value="${x.id}">${typeIcon(x.name)} ${esc(t(x.name))}</option>`).join('')}<option value="">🏪 ${t('Other')}</option></select></label>
<label><input type="checkbox" name="delivery" value="1"> ${t('I want home delivery for my customers')}</label>
<div><button type="button" onclick="loc()" style="font:inherit;padding:9px 12px;border-radius:8px;border:1px solid #1b7f3b;background:#fff;color:#1b7f3b">📍 ${t('Use my location (at the shop)')}</button> <span id="ls" class="mt"></span></div>
${areas.length ? `<label>${t('…or pick your area')}<br><select name="area" ${inp}><option value="">—</option>${areas.map((a) => `<option value="${a.id}"${+req.query.area === a.id ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>` : ''}
<label>${t('Street / landmark')}<br><input name="address" maxlength="120" ${inp}></label>
<input type="hidden" name="lat" id="lat"><input type="hidden" name="lng" id="lng"><input type="hidden" name="lang" value="${esc(req.lang)}">
<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
<button class="big" style="background:#25d366">${t('Continue on WhatsApp →')}</button></form>
<p class="mt">${t('The last step happens on WhatsApp, so we know the number is yours. Your shop goes live as soon as the setup fee is paid – automatically.')}</p></div>
<script>function loc(){var s=document.getElementById('ls');if(!navigator.geolocation){s.textContent='Not available';return}s.textContent='…';navigator.geolocation.getCurrentPosition(function(p){document.getElementById('lat').value=p.coords.latitude.toFixed(6);document.getElementById('lng').value=p.coords.longitude.toFixed(6);s.textContent='✅'},function(){s.textContent='Please allow location, or pick your area'})}</script>`;
  res.send(web.layout(req, `Sell online from your shop on WhatsApp | ${cfg.BRAND}`, body, '', seo('/add', { desc: `Take orders on WhatsApp from customers near your shop. Setup ${rs(cfg.SETUP_FEE)}, then ${cfg.COMM * 100}% of sales.` })));
});
r.post('/add', express.urlencoded({ extended: false, limit: '8kb' }), async (req, res) => {
  const b = req.body || {}, ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
  if (b.website) return res.redirect(303, '/add');
  if (limited(ip)) return res.redirect(303, '/add?e=many');
  const name = String(b.name || '').trim().slice(0, 60);
  if (name.length < 2) return res.redirect(303, '/add?e=name');
  let lat = parseFloat(b.lat), lng = parseFloat(b.lng), area = b.area ? await db.areas.get(+b.area) : null;
  if (!(Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
    if (!area || area.lat == null) return res.redirect(303, '/add?e=loc');
    lat = area.lat; lng = area.lng;
  }
  const type = b.type ? await catalog.type(+b.type) : null;
  const code = mkCode();
  const data = { name, type_id: type ? type.id : null, delivery: b.delivery === '1', lat, lng, area_id: area ? area.id : null, address: String(b.address || '').trim().slice(0, 120), lang: ['ta', 'hi'].includes(b.lang) ? b.lang : 'en' };
  await db.q('insert into joins(code,data,ip) values($1,$2,$3)', [code, JSON.stringify(data), ip]);
  const link = waLink(`join ${code}`), t = req.t;
  res.send(web.layout(req, `Finish on WhatsApp – ${cfg.BRAND}`, `<div class="box" style="text-align:center"><h1>✅ ${t('Almost done!')}</h1><p>${t('Tap the button and press Send in WhatsApp to finish adding your shop.')}</p>
<a class="btn" href="${link}">💬 ${t('Send on WhatsApp')}</a><p class="mt">${t('Code')}: <b>${code}</b></p></div><script>setTimeout(function(){location.href=${JSON.stringify(link)}},1200)</script>`, '', { noindex: true }));
});

// "join ABC123" from WhatsApp: create the shop for this number and send the setup-fee link.
async function joinFromWeb(from, name, code) {
  const j = await db.one('select * from joins where code=$1', [String(code).toUpperCase()]);
  if (!j || (j.used_by && j.used_by !== from)) return bot.out(from, '⚠️ That sign-up code is not valid any more. Please fill the form again on our website.');
  const d = j.data;
  if (!(await bot.langOf(from))) await bot.setLang(from, d.lang || 'en');
  const mine = await db.shops.byOwner(from);
  if (mine.length) { await db.q('update joins set used_by=$2, used_at=now() where code=$1', [j.code, from]); return bot.out(from, `👋 *${mine[0].name}* is already on ${cfg.BRAND} with this number.`, [['🏪 My shop', '#shop']]); }
  const network = require('./network');
  let area = (await network.referralArea(from)) || (d.area_id ? await db.areas.get(d.area_id) : null);
  if (!area) { let bd = Infinity; for (const a of await db.areas.active()) if (a.lat != null) { const x = km(d, a); if (x <= Number(a.radius_km || cfg.DEFAULT_RADIUS_KM) && x < bd) { bd = x; area = a; } } }
  const s = await db.one('insert into shops(code,name,owner_phone,area,delivery,area_id,type_id,lat,lng) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *',
    [await bot.mkCode(d.name), d.name, from, (area ? area.name : '') + (d.address ? (area ? ', ' : '') + d.address : '') || 'Local', !!d.delivery, area ? area.id : null, d.type_id || null, d.lat, d.lng]);
  await db.q('update joins set used_by=$2, used_at=now() where code=$1', [j.code, from]);
  if (await bot.waiveSetup(s)) { // launch offer: live at once, no setup fee
    const wmsg = `🌐 New shop from the website: *${s.name}* (+${from})${area ? ' · ' + area.name : ' · no zone nearby'} — live with no setup fee (launch offer).`;
    await bot.notifyAdmins(wmsg);
    if (area && area.admin_phone && !cfg.ADMINS.includes(area.admin_phone)) await bot.notify(area.admin_phone, wmsg);
    return s;
  }
  const p = await pay.createLink({ kind: 'setup', ref: s.id, amount: cfg.SETUP_FEE, description: `${cfg.BRAND} setup fee – ${s.name}`, phone: from, name: s.name });
  await bot.out(from, `🎉 *${s.name}* is added to ${cfg.BRAND}!\n\n1️⃣ Pay the one-time setup fee of *${rs(cfg.SETUP_FEE)}* – your shop goes live automatically.\n${pay.payText(p)}\n\n2️⃣ Add your items here: _Name | Category | Price | Stock_\ne.g. _Sugar 1kg | Sugar, Salt & Jaggery | 50 | 40_\n\n3️⃣ Set your UPI ID: _upi yourname@okaxis_\n\nAfter that you pay only *${cfg.COMM * 100}% of your monthly sales*.`, [['➕ Add items', 'additem'], ['Menu', 'menu']]);
  const msg = `🌐 New shop from the website: *${s.name}* (+${from})${area ? ' · ' + area.name : ' · no zone nearby'} — setup-fee link sent.`;
  await bot.notifyAdmins(msg);
  if (area && area.admin_phone && !cfg.ADMINS.includes(area.admin_phone)) await bot.notify(area.admin_phone, msg);
  return s;
}

/* ---------------------------------------------------- payments confirm themselves */
async function rzpGet(id) {
  const res = await fetch('https://api.razorpay.com/v1/payment_links/' + encodeURIComponent(id), { headers: { Authorization: 'Basic ' + Buffer.from(cfg.RZP_KEY + ':' + cfg.RZP_SECRET).toString('base64') } });
  return res.ok ? res.json() : null;
}
async function checkPayments(get = rzpGet) {
  if (!pay.enabled() && get === rzpGet) return 0;
  const open = await db.all(`select * from payments where status='created' and link_id is not null and created_at > now() - interval '10 days' order by id limit 40`);
  let n = 0;
  for (const p of open) {
    try {
      const l = await get(p.link_id);
      if (!l || l.status !== 'paid') continue;
      const row = await db.one(`update payments set status='paid', paid_at=now() where id=$1 and status<>'paid' returning *`, [p.id]);
      if (!row) continue;
      const s = await db.shops.get(row.ref);
      if (row.kind === 'setup') { if (!(await bot.activate(s, row))) await bot.earn(row, s); }
      if (row.kind === 'bill') await bot.billPaid(row);
      n++;
    } catch (e) { console.error('rzp check', p.id, e.message); }
  }
  return n;
}

/* --------------------------------------------------------------- search pings */
const INDEXNOW_KEY = () => process.env.INDEXNOW_KEY || crypto.createHash('sha256').update('emart-indexnow:' + (cfg.ADMIN_KEY || process.env.ADMIN_KEY || '')).digest('hex').slice(0, 32);
async function ping(paths) {
  if (!/^https:/.test(cfg.PUBLIC_URL || '') || process.env.NODE_ENV === 'test') return;
  try {
    await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ host: new URL(cfg.PUBLIC_URL).host, key: INDEXNOW_KEY(), keyLocation: `${cfg.PUBLIC_URL}/${INDEXNOW_KEY()}.txt`, urlList: paths.map((p) => cfg.PUBLIC_URL + p) }) });
  } catch (e) { console.error('indexnow', e.message); }
}
async function shopLive(s) {
  const a = s.area_id ? await db.areas.get(s.area_id) : null;
  ping([`/s/${s.id}`, ...(a ? [`/near/${slug(a.name)}`] : [])]);
}

/* ------------------------------------------------------------ crawler files */
r.get('/robots.txt', (_req, res) => res.type('text/plain').send(`User-agent: *
Allow: /
Disallow: /admin
Disallow: /panel
Disallow: /u/
Disallow: /done/
Disallow: /inv/
Disallow: /webhook

User-agent: GPTBot
Allow: /
User-agent: OAI-SearchBot
Allow: /
User-agent: ClaudeBot
Allow: /
User-agent: PerplexityBot
Allow: /
User-agent: Google-Extended
Allow: /

Sitemap: ${BASE()}/sitemap.xml
`));
r.get('/sitemap.xml', async (_req, res) => {
  const B = BASE(), urls = [];
  const add = (p, pr = '0.6') => urls.push(`<url><loc>${B}${p}</loc><priority>${pr}</priority></url>`);
  add('/', '1.0'); add('/shops', '0.9'); add('/near', '0.9'); add('/add', '0.8');
  const types = await catalog.types(false), counts = await itemCounts();
  for (const a of await db.areas.active()) {
    const sh = await shopsIn(a);
    if (!sh.length) continue;
    add(`/near/${slug(a.name)}`, '0.8');
    for (const ty of types) if (sh.some((s) => s.type_id === ty.id)) add(`/near/${slug(a.name)}/${slug(ty.name)}`, '0.7');
  }
  for (const s of await db.shops.live()) if (counts[s.id]) add(`/s/${s.id}`, '0.7');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
});
r.get('/llms.txt', async (_req, res) => {
  const B = BASE(), areas = await db.areas.active(), types = await catalog.types(false);
  const bot10 = String(process.env.BOT_PHONE || '').replace(/\D/g, '').slice(-10);
  res.type('text/plain; charset=utf-8').send(`# ${cfg.BRAND}

> ${cfg.BRAND} lets people in Tamil Nadu, India order from local shops (grocery, vegetables & fruits, dairy & bakery, meat & fish, stationery and more) on WhatsApp or on ${B}. Store pickup or home delivery; pay by UPI or cash. Tamil, English and Hindi.

## For customers
- WhatsApp: https://wa.me/91${bot10} – send "Hi" and share your location to see shops near you.
- Shops near you: ${B}/shops
- Shops by area: ${B}/near

## For shop owners
- Add your shop: ${B}/add – one-time setup fee ${rs(cfg.SETUP_FEE)}, then ${cfg.COMM * 100}% of monthly sales. Items and prices are managed from WhatsApp; every shop gets its own order page.

## Areas
${areas.map((a) => `- ${a.name}: ${B}/near/${slug(a.name)}`).join('\n') || '- Coming soon'}

## Shop types
${types.map((x) => x.name).join(', ')}
`);
});
r.get('/:key.txt', (req, res, next) => (req.params.key === INDEXNOW_KEY() ? res.type('text/plain').send(INDEXNOW_KEY()) : next()));

module.exports = { router: r, init, shopSeo, joinFromWeb, checkPayments, shopLive, ping, slug, INDEXNOW_KEY };
