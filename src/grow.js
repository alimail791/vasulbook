// Growth engine for EDeal: pages Google and AI search can find, self-serve business sign-up
// from the website, and "autopilot" so ads go live even where no zone admin is active.
//
//   /near                     every area and category (hub page for search engines)
//   /near/:area               offers, events, classes and homes in one area
//   /near/:area/:cat          one category in one area (e.g. /near/anna-nagar/tuition)
//   /b/:id/:slug              a business's own free page (all its live offers, map, WhatsApp)
//   /add                      add your business from the website -> finishes on WhatsApp
//   /why-edeal                why EDeal vs paid listings / pamphlets (for "free advertising" searches)
//   /sitemap.xml /robots.txt /llms.txt /<INDEXNOW_KEY>.txt
const crypto = require('crypto');
const express = require('express');
const cfg = require('./config');
const db = require('./db');
const bot = require('./bot');
const web = require('./web');

const r = express.Router();
const { esc, waLink } = web;
r.use(web.langMw);
const BASE = () => cfg.PUBLIC_URL || cfg.WEBSITE;
const slug = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';
const AUTOPILOT = () => String(process.env.AUTOPILOT || 'on').toLowerCase() !== 'off';
const AUTO_HOURS = () => Number(process.env.AUTO_APPROVE_HOURS || 2);
const REF_DAYS = () => Number(process.env.REFERRAL_DAYS || 7);
const REF_CAP = 12; // bonus weeks one business can earn by inviting others
const AREA_KM = 5;

async function init() {
  await db.q(`create table if not exists joins(code text primary key, data jsonb not null, ip text, used_by text, used_at timestamptz, created_at timestamptz default now());
    create index if not exists joins_ref on joins((data->>'ref'));`);
}

/* ------------------------------------------------------------------ autopilot */
// Things we never auto-approve (a person still sees them). Kept simple and readable.
const BLOCK = /\b(liquor|alcohol|beer|wine|whisk(e)?y|vodka|rum\b|toddy|casino|betting|\bbet\b|satta|lottery|rummy|gambl|escort|call ?girl|adult|sex|xxx|massage parlou?r|gun|pistol|rifle|firearm|ammo|drugs?\b|ganja|weed|cannabis|charas|tobacco|cigarette|gutka|vape|crypto|bitcoin|forex|double (your|the) money|guaranteed (return|profit)|instant loan|loan app|mlm|chain scheme|fake (id|certificate))/i;
const BLOCK_LOCAL = /(சாராயம்|மது|பீர்|சூதாட்ட|லாட்டரி|शराब|जुआ|सट्टा|लॉटरी|गांजा)/;
const URL_RE = /(https?:\/\/|www\.|\.(com|in|net|org|xyz|link|ly)\b|bit\.ly|t\.me\/)/i;
function check(ad) {
  const text = `${ad.title || ''} ${ad.offer || ''} ${ad.details || ''}`;
  if (!ad.title || ad.title.trim().length < 3) return 'Title too short';
  if (!ad.offer || ad.offer.trim().length < 2) return 'Offer missing';
  if (BLOCK.test(text) || BLOCK_LOCAL.test(text)) return 'Restricted product or service';
  if (URL_RE.test(text)) return 'Contains a website link';
  if ((text.match(/\d{10}/g) || []).length > 2) return 'Too many phone numbers';
  return null;
}
// Is there a zone admin who will look at this ad? (main admins don't count: autopilot covers them)
async function hasActiveZoneAdmin(localityId) {
  if (!localityId) return false;
  const l = await db.localities.get(localityId);
  return !!(l && l.active && l.admin_phone && !cfg.ADMINS.includes(l.admin_phone));
}
// Called right after an ad is submitted. Returns true when it went live straight away.
async function autopilotNew(ad) {
  if (!AUTOPILOT()) return false;
  if (await hasActiveZoneAdmin(ad.locality_id)) return false; // zone admin gets AUTO_HOURS to act first
  const why = check(ad);
  if (why) { await bot.notifyAdmins(`🤖 Autopilot held ad #${ad.id} “${ad.title}” for you: *${why}*.`, [['✅ Approve', 'ap:' + ad.id], ['❌ Reject', 'rj:' + ad.id]]); return false; }
  await bot.approveAd(ad.id, 'autopilot');
  return true;
}
// Every few minutes: ads waiting longer than AUTO_HOURS go live if they pass the checks.
async function autopilotSweep() {
  if (!AUTOPILOT()) return 0;
  const old = (await db.ads.pending()).filter((a) => Date.now() - new Date(a.created_at).getTime() > AUTO_HOURS() * 3600e3);
  let n = 0;
  for (const a of old) {
    if (check(a)) continue;
    if (!(await bot.approveAd(a.id, 'autopilot'))) continue;
    n++;
    const L = a.locality_id ? await db.localities.get(a.locality_id) : null;
    if (L && L.admin_phone && !cfg.ADMINS.includes(L.admin_phone)) await bot.notify(L.admin_phone, `🤖 “${a.title}” (${a.shop}) waited ${AUTO_HOURS()} h, so autopilot approved it. Approve faster to keep control of your zone.`);
  }
  if (n) console.log('autopilot approved', n);
  return n;
}

