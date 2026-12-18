/* Search-friendly landing pages: one server-rendered page per language, plus sitemap.xml and robots.txt. */
const fs = require("fs");
const path = require("path");
const VBLang = require("../public/i18n/meta");
const billing = require("./billing");
const guides = require("./guides");
const sites = require("./sites");

const ROOT = path.join(__dirname, "..");
const TEMPLATE = fs.readFileSync(path.join(ROOT, "views", "landing.html"), "utf8");
const DICTS = {};
for (const c of VBLang.CODES) DICTS[c] = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "i18n", c + ".json"), "utf8")).landing || {};
const UPDATED = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const inr = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const pagePath = (c) => (c === "en" ? "/" : "/" + c);

// Fill {vars} into an already-escaped string, so the vars may carry markup we control.
const fillHtml = (str, vars) => esc(str).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m)).replace(/\b1 (free )?months\b/g, "1 $1month"); // "1 months" → "1 month" (English)

function render(lang, base) {
  const d = DICTS[lang], en = DICTS.en;
  const P = billing.PLAN, R = billing.REFERRAL;
  const vars = {
    trial: P.trialMonths, price: inr(P.priceInr), months: P.months, pm: inr(P.priceInr / P.months), m: R.rewardMonths,
    code: "<code>Ravi 500 rice</code>",
  };
  const special = { ref_banner: { code: '<span class="amt" id="refCode"></span>', months: '<span id="refMonths">' + (P.trialMonths + R.friendBonusMonths) + "</span>" } };
  const text = (k) => fillHtml(d[k] ?? en[k] ?? k, { ...vars, ...(special[k] || {}) });
  const plain = (k) => VBLang.fill(d[k] ?? en[k] ?? k, { ...vars, code: "Ravi 500 rice" });

  const canonical = base + (lang === "en" ? "/" : pagePath(lang));
  const alternates = VBLang.LANGS.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${base}${pagePath(l.code)}">`)
    .concat(`<link rel="alternate" hreflang="x-default" href="${base}/">`).join("\n");
  const langOptions = VBLang.LANGS.map((l) => `<option value="${l.code}"${l.code === lang ? " selected" : ""}>${esc(l.native)}</option>`).join("");
  const langLinks = VBLang.LANGS.map((l) => `<a href="${pagePath(l.code)}" hreflang="${l.code}" lang="${l.code}"${l.code === lang ? ' aria-current="page"' : ""}>${esc(l.native)}</a>`).join("");
  const meta = VBLang.LANGS.find((l) => l.code === lang);

  const jsonld = [
    {
      "@context": "https://schema.org", "@type": "SoftwareApplication", name: "VasulBook", url: canonical, inLanguage: lang,
      applicationCategory: "BusinessApplication", operatingSystem: "Web, Android, iOS",
      description: plain("meta_desc"), image: base + "/og-image.png",
      offers: { "@type": "Offer", price: String(P.priceInr), priceCurrency: "INR", description: plain("p_for") },
    },
    { "@context": "https://schema.org", "@type": "Organization", name: "VasulBook", url: base + "/", email: "info@vasulbook.com", logo: base + "/icons/icon-512.png" },
    {
      "@context": "https://schema.org", "@type": "FAQPage", inLanguage: lang,
      mainEntity: [1, 2, 3, 4, 5].map((i) => ({ "@type": "Question", name: plain("q" + i), acceptedAnswer: { "@type": "Answer", text: plain("a" + i) } })),
    },
  ];

  const raw = {
    lang, base, canonical, alternates, langOptions, langLinks, home: pagePath(lang),
    ogLocale: (meta.locale || "en-IN").replace("-", "_"),
    appHref: "/app?lang=" + lang, startHref: "/app?lang=" + lang + "#register",
    priceFmt: inr(P.priceInr), year: new Date().getFullYear(),
    sisterSites: sites.footerLinks(),
    jsonld: JSON.stringify(jsonld).replace(/</g, "\\u003c"),
    gsv: process.env.GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${esc(process.env.GOOGLE_SITE_VERIFICATION)}">` : "",
  };
  return TEMPLATE
    .replace(/\{\{=(\w+)\}\}/g, (m, k) => (raw[k] !== undefined ? String(raw[k]) : ""))
    .replace(/\{\{(\w+)\}\}/g, (m, k) => text(k));
}

