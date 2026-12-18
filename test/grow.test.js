// Growth features: web sign-up -> WhatsApp join -> setup link -> live by itself, SEO pages.
process.env.FREE_SETUP_SHOPS = process.env.FREE_SETUP_SHOPS || '0'; // these tests cover the paid setup fee; test/offer.test.js covers the launch offer
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres@localhost:5433/bazaar';
process.env.PUBLIC_URL = 'https://emart.test';
process.env.ADMIN_PHONES = '9003264537';
process.env.BOT_PHONE = '6383087827';
process.env.NODE_ENV = 'test';
const assert = require('assert');
const db = require('../src/db'); const wa = require('../src/wa'); const bot = require('../src/bot'); const grow = require('../src/grow');
const { app } = require('../src/index');
const box = {};
wa.setSink((b) => { (box[b.to] = box[b.to] || []).push(b); return {}; });
const txt = (m) => !m ? '' : m.type === 'text' ? m.text.body : m.type === 'template' ? m.template.components[0].parameters[0].text : m.interactive ? m.interactive.body.text : m.type === 'document' ? '[doc]' : '';
const all = (p) => (box[p] || []).map(txt).join('\n---\n');
const ok = (n) => console.log('✔', n);
const ADMIN = '919003264537', ZADMIN = '919000000002', OWN = '919840022222', OWN2 = '919840033333';

(async () => {
  await db.q('drop table if exists shops, items, orders, sessions, menus, payments, areas, otps, cust_links, web_orders, categories, shop_types, cust_lang, earnings, referrals, kv, taluks, districts, applications, payees, payouts, audit, msg_log, joins cascade');
  await db.init();
  await db.q(`insert into cust_lang(phone,lang) values($1,'en'),($2,'en') on conflict do nothing`, [ADMIN, ZADMIN]);
  const A1 = await db.one(`insert into areas(name,lat,lng,radius_km) values('Anna Nagar',13.085,80.21,3) returning *`);
  const A2 = await db.one(`insert into areas(name,lat,lng,radius_km,admin_phone) values('T Nagar',13.04,80.234,3,$1) returning *`, [ZADMIN]);
  const grocery = await db.one(`select * from shop_types where name='Grocery'`);
  const server = app.listen(0); const B = `http://127.0.0.1:${server.address().port}`;
  const get = async (p) => { const r = await fetch(B + p, { redirect: 'manual' }); return { s: r.status, t: await r.text() }; };
  const post = async (p, f) => { const r = await fetch(B + p, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(f).toString() }); return { s: r.status, t: await r.text(), loc: r.headers.get('location') }; };

  let r = await get('/add'); assert.equal(r.s, 200); assert(r.t.includes('Anna Nagar') && r.t.includes('Grocery')); ok('/add form');
  r = await post('/add', { name: 'Sri Murugan Stores' }); assert(r.loc.includes('e=loc')); ok('needs a location');
  r = await post('/add', { name: 'Sri Murugan Stores', type: String(grocery.id), delivery: '1', lat: '13.086', lng: '80.211', address: '2nd Avenue', lang: 'en' });
  const code = r.t.match(/join%20([A-Z0-9]{6})/)[1];
  await bot.handle(OWN, 'Murugan', `join ${code}`, false);
  const s = (await db.shops.byOwner(OWN))[0];
  assert(s && s.name === 'Sri Murugan Stores' && s.area_id === A1.id && s.type_id === grocery.id && s.delivery && !s.paid);
  assert(all(OWN).includes('setup fee') && all(ADMIN).includes('New shop from the website')); ok('join creates the shop in the nearest zone and asks for the setup fee');
  await bot.handle(OWN, 'Murugan', `join ${code}`, false); assert(all(OWN).includes('already')); ok('second join is safe');

  // zone admin is told about a sign-up in their zone
  r = await post('/add', { name: 'Lakshmi Dairy', type: '', area: String(A2.id) });
  await bot.handle(OWN2, 'L', `join ${r.t.match(/join%20([A-Z0-9]{6})/)[1]}`, false);
  assert(all(ZADMIN).includes('Lakshmi Dairy')); ok('zone admin notified');

  // setup fee paid on Razorpay -> live without anyone confirming
  const p = await db.one(`select * from payments where kind='setup' and ref=$1`, [s.id]);
  await db.q(`update payments set link_id='plink_E1' where id=$1`, [p.id]);
  assert.equal(await grow.checkPayments(async (id) => ({ id, status: 'paid' })), 1);
  const s2 = await db.shops.get(s.id); assert(s2.paid && s2.active); assert(all(OWN).includes('LIVE')); ok('paid link makes the shop live by itself');
  await db.q(`insert into items(shop_id,name,cat,price,stock) values($1,'Ponni Rice 5kg','Rice & Grains',320,20),($1,'Toor Dal 1kg','Pulses & Dals',165,10)`, [s.id]);

  // SEO
  r = await get('/near'); assert(r.t.includes('/near/anna-nagar')); ok('/near hub');
  r = await get('/near/anna-nagar'); assert.equal(r.s, 200); assert(r.t.includes('Sri Murugan Stores') && r.t.includes('FAQPage') && r.t.includes('rel="canonical" href="https://emart.test/near/anna-nagar"') && !r.t.includes('noindex')); ok('area page');
  r = await get('/near/anna-nagar/grocery'); assert.equal(r.s, 200); assert(r.t.includes('Sri Murugan')); ok('area + type page');
  r = await get('/near/t-nagar'); assert(r.t.includes('noindex')); ok('empty area is noindex');
  r = await get('/s/' + s.id); assert(r.t.includes('"@type":"GroceryStore"') && r.t.includes('"price":"320"') && r.t.includes('rel="canonical"')); ok('shop page has Store + price schema');
  r = await get('/sitemap.xml'); assert(r.t.includes('/near/anna-nagar</loc>') && r.t.includes('/s/' + s.id + '</loc>')); ok('sitemap');
  r = await get('/robots.txt'); assert(r.t.includes('Sitemap: https://emart.test/sitemap.xml')); ok('robots');
  r = await get('/llms.txt'); assert(r.t.includes('/near/anna-nagar')); ok('llms.txt');
  r = await get('/' + grow.INDEXNOW_KEY() + '.txt'); assert.equal(r.t, grow.INDEXNOW_KEY()); ok('IndexNow key');
  r = await get('/add?lang=ta'); assert.equal(r.s, 200); ok('Tamil form renders');

  server.close(); console.log('\n✅ GROWTH TESTS PASSED'); process.exit(0);
})().catch((e) => { console.error('❌', e); process.exit(1); });
