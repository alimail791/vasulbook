// EMart → Raise CRM: shops (product "emart", role shop-owner) and shoppers who have
// ordered through the bot (product "emart-shopper"). Read-only. See crmSync.js.
const db = require('./db');
const { createCrmSync } = require('./crmSync');

async function collect() {
  const out = [];
  const shops = await db.all(`
    select s.id, s.name, s.owner_phone, s.area, s.paid, s.active, s.paid_at, s.created_at, s.bill_hold,
           (select max(o.created_at) from orders o where o.shop_id = s.id) as last_order,
           (select coalesce(sum(o.total), 0) from orders o where o.shop_id = s.id) as sales
      from shops s`);
  for (const s of shops) {
    out.push({
      phone: s.owner_phone,
      name: s.name,
      role: 'shop-owner',
      product: 'emart',
      status: !s.paid ? 'lead' : s.active && !s.bill_hold ? 'paid' : 'expired',
      plan: s.paid ? 'shop' : null,
      last_active_at: s.last_order || s.paid_at || s.created_at,
      segment: s.area ? String(s.area).slice(0, 60) : 'shop',
      external_id: `shop-${s.id}`
    });
  }
  const shoppers = await db.all(`
    select cust_phone, max(cust_name) as name, count(*)::int as n, sum(total) as spent, max(created_at) as last_order
      from orders where cust_phone is not null and cust_phone <> '' group by cust_phone`);
  for (const c of shoppers) {
    out.push({
      phone: c.cust_phone,
      name: c.name || null,
      role: 'shopper',
      product: 'emart-shopper',
      status: 'paid',
      amount_inr: c.spent != null ? Number(c.spent) : null,
      last_active_at: c.last_order,
      segment: 'shopper',
      external_id: `shopper-${String(c.cust_phone).replace(/\D/g, '').slice(-10)}`
    });
  }
  return out;
}

module.exports = createCrmSync({ name: 'emart', collect });
