// Growth features: web sign-up -> WhatsApp join, referral bonus, autopilot approval, SEO pages.
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres@localhost:5433/edeal';
process.env.PUBLIC_URL = 'https://edeal.test';
process.env.ADMIN_PHONES = '9000000001';
process.env.ADMIN_KEY = 'testkey';
process.env.BOT_PHONE = '9003264537';
process.env.NODE_ENV = 'test';
process.env.AUTO_APPROVE_HOURS = '2';
const assert = require('assert');
const db = require('../src/db'); const wa = require('../src/wa'); const bot = require('../src/bot'); const grow = require('../src/grow');
const { app } = require('../src/index');
const box = {};
wa.setSink((b) => { (box[b.to] = box[b.to] || []).push(b); return {}; });
const txt = (m) => !m ? '' : m.type === 'text' ? m.text.body : m.type === 'image' ? m.image.caption || '' : m.type === 'template' ? m.template.components[0].parameters[0].text : m.interactive ? m.interactive.body.text : '';
const all = (p) => (box[p] || []).map(txt).join('\n---\n');
const ok = (n) => console.log('✔', n);
const ADMIN = '919000000001', ZADMIN = '919000000002', B1 = '919000000011', B2 = '919000000012';

(async () => {
  await db.q('drop table if exists localities, advertisers, media, ads, customers, coupons, leads, payments, settings, broadcasts, sessions, menus, otps, categories, earnings, referrals, kv, taluks, districts, applications, payees, payouts, audit, msg_log, joins cascade');
  await db.init(); await bot.loadCats();
  for (const p of [ADMIN, ZADMIN]) await db.q(`insert into customers(phone,lang) values($1,'en')`, [p]);
  const L1 = await db.one(`insert into localities(name,lat,lng) values('Anna Nagar',13.085,80.21) returning *`); // no zone admin
  const L2 = await db.one(`insert into localities(name,lat,lng,admin_phone) values('T Nagar',13.04,80.234,$1) returning *`, [ZADMIN]);
  const server = app.listen(0); const B = `http://127.0.0.1:${server.address().port}`;
  const get = async (p) => { const r = await fetch(B + p, { redirect: 'manual' }); return { s: r.status, t: await r.text(), loc: r.headers.get('location') }; };
  const post = async (p, f) => { const r = await fetch(B + p, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(f).toString() }); return { s: r.status, t: await r.text(), loc: r.headers.get('location') }; };

  // ---- sign-up form
  let r = await get('/add'); assert.equal(r.s, 200); assert(r.t.includes('name="name"') && r.t.includes('Anna Nagar')); ok('/add form shows areas');
  r = await post('/add', { name: 'Sri Tuition Centre', cat: 'Tuition', area: '', lat: '', lng: '' }); assert.equal(r.s, 303); assert(r.loc.includes('e=loc')); ok('needs a location');
  r = await post('/add', { name: 'Sri Tuition Centre', cat: 'Tuition', area: String(L1.id), address: 'Near bus stand', lang: 'ta' });
  const code = r.t.match(/join%20([A-Z0-9]{6})/)[1]; assert(code); ok('form gives a WhatsApp join code');
  await bot.handle(B1, 'Ravi', `join ${code}`, false);
  const a1 = await db.advertisers.byPhone(B1);
  assert(a1 && a1.name === 'Sri Tuition Centre' && a1.cat === 'Tuition' && a1.locality_id === L1.id);
  assert(a1.plan === 'trial' && bot.planActive(a1)); assert((await db.customers.get(B1)).lang === 'ta');
  assert(all(B1).includes('/b/' + a1.id)); assert(all(ADMIN).includes('New advertiser from the website')); ok('join on WhatsApp creates the business with a free trial (Tamil kept)');
  await bot.handle(B1, 'Ravi', `join ${code}`, false); assert(all(B1).includes('ஏற்கனவே') || all(B1).includes('already')); ok('second join says already registered');

  // ---- referral
  const before = new Date(a1.plan_until).getTime();
  r = await post('/add', { name: 'Kumar Sweets', cat: 'Food', lat: '13.086', lng: '80.212', ref: String(a1.id) });
  const code2 = r.t.match(/join%20([A-Z0-9]{6})/)[1];
  await bot.handle(B2, 'Kumar', `join ${code2}`, false);
  const a1b = await db.advertisers.get(a1.id), a2 = await db.advertisers.byPhone(B2);
  assert.equal(Math.round((new Date(a1b.plan_until).getTime() - before) / 864e5), 7); assert(all(B1).includes('7')); ok('referrer gets 7 extra days');

  // ---- autopilot: no zone admin -> live at once
  const mk = async (adv, title, offer) => db.ads.get((await db.one(`insert into ads(adv_id,type,cat,title,offer,valid_until,radius_km) values($1,'deal',$2,$3,$4,now()+interval '5 days',2) returning id`, [adv.id, adv.cat, title, offer])).id);
  let ad = await mk(a2, 'Diwali sweets sale', 'Flat 20% off');
  assert(await grow.autopilotNew(ad)); assert.equal((await db.ads.get(ad.id)).status, 'live'); assert(all(B2).includes('LIVE')); ok('clean ad goes live automatically');
  const held = await mk(a2, 'Beer and wine offer', '1+1');
  assert(!(await grow.autopilotNew(held))); assert.equal((await db.ads.get(held.id)).status, 'pending'); assert(all(ADMIN).includes('Autopilot held')); ok('restricted ad is held for a person');
  const linky = await mk(a2, 'Visit our site', 'see www.example.com'); assert(!(await grow.autopilotNew(linky))); ok('ads with links are held');

  // ---- zone with an admin: waits, then the sweep approves after AUTO_APPROVE_HOURS
  const a3 = await db.one(`insert into advertisers(phone,name,cat,lat,lng,locality_id,plan,plan_until) values('919000000013','Lakshmi Silks','Fashion',13.041,80.233,$1,'month',now()+interval '20 days') returning *`, [L2.id]);
  ad = await mk(a3, 'Saree mela', 'Up to 40% off');
  assert(!(await grow.autopilotNew(ad))); assert.equal((await db.ads.get(ad.id)).status, 'pending'); ok('zone admin gets first chance');
  await grow.autopilotSweep(); assert.equal((await db.ads.get(ad.id)).status, 'pending');
  await db.q(`update ads set created_at=now()-interval '3 hours' where id in ($1,$2)`, [ad.id, held.id]);
  await grow.autopilotSweep();
  assert.equal((await db.ads.get(ad.id)).status, 'live'); assert.equal((await db.ads.get(held.id)).status, 'pending'); assert(all(ZADMIN).includes('autopilot approved')); ok('sweep approves after 2 h, never restricted ads');
  process.env.AUTOPILOT = 'off'; const ad4 = await mk(a2, 'Weekend offer', '10% off'); assert(!(await grow.autopilotNew(ad4))); delete process.env.AUTOPILOT; ok('AUTOPILOT=off turns it off');

  // ---- Razorpay links confirm themselves (no webhook needed)
  const pm = await db.one(`insert into payments(adv_id,plan,amount,method,link_id,status) values($1,'month',299,'razorpay','plink_T1','created') returning *`, [a2.id]);
  assert.equal(await grow.checkPayments(async (id) => ({ id, status: id === 'plink_T1' ? 'paid' : 'created' })), 1);
  assert.equal((await db.one('select status from payments where id=$1', [pm.id])).status, 'paid'); assert.equal((await db.advertisers.get(a2.id)).plan, 'month'); ok('paid Razorpay link activates the plan by itself');

  // ---- SEO pages
  r = await get('/near'); assert.equal(r.s, 200); assert(r.t.includes('/near/anna-nagar')); ok('/near hub');
  r = await get('/near/anna-nagar'); assert.equal(r.s, 200);
  assert(r.t.includes('Diwali sweets sale') && r.t.includes('"@type":"FAQPage"') && r.t.includes('rel="canonical" href="https://edeal.test/near/anna-nagar"') && r.t.includes('hreflang="ta"') && !r.t.includes('noindex')); ok('area page: offers, FAQ schema, canonical, hreflang');
  r = await get('/near/anna-nagar/food'); assert.equal(r.s, 200); assert(r.t.includes('Diwali')); ok('area + category page');
  r = await get('/near/anna-nagar/nope'); assert.equal(r.s, 404); ok('unknown category 404');
  r = await get('/b/' + a2.id); assert.equal(r.s, 301); assert(r.loc.endsWith('/b/' + a2.id + '/kumar-sweets'));
  r = await get('/b/' + a2.id + '/kumar-sweets'); assert.equal(r.s, 200); assert(r.t.includes('"@type":"FoodEstablishment"') && r.t.includes('Diwali')); ok('business page with LocalBusiness schema');
  r = await get('/b/' + a1.id + '/sri-tuition-centre'); assert(r.t.includes('noindex')); ok('business with no offers is noindex');
  r = await get('/ad/' + ad.id); assert(r.t.includes('application/ld+json') && r.t.includes('rel="canonical"')); ok('ad page has schema + canonical');
  r = await get('/sitemap.xml'); assert(r.t.includes('/near/anna-nagar</loc>') && r.t.includes('/b/' + a2.id + '/kumar-sweets') && r.t.includes('/ad/' + ad.id)); ok('sitemap');
  r = await get('/robots.txt'); assert(r.t.includes('Sitemap: https://edeal.test/sitemap.xml') && r.t.includes('GPTBot')); ok('robots.txt');
  r = await get('/llms.txt'); assert(r.t.includes('/near/anna-nagar') && r.t.includes('/add')); ok('llms.txt');
  r = await get('/' + grow.INDEXNOW_KEY() + '.txt'); assert.equal(r.t, grow.INDEXNOW_KEY()); ok('IndexNow key file');
  r = await get('/why-edeal'); assert.equal(r.s, 200); ok('/why-edeal');
  r = await get('/add?lang=ta'); assert(r.t.includes('வணிகத்தின் பெயர்')); ok('Tamil sign-up form');

  server.close(); console.log('\nGrowth tests passed ✅'); process.exit(0);
})().catch((e) => { console.error('❌', e); process.exit(1); });
