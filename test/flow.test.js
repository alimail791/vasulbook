// End-to-end test: simulates WhatsApp messages from admins, businesses and customers,
// then checks the web panel. Needs a Postgres database (DATABASE_URL).
process.env.TRIAL_ADS = process.env.TRIAL_ADS || '1'; // this flow checks the 1-ad limit; the live default is 3 free trial ads
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres@localhost:5433/edeal';
process.env.PUBLIC_URL = 'https://edeal.test';
process.env.ADMIN_PHONES = '9000000001';
process.env.ADMIN_UPI = 'edeal@okaxis';
process.env.ADMIN_KEY = 'testkey';
process.env.BOT_PHONE = '9003264537';
process.env.PEER_KEY = 'peer-secret';
process.env.AUTOPILOT = 'off'; // manual approval flow is tested here; autopilot has its own test
process.env.NODE_ENV = 'test';
const assert = require('assert');
const db = require('../src/db'); const wa = require('../src/wa'); const bot = require('../src/bot'); const jobs = require('../src/jobs');
const ADMIN = '919000000001', AREA = '919000000002', TUTOR = '919000000003', SHOP = '919000000004', CUST = '919000000005', OWNER = '919000000006';
const box = {};
wa.setSink((b) => {
  (box[b.to] = box[b.to] || []).push(b);
  if (b.type === 'interactive') {
    const it = b.interactive;
    if (it.type === 'button') assert(it.action.buttons.length <= 3 && it.action.buttons.every((x) => x.reply.title.length <= 20), 'button limits: ' + JSON.stringify(it.action.buttons.map((x) => x.reply.title)));
    if (it.type === 'list') { assert(it.action.sections[0].rows.length <= 10); it.action.sections[0].rows.forEach((r) => assert(r.title.length <= 24)); }
    assert(it.body.text.length <= 1024);
  }
  return {};
});
const msgs = (p) => box[p] || [];
const last = (p) => msgs(p)[msgs(p).length - 1];
const txt = (m) => !m ? '' : m.type === 'text' ? m.text.body : m.type === 'image' ? '[img] ' + (m.image.caption || '') : m.type === 'location' ? '[pin] ' + m.location.name : m.type === 'template' ? '[tpl] ' + m.template.components[0].parameters[0].text : m.interactive.body.text;
const opts = (m) => !m || m.type !== 'interactive' ? [] : m.interactive.type === 'button' ? m.interactive.action.buttons.map((b) => [b.reply.title, b.reply.id]) : m.interactive.type === 'list' ? m.interactive.action.sections[0].rows.map((r) => [r.description || r.title, r.id]) : [];
const find = (p, label) => { for (let i = msgs(p).length - 1; i >= 0; i--) { const o = opts(msgs(p)[i]).find(([l]) => l.includes(label)); if (o) return o[1]; } throw new Error(`no button "${label}" for ${p}`); };
const say = (p, t) => bot.handle(p, 'User' + p.slice(-1), t, false);
const tapPaged = async (p, label) => { for (let i = 0; i < 6; i++) { const o = opts(last(p)); const hit = o.find(([l]) => l.includes(label)); if (hit) return bot.handle(p, 'X', hit[1], true); const more = o.find(([l]) => l.includes('More options')); if (!more) break; await bot.handle(p, 'X', more[1], true); } throw new Error('no paged button ' + label); };
const tap = (p, label) => bot.handle(p, 'User' + p.slice(-1), find(p, label), true);
const loc = (p, lat, lng, label = '') => bot.handle(p, 'X', `loc:${lat},${lng}|${label}`, true);
const has = (p, s) => msgs(p).some((m) => txt(m).includes(s));
const ok = (name) => console.log('✔', name);

