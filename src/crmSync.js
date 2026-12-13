// Raise CRM sync — sends this product's customers to the shared Raise customer hub
// (raise-crm on Railway), so every product's customers live in one place for
// follow-ups and cross-selling.
//
// Read-only: `collect()` only reads this app's own data. Every 10 minutes it
// builds the current customer list, sends only records that changed since the
// last send (kept in memory; after a restart everything is sent once again,
// which is safe because the CRM upserts by WhatsApp number + product), and the
// CRM logs "joined" / "became_<status>" events itself.
//
// Needs CRM_API_URL and CRM_API_KEY; if either is missing it does nothing.
// A record: { phone, product, status: lead|trial|paid|expired|churned, name?, email?,
//             city?, role?, plan?, amount_inr?, expires_at?, last_active_at?,
//             segment?, external_id?, consent_whatsapp? }

const CHUNK = 400;

function crmConfig() {
  const url = (process.env.CRM_API_URL || '').replace(/\/+$/, '');
  const key = process.env.CRM_API_KEY || '';
  return url && key ? { url, key } : null;
}

async function postSync(cfg, records) {
  const res = await fetch(cfg.url + '/sync', {
    method: 'POST',
    headers: { 'x-api-key': cfg.key, 'content-type': 'application/json' },
    body: JSON.stringify({ records }),
    signal: AbortSignal.timeout(30000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`CRM /sync → ${res.status} ${data.error || ''}`);
  return data;
}

// Plain 10-digit Indian numbers etc. are fine; the CRM normalises them.
function hasPhone(p) {
  return String(p || '').replace(/\D/g, '').length >= 10;
}

function toIso(v) {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v).includes('T') || /Z|[+-]\d\d:?\d\d$/.test(String(v)) ? v : String(v).replace(' ', 'T') + 'Z');
  return isNaN(d.getTime()) ? null : d.toISOString();
}

function createCrmSync({ name, collect, everyMs = 10 * 60 * 1000, firstDelayMs = 60 * 1000 }) {
  const sent = new Map(); // product|phone|external_id -> JSON of last record sent
  let running = false;
  let lastTotals = '';

  async function run() {
    const cfg = crmConfig();
    if (!cfg || running) return;
    running = true;
    try {
      const all = (await collect()) || [];
      const fresh = [];
      let noPhone = 0, skipped = 0;
      for (const r of all) {
        // People without a WhatsApp number still count as registrations; the CRM keeps
        // them by email or by this app's own account id (external_id).
        if (!hasPhone(r.phone)) {
          noPhone++;
          if (!r.email && !r.external_id) { skipped++; continue; }
        }
        const rec = { consent_whatsapp: hasPhone(r.phone), ...r, phone: hasPhone(r.phone) ? r.phone : null, expires_at: toIso(r.expires_at), last_active_at: toIso(r.last_active_at) };
        const key = `${rec.product}|${String(rec.phone).replace(/\D/g, '').slice(-10)}|${rec.external_id || ''}`;
        const json = JSON.stringify(rec);
        if (sent.get(key) !== json) fresh.push([key, json, rec]);
      }
      let upserted = 0, joined = 0, changed = 0;
      for (let i = 0; i < fresh.length; i += CHUNK) {
        const part = fresh.slice(i, i + CHUNK);
        const r = await postSync(cfg, part.map((x) => x[2]));
        upserted += r.upserted || 0; joined += r.joined || 0; changed += r.status_changed || 0;
        const bad = new Set((r.skipped || []).map((s) => s.index));
        part.forEach((x, j) => { if (!bad.has(j)) sent.set(x[0], x[1]); });
      }
      const totals = `${all.length} registrations (${all.length - noPhone} with WhatsApp number, ${noPhone} without${skipped ? `, ${skipped} skipped: no number, email or id` : ''})`;
      if (totals !== lastTotals) { console.log(`[CRM sync ${name}] source has ${totals}.`); lastTotals = totals; }
      if (fresh.length) {
        console.log(`[CRM sync ${name}] ${fresh.length} changed, ${upserted} sent (${joined} new, ${changed} status changes).`);
      }
    } catch (e) {
      console.warn(`[CRM sync ${name}] failed (will retry next run): ${e.message}`);
    } finally {
      running = false;
    }
  }

  function start() {
    if (!crmConfig()) {
      console.log(`[CRM sync ${name}] off — set CRM_API_URL and CRM_API_KEY to turn it on.`);
      return;
    }
    const t = setTimeout(() => {
      run();
      const i = setInterval(run, everyMs);
      if (i.unref) i.unref();
    }, firstDelayMs);
    if (t.unref) t.unref();
    console.log(`[CRM sync ${name}] on — first run in ${Math.round(firstDelayMs / 1000)}s, then every ${Math.round(everyMs / 60000)} min.`);
  }

  return { start, run };
}

module.exports = { createCrmSync, toIso };