/* ---------------------------------------------------- payments confirm themselves */
// Razorpay links are checked every few minutes, so plans start even if the webhook isn't set up.
async function rzpGet(id) {
  const r = await fetch('https://api.razorpay.com/v1/payment_links/' + encodeURIComponent(id), { headers: { Authorization: 'Basic ' + Buffer.from(cfg.RZP_KEY + ':' + cfg.RZP_SECRET).toString('base64') } });
  return r.ok ? r.json() : null;
}
async function checkPayments(get = rzpGet) {
  if (!(cfg.RZP_KEY && cfg.RZP_SECRET) && get === rzpGet) return 0;
  const open = await db.all(`select * from payments where status='created' and link_id is not null and created_at > now() - interval '10 days' order by id limit 40`);
  let n = 0;
  for (const p of open) {
    try {
      const l = await get(p.link_id);
      if (!l || l.status !== 'paid') continue;
      const row = await db.one(`update payments set method='razorpay' where id=$1 and status<>'paid' returning *`, [p.id]);
      if (row) { await bot.confirmPayment(row.id); n++; }
    } catch (e) { console.error('rzp check', p.id, e.message); }
  }
  return n;
}

/* --------------------------------------------------------------- search pings */
// IndexNow tells Bing, Yandex, Seznam (and the AI search tools that read Bing) about new pages at once.
// Google reads /sitemap.xml instead (submit it once in Search Console).
const INDEXNOW_KEY = () => process.env.INDEXNOW_KEY || crypto.createHash('sha256').update('edeal-indexnow:' + (cfg.ADMIN_KEY || '')).digest('hex').slice(0, 32);
async function ping(paths) {
  if (!cfg.PUBLIC_URL || process.env.NODE_ENV === 'test' || !/^https:/.test(cfg.PUBLIC_URL)) return;
  const host = new URL(cfg.PUBLIC_URL).host;
  try {
    await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ host, key: INDEXNOW_KEY(), keyLocation: `${cfg.PUBLIC_URL}/${INDEXNOW_KEY()}.txt`, urlList: paths.map((p) => cfg.PUBLIC_URL + p) }) });
  } catch (e) { console.error('indexnow', e.message); }
}
async function adLive(a) {
  const L = a.locality_id ? await db.localities.get(a.locality_id) : null;
  const paths = [`/ad/${a.id}`, `/b/${a.adv_id}/${slug(a.shop)}`];
  if (L) paths.push(`/near/${slug(L.name)}`, `/near/${slug(L.name)}/${catSlugOf(a)}`);
  ping(paths);
}