(async () => {
  await db.q('drop table if exists localities, advertisers, media, ads, customers, coupons, leads, payments, settings, broadcasts, sessions, menus, otps, categories, earnings, referrals, kv, taluks, districts, applications, payees, payouts, audit, msg_log cascade');
  await db.init();
  for (const p of [ADMIN, AREA, TUTOR, SHOP, CUST, OWNER]) await db.q(`insert into customers(phone,lang) values($1,'en')`, [p]); // existing English users

  // ---- main admin sets up two localities (one run by self, one by an area admin)
  await say(ADMIN, 'hi'); assert(/main admin/.test(txt(last(ADMIN))));
  await tap(ADMIN, 'Add locality'); await say(ADMIN, 'Gandhi Nagar'); await tap(ADMIN, "I'll run it");
  assert.equal(last(ADMIN).interactive.type, 'location_request_message');
  await loc(ADMIN, 13.0400, 80.2000); assert(txt(last(ADMIN)).includes('Gandhi Nagar* added'));
  await say(ADMIN, 'menu'); await tap(ADMIN, 'Add locality'); await say(ADMIN, 'Anna Nagar'); await say(ADMIN, '90000 00002'); await loc(ADMIN, 13.0850, 80.2100);
  assert(has(AREA, 'zone admin* for *Anna Nagar') && has(AREA, 'referral link'));
  ok('localities + area admin via WhatsApp');
  // ---- other bots' numbers are ignored (no bot-to-bot loops)
  await bot.handle('916383087827', 'EMart', 'Hi', false);
  assert.equal(msgs('916383087827').length, 0, 'no reply to EMart bot');
  // ---- admin adds a category on WhatsApp
  await say(ADMIN, 'menu'); await tap(ADMIN, 'Categories'); assert(txt(last(ADMIN)).includes('🎓 *Education*') && txt(last(ADMIN)).includes('📖 Tuition –'));
  await tap(ADMIN, 'Add category'); await say(ADMIN, 'Medical'); await say(ADMIN, '💊'); await tap(ADMIN, 'Shops & services');
  assert(txt(last(ADMIN)).includes('💊 Medical* added')); assert(bot.CATS.includes('Medical'));
  await tap(ADMIN, 'Categories'); await tapPaged(ADMIN, 'Medical'); await tap(ADMIN, 'Hide'); assert(!bot.CATS.includes('Medical'));
  await tap(ADMIN, 'Show'); assert(bot.CATS.includes('Medical'));
  await say(ADMIN, 'menu'); await tap(ADMIN, 'Categories');
  assert(txt(last(ADMIN)).includes('🏠 *Property*') && txt(last(ADMIN)).includes('🔑 Houses for rent · rent') && txt(last(ADMIN)).includes('📐 Plots for sale · sale'));
  await tap(ADMIN, 'Add category'); await say(ADMIN, 'Commercial land'); await say(ADMIN, '🏭'); await tap(ADMIN, 'Property'); await tap(ADMIN, 'For sale');
  assert(txt(last(ADMIN)).includes('Commercial land* added') && bot.PROPS.includes('Commercial land') && !bot.RENT['Commercial land']);
  assert(!bot.CATS.includes('Commercial land'), 'property types are not offer categories');
  ok('admin adds / hides / shows a category on WhatsApp');

  // ---- tutor registers in Gandhi Nagar, takes free trial, posts an offer
  await say(TUTOR, 'business'); assert(txt(last(TUTOR)).includes('What would you like to do?') && opts(last(TUTOR))[0][0].includes('Advertise'), 'new person from the QR sees all three choices, Advertise first');
  await tap(TUTOR, 'Advertise with us'); assert(txt(last(TUTOR)).includes('business name'));
  await say(TUTOR, 'Bright Minds Tuition'); assert(txt(last(TUTOR)).includes('what do you want to advertise')); await tap(TUTOR, 'Tuition / school'); await tap(TUTOR, '📖 Tuition'); await loc(TUTOR, 13.0410, 80.2030, 'Bright Minds, 4th St');
  assert(txt(last(TUTOR)).includes('registered in *Gandhi Nagar*'));
  assert(has(ADMIN, 'New advertiser: *Bright Minds Tuition*'));
  await tap(TUTOR, 'free trial'); assert(has(TUTOR, 'Free trial started'));
  await tap(TUTOR, 'Post an offer'); assert(txt(last(TUTOR)).includes('any category')); await tap(TUTOR, 'Tuition'); 
  await say(TUTOR, 'Ok'); assert(txt(last(TUTOR)).includes('actual text') && txt(last(TUTOR)).includes('Headline'), '"Ok" is not taken as a headline');
  await bot.handle(TUTOR, 'X', 'dsubmit', true); assert(txt(last(TUTOR)).includes('earlier message') && txt(last(TUTOR)).includes('Headline'), 'old button repeats the question');
  await say(TUTOR, 'Maths & Science tuition, Class 6–10'); await say(TUTOR, 'First month 50% off + free demo class');
  await tap(TUTOR, 'Skip photo'); await tap(TUTOR, '7 days');
  assert(has(TUTOR, 'shows ads within *2 km*')); assert(txt(last(TUTOR)).includes('Preview'));
  await tap(TUTOR, 'Submit'); assert(txt(last(TUTOR)).includes('Submitted'));
  assert(txt(last(ADMIN)).includes('Ad waiting for approval'), 'Gandhi Nagar ad goes to main admin');
  await tap(TUTOR, 'Business menu'); await tap(TUTOR, 'Post an offer'); assert(txt(last(TUTOR)).includes('covers 1 ad'));
  ok('business registration, free trial, post, 1-ad limit');

  await tap(ADMIN, 'Approve'); assert(has(TUTOR, 'is now *LIVE*'));
  ok('approve on WhatsApp');
  // ---- advertiser changes business category, moves running offers
  await say(TUTOR, 'menu'); assert(txt(last(TUTOR)).includes('🏷 Tuition'));
  await tap(TUTOR, 'Category: Tuition'); await tapPaged(TUTOR, 'Coaching');
  assert(txt(last(TUTOR)).includes('Move it to Coaching'));
  await tap(TUTOR, 'Yes, move them'); assert(has(TUTOR, '1 offer moved to *Coaching*'));
  assert.equal((await db.one(`select cat from ads where title like 'Maths%'`)).cat, 'Coaching');
  await say(TUTOR, 'menu'); await tap(TUTOR, 'Category: Coaching'); await tapPaged(TUTOR, 'Tuition'); await tap(TUTOR, 'Yes, move them');
  assert.equal((await db.one(`select cat from ads where title like 'Maths%'`)).cat, 'Tuition');
  ok('advertiser changes category (and moves running offers)');
  // ---- main admin posts their own ad from business view and approves it from there
  await say(ADMIN, '#business'); await say(ADMIN, 'Akbar Rentals'); await tap(ADMIN, '🏠 Property'); await loc(ADMIN, 13.0402, 80.2002);
  await tap(ADMIN, 'free trial'); await tap(ADMIN, 'Post a property'); await tap(ADMIN, 'Houses for rent');
  await say(ADMIN, '1 BHK near market'); await say(ADMIN, '₹7,000/month'); await say(ADMIN, 'First floor · 600 sq ft');
  await tap(ADMIN, 'Skip photo'); await tap(ADMIN, '7 days'); await tap(ADMIN, 'Submit');
  assert(has(ADMIN, 'Ad waiting for approval'));
  await tap(ADMIN, 'Approve'); assert(has(ADMIN, 'Approved – “1 BHK near market” is live'), 'approve works from business view');
  assert.equal((await db.one(`select status from ads where title='1 BHK near market'`)).status, 'live');
  await say(ADMIN, '#admin');
  ok('main admin can approve own ad from business view');

  // ---- shop in Anna Nagar pays Monthly by direct UPI; admin confirms
  await say(SHOP, 'advertise'); await tap(SHOP, 'Advertise with us'); await say(SHOP, 'Style Point Boutique'); await tap(SHOP, 'Shop / service'); await tap(SHOP, 'Fashion'); await loc(SHOP, 13.0860, 80.2110);
  assert(has(AREA, 'New advertiser: *Style Point Boutique*'));
  await tap(SHOP, 'Monthly'); assert(txt(last(SHOP)).includes('edeal@okaxis') && txt(last(SHOP)).includes('/pay/'));
  await tap(SHOP, "I've paid"); await say(SHOP, '412345678901');
  assert(txt(last(ADMIN)).includes('Payment to confirm') && txt(last(ADMIN)).includes('412345678901'));
  await tap(ADMIN, 'Confirm'); assert(has(SHOP, 'Monthly* plan is active'));
  assert(has(AREA, '₹299 received from *Style Point Boutique*'));
  { // 40% of the plan payment goes to the locality's zone admin
    const e = await db.all(`select * from earnings`); assert.equal(e.length, 1); assert.equal(e[0].phone, AREA); assert.equal(Number(e[0].amount), 119.6);
    assert(has(AREA, 'You earned *₹119.6*')); }
  await tap(SHOP, 'Post an ad'); await tap(SHOP, 'Medical'); assert(txt(last(SHOP)).includes('*Medical* offer')); await say(SHOP, 'Season clearance'); await say(SHOP, 'Buy 2 get 1 free on kurtis'); await tap(SHOP, 'Skip photo'); await tap(SHOP, '30 days');
  await tap(SHOP, 'Change category'); await tap(SHOP, 'Kids'); assert(txt(last(SHOP)).includes('🏷 Kids'));
  await tap(SHOP, 'Change category'); await tap(SHOP, 'Fashion'); await tap(SHOP, 'Submit');
  assert.equal((await db.one(`select cat from ads where title='Season clearance'`)).cat, 'Fashion');
  assert.equal((await db.advertisers.byPhone(SHOP)).cat, 'Fashion');
  assert(txt(last(AREA)).includes('Ad waiting for approval'), 'Anna Nagar ad goes to the area admin');
  await say(AREA, 'hi'); assert(/zone admin/.test(txt(last(AREA))));
  await tap(AREA, 'Pending ads'); await tap(AREA, 'Approve'); assert(has(SHOP, 'is now *LIVE*'));
  ok('UPI payment claim + admin confirm, area admin approval');

  // ---- network: supervisor, 40/10 split, refund, referral
  {
    const network = require('../src/network'); const SUP = '919000000077';
    const an = (await db.localities.byAdmin(AREA))[0];
    const tk = await network.taluks.add((await db.one(`select id from districts where name='Chennai'`)).id, 'Aminjikarai', SUP);
    await db.localities.set(an.id, { taluk_id: tk.id });
    assert((await db.localities.byAdmin(SUP)).some((l) => l.id === an.id));
    await say(SUP, 'hi'); assert(/supervisor/.test(txt(last(SUP))), txt(last(SUP)));
    const adv = await db.advertisers.byPhone(SHOP);
    const p2 = await db.one(`insert into payments(adv_id,plan,amount,locality_id,status) values($1,'week',100,$2,'claimed') returning *`, [adv.id, an.id]);
    await bot.confirmPayment(p2.id);
    const e = await db.all('select role, phone, amount from earnings where payment_id=$1 order by role', [p2.id]);
    assert.deepEqual(e.map((x) => [x.role, x.phone, Number(x.amount)]), [['admin', AREA, 40], ['supervisor', SUP, 10]]);
    await bot.refundPayment(p2.id); assert.equal(Number((await network.summary(SUP)).due), 0);
    await say(SUP, 'menu'); await tap(SUP, 'My earnings'); assert(txt(last(SUP)).includes('Your team'));
    const code = (await db.localities.get(an.id)).ref_code; const NEWB = '919000000088';
    await db.q(`insert into customers(phone,lang) values($1,'en') on conflict(phone) do update set lang='en'`, [NEWB]);
    await say(NEWB, `business ref:${code}`); assert(has(AREA, 'referral link'));
    await tap(NEWB, 'Advertise with us'); await say(NEWB, 'Far Away Sweets'); await tap(NEWB, 'Shop / service'); await tap(NEWB, 'Food'); await loc(NEWB, 13.20, 80.30);
    assert.equal((await db.advertisers.byPhone(NEWB)).locality_id, an.id, 'referred advertiser joins the referrer locality');
    ok('network: supervisor scope, 40/10 split, refund, referral');
    // recruiting on WhatsApp
    const APL = '919000000099'; await db.q(`insert into customers(phone,lang) values($1,'en') on conflict(phone) do update set lang='en'`, [APL]);
    await say(APL, 'admin'); assert(txt(last(APL)).includes('Step 1 of 5'));
    await say(APL, 'Selvi'); await say(APL, 'Aminjikarai, Chennai'); await loc(APL, 13.07, 80.22);
    await say(APL, 'ABCDE1234F'); await say(APL, 'selvi@oksbi');
    const ap = await db.one('select * from applications where phone=$1', [APL]); assert.equal(ap.taluk_id, tk.id);
    await bot.handle(ADMIN, 'X', 'rcok:' + ap.id, true); assert(has(APL, 'I agree'));
    await bot.handle(APL, 'Selvi', 'rcagree', true);
    const nl = await db.one('select * from localities where admin_phone=$1', [APL]); assert(nl && nl.taluk_id === tk.id && nl.ref_code);
    assert(has(APL, 'zone admin'));
    ok('recruiting: ADMIN → application → approve → I agree → locality');
  }
  {
  }

  // ---- house owner: property listing
  await say(OWNER, 'business'); await tap(OWNER, 'Advertise with us'); await say(OWNER, 'Owner Kumar'); await tap(OWNER, '🏠 Property'); await loc(OWNER, 13.0395, 80.1990);
  await tap(OWNER, 'free trial'); await tap(OWNER, 'Post a property'); await tap(OWNER, 'Houses for rent');
  await say(OWNER, '2 BHK house near bus stand'); await say(OWNER, '₹12,000/month'); await say(OWNER, 'Ground floor · 900 sq ft · bike parking');
  await bot.handle(OWNER, 'X', 'img:FAKE', true); await tap(OWNER, '15 days'); await tap(OWNER, 'Submit');
  await tap(ADMIN, 'Approve');
  // property owner can also post an offer in any category (trial = 1 ad, so check the menu + category list only)
  await say(OWNER, 'menu'); assert(opts(last(OWNER)).some(([l]) => l.includes('Post an offer')) && opts(last(OWNER)).some(([l]) => l.includes('Post an event')));
  { const seen = msgs(OWNER).flatMap((m) => opts(m).map(([l]) => l)).join('|'); assert(seen.includes('Commercial land') && seen.includes('PG & hostels') && seen.includes('Plots for sale'), 'owner sees all property types'); }
  ok('property listing');

  // ---- customer near Gandhi Nagar
  await say(CUST, 'hi'); assert(txt(last(CUST)).includes('What would you like to do?'));
  await tap(CUST, 'See ads on website'); assert(txt(last(CUST)).includes('/offers'));
  await tap(CUST, 'See offers near me'); assert(msgs(CUST).some((m) => m.type === 'interactive' && m.interactive.type === 'location_request_message'));
  await loc(CUST, 13.0405, 80.2005); await tap(CUST, '2 km');
  assert(txt(last(CUST)).includes('🎓 1 education') && txt(last(CUST)).includes('🏠 2 homes'), txt(last(CUST)));
  await tap(CUST, 'Tuition, coaching'); await tap(CUST, 'Tuition (1)');
  assert(msgs(CUST).some((m) => txt(m).includes('First month 50% off')));
  await tap(CUST, 'Book free demo'); assert(has(TUTOR, 'New demo class request'));
  await tap(CUST, 'Get offer code'); const code = txt(last(CUST)).match(/ED\d+/)[0];
  await tap(TUTOR, 'My ads'); await tap(TUTOR, 'Business menu'); await tap(TUTOR, 'Redeem'); await say(TUTOR, code.toLowerCase());
  assert(txt(last(TUTOR)).includes('Valid!')); assert(has(CUST, `${code}* used at *Bright Minds`));
  await say(TUTOR, code); assert(txt(last(TUTOR)).includes('already used'));
  await tap(CUST, 'Menu'); await tap(CUST, 'Rent & property'); await tap(CUST, 'Houses for rent'); await tap(CUST, 'Book a visit'); await tap(CUST, 'This Sunday');
  assert(has(OWNER, 'Site visit request'));
  // Anna Nagar shop is ~5 km away: hidden at 2 km, and the shop's own reach is 2 km anyway
  await tap(CUST, 'Menu'); await tap(CUST, "Today's offers"); assert(!has(CUST, 'Buy 2 get 1'));
  await say(CUST, 'tuition'); assert(txt(last(CUST)).includes("That’s all") || has(CUST, 'Results for'));
  await say(CUST, 'menu'); await tap(CUST, 'Daily 9 AM'); assert(txt(last(CUST)).includes('Every morning'));
  await say(CUST, 'menu'); await tap(CUST, 'Rent & property'); assert(txt(last(CUST)).includes('/u/') && opts(last(CUST)).some(([l]) => l.includes('All properties (2)')));
  await tap(CUST, 'All properties'); assert(has(CUST, '1 BHK near market'));
  await say(CUST, 'houses for rent'); assert(has(CUST, 'Results for “houses for rent”'), 'search matches property type');
  ok('customer: location, education, demo lead, coupon + redeem, property visit, search, alerts');

  // ---- jobs: digest, reminders, expiry
  const n = await jobs.runDigest(true); assert.equal(n, 1); assert(txt(last(CUST)).includes('Top offers near you'));
  await db.q(`update advertisers set plan_until=now()+interval '1 day' where phone=$1`, [TUTOR]);
  await jobs.planJobs(); assert(txt(last(TUTOR)).includes('ends on'));
  await db.q(`update advertisers set plan_until=now()-interval '1 minute' where phone=$1`, [TUTOR]);
  await jobs.planJobs(); assert(txt(last(TUTOR)).includes('plan has ended'));
  assert.equal((await db.one(`select status from ads where title like 'Maths%'`)).status, 'expired');
  await tap(TUTOR, 'Plans'); assert(!opts(last(TUTOR)).some(([l]) => l.includes('free trial')), 'trial only once');
  ok('daily digest, plan reminder, plan end');

  // ---- web panel
  const { app } = require('../src/index');
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  for (const p of ['', '/approvals', '/ads', '/advertisers', '/payments', '/localities', '/plans', '/broadcast']) {
    const r = await fetch(`${base}/panel${p}?key=testkey`); const h = await r.text();
    assert.equal(r.status, 200, p); assert(h.includes('EDeal admin'), p);
  }
  let r = await fetch(`${base}/panel/plans?key=testkey`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'day=40&week=100&month=299&premium=499', redirect: 'manual' });
  assert.equal(r.status, 302); assert.equal((await db.plans()).day.price, 40);
  const med = await db.one(`select id from categories where name='Medical'`);
  r = await fetch(`${base}/panel/categories?key=testkey`); assert((await r.text()).includes('Medical'));
  r = await fetch(`${base}/panel/categories?key=testkey`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'name=Hardware&emoji=%F0%9F%94%A7&edu=0', redirect: 'manual' });
  assert(bot.CATS.includes('Hardware'));
  r = await fetch(`${base}/panel/categories/${med.id}?key=testkey`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'name=Pharmacy&emoji=%F0%9F%92%8A&edu=0&active=1&sort=15', redirect: 'manual' });
  assert(bot.CATS.includes('Pharmacy') && !bot.CATS.includes('Medical'));
  r = await fetch(`${base}/offers`); { const hh = await r.text(); assert(hh.includes('Pharmacy') && hh.includes('Hardware'), 'website chips'); }
  { const hh = await (await fetch(`${base}/panel/categories?key=testkey`)).text(); assert(hh.includes('🏠 Property') && hh.includes('Plots for sale') && hh.includes('For rent – asks monthly rent')); }
  r = await fetch(`${base}/panel/categories?key=testkey`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'name=Godowns+for+rent&emoji=%F0%9F%8F%AD&kind=property&rent=1', redirect: 'manual' });
  assert(bot.PROPS.includes('Godowns for rent') && bot.RENT['Godowns for rent']);
  const hfr = await db.one(`select id from categories where name='Houses for rent'`);
  r = await fetch(`${base}/panel/categories/${hfr.id}?key=testkey`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'name=Homes+for+rent&emoji=%F0%9F%94%91&rent=1&sample=2+BHK&active=1&sort=200', redirect: 'manual' });
  assert.equal((await db.one(`select count(*)::int n from ads where sub='Homes for rent'`)).n, 2, 'rename moves property ads');
  assert.equal((await db.one(`select kind from categories where id=$1`, [hfr.id])).kind, 'property', 'stays property');
  { const hh = await (await fetch(`${base}/offers?f=property`)).text(); assert(hh.includes('Homes for rent') && hh.includes('Godowns for rent') && hh.includes('2 BHK house near bus stand')); }
  const tutorId = (await db.advertisers.byPhone(TUTOR)).id;
  r = await fetch(`${base}/panel/advertisers/${tutorId}/cat?key=testkey`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'cat=Schools', redirect: 'manual' });
  assert.equal(r.status, 302); assert.equal((await db.advertisers.byPhone(TUTOR)).cat, 'Schools');
  r = await fetch(`${base}/panel/localities?key=testkey`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'name=KK+Nagar&admin=9000000002&loc=13.03,80.19', redirect: 'manual' });
  assert.equal((await db.localities.byAdmin(AREA)).length, 2, 'one area admin, two localities');
  { // EMart → EDeal: bundle and zone sync (need the shared PEER_KEY)
    const network = require('../src/network');
    const post = (p, body, key = 'peer-secret') => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-peer-key': key }, body: JSON.stringify(body) });
    assert.equal((await post('/internal/bundle', { phone: '919000000055' }, 'wrong')).status, 401);
    let j = await (await post('/internal/bundle', { phone: '919000000055', name: 'Murugan Stores', lat: 13.086, lng: 80.211, days: 30 })).json(); assert(j.ok);
    const ba = await db.advertisers.byPhone('919000000055'); assert.equal(ba.plan, 'premium'); assert(new Date(ba.plan_until) > new Date(Date.now() + 29 * 864e5));
    j = await (await post('/internal/bundle', { phone: '919000000055' })).json(); assert(!j.ok, 'only once');
    j = await (await post('/internal/zone', { name: 'Porur', admin_phone: '919000000044', lat: 13.03, lng: 80.15, district: 'Chennai', taluk: 'Maduravoyal', supervisor: '919000000043' })).json();
    const pz = await db.localities.get(j.id); assert.equal(pz.admin_phone, '919000000044'); assert((await network.taluks.get(pz.taluk_id)).supervisor_phone === '919000000043');
    let h = await (await fetch(`${base}/poster/${pz.ref_code}.pdf`)).arrayBuffer(); assert(Buffer.from(h).slice(0, 4).toString() === '%PDF');
    ok('EMart bundle → EDeal Premium, zone sync, poster');
  }
  { // panel network page, taluks, localities with codes
    const form = { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, redirect: 'manual' };
    let h = await (await fetch(`${base}/panel/network?key=testkey`)).text(); assert(h.includes('Taluks set up') && h.includes('Chennai'));
    const dch = (await db.one(`select id from districts where name='Chennai'`)).id;
    r = await fetch(`${base}/panel/network/taluks?key=testkey`, { ...form, body: `district_id=${dch}&name=Egmore&sup=9000000066` }); assert(decodeURIComponent(r.headers.get('location')).includes('Egmore'));
    h = await (await fetch(`${base}/panel/localities?key=testkey`)).text(); assert(h.includes('Egmore') && h.includes('Code '));
    const paid = await db.one(`select id from payments where status='paid' order by id limit 1`);
    r = await fetch(`${base}/panel/payments/${paid.id}/refund?key=testkey`, { ...form, body: '' }); assert(decodeURIComponent(r.headers.get('location')).includes('refunded'));
    r = await fetch(`${base}/panel?key=testkey`, { redirect: 'manual' }); const ck = r.headers.get('set-cookie').split(';')[0];
    h = await (await fetch(`${base}/panel`, { headers: { cookie: ck } })).text(); assert(h.includes('Payouts waiting') && h.includes('Your net'));
    h = await (await fetch(`${base}/panel/network`, { headers: { cookie: ck } })).text(); assert(h.includes('Admin applications') && h.includes('Daily offers (marketing)'));
    h = await (await fetch(`${base}/panel/audit`, { headers: { cookie: ck } })).text(); assert(h.includes('panel /network/taluks'));
  }
  await say(SHOP, 'hi'); await tap(SHOP, 'Plans'); await tap(SHOP, 'Premium'); const pid = (await db.one(`select id from payments where status='created' order by id desc limit 1`)).id;
  r = await fetch(`${base}/pay/${pid}`); assert((await r.text()).includes('upi://pay'));
  r = await fetch(`${base}/`); { const t0 = await r.text(); assert(t0.includes('day trial') && t0.includes('Browse by category') && t0.includes('9443424064')); }
  r = await fetch(`${base}/panel`, { redirect: 'manual' }); assert.equal(r.status, 302, 'login required');
  // remove advertiser from panel
  const junk = await db.one(`insert into advertisers(phone,name,cat) values('919111111111','Junk','Food') returning id`);
  r = await fetch(`${base}/panel/advertisers/${junk.id}/delete?key=testkey`, { method: 'POST', redirect: 'manual' }); assert.equal(r.status, 302);
  assert(!(await db.advertisers.get(junk.id)), 'advertiser removed');
  srv.close();
  ok('web panel pages, price change, locality add, UPI pay page, login guard');
  // ---- public website + personal link + WhatsApp deep links
  const tok = (await db.one('select web_token from customers where phone=$1', [CUST])).web_token;
  assert(tok && has(CUST, '/u/' + tok), 'menu includes personal web link');
  const srv2 = app.listen(0); const b2 = `http://127.0.0.1:${srv2.address().port}`;
  r = await fetch(`${b2}/u/${tok}`, { redirect: 'manual' }); assert.equal(r.status, 302); const loc2 = r.headers.get('location'); assert(loc2.includes('lat=13.04050'), loc2);
  let h = await (await fetch(b2 + loc2)).text(); assert(h.includes('Season clearance') === false && h.includes('2 BHK house near bus stand'), 'nearby only');
  h = await (await fetch(`${b2}/offers`)).text(); assert(h.includes('Season clearance'), 'all areas');
  h = await (await fetch(`${b2}/offers?f=property`)).text(); assert(h.includes('2 BHK') && !h.includes('Season clearance'));
  const shopAd = (await db.one(`select id from ads where title='Season clearance'`)).id;
  h = await (await fetch(`${b2}/ad/${shopAd}`)).text(); assert(h.includes('Offer%20%23' + shopAd) && h.includes('og:title'));
  assert(has(SHOP, `/ad/${shopAd}`), 'advertiser got share link on approval');
  srv2.close();
  const NEW = '919000000009';
  await say(NEW, `Offer #${shopAd}`); assert(/Your code: ED\d+/.test(txt(last(NEW))), txt(last(NEW)));
  await say(ADMIN, `Offer #${shopAd}`); assert(/Your code/.test(txt(last(ADMIN))), 'admin can also use web links');
  ok('website offers page, personal link, ad page, share link, WhatsApp deep links');

  // ---- migration: old fixed property types (Rent / Flat sale / House sale) move to the new categories
  await db.q(`delete from categories where kind='property'`);
  await db.q(`update ads set sub='Rent' where sub='Homes for rent'`);
  await db.init(); await bot.loadCats();
  assert.equal((await db.one(`select count(*)::int n from ads where sub='Houses for rent'`)).n, 2, 'old Rent ads migrated');
  assert.equal(bot.PROPS.length, 6);
  ok('property group: admin adds types (WhatsApp + panel), rent/sale, rename, website filters, search, migration');
  console.log('\nAll EDeal tests passed ✅');
  await db.pool.end();
})().catch(async (e) => { console.error('❌', e); await db.pool.end(); process.exit(1); });
