// Preserve historical comparisons outside the later Giving changes.
const drawer = text => text
  .replace(/  const givingStyles = document\.createElement\('link'\);\n[\s\S]*?(?=  const utilities=nav\.querySelector)/, '')
  .replace('visit.before(give,contacts);else utilities.append(give,contacts);', 'visit.before(contacts);else utilities.append(contacts);')
  .replace('responsive-navigation.js?v=20261203-drawer-give-2', 'responsive-navigation.js?v=20261108-header-social-1');
const card = text => text
  .replace(/<(?:a class="home-involvement-card" href="give\.html"|article class="home-involvement-card home-donation-card"[^>]*)><picture class="home-giving-artwork">[\s\S]*?\n(?=<a class="home-involvement-card")/, 'DONATION_CARD\n');
module.exports = { drawer, card };