/* ------------------------------------------------------------- web sign-up */
const mkCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (const b of crypto.randomBytes(6)) s += A[b % A.length]; return s; };
const hits = new Map(); // simple per-IP limit for the sign-up form
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 3600e3);
  h.push(now); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.length > 8;
}
// "join ABC123" arrives on WhatsApp from the phone that filled the form -> that number is now verified.
async function joinFromWeb(c, code) {
  const j = await db.one('select * from joins where code=$1', [String(code).toUpperCase()]);
  if (!j) return c.reply('⚠️ That sign-up code was not found. Please fill the form again, or type *business* to sign up here.', [['🏪 Sign up here', '#business']]);
  if (j.used_by && j.used_by !== c.from) return c.reply('⚠️ This sign-up code was already used. Type *business* to sign up.', [['🏪 Sign up here', '#business']]);
  const d = j.data;
  if (d.lang && ['en', 'ta', 'hi'].includes(d.lang) && !c.cust.lang) await db.q('update customers set lang=$2 where phone=$1', [c.from, d.lang]);
  if (c.adv) {
    await db.q('update joins set used_by=$2, used_at=now() where code=$1', [j.code, c.from]);
    return c.reply(`👋 *${c.adv.name}* is already on ${cfg.BRAND} with this number.`, [['➕ Post an offer', c.adv.cat === 'Property' ? 'post:property' : 'post:deal'], ['🏪 Business menu', 'biz']]);
  }
  const network = require('./network');
  const L = (await network.referralArea(c.from)) || (d.locality_id ? await db.localities.get(d.locality_id) : null) || (await nearestLocality(d.lat, d.lng));
  let adv = await db.one('insert into advertisers(phone,name,cat,lat,lng,address,locality_id) values($1,$2,$3,$4,$5,$6,$7) on conflict(phone) do update set name=$2 returning *',
    [c.from, d.name, d.cat, d.lat, d.lng, d.address || null, L ? L.id : null]);
  await db.q('update joins set used_by=$2, used_at=now() where code=$1', [j.code, c.from]);
  adv = await bot.activatePlan(adv, 'trial');
  c.adv = adv; c.sess.data.as = 'business'; c.sess.state = null;
  const P = await db.plans();
  const msg = `🌐 New advertiser from the website: *${adv.name}* (${adv.cat}) · +${c.from}${L ? ' · ' + L.name : ' · no zone nearby'}`;
  await bot.notifyAdmins(msg);
  if (L && L.admin_phone && !cfg.ADMINS.includes(L.admin_phone)) await bot.notify(L.admin_phone, msg);
  await rewardReferrer(d.ref, adv);
  return c.reply(`🎉 *${adv.name}* is on ${cfg.BRAND}!\nYour *${P.trial.days}-day free trial* has started.\n\n🌐 Your free business page:\n${BASE()}/b/${adv.id}/${slug(adv.name)}\n\nNow post your first offer – it takes 1 minute.`,
    [['➕ Post an offer', adv.cat === 'Property' ? 'post:property' : 'post:deal'], ['🏪 Business menu', 'biz']]);
}
async function nearestLocality(lat, lng) {
  if (lat == null) return null;
  let best = null, bd = Infinity;
  for (const l of await db.localities.active()) if (l.lat != null) { const d = bot.km({ lat, lng }, l); if (d < bd) { bd = d; best = l; } }
  return bd <= 15 ? best : null;
}
// The business that shared its invite link gets REF_DAYS more days (only while a plan is running).
async function rewardReferrer(refId, newAdv) {
  const ref = refId ? await db.advertisers.get(+refId) : null;
  if (!ref || ref.id === newAdv.id || !bot.planActive(ref)) return;
  const n = (await db.one(`select count(*)::int n from joins where data->>'ref'=$1 and used_by is not null`, [String(ref.id)])).n;
  if (n > REF_CAP) return;
  const until = new Date(new Date(ref.plan_until).getTime() + REF_DAYS() * 864e5);
  await db.advertisers.set(ref.id, { plan_until: until });
  await bot.notify(ref.phone, `🎁 *${newAdv.name}* joined ${cfg.BRAND} with your invite link – you get *${REF_DAYS()} extra days* free. Your plan now runs till *${bot.istDate(until)}*.`, [['🏪 Business menu', 'biz']]);
}
const inviteLink = (adv) => `${BASE()}/add?ref=${adv.id}`;

/* ------------------------------------------------------------------ helpers */
const catSlugOf = (a) => (a.type === 'property' ? slug(a.sub || 'property') : a.type === 'event' ? 'events' : slug(a.cat));
function catIndex() {
  const out = [];
  for (const c of bot.CATS) out.push({ slug: slug(c), name: c, emo: bot.EMO[c] || '🏷', test: (a) => a.type === 'deal' && a.cat === c });
  out.push({ slug: 'events', name: 'Events', emo: '🎉', test: (a) => a.type === 'event' });
  out.push({ slug: 'property', name: 'Rent & property', emo: '🏠', test: (a) => a.type === 'property' });
  for (const p of bot.PROPS) out.push({ slug: slug(p), name: p, emo: bot.SUBEMO[p] || '🏠', test: (a) => a.type === 'property' && a.sub === p });
  return out;
}
async function areaBySlug(s) { return (await db.localities.active()).find((l) => l.lat != null && slug(l.name) === s) || null; }
async function adsNear(l) { return bot.nearby({ lat: l.lat, lng: l.lng, radius_km: AREA_KM }); }
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const H = 'style="margin:4px 0 10px;font-size:22px"';
const box = (inner) => `<div class="where" style="display:block">${inner}</div>`;
const joinCta = (t, l) => `<a class="btn" href="/add${l ? '?area=' + l.id : ''}">${t('🏪 Add your business free')}</a>`;
// Search pages are shown in the visitor's language but the English URL is canonical; ?lang= versions are alternates.
const seoOpts = (req, path, extra = {}) => ({ ...extra, canonical: BASE() + path, alternates: ['en', 'ta', 'hi'].map((k) => [k, BASE() + path + (k === 'en' ? '' : '?lang=' + k)]) });

