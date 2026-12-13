// EDeal → Raise CRM: advertisers (product "edeal", role advertiser) and local
// users who follow offers on the bot (product "edeal-user"). Read-only. See crmSync.js.
const db = require('./db');
const { createCrmSync } = require('./crmSync');

async function collect() {
  const now = Date.now();
  const out = [];
  const advs = await db.all(`
    select a.id, a.phone, a.name, a.cat, a.plan, a.plan_until, a.active, a.created_at, l.name as locality,
           (select coalesce(sum(p.amount), 0) from payments p where p.adv_id = a.id and p.status = 'paid') as spent,
           (select max(ad.created_at) from ads ad where ad.adv_id = a.id) as last_ad
      from advertisers a left join localities l on l.id = a.locality_id`);
  for (const a of advs) {
    const until = a.plan_until ? new Date(a.plan_until).getTime() : 0;
    const isTrial = /trial|free/i.test(a.plan || '');
    let status = 'lead';
    if (a.plan) status = until && until <= now ? 'expired' : isTrial ? 'trial' : 'paid';
    out.push({
      phone: a.phone,
      name: a.name,
      city: a.locality || null,
      role: 'advertiser',
      product: 'edeal',
      status: a.active === false && status === 'paid' ? 'expired' : status,
      plan: a.plan || null,
      amount_inr: Number(a.spent) || null,
      expires_at: a.plan_until,
      last_active_at: a.last_ad || a.created_at,
      segment: a.cat ? String(a.cat).slice(0, 60) : null,
      external_id: `adv-${a.id}`
    });
  }
  const users = await db.all(`
    select c.phone, c.name, c.subscribed, c.last_seen, l.name as locality
      from customers c left join localities l on l.id = c.locality_id`);
  for (const c of users) {
    out.push({
      phone: c.phone,
      name: c.name || null,
      city: c.locality || null,
      role: 'local-user',
      product: 'edeal-user',
      status: 'lead',
      last_active_at: c.last_seen,
      segment: c.subscribed ? 'subscribed' : 'not-subscribed',
      external_id: `user-${String(c.phone).replace(/\D/g, '').slice(-10)}`
    });
  }
  return out;
}

module.exports = createCrmSync({ name: 'edeal', collect });
