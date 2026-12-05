/* Presentation only: preserve complete unusually long service titles in safe flow. */
(() => {
  const hero = document.querySelector('.home-hero');
  const card = hero?.querySelector('[data-home-next-service]');
  if (!card) return;
  const update = () => hero.classList.toggle('hero-service-long', (card.querySelector('.next-service-title')?.textContent.length || 0) > 180);
  update();
  new MutationObserver(update).observe(card, {subtree:true, childList:true, characterData:true});
})();
