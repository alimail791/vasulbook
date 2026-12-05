/* All Raise Academy / VasulBook family websites, shown in every footer (landing, guides, legal pages).
   Keep this list the same on every site: YNeet, Raise Academy, TestMandi, ClassCoach, VasulBook,
   FlyStudies, ENikah, EDeal, EMart and Senda. Links carry UTM tags so each site sees "vasulbook / footer". */
const SITES = [
  { key: "yneet", name: "YNeet", url: "https://www.yneet.in", tag: "NEET preparation" },
  { key: "raiseacademy", name: "Raise Academy", url: "https://raiseacademy.in", tag: "Coaching & career guidance" },
  { key: "testmandi", name: "TestMandi", url: "https://testmandi.in", tag: "Online mock tests" },
  { key: "classcoach", name: "ClassCoach", url: "https://www.classcoach.in", tag: "AI tools for teachers" },
  { key: "vasulbook", name: "VasulBook", url: "https://vasulbook.com", tag: "Credit & dues collection" },
  { key: "flystudies", name: "FlyStudies", url: "https://www.flystudies.com", tag: "Study abroad" },
  { key: "enikah", name: "ENikah", url: "https://enikah.vasulbook.com", tag: "Muslim matrimony" },
  { key: "edeal", name: "EDeal", url: "https://edeal.vasulbook.com", tag: "Local offers & ads" },
  { key: "emart", name: "EMart", url: "https://emart.vasulbook.com", tag: "Local grocery shops" },
  { key: "senda", name: "Senda", url: "https://senda.vasulbook.com", tag: "Bulk WhatsApp, SMS & email" },
];

const SELF = "vasulbook";
const link = (s) => `${s.url}/?utm_source=${SELF}&amp;utm_medium=referral&amp;utm_campaign=footer`;

// Plain <a> tags, one per site (this site left out), for any footer container.
function footerLinks() {
  return SITES.filter((s) => s.key !== SELF)
    .map((s) => `<a href="${link(s)}" target="_blank" rel="noopener" title="${s.tag}">${s.name}</a>`).join("\n      ");
}

module.exports = { SITES, footerLinks };
