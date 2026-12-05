// Every Raise Academy / VasulBook family website, linked from every footer (UTM-tagged).
const SITES = [
  ['yneet', 'https://www.yneet.in', 'YNeet'],
  ['raiseacademy', 'https://raiseacademy.in', 'Raise Academy'],
  ['testmandi', 'https://testmandi.in', 'TestMandi'],
  ['classcoach', 'https://www.classcoach.in', 'ClassCoach'],
  ['vasulbook', 'https://vasulbook.com', 'VasulBook'],
  ['flystudies', 'https://www.flystudies.com', 'FlyStudies'],
  ['enikah', 'https://enikah.vasulbook.com', 'ENikah'],
  ['edeal', 'https://edeal.vasulbook.com', 'EDeal'],
  ['emart', 'https://emart.vasulbook.com', 'EMart'],
  ['senda', 'https://senda.vasulbook.com', 'Senda'],
];
const SELF = 'emart';
module.exports = () => 'Our websites: ' + SITES.filter(([k]) => k !== SELF)
  .map(([, u, n]) => `<a href="${u}/?utm_source=${SELF}&amp;utm_medium=referral&amp;utm_campaign=footer" target="_blank" rel="noopener">${n}</a>`).join(' · ');