/* -------------------------------------------------------------------- pages */
r.get('/near', async (req, res) => {
  const t = req.t, locs = (await db.localities.active()).filter((l) => l.lat != null);
  const live = await db.ads.live();
  const count = (l) => live.filter((a) => bot.km(l, a) <= AREA_KM).length;
  const body = `<h1 ${H}>${t(`${cfg.BRAND} – local offers by area`)}</h1>
${box(`<p class="mt" style="font-size:14px;margin:0">${t('Sales, discounts, tuition & school admissions, local events and houses for rent or sale – from businesses near you. Pick your area.')}</p>`)}
<div class="grid">${locs.map((l) => `<a class="card" href="/near/${slug(l.name)}"><div class="bd"><b>📍 ${esc(l.name)}</b><span class="mt">${count(l)} ${t('live offers')}</span></div></a>`).join('') || `<div class="empty">${t('Areas are coming soon.')}</div>`}</div>
<h2 style="font-size:17px;margin:18px 0 8px">${t('Browse by category')}</h2>
<div class="where" style="gap:6px">${catIndex().map((c) => `<a href="/offers?f=${c.slug === 'events' ? 'events' : c.slug === 'property' ? 'property' : bot.PROPS.some((p) => slug(p) === c.slug) ? 'sub:' + encodeURIComponent(c.name) : 'cat:' + encodeURIComponent(c.name)}" class="mt" style="text-decoration:none;padding:6px 10px;border:1px solid #ddd;border-radius:14px">${c.emo} ${esc(t(c.name))}</a>`).join('')}</div>
<p style="text-align:center;margin-top:18px">${joinCta(t)}</p>`;
  res.send(web.layout(req, `Local offers, deals & events by area | ${cfg.BRAND}`, body, seoOpts(req, '/near', { og: { title: `Local offers by area – ${cfg.BRAND}`, desc: 'Find sales, discounts, tuition, events and homes for rent near you.' } })));
});

