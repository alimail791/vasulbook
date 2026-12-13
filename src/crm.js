// VasulBook → Raise CRM (product "vasulbook"): shop and business owners. Read-only.
// See crmSync.js.
const { q } = require("./db");
const { createCrmSync } = require("./crmSync");

async function collect() {
  const now = Date.now();
  const { rows } = await q(
    `SELECT id, owner_name, shop_name, email, phone, business_type, state, trial_ends_at, paid_until,
            last_active_at, created_at, wa_opt_out
       FROM users`
  );
  return rows.map((u) => {
    const trialEnd = u.trial_ends_at ? new Date(u.trial_ends_at).getTime() : 0;
    const paidUntil = u.paid_until ? new Date(u.paid_until).getTime() : 0;
    const until = Math.max(trialEnd, paidUntil);
    const status = until && until <= now ? "expired" : paidUntil > now ? "paid" : trialEnd > now ? "trial" : "lead";
    return {
      phone: u.phone,
      name: u.shop_name ? `${u.owner_name} (${u.shop_name})` : u.owner_name,
      email: u.email,
      city: u.state || null,
      role: "shop-owner",
      product: "vasulbook",
      status,
      plan: paidUntil > 0 ? "paid" : trialEnd > 0 ? "trial" : null,
      expires_at: until ? new Date(until) : null,
      last_active_at: u.last_active_at || u.created_at,
      segment: u.business_type || null,
      external_id: `user-${u.id}`,
      opted_out: !!u.wa_opt_out,
    };
  });
}

module.exports = createCrmSync({ name: "vasulbook", collect });
