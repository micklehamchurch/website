/* State and keyboard enhancement for the shared public header only. */
(async () => {
  'use strict';
  const header=document.querySelector('[data-site-header]');
  if(!header)return;
  const stylesheet=document.querySelector('link[href*="header-navigation.css"]');
  if(stylesheet&&!stylesheet.sheet)await new Promise(resolve=>{
    stylesheet.addEventListener('load',resolve,{once:true});
    stylesheet.addEventListener('error',resolve,{once:true});
  });
  const space=document.createElement('div');space.className='public-header-space';space.setAttribute('aria-hidden','true');header.after(space);
  const photo=document.querySelector('main :is(.home-hero-photo,.visit-principal-photo,.parish-about-hero-photo,.history-hero-photo,.wedding-hero-photo,.baptism-hero-photo,.funeral-hero-photo)');
  if(photo)document.body.classList.add('header-photo-page');
  const compact=globalThis.churchHeaderMode;
  const eligible=matchMedia('(min-width:820px) and (min-height:601px) and (any-hover:hover) and (any-pointer:fine), (min-width:1280px) and (min-width:80em)');
  const portraitPhone=matchMedia('(max-width:599px) and (orientation:portrait)');
  const nav=header.querySelector('.nav');
  const wrap=header.querySelector('.nav-wrap');
  const searchLink=header.querySelector('.compact-search');

  // Keep each link and button in a single place, including in the responsive drawer.
  function headerRows(tree) {
    const live = tree === header;
    const navigation = tree.querySelector('.nav');
    const utilities = navigation.querySelector('.nav-utilities');
    const actions = utilities.querySelector('.nav-actions');
    const primary = navigation.querySelector('.nav-primary');
    const search = navigation.querySelector('.compact-search');
    const calendar = navigation.querySelector('.nav-calendar');
    const bible = navigation.querySelector('.nav-bible');
    const visit = navigation.querySelector('.header-visit');
    const information = navigation.querySelector('.header-information');
    const opening = navigation.querySelector('.header-opening');
    const socials = navigation.querySelector('.header-socials');
    const make = (tag, className) => Object.assign(document.createElement(tag), {className});
    const bar = make('aside','slim-information');
    bar.setAttribute('aria-label','Parish information and social media');
    const inner = make('div','slim-information-inner');
    const parishLinks = make('div','slim-parish-links');
    inner.append(parishLinks);
    bar.append(inner);
    const utilityRow = navigation.querySelector('.option-b-actions') || make('div','option-b-actions');
    const lower = navigation.querySelector('.option-d-lower') || make('div','option-d-lower');
    const tools = utilityRow.querySelector('.option-d-tools') || make('div','option-d-tools');
    const give = utilityRow.querySelector('.option-b-give') || make('a','option-b-give');
    if (visit) give.href = new URL('give.html', visit.href).href;
    give.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 21 3 12C-3 5 6-1 12 6c6-7 15-1 9 6Z"/></svg>Give';
    return full => {
      if (full === (lower.parentNode === navigation)) return;
      if (full) {
        tools.append(search,calendar,bible);
        utilityRow.append(tools,give);
        lower.append(primary);
        navigation.prepend(utilityRow,lower);
        if (live) {
          parishLinks.append(information,opening);
          inner.append(socials);
          tree.before(bar);
          visit.remove();
        }
      } else {
        navigation.prepend(information,opening,primary);
        utilities.prepend(search);
        actions.append(calendar,bible);
        utilities.append(visit);
        utilities.before(socials);
        utilityRow.remove();
        lower.remove();
        bar.remove();
      }
    };
  }

  const setRows=headerRows(header);
  const shortLaptop=matchMedia('(1200px <= width < 1280px) and (540px <= height < 601px) and (any-pointer:fine) and (any-hover:hover)');
  const wrapEligible=matchMedia('(1032px <= width < 1272px) and (any-pointer:fine) and (any-hover:hover)');
  let frame=0,dirty=true,full=false,single=false,wrapped=false;

  function wrapLabels(tree,enabled){
    for(const [category,first,last] of [['life-events','Life','Events'],['visit','Visit &','Explore'],['about','About','Us']]){
      const trigger=tree.querySelector('.nav-item[data-category="'+category+'"] .nav-trigger');
      const current=trigger.querySelector('.wrap-title');
      if(enabled&&!current){
        const title=document.createElement('span');
        const breakPoint=document.createElement('span');
        title.className='wrap-title';
        breakPoint.className='wrap-break';
        breakPoint.textContent=' ';
        title.append(first,breakPoint,last);
        trigger.firstChild.replaceWith(title);
      }else if(!enabled&&current){
        current.replaceWith(document.createTextNode(first+' '+last));
      }
    }
  }

  // The temporary, inert probe is measured only when width or text metrics
  // change. It has no IDs, overlays or event handlers and is never painted.
  function measureFit(){
    const probe=header.cloneNode(true);
    probe.inert=true;
    probe.setAttribute('aria-hidden','true');
    probe.removeAttribute('id');
    probe.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
    probe.querySelectorAll('.navigation-hub,.dropdown,.policies-navigation,.header-inline-search').forEach(node=>node.remove());
    probe.classList.remove('header-search-open','slim-single','wrap-labels');
    wrapLabels(probe,false);
    probe.classList.add('is-full','option-d');
    probe.style.visibility='hidden';
    probe.style.setProperty('position','fixed','important');
    const rows=headerRows(probe);
    rows(true);
    header.after(probe);
    try{
      const wrap=probe.querySelector('.nav-wrap');
      const fits=()=>{
        const bounds=wrap.getBoundingClientRect();
        const items=[...probe.querySelectorAll('.brand,.nav-trigger,.nav-primary>.nav-link,.header-information a,.policies-trigger,.header-opening,.compact-search,.nav-calendar,.nav-bible,.header-visit,.header-social-link,.option-b-give')]
          .filter(node=>node.getClientRects().length);
        const boxes=items.map(node=>node.getBoundingClientRect());
        return items.every((node,index)=>{
          const a=boxes[index];
          return node.scrollWidth<=node.clientWidth+1&&a.left>=bounds.left-1&&a.right<=bounds.right+1&&a.top>=bounds.top-1&&a.bottom<=bounds.bottom+1
            &&boxes.slice(index+1).every(b=>a.right<=b.left+0.5||b.right<=a.left+0.5||a.bottom<=b.top+0.5||b.bottom<=a.top+0.5);
        });
      };
      full=fits();
      if(!full)return;
      probe.classList.add('slim-single');
      const singleRowFits=()=>{
        const groups=['.header-branding','.nav-primary','.option-b-actions'];
        const gap=2*parseFloat(getComputedStyle(wrap).columnGap);
        const occupiedWidth=groups.reduce((total,selector)=>total+probe.querySelector(selector).getBoundingClientRect().width,gap);
        return wrap.getBoundingClientRect().width-occupiedWidth>=20&&fits();
      };
      single=singleRowFits();
      if(!single&&wrapEligible.matches){
        probe.classList.add('wrap-labels');
        wrapLabels(probe,true);
        wrapped=single=singleRowFits();
      }
    }finally{probe.remove();}
  }

  function update(){
    frame=0;
    if(!header.contains(nav))return; // Keep the drawer stable while it owns the nav.
    if(dirty){
      full=false;
      single=false;
      wrapped=false;
      if(eligible.matches||shortLaptop.matches)measureFit();
      // Short laptop windows use the full header only when it fits in one row.
      if(!eligible.matches&&!single)full=false;
      dirty=false;
    }
    const changed=header.classList.contains('is-full')!==full;
    const active=document.activeElement;
    const focused=header.contains(active)||active?.closest('.slim-information')?active:null;
    setRows(full);
    header.classList.toggle('is-full',full);
    header.classList.toggle('option-d',full);
    const singleChanged=header.classList.contains('slim-single')!==single;
    header.classList.toggle('slim-single',single);
    header.classList.toggle('wrap-labels',wrapped);
    wrapLabels(header,wrapped);
    if(full&&(changed||singleChanged)){
      const navigationRow=nav.querySelector('.option-d-lower');
      const utilitiesRow=nav.querySelector('.option-b-actions');
      if(single)navigationRow.after(utilitiesRow);
      else utilitiesRow.after(navigationRow);
    }
    // Count the 44px social targets, their 4px gaps and utility clearance.
    const socialCount=header.querySelectorAll('.header-social-link').length;
    const socialWidth=socialCount*44+Math.max(0,socialCount-1)*4+6;
    const mobileRoom=portraitPhone.matches&&searchLink.getBoundingClientRect().left-wrap.getBoundingClientRect().left>=socialWidth;
    const mobileChanged=header.classList.contains('has-mobile-socials')!==mobileRoom;
    header.classList.toggle('has-mobile-socials',mobileRoom);
    document.documentElement.classList.toggle('has-full-header',full);
    if(changed)compact.dispatchEvent(new Event('change'));
    if((changed||singleChanged)&&focused&&document.activeElement!==focused&&focused.getClientRects().length)focused.focus({preventScroll:true});
    if((changed||mobileChanged)&&focused&&!focused.getClientRects().length){
      header.querySelector(full?'.brand':'.menu-toggle').focus({preventScroll:true});
    }
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update);}
  function remeasure(){dirty=true;schedule();}
  addEventListener('resize',remeasure);
  addEventListener('pageshow',remeasure);
  eligible.addEventListener('change',remeasure);
  shortLaptop.addEventListener('change',remeasure);
  wrapEligible.addEventListener('change',remeasure);
  portraitPhone.addEventListener('change',remeasure);
  document.fonts?.ready.then(remeasure);
  document.fonts?.addEventListener('loadingdone',remeasure);
  document.addEventListener('close',event=>{if(event.target.id==='responsive-navigation')remeasure();},true);
  const observer=new ResizeObserver(remeasure);
  for(const element of header.querySelectorAll('.nav-wrap,.brand,.header-information,.nav-primary,.compact-search,.nav-calendar,.nav-bible,.header-visit'))observer.observe(element);
  update();
  // Keep the existing skip link first; supply it for future standard public pages.
  if(!document.querySelector('.skip-link')){const main=document.querySelector('main');if(main){main.id ||= 'main-content';const skip=document.createElement('a');skip.className='skip-link';skip.href='#'+main.id;skip.textContent='Skip to main content';document.body.prepend(skip);}}

  // Enhancement is lazy; the original link remains a working fallback.
  const search=header.querySelector('.compact-search');
  if(search){
  const base=new URL('.',document.querySelector('script[src*="site.js"]').src);
  let searchModule;
  search.setAttribute('role','button');search.setAttribute('aria-expanded','false');
  search.addEventListener('keydown',event=>{if(event.key===' '){event.preventDefault();search.click();}});
  search.addEventListener('click',async event=>{
    event.preventDefault();event.stopImmediatePropagation();
    const drawer=search.closest('dialog');
    const closed=drawer?.open?new Promise(resolve=>{drawer.addEventListener('close',resolve,{once:true});globalThis.churchResponsiveNavigation.close();}):Promise.resolve();
    globalThis.closeDropdowns?.();globalThis.syncNavigationBackdrop?.();
    try{searchModule ||= import(new URL('header-search.js?v=20261110-header-scroll-1',base).href);const module=await searchModule;await closed;module.open(search,base);}catch{location.assign(search.href);}
  },true);
  }
  // Non-modal desktop disclosure; the same sections become mobile accordions.
  const buttons=[...header.querySelectorAll('.nav-trigger')];
  function activate(button){globalThis.closeDropdowns?.(button);button.setAttribute('aria-expanded','true');button.closest('.nav-item').classList.add('is-open');globalThis.syncNavigationBackdrop?.();}
  buttons.forEach(button=>button.addEventListener('keydown',event=>{
    if(!['ArrowDown','ArrowUp'].includes(event.key))return;
    event.preventDefault();activate(button);
    const links=document.getElementById('menu-'+button.closest('.nav-item').dataset.category).querySelectorAll('a');
    (event.key==='ArrowDown'?links[0]:links[links.length-1])?.focus();
  }));
  document.querySelectorAll('.hub-column').forEach(column=>column.addEventListener('keydown',event=>{
    const links=[...column.querySelectorAll('a')],i=links.indexOf(document.activeElement);
    if(event.key==='Escape'){
      event.preventDefault();event.stopPropagation();globalThis.closeDropdowns?.();globalThis.syncNavigationBackdrop?.();
      document.getElementById(`trigger-${column.dataset.category}`)?.focus();
    }else if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&i>=0){event.preventDefault();links[event.key==='Home'?0:event.key==='End'?links.length-1:(i+(event.key==='ArrowDown'?1:-1)+links.length)%links.length].focus();}
  }));
  document.addEventListener('focusin',event=>{if(!compact.matches&&!header.contains(event.target)){globalThis.closeDropdowns?.();globalThis.syncNavigationBackdrop?.();}});
})();

/* Policies navigation enhancement; retain the direct link if either asset fails. */
(() => {
  const script=document.querySelector('script[src*="site.js"]');
  if(!script||!document.querySelector('.header-information'))return;
  const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('policies-navigation.css?v=20261108-header-social-1',script.src).href;
  css.addEventListener('load',()=>{const enhancement=document.createElement('script');enhancement.src=new URL('policies-navigation.js?v=20261112-slim-header-1',script.src).href;document.head.append(enhancement);},{once:true});
  document.head.append(css);
})();
