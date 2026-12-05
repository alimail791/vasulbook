/* More search landing pages for VasulBook (added Dec 2026):
   - more business types people search for ("credit book app for hardware shop"),
   - question-style guides that answer what people ask Google and AI assistants
     ("best udhaar app", "how to collect pending payment from customers"),
   - one reminder-message page per Indian language ("payment reminder message in Tamil").
   Pages use the same shell, FAQ markup and sitemap as src/guides.js. */

module.exports = function morePages({ sample, bizLinks, esc, VBLang, Ledger }) {
  const priceP = (p, extra = "") => `<h2>Price</h2>\n<p>${p.trial} months free with every feature, then ${p.price} for ${p.months} months (about ${p.pm} a month)${extra}. No card needed to start.</p>`;

  // Business-type page from a few facts: pain, how it helps, a sample reminder.
  const biz = ({ slug, short, title, desc, h1, lede, pain, points, entry, who, shop, amt, tone = "gentle", days, faq }) => ({
    slug: "for/" + slug, group: "business", short, title, desc, h1, lede,
    body: (p) => `
<h2>The problem</h2>
<p>${pain}</p>
<h2>How VasulBook helps</h2>
<ul>
<li><b>Note credit in one line.</b> For example <code>${esc(entry)}</code>. It is saved with a due date and a running balance.</li>
${points.map((x) => `<li>${x}</li>`).join("\n")}
<li><b>WhatsApp reminders with your UPI ID</b> in English, Hindi, Tamil and 7 more languages. The tone gets firmer only after the due date.</li>
<li><b>Overdue list and 9 pm summary</b>, so you know whom to follow up first.</li>
</ul>
<h2>A sample reminder your customer receives</h2>
${sample("en", tone, who, shop, amt, days)}
${priceP(p)}`,
    faq,
  });

  const business = [
    biz({
      slug: "hardware-shop", short: "Hardware, paint & electrical shops",
      title: "Credit Book App for Hardware, Paint and Electrical Shops",
      desc: "Track credit given to contractors, plumbers and electricians, and collect dues on WhatsApp with UPI. {trial} months free.",
      h1: "Credit book for hardware, paint and electrical shops",
      lede: "Contractors and fundis take material on credit and pay when the site pays them. VasulBook keeps every account clear and follows up for you.",
      pain: "Hardware shops give big credit to a few regular contractors and small credit to many walk-in customers. Bills pile up across sites and months, and the paper book rarely shows the real total.",
      points: ["<b>One ledger per contractor</b>, with every bill and part payment.", "<b>Note the site or bill number</b> in each entry so disputes end quickly."],
      entry: "Murugan 8400 cement site2", who: "Murugan", shop: "Sri Vinayaka Hardwares", amt: 8400, tone: "due",
      faq: [["Can I give a contractor a credit limit?", "Check the customer's balance and the 'pays late' flag before giving more credit. Customers who often pay late are marked for you."],
        ["Does it make GST bills?", "No. Keep your billing software for invoices. VasulBook is only for credit and collections."]],
    }),
    biz({
      slug: "vegetable-fruit-shop", short: "Vegetable & fruit shops",
      title: "Hisab App for Vegetable and Fruit Sellers: Track Udhaar Daily",
      desc: "A quick udhaar book for vegetable, fruit and flower sellers. Note credit in seconds and get paid on WhatsApp with UPI. {trial} months free.",
      h1: "Daily udhaar book for vegetable and fruit sellers",
      lede: "Small amounts, many customers, every day. VasulBook notes each one in seconds and sends the reminder for you.",
      pain: "Hotels, families and small shops buy vegetables on credit every morning. The amounts are small, so nobody writes them carefully, and by month-end a lot of money is simply forgotten.",
      points: ["<b>Fast entry while serving customers</b>, even on a basic Android phone.", "<b>Monthly total per hotel or family</b>, ready when you ask for payment."],
      entry: "Hotel Saravana 2350 veg", who: "Hotel Saravana", shop: "Anna Vegetables", amt: 2350,
      faq: [["Is it hard to use?", "No. Type a name and amount and press save. Most sellers learn it in two minutes."],
        ["Can my son or helper use it too?", "Yes. Log in with the same account on another phone."]],
    }),
    biz({
      slug: "bakery-sweet-shop", short: "Bakeries, sweet shops & tea stalls",
      title: "Udhaar App for Bakeries, Sweet Shops and Tea Stalls",
      desc: "Keep the monthly account of offices, regulars and caterers who buy on credit, and remind them on WhatsApp. {trial} months free.",
      h1: "Monthly accounts for bakeries, sweet shops and tea stalls",
      lede: "Offices, regular customers and party orders often pay at month-end. VasulBook keeps their running account and reminds them politely.",
      pain: "Tea and snacks for offices, bulk sweet orders for functions and daily bread for regulars all go 'on account'. Remembering who paid and who didn't takes time you don't have.",
      points: ["<b>Office and party accounts</b> with every order on its own line.", "<b>Advance payments</b> for orders show as credit on the account."],
      entry: "ABC Office 3200 tea Nov", who: "ABC Office", shop: "Royal Bakery", amt: 3200, tone: "due",
      faq: [["Can I record an advance for a party order?", "Yes. A payment bigger than the balance shows as an advance and is used against the next entries."]],
    }),
    biz({
      slug: "mobile-shop", short: "Mobile, recharge & electronics shops",
      title: "Dues Tracker for Mobile, Recharge and Electronics Shops",
      desc: "Track pending amounts for recharges, repairs and EMI-style part payments. Send WhatsApp reminders with UPI. {trial} months free.",
      h1: "Dues tracker for mobile and electronics shops",
      lede: "Recharges on credit, repair balances and part payments for phones add up quickly. VasulBook tracks each one and follows up.",
      pain: "Mobile shops give many small credits (recharges, accessories) and a few large ones (phones paid in parts). Both are easy to lose in a diary.",
      points: ["<b>Part payments</b> are recorded against the balance, with dates.", "<b>Due date per instalment</b>, so reminders go out on time."],
      entry: "Vijay 6000 phone balance", who: "Vijay", shop: "Sky Mobiles", amt: 6000,
      faq: [["Can I track phones sold on instalments?", "Yes. Add the balance as one entry with a due date and record each part payment as it comes."]],
    }),
    biz({
      slug: "textile-garment-shop", short: "Textile, garment & footwear shops",
      title: "Credit Ledger App for Textile, Garment and Footwear Shops",
      desc: "Track festival and wedding credit for regular families, and collect it on WhatsApp with UPI. {trial} months free.",
      h1: "Credit ledger for textile, garment and footwear shops",
      lede: "Festival and wedding shopping is often paid in parts. VasulBook tracks each family's balance and reminds them gently.",
      pain: "Around Diwali, Pongal, Eid and the wedding season, trusted families buy on credit and pay over the following months. Keeping track of part payments across many families is hard.",
      points: ["<b>Part payments</b> recorded with dates against each family's balance.", "<b>Gentle reminders</b> that keep the relationship friendly."],
      entry: "Lakshmi 7800 wedding sarees", who: "Lakshmi", shop: "Sri Murugan Silks", amt: 7800,
      faq: [["Will reminders sound rude to long-time customers?", "No. The first reminders are gentle. The tone becomes firmer only after the due date has passed, and you can always pick the tone yourself."]],
    }),
    biz({
      slug: "fertilizer-agri-shop", short: "Fertilizer, seed & agri input shops",
      title: "Farmer Credit Book App for Fertilizer, Seed and Pesticide Shops",
      desc: "Track season credit given to farmers until harvest, with due dates and WhatsApp reminders in Tamil, Hindi, Telugu and more. {trial} months free.",
      h1: "Season credit book for fertilizer and seed shops",
      lede: "Farmers buy seeds, fertilizer and pesticide on credit and pay after harvest. VasulBook keeps each farmer's season account and reminds them when the crop is sold.",
      pain: "Agri input dealers carry a whole season of credit. Many farmers, several purchases each, one payment months later: a paper book makes it hard to know the true outstanding.",
      points: ["<b>Set the due date to harvest time</b> so reminders go out when farmers have money.", "<b>Reminders in the farmer's own language</b>: Tamil, Telugu, Kannada, Hindi, Marathi, Punjabi and more."],
      entry: "Ramasamy 12500 urea DAP", who: "Ramasamy", shop: "Sri Ganesh Agro Centre", amt: 12500, tone: "due",
      faq: [["Can farmers without smartphones be reminded?", "Reminders go to WhatsApp. For farmers without WhatsApp, use the overdue list to call or visit them."],
        ["Which languages are supported?", "English, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati and Punjabi."]],
    }),
    biz({
      slug: "school-fees", short: "Schools, play schools & daycare",
      title: "School Fee Reminder App: Track Pending Fees and Remind Parents on WhatsApp",
      desc: "For small schools, play schools and daycare centres. Track term fees per child and send polite WhatsApp fee reminders with UPI. {trial} months free.",
      h1: "Fee reminders for schools, play schools and daycare",
      lede: "Term fees, bus fees and books, paid in parts by many parents. VasulBook keeps every child's balance and reminds parents politely.",
      pain: "Small schools and daycare centres don't have an accounts team. Fee follow-up falls to the principal or owner, which is awkward and takes time.",
      points: ["<b>One ledger per child</b>, with term fee, bus fee and other charges as separate entries.", "<b>Parents pay by UPI</b> straight from the reminder."],
      entry: "Aarav 9500 term2 fee", who: "Aarav's parent", shop: "Little Stars School", amt: 9500,
      faq: [["Is there a limit on the number of students?", "No. Add as many students and entries as you need."],
        ["Can I also use it for a tuition centre?", "Yes. VasulBook works the same way for tuition and coaching centres."]],
    }),
    biz({
      slug: "meat-chicken-shop", short: "Chicken, mutton & fish shops",
      title: "Udhaar Book for Chicken, Mutton and Fish Shops (Hotels and Regulars)",
      desc: "Track daily credit to hotels, caterers and regular families, and collect weekly or monthly on WhatsApp with UPI. {trial} months free.",
      h1: "Udhaar book for chicken, mutton and fish shops",
      lede: "Hotels and caterers take stock daily and settle weekly or monthly. VasulBook keeps their running account and reminds them on time.",
      pain: "A few hotel and catering accounts make up most of the credit, and one late payer can block your purchase money for the next day.",
      points: ["<b>Daily entries add up automatically</b> into a weekly or monthly bill.", "<b>'Pays late' flag</b> shows which accounts to watch before giving more stock."],
      entry: "Hotel Anand 4600 chicken", who: "Hotel Anand", shop: "Fresh Chicken Centre", amt: 4600, tone: "due",
      faq: [["Can I see one hotel's full history?", "Yes. Open the customer to see every entry and payment with dates and the running balance."]],
    }),
    biz({
      slug: "building-material-contractor", short: "Building material & contractors",
      title: "Payment Tracker for Building Material Suppliers and Contractors",
      desc: "Sand, bricks, steel and labour bills paid in stages? Track each client's outstanding and send WhatsApp reminders. {trial} months free.",
      h1: "Payment tracker for building material suppliers and contractors",
      lede: "Construction money comes in stages and is often late. VasulBook keeps each client's outstanding and reminds them at every stage.",
      pain: "Material suppliers and contractors work on large amounts and long credit periods. A missed follow-up can hold up lakhs of rupees.",
      points: ["<b>Stage-wise entries</b>, for example foundation, slab and finishing.", "<b>Razorpay payment links</b> for clients who prefer net banking or cards."],
      entry: "Kumar house 45000 slab stage", who: "Mr. Kumar", shop: "Sri Balaji Builders", amt: 45000, tone: "due",
      faq: [["Can clients pay large amounts online?", "Yes. Add your Razorpay account to send payment links that accept net banking, cards and UPI."]],
    }),
    biz({
      slug: "catering-events", short: "Caterers, decorators & event services",
      title: "Pending Payment Reminders for Caterers, Decorators and Event Services",
      desc: "Track advances and balances for weddings and functions, and remind clients politely on WhatsApp after the event. {trial} months free.",
      h1: "Balance reminders for caterers and event services",
      lede: "The advance comes before the function; the balance is often 'next week'. VasulBook tracks both and follows up after the event.",
      pain: "After a wedding or function, clients are busy and the final balance is easy to postpone. Asking for it again and again feels uncomfortable.",
      points: ["<b>Advance and balance</b> recorded on the same client account.", "<b>Reminders that start gentle</b> and become firmer only when overdue."],
      entry: "Raju wedding 38000 balance", who: "Raju", shop: "Annapoorna Caterers", amt: 38000,
      faq: [["Can I record the advance first?", "Yes. Record the advance as a payment; when you add the final bill the balance is worked out for you."]],
    }),
    biz({
      slug: "transport-vehicle", short: "Transport, taxi & vehicle hire",
      title: "Trip and Hire Payment Tracker for Transport, Taxi and Vehicle Owners",
      desc: "Lorry, tempo, taxi and JCB owners: track pending trip and hire charges per client and remind them on WhatsApp. {trial} months free.",
      h1: "Pending hire charges for transport and vehicle owners",
      lede: "Trip charges, hire charges and diesel advances are often settled later. VasulBook keeps each client's account and follows up.",
      pain: "Vehicle owners deal with many clients and trips, and payment usually comes weeks later. Without a clear record, some trips are never paid.",
      points: ["<b>Trip-wise entries</b> with the route or vehicle in the note.", "<b>One balance per client</b>, however many trips."],
      entry: "Selvam 5200 trip Salem", who: "Selvam", shop: "Murugan Transports", amt: 5200, tone: "due",
      faq: [["Can I note the vehicle number?", "Yes. Put it in the note of each entry, for example 'TN 01 1234 trip'."]],
    }),
    biz({
      slug: "freelancer-agency", short: "Freelancers & small agencies",
      title: "Invoice Follow-up App for Freelancers and Small Agencies in India",
      desc: "Designers, developers, photographers and small agencies: track unpaid invoices per client and send polite WhatsApp reminders with UPI. {trial} months free.",
      h1: "Unpaid invoice follow-up for freelancers and small agencies",
      lede: "You did the work; the client said 'processing'. VasulBook keeps every unpaid invoice in one list and sends a polite reminder for you.",
      pain: "Freelancers lose hours chasing payments and often avoid asking at all. A clear list of what is unpaid, and a polite reminder at the right time, fixes most of it.",
      points: ["<b>Invoice number in the note</b>, so the client knows exactly what is due.", "<b>Professional tone</b> that becomes firmer only after the due date."],
      entry: "Acme Studio 15000 INV-104", who: "Acme Studio", shop: "Priya Designs", amt: 15000,
      faq: [["Does VasulBook create invoices?", "No. Keep your invoicing tool. VasulBook tracks what is unpaid and follows up."]],
    }),
  ];

  // ---------- question-style guides (written to be quoted by Google and AI assistants) ----------
  const guides = [
    {
      slug: "best-udhaar-khata-app", group: "guide", short: "Best udhaar khata app",
      title: "Best Udhaar Khata App in India: What to Look For (2026 Guide)",
      desc: "How to choose an udhaar khata (credit book) app for your shop: reminders, UPI, languages, overdue list, price. With a simple checklist and how VasulBook compares.",
      h1: "How to choose the best udhaar khata app for your business",
      lede: "Short answer: the best udhaar app is the one that gets your money back fastest. Look for WhatsApp reminders with UPI, reminders in your customers' language, an overdue list and a simple price.",
      body: (p) => `
<h2>Checklist: 7 things a good udhaar app should do</h2>
<ol>
<li><b>Record credit in seconds.</b> One line per entry, while the customer is in front of you.</li>
<li><b>Running balance per customer</b>, with full history and dates.</li>
<li><b>WhatsApp reminders with the amount and your UPI ID</b>, so customers can pay immediately.</li>
<li><b>Reminders in your customers' language</b>, not only English.</li>
<li><b>A list of who is overdue</b> and who often pays late.</li>
<li><b>Works on any phone</b> and keeps your data safe if the phone is lost.</li>
<li><b>A clear price</b>, with a free trial long enough to see results.</li>
</ol>
<h2>How VasulBook does on this checklist</h2>
<table class="g-table"><thead><tr><th>Need</th><th>VasulBook</th></tr></thead><tbody>
<tr><td>Quick entry</td><td>Type <code>Ravi 500 rice</code> and save</td></tr>
<tr><td>Running balance</td><td>Yes, per customer, with dates</td></tr>
<tr><td>WhatsApp + UPI reminders</td><td>Yes, one tap, tone changes with the due date</td></tr>
<tr><td>Languages</td><td>English, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi</td></tr>
<tr><td>Overdue list</td><td>Yes, plus a 'pays late' flag and a 9 pm summary</td></tr>
<tr><td>Phones</td><td>Installs on Android and iPhone, opens offline</td></tr>
<tr><td>Price</td><td>${p.trial} months free, then ${p.price} for ${p.months} months</td></tr>
</tbody></table>
<h2>Other apps people compare</h2>
<p>Khatabook and OkCredit are well-known khata apps with large user bases. They are a good choice if you mainly want to record credit. VasulBook is built around <i>collecting</i> it. Features and prices of every app change, so try two and keep the one your customers respond to. See our <a href="/khatabook-alternative">Khatabook alternative</a> and <a href="/okcredit-alternative">OkCredit alternative</a> pages.</p>`,
      faq: [
        ["Which is the best udhaar khata app in India?", "Choose the app that gets you paid fastest: one with WhatsApp reminders that include your UPI ID, reminders in your customers' language, an overdue list and a clear price. VasulBook is built for this and is free for {trial} months."],
        ["Is there a free udhaar app?", "VasulBook is free for the first {trial} months with every feature, then {price} for {months} months."],
        ["Is a digital khata safe?", "Yes, if it stores your records online behind a password. VasulBook keeps each business's ledger private and you can log in from any phone."],
      ],
    },
    {
      slug: "okcredit-alternative", group: "guide", short: "OkCredit alternative",
      title: "OkCredit Alternative for Shops That Want to Collect Faster",
      desc: "Comparing OkCredit with other khata apps? VasulBook adds tone-based WhatsApp reminders in 10 languages, a UPI payment page and an overdue list. {trial} months free.",
      h1: "An OkCredit alternative built around collecting",
      lede: "If you already record credit but customers still pay late, the missing piece is follow-up. That is what VasulBook focuses on.",
      body: (p) => `
<h2>Why shops look for an alternative</h2>
<ul><li>Customers ignore plain reminders.</li><li>Customers want messages in their own language.</li><li>The owner wants one list of who is overdue and a daily summary.</li></ul>
<h2>What VasulBook adds</h2>
<ul>
<li><b>Three reminder tones</b>: gentle before the due date, clear on the day, firm when overdue.</li>
<li><b>10 Indian languages</b> for reminders and the app.</li>
<li><b>Payment page with UPI QR</b> and the amount filled in.</li>
<li><b>Overdue list, 'pays late' flag and a 9 pm summary</b> by app and email.</li>
</ul>
<h2>Moving over</h2>
<p>Add each customer with their current balance as an opening entry. Most shops finish in a few minutes. ${p.trial} months free, then ${p.price} for ${p.months} months.</p>`,
      faq: [
        ["Is VasulBook connected to OkCredit?", "No. VasulBook is an independent product. OkCredit is a trademark of its owner."],
        ["Can I use both apps?", "Yes. Some shops keep their old app for records and use VasulBook for reminders and collection."],
      ],
    },
    {
      slug: "how-to-collect-pending-payments", group: "guide", short: "How to collect pending payments",
      title: "How to Collect Pending Payments from Customers: 8 Steps That Work",
      desc: "A practical guide for Indian shops and small businesses: how to recover pending payments from customers without losing them, with message examples.",
      h1: "How to collect pending payments from customers",
      lede: "Short answer: write every credit down with a due date, remind early and politely with the exact amount and a UPI ID, get firmer only after the due date, and stop new credit for customers who keep paying late.",
      body: (p) => `
<h2>8 steps that work for small businesses</h2>
<ol>
<li><b>Record every credit the moment you give it</b>, with the amount, item and a due date.</li>
<li><b>Agree the due date with the customer</b> ("Pay by the 5th?"). A date makes the later reminder fair.</li>
<li><b>Send a gentle reminder a day or two before the due date.</b> Most people simply forget.</li>
<li><b>Make paying easy</b>: put your UPI ID or a payment link in the message.</li>
<li><b>Use their language.</b> People respond faster to a message they read comfortably.</li>
<li><b>Become firmer after the due date</b>, but stay polite. Mention the days overdue.</li>
<li><b>Record payments immediately</b> so you never remind someone who has paid.</li>
<li><b>Set a limit for late payers</b>: no new credit until the old balance is cleared.</li>
</ol>
<h2>Example messages</h2>
<h3>Before the due date</h3>${sample("en", "gentle", "Ravi", "Sri Lakshmi Stores", 1560)}
<h3>After the due date</h3>${sample("en", "firm", "Ravi", "Sri Lakshmi Stores", 1560, 5)}
<p>More messages in 10 languages: <a href="/payment-reminder-message">payment reminder message templates</a>.</p>
<h2>Let an app do steps 1 to 7</h2>
<p>VasulBook records credit, picks the right tone from the due date, adds your UPI ID and opens the message in WhatsApp. ${p.trial} months free.</p>`,
      faq: [
        ["How do I ask a customer for money without offending them?", "Remind before the due date, mention the exact amount and your shop name, offer an easy way to pay and thank them. Keep it short and friendly."],
        ["What if a customer still doesn't pay?", "Call them, offer to split the amount into parts, and stop giving new credit until the balance is cleared."],
        ["Is it legal to send payment reminders on WhatsApp?", "Yes, polite reminders about a genuine debt to your own customers are normal business practice. Do not threaten or harass."],
      ],
    },
    {
      slug: "how-to-ask-for-payment-politely", group: "guide", short: "Ask for payment politely",
      title: "How to Ask for Payment Politely: Message Examples for Customers",
      desc: "Polite ways to ask customers and clients for pending payment, with ready WhatsApp and SMS messages in English, Hindi and Tamil.",
      h1: "How to ask for payment politely",
      lede: "Short answer: greet the person by name, say who you are, state the exact amount, give one easy way to pay and end with thanks.",
      body: () => `
<h2>The 5-part polite reminder</h2>
<ol><li>Greeting and name</li><li>Your shop or business name</li><li>The exact amount (and what it was for, if helpful)</li><li>One easy way to pay: UPI ID, QR or link</li><li>Thanks, or an offer to talk if there's a problem</li></ol>
<h2>English</h2>${sample("en", "gentle", "Ravi", "Sri Lakshmi Stores", 1500)}
<h2>Hindi (हिन्दी)</h2>${sample("hi", "gentle", "Ravi", "Sri Lakshmi Stores", 1500)}
<h2>Tamil (தமிழ்)</h2>${sample("ta", "gentle", "Ravi", "Sri Lakshmi Stores", 1500)}
<h2>Phrases to avoid</h2>
<ul><li>"Why haven't you paid yet?" sounds like an accusation.</li><li>Long explanations make the message easy to ignore.</li><li>Messages late at night look desperate. Morning works best.</li></ul>
<p>See all <a href="/payment-reminder-message">10 languages</a> or let <a href="/whatsapp-payment-reminder">VasulBook send them on WhatsApp</a>.</p>`,
      faq: [
        ["What is a polite way to say 'please pay'?", "Try: 'Hi Ravi, a gentle reminder that ₹1,500 is pending at Sri Lakshmi Stores. You can pay by UPI to lakshmi@okaxis. Thank you!'"],
        ["When should I send the first reminder?", "One or two days before the due date, in the morning."],
      ],
    },
    {
      slug: "bahi-khata-app", group: "guide", short: "Bahi khata / hisab kitab app",
      title: "Bahi Khata and Hisab Kitab App: Keep Customer Accounts on Your Phone",
      desc: "A digital bahi khata (hisab kitab book) for customer credit: running balance, due dates and WhatsApp reminders in Hindi and 9 more languages. {trial} months free.",
      h1: "A digital bahi khata for customer hisab",
      lede: "The bahi khata has kept Indian business accounts for generations. VasulBook keeps the customer-credit part of it on your phone, and asks for payment for you.",
      body: (p) => `
<h2>What moves to your phone</h2>
<ul><li>Each customer's hisab: every udhaar and payment with dates</li><li>The total pending from all customers</li><li>Who is late, and by how many days</li></ul>
<h2>What it adds</h2>
<ul><li>Reminders in Hindi, Gujarati, Marathi, Punjabi, Bengali and more</li><li>UPI payment page with the amount filled in</li><li>A 9 pm summary of today's collection</li></ul>
<h2>Who uses it</h2><p>${bizLinks()}.</p>
${priceP(p)}`,
      faq: [
        ["Is a bahi khata app the same as an udhaar app?", "For customer credit, yes. Both record what customers owe and what they have paid. VasulBook also sends reminders."],
        ["Does it work in Hindi?", "Yes. The app and the reminders work in Hindi and 9 other languages."],
      ],
    },
    {
      slug: "upi-payment-reminder", group: "guide", short: "UPI payment request reminders",
      title: "Send a UPI Payment Reminder with Amount and QR to Customers",
      desc: "Send customers a reminder with the exact amount and your UPI ID or a payment page with a UPI QR, so they can pay from GPay, PhonePe or Paytm in seconds.",
      h1: "UPI payment reminders customers can pay in seconds",
      lede: "The faster a customer can pay, the more likely they pay now. A reminder with your UPI ID or a QR page with the amount filled in removes every excuse.",
      body: (p) => `
<h2>Two ways VasulBook adds UPI</h2>
<ul><li><b>Your UPI ID in the message</b>, ready to copy into any UPI app.</li><li><b>A payment page</b> with your UPI QR and the amount filled in; the customer scans or taps to pay.</li></ul>
<h2>Sample</h2>${sample("en", "due", "Meena", "City Medicals", 840)}
<h2>Need cards and net banking too?</h2>
<p>Connect your own Razorpay account and each reminder can carry a payment link. Payments are recorded by themselves.</p>
${priceP(p)}`,
      faq: [
        ["Does VasulBook take a cut of UPI payments?", "No. UPI payments go straight to your own UPI ID."],
        ["Which UPI apps work?", "Any UPI app: Google Pay, PhonePe, Paytm, BHIM and bank apps."],
      ],
    },
    {
      slug: "free-ledger-app-small-business", group: "guide", short: "Ledger app for small business",
      title: "Customer Ledger App for Small Businesses in India",
      desc: "A simple customer ledger for small businesses: credit, payments, running balance, due dates and WhatsApp reminders. Free for {trial} months.",
      h1: "A simple customer ledger for small businesses",
      lede: "Not accounting software. Just the customer ledger: who owes you what, since when, and a one-tap way to ask for it.",
      body: (p) => `
<h2>What it is for</h2>
<p>Small businesses that give credit need three answers every day: how much is pending, from whom, and who is late. VasulBook answers all three on one screen.</p>
<h2>What it is not</h2>
<p>It does not do GST billing, stock or payroll. If you need those, keep your accounting software and use VasulBook alongside it for collections.</p>
<h2>Used by</h2><p>${bizLinks()}.</p>
${priceP(p)}`,
      faq: [["Can I export my data?", "Your records stay in your account and you can view the full history of every customer at any time."]],
    },
  ];

  // ---------- reminder messages, one page per language ----------
  const langNames = VBLang.LANGS.filter((l) => l.code !== "en");
  const language = langNames.map((l) => ({
    slug: "payment-reminder-message-" + l.name.toLowerCase(), group: "language", short: `Reminder messages in ${l.name}`,
    title: `Payment Reminder Message in ${l.name} (${l.native}) for Customers`,
    desc: `Copy-ready polite and firm payment reminder messages in ${l.name} for WhatsApp and SMS, with UPI. Or send them in one tap with VasulBook.`,
    h1: `Payment reminder message in ${l.name} (${l.native})`,
    lede: `Ready ${l.name} messages to remind customers about pending payment: gentle before the due date, clear on the due date, firm once overdue. Replace the name, amount, shop and UPI ID.`,
    body: (p) => `
<h2>Gentle reminder (before the due date)</h2>${sample(l.code, "gentle", "Ravi", "Sri Lakshmi Stores", 1500)}
<h2>On the due date</h2>${sample(l.code, "due", "Ravi", "Sri Lakshmi Stores", 1500)}
<h2>Overdue reminder (firm but polite)</h2>${sample(l.code, "firm", "Ravi", "Sri Lakshmi Stores", 1500, 3)}
<h2>The same messages in English</h2>
${sample("en", "gentle", "Ravi", "Sri Lakshmi Stores", 1500)}
${sample("en", "firm", "Ravi", "Sri Lakshmi Stores", 1500, 3)}
<h2>Send them in one tap</h2>
<p>In VasulBook, set a customer's language to ${esc(l.name)}. Every reminder then goes in ${esc(l.name)} with their balance and your UPI ID filled in. ${p.trial} months free.</p>
<p>Other languages: ${VBLang.LANGS.filter((x) => x.code !== "en" && x.code !== l.code).map((x) => `<a href="/payment-reminder-message-${x.name.toLowerCase()}">${esc(x.name)}</a>`).join(", ")}, or <a href="/payment-reminder-message">all 10 on one page</a>.</p>`,
    faq: [
      [`How do I write a payment reminder in ${l.name}?`, `Greet the customer by name, mention your shop and the exact amount, give your UPI ID and thank them. The ${l.name} messages on this page follow that pattern.`],
      [`Can VasulBook send reminders in ${l.name} automatically?`, `Yes. Set the customer's language to ${l.name} and VasulBook fills in the balance and your UPI ID and opens the message in WhatsApp.`],
    ],
  }));

  return [...business, ...guides, ...language];
};
