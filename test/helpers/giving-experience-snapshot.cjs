// Preserve historical comparisons outside the later Giving changes.
const drawer = text => text
  .replace(/  const givingStyles = document\.createElement\('link'\);\n[\s\S]*?  nav\.querySelector\('\.nav-bible'\)\.after\(give\);\n/, '')
  .replace('responsive-navigation.js?v=20261203-drawer-give', 'responsive-navigation.js?v=20261108-header-social-1');
const card = text => text
  .replace(/<(?:a class="home-involvement-card" href="give\.html"|article class="home-involvement-card home-donation-card"[^>]*)><picture class="home-giving-artwork">[\s\S]*?\n(?=<a class="home-involvement-card")/, 'DONATION_CARD\n');
module.exports = { drawer, card };
