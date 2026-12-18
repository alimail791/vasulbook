// Launch offer: the first FREE_SETUP_SHOPS shops go live with no setup fee; after that the fee applies.
process.env.FREE_SETUP_SHOPS = '1';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres@localhost:5433/bazaar';
process.env.PUBLIC_URL = 'https://example.test';
process.env.ADMIN_PHONES = '9003264537';
const assert = require('assert');
const db = require('../src/db'); const wa = require('../src/wa'); const bot = require('../src/bot');
const OWNER_A = '919840044444', OWNER_B = '919840055555';
const box = {};
wa.setSink((b) => { (box[b.to] = box[b.to] || []).push(b); return {}; });
const txt = (m) => m.type === 'text' ? m.text.body : m.interactive.body.text;
const ok = (m) => console.log('✔ ' + m);

(async () => {
  await db.q('drop table if exists shops, items, orders, sessions, menus, payments, areas, otps, cust_links, web_orders, categories, shop_types, cust_lang, earnings, referrals, kv, taluks, districts, applications, payees, payouts, audit, msg_log, joins cascade');
  await db.init();
  await db.q("insert into cust_lang(phone,lang) values($1,'en'),($2,'en')", [OWNER_A, OWNER_B]);
  const mk = (name, owner) => db.one(`insert into shops(code,name,owner_phone,area) values($1,$2,$3,'Anna Nagar') returning *`, [name.slice(0, 3).toUpperCase(), name, owner]);
  const A = await mk('Arun Stores', OWNER_A), B = await mk('Bala Mart', OWNER_B);

  assert.equal(await bot.freeSetupLeft(), 1);
  assert.equal(await bot.waiveSetup(A), true);
  const a = await db.one('select * from shops where id=$1', [A.id]);
  assert(a.paid && a.active);
  assert(box[OWNER_A].some((m) => txt(m).includes('No setup fee') && txt(m).includes('LIVE')));
  const p = await db.one(`select * from payments where kind='setup' and ref=$1`, [A.id]);
  assert.equal(Number(p.amount), 0);
  assert.equal((await db.one('select count(*)::int n from earnings')).n, 0);
  ok('first shop goes live with no setup fee, ₹0 payment, no commission');

  assert.equal(await bot.freeSetupLeft(), 0);
  assert.equal(await bot.waiveSetup(B), false);
  assert(!(await db.one('select * from shops where id=$1', [B.id])).paid);
  ok('after the offer places are used, the setup fee applies');

  console.log('\n✅ OFFER TESTS PASSED');
  process.exit(0);
})().catch((e) => { console.error('❌', e); process.exit(1); });