async function areaPage(req, res, l, c) {
  const t = req.t;
  let list = await adsNear(l);
  if (c) list = list.filter(c.test);
  const what = c ? t(c.name) : t('Offers, deals & events');
  const title = c ? `${c.name} in ${l.name} – offers & ${c.slug === 'property' || bot.PROPS.includes(c.name) ? 'listings' : 'discounts'} today | ${cfg.BRAND}` : `Offers, deals & events in ${l.name} today | ${cfg.BRAND}`;
  const path = `/near/${slug(l.name)}${c ? '/' + c.slug : ''}`;
  const all = c ? await adsNear(l) : list;
  const cats = catIndex().filter((x) => all.some(x.test));
  const biz = await db.all(`select id, name, cat, lat, lng from advertisers where active and lat is not null and plan_until > now() order by name`);
  const bizNear = biz.filter((b) => bot.km(l, b) <= AREA_KM).slice(0, 30);
  const n = list.length;
  const intro = n
    ? t(`${n} live ${c ? c.name.toLowerCase() : n === 1 ? "offer" : "offers"} within ${AREA_KM} km of ${l.name}, posted by local businesses and updated every day.`)
    : t(`No ${c ? c.name.toLowerCase() : 'offers'} in ${l.name} yet – businesses here can be the first and reach nearby customers on WhatsApp.`);
  const faq = [
    [`How do I get offers in ${l.name} on WhatsApp?`, `Send "Hi" to ${cfg.BRAND} on WhatsApp and share your location. You get the best offers within 2–5 km, and a daily message if you turn it on. It is free for customers.`],
    [`How can a business in ${l.name} advertise on ${cfg.BRAND}?`, `Use the "Add your business" form or type "business" on WhatsApp. The first 15 days are free; after that plans start at ₹${(await db.plans()).day.price}.`],
    [`What can be posted?`, 'Shop sales and discounts, tuition and coaching batches, school admissions, local events, and houses, flats, plots, shops and PGs for rent or sale.'],
  ];
  const body = `<h1 ${H}>${c ? c.emo + ' ' : '📍 '}${esc(what)} ${t('in')} ${esc(l.name)}</h1>
${box(`<p class="mt" style="font-size:14px;margin:0 0 8px">${esc(intro)}</p><a class="btn" href="${waLink(`Hi`)}">${t('💬 Get these on WhatsApp')}</a> ${joinCta(t, l)}`)}
${cats.length > 1 || c ? `<div class="where" style="gap:6px"><a href="/near/${slug(l.name)}" class="mt" style="text-decoration:none;padding:6px 10px;border:1px solid ${c ? '#ddd' : '#c2410c'};border-radius:14px">${t('All')}</a>${cats.map((x) => `<a href="/near/${slug(l.name)}/${x.slug}" class="mt" style="text-decoration:none;padding:6px 10px;border:1px solid ${c && c.slug === x.slug ? '#c2410c' : '#ddd'};border-radius:14px">${x.emo} ${esc(t(x.name))} (${all.filter(x.test).length})</a>`).join('')}</div>` : ''}
${n ? `<div class="grid">${list.slice(0, 60).map((a) => web.card(a, t)).join('')}</div>` : `<div class="empty">${t('Be the first business here.')}<br><br>${joinCta(t, l)}</div>`}
${bizNear.length ? `<h2 style="font-size:17px;margin:18px 0 8px">🏪 ${t('Businesses near')} ${esc(l.name)}</h2><div class="where" style="gap:6px">${bizNear.map((b) => `<a href="/b/${b.id}/${slug(b.name)}" style="text-decoration:none;font-size:13px;padding:6px 10px;border:1px solid #ddd;border-radius:14px">${bot.EMO[b.cat] || '🏪'} ${esc(b.name)}</a>`).join('')}</div>` : ''}
<h2 style="font-size:17px;margin:18px 0 8px">${t('Questions')}</h2>${faq.map(([q, a]) => box(`<b>${esc(t(q))}</b><p class="mt" style="font-size:14px;margin:4px 0 0">${esc(t(a))}</p>`)).join('')}
<p class="mt" style="text-align:center">${t('Other areas')}: ${(await db.localities.active()).filter((x) => x.lat != null && x.id !== l.id).slice(0, 20).map((x) => `<a href="/near/${slug(x.name)}${c ? '/' + c.slug : ''}">${esc(x.name)}</a>`).join(' · ')}</p>`;
  const schema = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: BASE() + path, about: { '@type': 'Place', name: l.name, geo: { '@type': 'GeoCoordinates', latitude: l.lat, longitude: l.lng } },
      mainEntity: { '@type': 'ItemList', numberOfItems: n, itemListElement: list.slice(0, 20).map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BASE()}/ad/${a.id}`, name: `${a.title} – ${a.offer}` })) } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Areas', '/near'], [l.name, `/near/${slug(l.name)}`], ...(c ? [[c.name, path]] : [])].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE() + p })) },
  ];
  res.send(web.layout(req, title, body + ld(schema), seoOpts(req, path, { noindex: !n && !bizNear.length, og: { title, desc: intro } })));
}
r.get('/near/:area', async (req, res, next) => { const l = await areaBySlug(req.params.area); if (!l) return next(); areaPage(req, res, l, null).catch(next); });
r.get('/near/:area/:cat', async (req, res, next) => {
  const l = await areaBySlug(req.params.area), c = catIndex().find((x) => x.slug === req.params.cat);
  if (!l || !c) return next();
  areaPage(req, res, l, c).catch(next);
});

// A business's own page: free for every business, works as their mini website.
r.get('/b/:id/:slug?', async (req, res, next) => {
  const b = await db.advertisers.get(+req.params.id || 0), t = req.t;
  if (!b || !b.active || b.lat == null) return next();
  const want = slug(b.name);
  if (req.params.slug !== want) return res.redirect(301, `/b/${b.id}/${want}${req.query.lang ? '?lang=' + encodeURIComponent(req.query.lang) : ''}`);
  const ads = (await db.ads.live()).filter((a) => a.adv_id === b.id);
  const L = b.locality_id ? await db.localities.get(b.locality_id) : null;
  const kind = b.cat === 'Property' ? '👤' : bot.EDU.includes(b.cat) ? '🎓' : '🏪';
  const path = `/b/${b.id}/${want}`;
  const body = `<div class="big"><div class="bd"><h1>${kind} ${esc(b.name)}</h1><p class="mt" style="font-size:14px">${esc(t(b.cat || ''))}${L ? ' · 📍 ' + esc(L.name) : ''}${b.address ? '<br>' + esc(b.address) : ''}</p>
<div><a class="btn g" href="https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}" target="_blank" rel="noopener">${t('📍 Directions')}</a>
<a class="btn g" href="https://wa.me/?text=${encodeURIComponent(`${b.name} on ${cfg.BRAND}: ${BASE()}${path}`)}">${t('↗ Share')}</a></div></div></div>
<h2 style="font-size:17px;margin:16px 0 8px;text-align:center">${ads.length ? t('Current offers') : t('No offers running right now')}</h2>
${ads.length ? `<div class="grid">${ads.map((a) => web.card(a, t)).join('')}</div>` : `<div class="empty">${t('Check back soon, or get offers from nearby businesses on WhatsApp.')}<br><br><a class="btn" href="${waLink('Hi')}">${t('💬 Offers near me')}</a></div>`}
${L ? `<p style="text-align:center"><a href="/near/${slug(L.name)}">${t('More offers in')} ${esc(L.name)} →</a></p>` : ''}
<p class="mt" style="text-align:center">${t('Is this your business?')} <a href="${waLink('business')}">${t('Manage it on WhatsApp')}</a></p>`;
  const type = b.cat === 'Property' ? 'RealEstateAgent' : b.cat === 'Schools' ? 'School' : bot.EDU.includes(b.cat) ? 'EducationalOrganization' : b.cat === 'Food' ? 'FoodEstablishment' : b.cat === 'Grocery' ? 'GroceryStore' : b.cat === 'Salon & Spa' ? 'BeautySalon' : b.cat === 'Electronics' ? 'ElectronicsStore' : b.cat === 'Fashion' ? 'ClothingStore' : 'LocalBusiness';
  const schema = { '@context': 'https://schema.org', '@type': type, name: b.name, url: BASE() + path, geo: { '@type': 'GeoCoordinates', latitude: b.lat, longitude: b.lng },
    address: { '@type': 'PostalAddress', streetAddress: b.address || undefined, addressLocality: L ? L.name : undefined, addressRegion: 'Tamil Nadu', addressCountry: 'IN' },
    makesOffer: ads.slice(0, 20).map((a) => ({ '@type': 'Offer', name: a.title, description: a.offer, url: `${BASE()}/ad/${a.id}`, validThrough: a.valid_until || undefined })) };
  res.send(web.layout(req, `${b.name}${L ? ' – ' + L.name : ''} | offers on ${cfg.BRAND}`, body + ld(schema), seoOpts(req, path, { noindex: !ads.length, og: { title: b.name, desc: `${b.cat}${L ? ' in ' + L.name : ''} – offers on ${cfg.BRAND}`, image: ads.find((a) => a.media_id) ? `/m/${ads.find((a) => a.media_id).media_id}.jpg` : null } })));
});

// ---- sign up from the website
r.get('/add', async (req, res) => {
  const t = req.t, P = await db.plans();
  const locs = (await db.localities.active()).filter((l) => l.lat != null);
  const kinds = [['Shops & services', bot.CATS.filter((c) => !bot.EDU.includes(c))], ['Tuition & schools', bot.EDU], ['Property', ['Property']]];
  const err = req.query.e ? `<p class="err" style="color:#b42318">${esc(t({ loc: 'Please tap "Use my location" or pick your area.', name: 'Please enter your business name.', many: 'Too many tries. Please try again later.' }[req.query.e] || 'Please check the form.'))}</p>` : '';
  const body = `<div class="big"><div class="bd"><h1>🏪 ${t(`Add your business to ${cfg.BRAND} – free for ${P.trial.days} days`)}</h1>
<p class="mt" style="font-size:14px">${t('Shops, tuition centres, schools, salons, restaurants and property owners: show your offers to people within 2–5 km, on WhatsApp and on this website. No app, no agent needed.')}</p>${err}
<form method="post" action="/add" style="display:flex;flex-direction:column;gap:10px;margin-top:8px">
<label>${t('Business name')}<br><input name="name" required maxlength="60" style="width:100%;font:inherit;padding:9px;border:1px solid #ccc;border-radius:8px"></label>
<label>${t('What do you want to advertise?')}<br><select name="cat" required style="width:100%;font:inherit;padding:9px;border:1px solid #ccc;border-radius:8px">${kinds.map(([g, cs]) => `<optgroup label="${esc(t(g))}">${cs.map((c) => `<option value="${esc(c)}">${bot.EMO[c] || '🏠'} ${esc(t(c))}</option>`).join('')}</optgroup>`).join('')}</select></label>
<div><button type="button" onclick="loc()" style="font:inherit;padding:9px 12px;border-radius:8px;border:1px solid #c2410c;background:#fff;color:#c2410c">📍 ${t('Use my location (at the shop)')}</button> <span id="ls" class="mt"></span></div>
${locs.length ? `<label>${t('…or pick your area')}<br><select name="area" style="width:100%;font:inherit;padding:9px;border:1px solid #ccc;border-radius:8px"><option value="">—</option>${locs.map((l) => `<option value="${l.id}"${+req.query.area === l.id ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>` : ''}
<label>${t('Address / landmark (optional)')}<br><input name="address" maxlength="160" style="width:100%;font:inherit;padding:9px;border:1px solid #ccc;border-radius:8px"></label>
<input type="hidden" name="lat" id="lat"><input type="hidden" name="lng" id="lng"><input type="hidden" name="ref" value="${esc(String(req.query.ref || '').replace(/\D/g, '').slice(0, 9))}"><input type="hidden" name="lang" value="${esc(req.lang)}">
<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
<button class="btn" style="border:0;font-size:16px;cursor:pointer">${t('Continue on WhatsApp →')}</button></form>
<p class="mt">${t('The last step happens on WhatsApp, so we know the number is yours. Your free trial starts at once – no payment needed.')}</p>
<p style="font-size:14px;margin-top:10px"><b>${t('Prices after the free trial')}</b><br>${t('1 Day')} ₹${P.day.price} · ${t('7 Days')} ₹${P.week.price} · ${t('Monthly')} ₹${P.month.price} · ${t('Premium')} ₹${P.premium.price} (5 km, ${t('featured')}) · ${t('Property listing')} ₹${P.property.price}</p></div></div>
<script>function loc(){var s=document.getElementById('ls');if(!navigator.geolocation){s.textContent='Not available';return}s.textContent='…';navigator.geolocation.getCurrentPosition(function(p){document.getElementById('lat').value=p.coords.latitude.toFixed(6);document.getElementById('lng').value=p.coords.longitude.toFixed(6);s.textContent='✅ Location added'},function(){s.textContent='Please allow location, or pick your area'})}</script>`;
  res.send(web.layout(req, `Advertise your business free – ${cfg.BRAND}`, body, seoOpts(req, '/add', { og: { title: `Advertise free on ${cfg.BRAND}`, desc: `Free ${P.trial.days}-day trial for local shops, tuition centres, schools and property owners.` } })));
});
r.post('/add', express.urlencoded({ extended: false, limit: '8kb' }), async (req, res) => {
  const b = req.body || {}, ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
  if (b.website) return res.redirect(303, '/add'); // bots fill hidden fields
  if (limited(ip)) return res.redirect(303, '/add?e=many');
  const name = String(b.name || '').trim().slice(0, 60);
  if (name.length < 2) return res.redirect(303, '/add?e=name');
  const cat = [...bot.CATS, 'Property'].includes(b.cat) ? b.cat : bot.CATS[0];
  let lat = parseFloat(b.lat), lng = parseFloat(b.lng), area = null;
  if (!(Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
    area = b.area ? await db.localities.get(+b.area) : null;
    if (!area || area.lat == null) return res.redirect(303, '/add?e=loc' + (b.ref ? '&ref=' + encodeURIComponent(b.ref) : ''));
    lat = area.lat; lng = area.lng;
  }
  const code = mkCode();
  const data = { name, cat, lat, lng, address: String(b.address || '').trim().slice(0, 160), locality_id: area ? area.id : null, ref: String(b.ref || '').replace(/\D/g, '').slice(0, 9) || null, lang: ['ta', 'hi'].includes(b.lang) ? b.lang : 'en' };
  await db.q('insert into joins(code,data,ip) values($1,$2,$3)', [code, JSON.stringify(data), ip]);
  const link = waLink(`join ${code}`), t = req.t;
  res.send(web.layout(req, `Finish on WhatsApp – ${cfg.BRAND}`, `<div class="big"><div class="bd" style="text-align:center"><h1>✅ ${t('Almost done!')}</h1>
<p>${t('Tap the button and press Send in WhatsApp. Your business goes on')} ${esc(cfg.BRAND)} ${t('and your free trial starts.')}</p>
<a class="btn" style="font-size:17px" href="${link}">💬 ${t('Send on WhatsApp')}</a><p class="mt">${t('Code')}: <b>${code}</b></p></div></div>
<script>setTimeout(function(){location.href=${JSON.stringify(link)}},1200)</script>`, { noindex: true }));
});

// ---- why EDeal (answers "free advertising for local shop" type searches, for people and AI tools)
r.get('/why-edeal', async (req, res) => {
  const t = req.t, P = await db.plans();
  const rows = [
    ['Cost to start', `Free for ${P.trial.days} days, then from ₹${P.day.price}/day or ₹${P.month.price}/month`, 'Yearly packages, often paid up front', 'Printing + distribution for every campaign'],
    ['Who sees it', 'People within 2–5 km of your shop', 'Anyone searching, often far away', 'Whoever picks up the paper'],
    ['Where they see it', 'WhatsApp (daily offers) + this website + Google', 'Inside the listing site or app', 'On paper, once'],
    ['How customers reach you', 'One tap: coupon, enquiry or demo booking on WhatsApp', 'Calls from leads shared with many sellers', 'Phone number on the paper'],
    ['Change your offer', 'Any time from WhatsApp, live after a quick check', 'Through a sales person / app', 'Print again'],
    ['Results you can see', 'Views, leads and coupons used, on WhatsApp', 'Varies', 'Hard to measure'],
  ];
  const body = `<div class="big" style="max-width:860px"><div class="bd"><h1>${t(`Why local businesses choose ${cfg.BRAND}`)}</h1>
<p class="mt" style="font-size:14px">${t(`${cfg.BRAND} is a free-to-start local advertising service on WhatsApp for Tamil Nadu: shops, tuition centres, schools, event organisers and property owners post offers, and people within 2–5 km get them on WhatsApp and on this website. Available in Tamil, English and Hindi.`)}</p>
<div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%;font-size:14px"><tr><th style="text-align:left;padding:8px"></th><th style="text-align:left;padding:8px;color:#c2410c">${esc(cfg.BRAND)}</th><th style="text-align:left;padding:8px">${t('Paid directory / classified listings')}</th><th style="text-align:left;padding:8px">${t('Pamphlets & paper ads')}</th></tr>
${rows.map((r2) => `<tr>${r2.map((c, i) => `<td style="padding:8px;border-top:1px solid #eee;${i === 0 ? 'font-weight:600' : i === 1 ? 'background:#fff7ed' : ''}">${esc(t(c))}</td>`).join('')}</tr>`).join('')}</table></div>
<p style="margin-top:14px">${joinCta(t)} <a class="btn g" href="/near">${t('See offers by area')}</a></p></div></div>`;
  const schema = { '@context': 'https://schema.org', '@type': 'Service', name: `${cfg.BRAND} local advertising`, serviceType: 'Local advertising on WhatsApp', areaServed: 'Tamil Nadu, India', provider: { '@type': 'Organization', name: cfg.BRAND, url: BASE() },
    offers: Object.values(P).map((p) => ({ '@type': 'Offer', name: p.name, price: String(p.price), priceCurrency: 'INR' })) };
  res.send(web.layout(req, `Free local advertising on WhatsApp for shops & tuition centres | ${cfg.BRAND}`, body + ld(schema), seoOpts(req, '/why-edeal', { og: { title: `Why ${cfg.BRAND}`, desc: 'Free-to-start local advertising on WhatsApp for shops, tuition centres, schools and property owners.' } })));
});

/* ------------------------------------------------------------ crawler files */
r.get('/robots.txt', (_req, res) => res.type('text/plain').send(`User-agent: *
Allow: /
Disallow: /panel
Disallow: /admin
Disallow: /pay/
Disallow: /u/
Disallow: /webhook
Disallow: /internal/

# AI search and answer engines are welcome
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
  const add = (p, lastmod, pr = '0.6') => urls.push(`<url><loc>${B}${p}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}<priority>${pr}</priority></url>`);
  add('/', null, '1.0'); add('/offers', new Date(), '0.9'); add('/near', new Date(), '0.9'); add('/add', null, '0.8'); add('/why-edeal', null, '0.7');
  const live = await db.ads.live(), cats = catIndex();
  for (const l of (await db.localities.active()).filter((x) => x.lat != null)) {
    const near = live.filter((a) => bot.km(l, a) <= AREA_KM);
    const newest = near.reduce((m, a) => Math.max(m, new Date(a.approved_at || a.created_at).getTime()), 0) || null;
    if (near.length) add(`/near/${slug(l.name)}`, newest, '0.8');
    for (const c of cats) { const sub = near.filter(c.test); if (sub.length) add(`/near/${slug(l.name)}/${c.slug}`, Math.max(...sub.map((a) => new Date(a.approved_at || a.created_at).getTime())), '0.7'); }
  }
  const seen = new Set();
  for (const a of live) {
    add(`/ad/${a.id}`, a.approved_at || a.created_at, '0.6');
    if (!seen.has(a.adv_id)) { seen.add(a.adv_id); add(`/b/${a.adv_id}/${slug(a.shop)}`, a.approved_at || a.created_at, '0.6'); }
  }
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
});

// llms.txt: a plain summary AI assistants can read to describe and recommend the service correctly
r.get('/llms.txt', async (_req, res) => {
  const P = await db.plans(), B = BASE();
  const locs = (await db.localities.active()).filter((l) => l.lat != null);
  res.type('text/plain; charset=utf-8').send(`# ${cfg.BRAND}

> ${cfg.BRAND} is a local offers service on WhatsApp in Tamil Nadu, India. Businesses post sales, discounts, tuition and coaching batches, school admissions, local events and property for rent or sale; people within 2–5 km see them on WhatsApp (daily offers message) and on ${B}. Free for customers. Tamil, English and Hindi.

## For customers
- Send "Hi" to the ${cfg.BRAND} WhatsApp number (https://wa.me/${String(process.env.BOT_PHONE || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}) and share your location to get offers near you.
- Browse all live offers: ${B}/offers
- Offers by area: ${B}/near

## For businesses
- Add a business (free ${P.trial.days}-day trial, no payment needed): ${B}/add
- Plans: ₹${P.day.price} for 1 day, ₹${P.week.price} for 7 days, ₹${P.month.price}/month, ₹${P.premium.price}/month Premium (5 km reach, shown first).
- Every business gets a free page at ${B}/b/<id>/<name> with its live offers.
- Why ${cfg.BRAND}: ${B}/why-edeal

## Areas
${locs.map((l) => `- ${l.name}: ${B}/near/${slug(l.name)}`).join('\n') || '- Coming soon'}

## Categories
${[...bot.CATS, 'Events', ...bot.PROPS].join(', ')}
`);
});
r.get('/:key.txt', (req, res, next) => (req.params.key === INDEXNOW_KEY() ? res.type('text/plain').send(INDEXNOW_KEY()) : next()));

module.exports = { router: r, init, check, checkPayments, autopilotNew, autopilotSweep, joinFromWeb, rewardReferrer, adLive, ping, inviteLink, slug, INDEXNOW_KEY };