module.exports = function mountSeo(app, { baseUrl }) {
  const cache = new Map();
  const page = (lang, base) => {
    const key = lang + "|" + base;
    if (!cache.has(key)) cache.set(key, render(lang, base));
    return cache.get(key);
  };
  const send = (lang) => (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Content-Language", lang);
    res.type("html").send(page(lang, baseUrl(req)));
  };
  app.get("/", send("en"));
  app.get("/en", (req, res) => res.redirect(301, "/"));
  for (const c of VBLang.CODES) if (c !== "en") app.get(["/" + c, "/" + c + "/"], send(c));

  app.get("/sitemap.xml", (req, res) => {
    const base = baseUrl(req);
    const alts = VBLang.CODES.map((c) => `    <xhtml:link rel="alternate" hreflang="${c}" href="${base}${pagePath(c)}"/>`)
      .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${base}/"/>`).join("\n");
    const urls = VBLang.CODES.map((c) => `  <url>\n    <loc>${base}${pagePath(c)}</loc>\n    <lastmod>${UPDATED}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${c === "en" ? "1.0" : "0.9"}</priority>\n${alts}\n  </url>`).join("\n");
    res.type("application/xml").setHeader("Cache-Control", "public, max-age=300");
    const legal = ["/contact", "/terms", "/privacy", "/refund-policy", "/delivery-policy"].map((p) => `  <url>\n    <loc>${base}${p}</loc>\n    <changefreq>yearly</changefreq>\n    <priority>0.3</priority>\n  </url>`).join("\n");
    const guideUrls = guides.PATHS.map((p) => `  <url>\n    <loc>${base}${p}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>`).join("\n");
    const tools = `  <url>\n    <loc>${base}/planner/</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`;
    res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n${guideUrls}\n${tools}\n${legal}\n</urlset>\n`);
  });

  // llms.txt: a plain summary of the site for AI assistants (ChatGPT, Perplexity, Gemini, Claude) so they can
  // describe VasulBook correctly and link to the right page.
  app.get("/llms.txt", (req, res) => {
    const base = baseUrl(req), P = billing.PLAN;
    const line = (pg) => `- [${pg.short}](${base}/${pg.slug}): ${pg.desc.replace(/\{trial\}/g, P.trialMonths)}`;
    const grp = (g) => guides.PAGES.filter((x) => x.group === g).map(line).join("\n");
    res.type("text/plain; charset=utf-8").setHeader("Cache-Control", "public, max-age=3600");
    res.send(`# VasulBook

> VasulBook (${base}) is an Indian udhaar khata / credit ledger app for any business that gives credit: kirana shops, medical shops, tuition centres, milk vendors, wholesalers, landlords, clinics and more. Owners record customer dues, send WhatsApp payment reminders with their UPI ID or a payment link in 10 Indian languages (English, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi), see who is overdue and get a 9 pm summary. It installs as an app on Android and iPhone (PWA).

Price: ${P.trialMonths} month${P.trialMonths === 1 ? "" : "s"} free with every feature, then ₹${P.priceInr} for ${P.months} months, or ₹${P.monthly.priceInr} for 1 month. No card needed to start. Refer another business and get ${billing.REFERRAL.rewardMonths} months free.
Sign up: ${base}/app#register
Contact: info@vasulbook.com

## By business
${grp("business")}

## Guides
${grp("guide")}

## Reminder messages by language
${grp("language")}

## Policies
- [Contact](${base}/contact)
- [Terms](${base}/terms)
- [Privacy](${base}/privacy)
- [Refund policy](${base}/refund-policy)
`);
  });

  app.get("/robots.txt", (req, res) => {
    res.type("text/plain").setHeader("Cache-Control", "public, max-age=300");
    res.send(`User-agent: *\nAllow: /\nAllow: /app.css\nAllow: /app.js\nDisallow: /app\nDisallow: /admin\nDisallow: /api/\nDisallow: /dev/\nDisallow: /whatsapp\nDisallow: /p/\n\nSitemap: ${baseUrl(req)}/sitemap.xml\n`);
  });
};
module.exports.render = render;
