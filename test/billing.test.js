// Monthly bill cycle: bill on the 1st → due in 7 days → unpaid shop paused → live again on payment.
process.env.FREE_SETUP_SHOPS = process.env.FREE_SETUP_SHOPS || '0'; // these tests cover the paid setup fee; test/offer.test.js covers the launch offer
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres@localhost:5433/bazaar';
process.env.PUBLIC_URL = 'https://example.test';
process.env.ADMIN_PHONES = '9003264537';
const assert = require('assert');
const db = require('../src/db'); const wa = require('../src/wa'); const bot = require('../src/bot');
const OWNER_A = '919840022222', OWNER_B = '919840033333';
const box = {};
wa.setSink((b) => { (box[b.to] = box[b.to] || []).push(b); return {}; });
const txt = (m) => m.type === 'text' ? m.text.body : m.interactive.body.text;
const last = (p) => txt(box[p][box[p].length - 1]);
const ok = (m) => console.log('✔ ' + m);

(async () => {
  await db.q('drop table if exists shops, items, orders, sessions, menus, payments, areas, otps, cust_links, web_orders, categories, shop_types, cust_lang, earnings, referrals, kv, taluks, districts, applications, payees, payouts, audit, msg_log, joins cascade');
  await db.init();
  await db.q("insert into cust_lang(phone,lang) values($1,'en'),($2,'en')", [OWNER_A, OWNER_B]);
  const mk = bot.PREV_MONTH_KEY();
  const mkShop = async (name, owner) => db.one(`insert into shops(code,name,owner_phone,area,paid,active,paid_at) values($1,$2,$3,'Anna Nagar',true,true,now()) returning *`, [name.slice(0, 3).toUpperCase(), name, owner]);
  const A = await mkShop('Arun Stores', OWNER_A), B = await mkShop('Bala Mart', OWNER_B);
  const inLastMonth = `(date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '10 days') at time zone 'Asia/Kolkata'`;
  for (const s of [A, B]) await db.q(`insert into orders(shop_id,cust_phone,subtotal,total,status,created_at) values($1,'919876543210',10000,10000,'Completed',${inLastMonth})`, [s.id]);

  assert.equal(await bot.sendBills(mk), 2);
  assert(last(OWNER_A).includes('₹200') && last(OWNER_A).includes('Please pay by'));
  ok('bill of 2% sent with due date');

  // Not yet due: nothing paused
  assert.equal(await bot.holdUnpaid(), 0);
  ok('no pause before the due date');

  // B pays on time; then 8 days pass
  const pb = await db.one(`select id from payments where kind='bill' and ref=$1`, [B.id]);
  await bot.confirmPayment(pb.id);
  await db.q(`update payments set created_at = now() - interval '8 days' where kind='bill'`);

  assert.equal(await bot.remindBills(mk, true), 1);
  assert(last(OWNER_A).includes('Last day'));
  ok('last-day reminder only to the unpaid shop');

  assert.equal(await bot.holdUnpaid(), 1);
  let a = await db.shops.get(A.id), b = await db.shops.get(B.id);
  assert.equal(a.active, false); assert.equal(a.bill_hold, mk); assert.equal(b.active, true);
  assert(last(OWNER_A).includes('is paused'));
  assert(!(await db.shops.live()).some((s) => s.id === A.id));
  ok('unpaid shop paused and hidden from customers; paid shop stays live');

  // Owner sees why and can pay from the menu
  await bot.handle(OWNER_A, 'Arun', 'menu', false);
  assert(last(OWNER_A).includes('monthly bill unpaid'));
  await bot.handle(OWNER_A, 'Arun', 'paybill', true);
  assert(last(OWNER_A).includes('₹200'));
  ok('owner menu shows Pay bill');

  // Paying the bill makes the shop live again
  const pa = await db.one(`select id from payments where kind='bill' and ref=$1 and status='created' order by id desc limit 1`, [A.id]);
  await bot.confirmPayment(pa.id);
  a = await db.shops.get(A.id);
  assert.equal(a.active, true); assert.equal(a.bill_hold, null);
  assert(box[OWNER_A].map(txt).some((t) => t.includes('LIVE again')));
  ok('payment puts the shop live again');

  // Same month is never paused twice (e.g. admin turned a shop back on by hand)
  assert.equal(await bot.holdUnpaid(), 0);
  ok('no repeat pause');

  console.log('\n✅ BILLING TESTS PASSED'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
