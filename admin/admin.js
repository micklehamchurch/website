(() => {
  'use strict';

  const root = document.querySelector('#admin-content');
  const nav = document.querySelector('#admin-nav');
  const menuButton = document.querySelector('.admin-mobile-menu');
  const sidebar = document.querySelector('.admin-sidebar');
  const stateKey = 'mickleham-admin-cms-demo-v1';
  const githubEdit = 'https://github.com/micklehamchurch/website/edit/Dev/';
  const images = [
    { value: '../assets/demo/parish-exterior-demo.jpg', label: 'Parish exterior (illustration)', alt: 'Illustration of a parish church exterior' },
    { value: '../assets/demo/sanctuary-interior-demo.jpg', label: 'Sanctuary interior (illustration)', alt: 'Illustration of a church sanctuary' },
    { value: '../assets/demo/community-gathering-demo.png', label: 'Community gathering (illustration)', alt: 'Illustration of a community gathering' },
    { value: '../assets/demo/churchyard-demo.jpg', label: 'Churchyard (illustration)', alt: 'Illustration of a churchyard' },
    { value: '../assets/demo/chapel-exterior-demo.jpg', label: 'Chapel exterior (illustration)', alt: 'Illustration of a chapel exterior' }
  ];
  const sections = [
    ['publications','▤','Publications'], ['owner','⚙','Website Administration'], ['users','♧','Users & Permissions'], ['dashboard', '⌂', 'Dashboard'], ['news', '▤', 'News & Magazine'], ['calendar', '▦', 'Calendar'], ['contacts', '♧', 'Parish Contacts'],
    ['verses', '✝', 'Bible Verses'], ['archive', '▧', 'Historical Archive'], ['feedback', '💬', 'Feedback'], ['documents', '▧', 'Documents'], ['services', '✝', 'Worship & Services'], ['gallery', '▧', 'Photo Albums'], ['media', '▷', 'Media / YouTube'],
    ['community', '♧', 'Our Community'], ['pages', '▤', 'Pages'], ['settings', '⚙', 'Website Settings']
  ];
  const workflowView = 'publishing';
  const initialState = () => ({
    calendar: { created: [], updated: {}, deleted: [], series: [], exceptions: [] },
    news: { created: [], updated: {}, deleted: [] },
    contacts: { working: null }
  });
  let demoState = initialState();
  let baseEvents = [];
  let baseArticles = [];
  let baseContacts = { sections: [], contacts: [], pccMembers: [] };
  let basePages = [];
  let contentManagedSlugs = new Set();
  let documentGroups = [];
  let recordsReady = false;
  const sharedCalendar = { mode:'google',lastGoogleAt:null,syncStatus:null,loaded: false, busy: false, dirty: false, conflict: false, error: '', message: '', sha: null, sourceSha: null };
  const googleSync = {busy:false,review:null,message:'Not checked yet.',checkedAt:null,lastSuccessfulSync:null,status:null,statusBusy:false,statusLoaded:false,statusError:''};
  const meaningfulGoogleReport = report => !!report && (['additions','updates','removals','missing','conflicts','unsupported'].some(k=>(report[k]||[]).length) || report.warnings.length);
  function googleSyncPanel() {
    if (sharedCalendar.mode==='manual'||!window.AdminShell?.owner()||currentView()==='calendar') return '';
    const report=googleSync.review?.report, status=googleSync.status, run=status?.lastAutomatic;
    const when=value=>value?safe(new Date(value).toLocaleString('en-GB')):'Not yet';
    const resultNames={'up-to-date':'Everything is up to date','updated':'Safe updates applied','needs-review':'Attention needed — review the items below','failed':'Automatic check failed','concurrent-change':'An editor changed Calendar — safely deferred'};
    const names={additions:'Additions',updates:'Updates',removals:'Confirmed missing — safe removals',missing:'Missing — retained for review',conflicts:'Conflicts — not applied',unchanged:'Unchanged',suppressed:'Suppressed — not recreated',unsupported:'Needs review'};
    const details=meaningfulGoogleReport(report)?'<details><summary>Review changes</summary><p>Conflicts and uncertain removals will not be applied.</p>'+report.warnings.map(w=>'<p><strong>'+safe(w)+'</strong></p>').join('')+Object.entries(names).map(([key,label])=>'<h3>'+label+' ('+(report[key]||[]).length+')</h3>'+(key==='unchanged'?'':(report[key]||[]).map(e=>'<p>'+safe(e.date)+(e.title?' — '+safe(e.title):'')+(e.fields?' · '+safe(e.fields.map(f=>({end:'End time',start:'Start time',allDay:'All-day setting',title:'Title',location:'Location',description:'Description'}[f]||f)).join(', ')):'')+(e.reason?' · '+safe(e.reason):'')+'</p>').join(''))).join('')+'</details>':'';
    const automatic=status?'<p><strong>Automatic synchronization: On</strong> · Checks approximately hourly</p><p>Last automatic check: '+when(run?.at)+'<br>Last successful automatic check: '+when(status.lastSuccessfulAutomatic)+'<br>Last Calendar update: '+when(status.lastCalendarUpdate)+'</p>'+(run?'<p role="status"><strong>'+safe(resultNames[run.result]||'Check completed')+'</strong> · '+safe(run.added)+' added, '+safe(run.updated)+' updated, '+safe(run.removed)+' removed, '+safe(run.unchanged)+' unchanged · '+safe((run.conflicts||[]).length)+' conflicts · '+safe((run.needsReview||[]).length)+' items needing review</p>'+(run.failure?'<p><strong>'+safe(run.failure)+'</strong></p>':'')+(run.warnings||[]).map(w=>'<p><strong>'+safe(w)+'</strong></p>').join('')+(run.needsReview||[]).map(e=>'<p>'+safe(e.date)+(e.title?' — '+safe(e.title):'')+(e.reason?' · '+safe(e.reason):'')+(e.fields?' · Competing edits: '+safe(e.fields.join(', ')):'')+'</p>').join(''):'<p>The first scheduled check has not run yet.</p>'):'<p>'+safe(googleSync.statusError||'Checking automatic synchronization status…')+'</p>';
    return '<section class="admin-section-note" aria-labelledby="google-sync-heading"><h2 id="google-sync-heading">Google Calendar sync</h2><p>Alison continues to manage the parish Google Calendar. Safe changes update the website automatically; uncertain changes remain for review.</p>'+automatic+'<p>Last manual check: '+when(googleSync.checkedAt)+'</p><p role="status">'+safe(googleSync.message)+'</p>'+(sharedCalendar.dirty?'<p>Publish or discard your staged Calendar changes before checking Google.</p>':'')+'<div class="admin-heading-actions"><button class="admin-button secondary" data-action="google-check" '+(googleSync.busy||googleSync.statusBusy||sharedCalendar.dirty||sharedCalendar.busy?'disabled':'')+'>Check Google Calendar</button>'+(googleSync.review?.canApply?'<button class="admin-button" data-action="google-apply" '+(googleSync.busy||googleSync.statusBusy||sharedCalendar.dirty||sharedCalendar.busy?'disabled':'')+'>Apply safe updates</button>':'')+'</div>'+details+'</section>';
  }
  async function loadGoogleSyncStatus() {
    if (!window.AdminShell?.owner()) return;
    if(googleSync.statusBusy||googleSync.busy||!window.churchGoogleSyncApi?.status)return;
    googleSync.statusBusy=true;
    const result=await window.churchGoogleSyncApi.status();googleSync.statusBusy=false;googleSync.statusLoaded=true;
    if(result.ok){googleSync.status=result;googleSync.statusError='';}else{googleSync.status=null;googleSync.statusError='Automatic status could not be checked. Reload Calendar to try again.';}
    if(['calendar','owner'].includes(currentView()))render({focus:false});
  }
  window.addEventListener('admin-google-sync-ready',()=>{if(currentView()==='calendar')void loadGoogleSyncStatus();});
  // This polls status only; Google synchronization is exclusively server-scheduled.
  window.setInterval?.(()=>{if(currentView()==='calendar'&&!document.hidden)void loadGoogleSyncStatus();},5*60*1000);
  async function googleSyncAction(apply=false) {
    if(googleSync.busy||googleSync.statusBusy||sharedCalendar.busy||sharedCalendar.dirty)return;
    if(apply && (!googleSync.review?.canApply || !window.confirm('Replace the website Calendar with the reviewed Google snapshot? Website-only events will be removed and the previous snapshot backed up.')))return;
    googleSync.busy=true;googleSync.message=apply?'Applying reviewed safe updates…':'Checking Alison’s Google Calendar…';render({focus:false});
    const api=window.churchGoogleSyncApi;
    const result=api ? await (apply?api.apply(googleSync.review):api.check()) : {ok:false,error:'authentication-required'};
    googleSync.busy=false;
    if(!result.ok){googleSync.review=null;googleSync.message=({ 'authentication-required':'Sign in and authorise the Admin API connection, then try again.', 'administrator-required':'This account does not have administrator access.', 'review-again':'Calendar or Google data changed. Reload Calendar and check Google again before applying.', 'sync-unavailable':'The check or publication could not be confirmed. Reload Calendar before retrying.' })[result.error]||'Check could not be completed. Reload Calendar and try again.';}
    else {
      googleSync.review=apply?null:result;googleSync.checkedAt=result.checkedAt;googleSync.lastSuccessfulSync=result.lastSuccessfulSync;
      const counts=result.report?.counts;
      googleSync.message=apply?(result.unchanged?'Google Calendar is already up to date.':'Google snapshot saved. Public deployment follows.'):counts?'Review: '+counts.added+' additions, '+counts.updated+' changes, '+counts.removed+' removals; '+(result.report.untitledIncluded||0)+' untitled entries displayed as (No title).':'Calendar review complete.';
      if(apply){await loadSharedCalendar();if(result.calendarChanged && window.monitorPublishedCalendar)window.monitorPublishedCalendar(result.calendarSha,()=>{googleSync.message='Safe Google updates are saved and the public Calendar data is deployed.';render({focus:false});},()=>{googleSync.message='Safe Google updates are saved; public deployment has not yet been confirmed.';render({focus:false});});}
    }
    render({focus:false});
    void loadGoogleSyncStatus();
  }
  const calendarCanEdit = () => sharedCalendar.mode==='manual' && sharedCalendar.loaded && !sharedCalendar.busy && !googleSync.busy && !sharedCalendar.conflict;
  function calendarModePanel(){
    const google=sharedCalendar.mode==='google',run=googleSync.status?.lastAutomatic||(sharedCalendar.syncStatus?.lastResult?{result:sharedCalendar.syncStatus.lastResult}:null);
    const owner=window.AdminShell?.owner();
    return '<div class="admin-section-note"><strong>Calendar mode: '+(google?'Google Calendar':'Manual Admin')+'</strong><p>'+(google?'Events mirror Alison’s designated Google Calendar. Manual changes are locked.':'Manage events here. Google synchronisation is paused.')+'</p><p role="status">'+(run?'Last automatic check: '+safe(run.result):(sharedCalendar.loaded?'Synchronisation status unavailable.':'Synchronisation status is loading.'))+'</p>'+(owner?'<button type="button" class="admin-button secondary" data-action="switch-calendar-mode" '+(sharedCalendar.busy||googleSync.busy||!sharedCalendar.loaded?'disabled':'')+'>Review switch to '+(google?'Manual Admin':'Google Calendar')+'</button>'+(google?'<button type="button" class="admin-button secondary" data-action="google-check" '+(googleSync.busy||sharedCalendar.busy?'disabled':'')+'>Review Google snapshot</button><p role="status">'+safe(googleSync.message)+'</p>'+(googleSync.review?.canApply?'<button type="button" class="admin-button" data-action="google-apply" '+(googleSync.busy||sharedCalendar.busy?'disabled':'')+'>Apply reviewed Google snapshot</button>':''):''):'')+'</div>';
  }
  async function switchCalendarMode(){
    if(!window.AdminShell?.owner()||!sharedCalendar.loaded||sharedCalendar.busy||googleSync.busy||sharedCalendar.dirty)return;
    const target=sharedCalendar.mode==='google'?'manual':'google',api=window.churchCalendarApi;
    sharedCalendar.busy=true;render({focus:false});
    try{const review=await api.mode({operation:'review',target});if(!review.ok)throw Error();
      const c=review.counts;
      if(!window.confirm('Switch to '+(target==='manual'?'Manual Admin mode using the latest successful Google snapshot':'Google Calendar mode, replacing the manual snapshot')+'? '+c.added+' added, '+c.updated+' changed, '+c.removed+' removed. The previous snapshot is backed up.'))return;
      const result=await api.mode({operation:'apply',target,headSha:review.headSha,reviewDigest:review.reviewDigest,confirm:true});if(!result.ok)throw Error();
      sharedCalendar.dirty=false;googleSync.statusLoaded=false;sharedCalendar.message='Calendar mode switched. Reloading…';
    }catch{sharedCalendar.message='The mode switch was not confirmed. Reload Calendar and review again; a successful Google snapshot is required before manual mode.';}
    finally{sharedCalendar.busy=false;render({focus:false});}
    await loadSharedCalendar();
  }
  function calendarData() {
    const clean = item => { const { _origin, ...event } = item; return event; };
    return { hiddenEventIds: [...demoState.calendar.deleted], overrides: Object.values(demoState.calendar.updated).map(clean), events: demoState.calendar.created.map(clean), ...(demoState.calendar.series?.length ? {series:demoState.calendar.series} : {}), ...(demoState.calendar.exceptions?.length ? {exceptions:demoState.calendar.exceptions} : {}) };
  }
  function calendarStaged(action) {
    sharedCalendar.dirty = true;
    sharedCalendar.message = `${action}. Changes are staged; choose Publish changes to update the shared website.`;
    showToast(sharedCalendar.message);
  }
  window.addEventListener('beforeunload', event => {
    if (!sharedCalendar.dirty) return;
    event.preventDefault(); event.returnValue = '';
  });
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    const href = link?.getAttribute('href');
    if (sharedCalendar.dirty && href?.startsWith('#') && href !== '#calendar' && !window.confirm('Calendar changes are not published. Leave this section? Return to Calendar to publish them.')) {
      event.preventDefault(); event.stopImmediatePropagation();
    }
  }, true);
  async function loadSharedCalendar() {
    if (sharedCalendar.busy) return;
    if (sharedCalendar.dirty && !window.confirm('Reload the shared Calendar and discard your staged changes?')) return;
    sharedCalendar.busy = true; sharedCalendar.error = ''; sharedCalendar.message = 'Loading shared website Calendar…';
    render({ focus: false });
    const api = window.churchCalendarApi;
    const result = api ? await api.load() : { ok: false, category: 'authentication-required' };
    sharedCalendar.busy = false;
    if (result.ok) {
      baseEvents = result.feedItems;
      demoState.calendar = { created: result.calendar.events, updated: Object.fromEntries(result.calendar.overrides.map(item => [item.id, item])), deleted: result.calendar.hiddenEventIds, series: result.calendar.series || [], exceptions: result.calendar.exceptions || [] };
      Object.assign(sharedCalendar, {mode:result.mode,lastGoogleAt:result.lastGoogleAt,syncStatus:result.syncStatus, loaded: true, dirty: false, conflict: false, sha: result.sha, sourceSha: result.sourceSha, message:result.mode==='google'?'Google Calendar mode. Alison manages events in the designated Google Calendar.':'Manual Admin mode. Edits remain staged until you publish.' });
    } else { sharedCalendar.error = result.category; sharedCalendar.message = api?.message(result.category) || 'Sign in and authorise the Admin API connection, then reload Calendar.'; }
    render({ focus: false });
  }
  async function publishCalendar() {
    if (!calendarCanEdit() || !sharedCalendar.dirty) return;
    if (!window.confirm('Publish these Calendar changes to the shared website? Other people will see them after the website rebuilds.')) return;
    sharedCalendar.busy = true; sharedCalendar.error = ''; sharedCalendar.message = 'Publishing Calendar changes…';
    const snapshot = calendarData();
    render({ focus: false });
    const api = window.churchCalendarApi;
    const result = api ? await api.publish({ sha: sharedCalendar.sha, sourceSha: sharedCalendar.sourceSha, calendar: snapshot }) : { ok: false, category: 'authentication-required' };
    sharedCalendar.busy = false;
    if (result.ok) {
      sharedCalendar.sha = result.sha; sharedCalendar.dirty = false; sharedCalendar.message = api.message(result.unchanged ? 'unchanged' : 'success');
      if (!result.unchanged) window.monitorPublishedCalendar?.(result.sha, () => {
        if (sharedCalendar.sha !== result.sha || sharedCalendar.dirty) return;
        sharedCalendar.message = 'Public Calendar data is deployed. The published version is verified on Dev; individual visitor refreshes cannot be confirmed from this dashboard.';
        render({ focus: false }); showToast(sharedCalendar.message);
      }, () => {
        if (sharedCalendar.sha !== result.sha || sharedCalendar.dirty) return;
        sharedCalendar.message = 'Calendar was published to GitHub. The public version has not yet been confirmed; the website may still be rebuilding. Open public Calendars will keep checking automatically.';
        render({ focus: false });
      });
    }
    else {
      sharedCalendar.error = result.category;
      // Uncertain network/GitHub results also require a reload rather than a
      // blind retry that could overwrite a successful but unacknowledged write.
      sharedCalendar.conflict = ['calendar-version-conflict', 'network-failure', 'calendar-publish-unavailable', 'calendar-publish-result-unavailable'].includes(result.category);
      sharedCalendar.message = 'Publication was not confirmed. Your changes are still staged. ' + (api?.message(result.category) || 'Sign in and reload Calendar.');
    }
    render({ focus: false }); showToast(sharedCalendar.message, !result.ok);
  }
  window.addEventListener('admin-recurrence-ready', () => { if (recordsReady) render({focus:false}); });
  window.addEventListener('admin-calendar-ready', () => {
    if (currentView() === 'calendar' && !sharedCalendar.loaded && !sharedCalendar.busy) void loadSharedCalendar();
  });
  window.addEventListener('admin-publications-ready', () => { if (currentView() === 'publications') render({ focus: false }); });
  const sharedNews = { loaded: false, busy: false, sha: null, headSha: null, message: '' };
  async function loadSharedNews() {
    if (!window.AdminShell?.can('news')) return;
    if (sharedNews.busy || !window.churchNewsApi) return;
    sharedNews.busy = true;
    const result = await window.churchNewsApi.loadNews(); sharedNews.busy = false;
    if (result.ok) { baseArticles = result.articles.filter(item => !item.demo).map(item => ({ ...item, id: item.slug, image: item.image ? '../' + item.image : '', demo: false })); demoState.news = initialState().news; Object.assign(sharedNews, { loaded: true, sha: result.sha, headSha: result.headSha }); if (!/Saved — website updating|Saved draft/.test(sharedNews.message)) sharedNews.message = ''; }
    else { sharedNews.loaded = false; sharedNews.message = window.churchNewsApi.message(result.category); }
    if (currentView() === 'news') render({ focus: false });
  }
  window.addEventListener('admin-news-ready', () => { void loadSharedNews(); });
  async function publishNewsForm() {
    const form = document.querySelector('#admin-editor-form');
    if (!form || sharedNews.busy || !sharedNews.loaded || !validateForm(form)) return;
    const values = readForm(form), prior = baseArticles.find(item => item.id === values.id);
    const article = { slug: values.slug || prior?.slug || slugify(values.title), title: values.title.trim(), date: values.date, excerpt: values.summary.trim(), paragraphs: values.content.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean), category: values.category, status: values.status, ...(values.expires ? { expires: values.expires } : {}), ...(values.image ? { image: values.image.replace(/^\.\.\//, '') } : {}) };
    if (!window.confirm(article.status === 'draft' ? (prior?.status==='published'?'Unpublish this story? It will no longer be displayed on the website and will be kept as a draft.':'Save this draft? It will not be displayed on the website. Do not include confidential information.') : 'Publish this story to the shared website?')) return;
    sharedNews.busy = true; const button = form.querySelector('[data-action="publish-news"]'); button.disabled = true;
    const error = form.querySelector('#admin-form-error'); error.hidden = false; error.textContent = 'Saving shared news…';
    const result = await window.churchNewsApi.publishNews({ sha: sharedNews.sha, headSha: sharedNews.headSha, originalSlug: prior?.slug || null, article });
    sharedNews.busy = false;
    if (result.ok) { sharedNews.message = article.status === 'draft' ? 'Saved draft. Not displayed on the website. Do not include confidential information.' : 'Saved — website updating.'; document.querySelector('#admin-dialog').close(); await loadSharedNews(); showToast(sharedNews.message); }
    else { sharedNews.loaded = false; error.textContent = window.churchNewsApi.message(result.category); sharedNews.message = error.textContent; }
  }
  const contactUploads = new Map();
  const sharedContacts = { loaded: false, busy: false, dirty: false, conflict: false, error: '', message: '', sha: null };
  const contactsCanEdit = () => sharedContacts.loaded && !sharedContacts.busy && !sharedContacts.conflict;
  async function loadSharedContacts() {
    if (sharedContacts.busy) return;
    if (sharedContacts.dirty && !window.confirm('Reload the shared directory and discard your staged Contacts changes?')) return;
    sharedContacts.busy = true; sharedContacts.error = ''; sharedContacts.message = 'Loading shared website Contacts…'; render({ focus: false });
    const api = window.churchContactsApi;
    const result = api ? await api.load() : { ok: false, category: 'authentication-required' };
    sharedContacts.busy = false;
    if (result.ok) { contactUploads.clear(); baseContacts = result.contacts; demoState.contacts.working = JSON.parse(JSON.stringify(result.contacts)); Object.assign(sharedContacts, { loaded: true, dirty: false, conflict: false, sha: result.sha, headSha: result.headSha, message: 'Shared Dev Contacts loaded. Changes remain staged until you publish.' }); }
    else { sharedContacts.loaded = false; sharedContacts.error = result.category; sharedContacts.message = api?.message(result.category) || 'Sign in and authorise the Admin API connection, then reload Contacts.'; }
    render({ focus: false });
  }
  async function publishContacts() {
    if (!contactsCanEdit() || !sharedContacts.dirty) return;
    if (!window.confirm('Publish these Contacts changes to the shared website? Staged deletions will remove records from shared data.')) return;
    const snapshot = contactData(); sharedContacts.busy = true; sharedContacts.message = 'Publishing Contacts…'; render({ focus: false });
    const api = window.churchContactsApi;
    const result = api ? await api.publish({ sha: sharedContacts.sha, headSha: sharedContacts.headSha, contacts: snapshot, uploads: [...contactUploads.values()].filter(u => [...snapshot.contacts,...snapshot.pccMembers].some(r => r.id === u.contactId)) }) : { ok: false, category: 'authentication-required' };
    sharedContacts.busy = false;
    if (result.ok) { sharedContacts.sha = result.sha; sharedContacts.dirty = false; contactUploads.clear(); sharedContacts.headSha = result.headSha || sharedContacts.headSha; baseContacts = result.contacts || snapshot; demoState.contacts.working = JSON.parse(JSON.stringify(baseContacts)); sharedContacts.message = api.message(result.unchanged ? 'unchanged' : 'success'); }
    else { sharedContacts.error = result.category; sharedContacts.conflict = true; sharedContacts.message = api?.message(result.category) || 'Reload Contacts before trying again.'; }
    render({ focus: false }); showToast(sharedContacts.message, !result.ok);
  }
  window.addEventListener('admin-contacts-ready', () => { if (currentView() === 'contacts' && !sharedContacts.dirty && !sharedContacts.busy) void loadSharedContacts(); });
  window.addEventListener('hashchange', () => { if (currentView() === 'contacts' && !sharedContacts.dirty && !sharedContacts.busy) { sharedContacts.loaded = false; sharedContacts.error = ''; } });
  let toastTimer;
  const adminApiStatusLabels = {
    checking: 'Checking…',
    connected: 'Connected',
    'authentication-required': 'Authentication required',
    'connection-failed': 'Connection failed'
  };
  const githubRepositoryStatusLabels = {
    checking: 'Checking…',
    connected: 'Connected',
    'connection-failed': 'Connection failed'
  };
  let adminApiStatus = document.documentElement.dataset.adminApiStatus || 'checking';
  let adminApiNeedsInteraction = document.documentElement.dataset.adminApiNeedsInteraction === 'true';
  let githubRepositoryStatus = 'checking';

  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const escAttr = safe;
  const dateLabel = (value, options = { day: 'numeric', month: 'long', year: 'numeric' }) => {
    if (!value) return 'Date not provided';
    const parsed = new Date(`${String(value).slice(0, 10)}T12:00:00`);
    return Number.isNaN(parsed.valueOf()) ? safe(value) : new Intl.DateTimeFormat('en-GB', options).format(parsed);
  };
  const slugify = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'demo-article';
  const idFor = prefix => `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  const optionsForImages = selected => `<option value="">No image selected</option>${selected&&!images.some(image=>image.value===selected)?`<option value="${escAttr(selected)}" selected>Current image</option>`:''}${images.map(image => `<option value="${escAttr(image.value)}" ${selected === image.value ? 'selected' : ''}>${safe(image.label)}</option>`).join('')}`;

  function adminApiStatusPanel() {
    const label = adminApiStatusLabels[adminApiStatus] || adminApiStatusLabels.checking;
    const githubLabel = githubRepositoryStatusLabels[githubRepositoryStatus] || githubRepositoryStatusLabels.checking;
    return `<div class="admin-service-statuses"><section class="admin-api-status" id="admin-api-status" data-state="${escAttr(adminApiStatus)}" aria-label="Admin API status" role="status" aria-live="polite"><span class="admin-api-status-dot" aria-hidden="true"></span><span class="admin-api-status-copy">Admin API <strong data-api-state-label>${safe(label)}</strong></span><button class="admin-button secondary small" id="admin-api-authorize" type="button" ${adminApiNeedsInteraction ? '' : 'hidden'}>Authorise connection</button></section><section class="admin-github-status" id="admin-github-status" data-state="${escAttr(githubRepositoryStatus)}" aria-label="GitHub Repository status" role="status" aria-live="polite"><span class="admin-github-status-dot" aria-hidden="true"></span><span class="admin-api-status-copy">GitHub Repository <strong data-github-state-label>${safe(githubLabel)}</strong></span></section></div>`;
  }

  function updateAdminApiIndicator({ state, needsInteraction = false }) {
    adminApiStatus = adminApiStatusLabels[state] ? state : 'connection-failed';
    adminApiNeedsInteraction = Boolean(needsInteraction);
    const indicator = document.querySelector('#admin-api-status');
    if (!indicator) return;
    indicator.dataset.state = adminApiStatus;
    indicator.querySelector('[data-api-state-label]').textContent = adminApiStatusLabels[adminApiStatus];
    const authorize = indicator.querySelector('#admin-api-authorize');
    if (authorize) authorize.hidden = !adminApiNeedsInteraction;
  }

  window.addEventListener('admin-api-status-change', event => {
    updateAdminApiIndicator(event.detail || {});
    if (event.detail?.state === 'connected' && currentView() === 'calendar' && !sharedCalendar.loaded && !sharedCalendar.busy) void loadSharedCalendar();
  });

  window.addEventListener('github-repository-status-change', event => {
    const state = event.detail?.state;
    githubRepositoryStatus = githubRepositoryStatusLabels[state] ? state : 'connection-failed';
    const indicator = document.querySelector('#admin-github-status');
    if (!indicator) return;
    indicator.dataset.state = githubRepositoryStatus;
    indicator.querySelector('[data-github-state-label]').textContent = githubRepositoryStatusLabels[githubRepositoryStatus];
  });

  function readDemoState() {
    try {
      const stored = sessionStorage.getItem(stateKey);
      if (!stored) return initialState();
      const parsed = JSON.parse(stored);
      return {
        calendar: initialState().calendar,
        news: { ...initialState().news, ...(parsed.news || {}) },
        contacts: initialState().contacts
      };
    } catch (error) {
      console.warn('The development preview could not read its session data.', error);
      return initialState();
    }
  }
  function persistDemoState() {
    try {
      sessionStorage.setItem(stateKey, JSON.stringify({ news: demoState.news }));
      return true;
    } catch (error) {
      console.error(error);
      showToast('This browser could not save the preview change for this tab. No shared website content was changed.', true);
      return false;
    }
  }
  function showToast(message, isError = false) {
    const toast = document.querySelector('#admin-toast');
    toast.textContent = message;
    toast.classList.toggle('is-error', isError);
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 6500);
  }
  function savedToast(action) {
    showToast(`${action} — Saved in development preview. To publish to the shared website, commit the corresponding repository content.`);
  }
  function currentView() {
    const wanted = location.hash.slice(1) || 'dashboard';
    return sections.some(([id]) => id === wanted) || wanted === workflowView ? wanted : 'dashboard';
  }
  function setNavigation(view) {
    const active=['users','pages','documents','media','publishing','services','community','settings'].includes(view)?'owner':view;
    nav.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('is-active', button.dataset.view === active));
    nav.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-current', button.dataset.view === active ? (active===view?'page':'location') : 'false'));
  }
  function demoBanner() {
    return `<div class="admin-demo-banner" role="note"><span class="admin-demo-pill">DEVELOPMENT DEMO</span><p>Changes here are saved only in this browser tab for demonstration. They do not publish to the shared website.</p></div>`;
  }
  function pageHeading(kicker, title, description, action = '') {
    return `<div class="admin-page-heading"><div><p class="admin-kicker">${safe(kicker)}</p><h1>${safe(title)}</h1><p>${safe(description)}</p></div>${action}</div>`;
  }
  function workflowPanel() {
    return '<section class="admin-section-note"><h2>Publishing and recovery</h2><ol><li>Edit and review content in its module.</li><li>The protected API validates changes and saves approved content to Dev using the server GitHub application.</li><li>GitHub Actions builds the website; GitHub Pages then deploys it.</li></ol><p>A successful source save is not proof of a completed deployment. The interface stops at Saved — website updating unless served output can actually be verified.</p><p>Feedback replies, moderation and access settings use private storage and take effect without a Pages build.</p><p>Repository-backed drafts and research notes are not confidential. Recovery from published changes uses version history; do not overwrite concurrent edits.</p><h3>Owner source references</h3><ul>'+[['_content/news.json','News'],['_content/publications.json','Publications'],['_content/calendar.json','Events'],['_content/contacts.json','Contacts'],['_content/homepage-verses.json','Weekly quotation'],['_content/clergy.json','Historical People'],['parish-albums.json','Photo Albums']].map(([path,label])=>'<li><a href="'+githubEdit+path+'" target="_blank" rel="noopener">'+label+' source ↗</a></li>').join('')+'</ul><p><a href="https://github.com/micklehamchurch/website/actions" target="_blank" rel="noopener">Deployment history ↗</a></p></section>';
  }
  function demoCounts() {
    const events = listRecords('calendar');
    const articles = listRecords('news');
    return { eventCount: events.length, newsCount: articles.length, drafts: [...events, ...articles].filter(item => item.status === 'draft').length };
  }
  function overview() {
    const counts = demoCounts();
    const labels = {
      calendar: ['▦', 'Calendar / Events', `${baseEvents.length} current church events. Edit events and publish changes to shared website.`],
      news: ['▤', 'News & Announcements', `${counts.newsCount} current articles. Manage shared stories and PDF editions.`],
      pages: ['▱', 'Pages', `${basePages.length} public pages with links to their current content source.`],
      feedback: ['💬','Feedback','Website discussions, replies and review access.'],
      archive: ['▧', 'Historical Archive', 'Manage clergy profiles, biographies and historical photographs.'],
      contacts: ['♧', 'Contacts', `${contactRecords().length} parish contacts across ${baseContacts.sections.length} sections.`],
      documents: ['▧', 'Documents', `${documentGroups.reduce((total, group) => total + group.items.length, 0)} migrated pages and files to view or manage.`],
      media: ['▷', 'Media', 'See how current photos and YouTube content are managed today.'],
      website: ['↗', 'Website', 'Open the current public preview website.']
    };
    return `${pageHeading('CHURCH WEBSITE CONTENT', 'Welcome', 'Manage the St Michael & All Angels website and preview how future updates could work.', '<span class="admin-prototype-tag">DEVELOPMENT DEMO</span>')}
      ${adminApiStatusPanel()}
      <div class="admin-summary-grid"><div class="admin-summary-card"><strong>${baseEvents.length}</strong><span>real calendar events loaded</span></div><div class="admin-summary-card"><strong>${demoState.calendar.created.length}</strong><span>editorial Calendar events</span></div><div class="admin-summary-card"><strong>${counts.newsCount}</strong><span>news articles in this preview</span></div><div class="admin-summary-card"><strong>${contactRecords().filter(item => item.status === 'published').length}</strong><span>published parish contacts</span></div><div class="admin-summary-card"><strong>${counts.drafts}</strong><span>drafts in this preview</span></div></div>
      <div class="admin-section-label">MANAGE THE WEBSITE</div><div class="admin-card-grid admin-overview-grid">${Object.entries(labels).map(([id, [icon, title, desc]]) => id === 'website' ? `<a class="admin-section-card" href="../index.html"><span class="admin-card-icon" aria-hidden="true">${icon}</span><strong>${safe(title)}</strong><small>${safe(desc)}</small></a>` : `<button class="admin-section-card" type="button" data-go="${id}"><span class="admin-card-icon" aria-hidden="true">${icon}</span><strong>${safe(title)}</strong><small>${safe(desc)}</small></button>`).join('')}</div>
      <div class="admin-quick-links"><a href="../calendar.html">Open Calendar ↗</a><a href="../news.html">Open News ↗</a><a href="../parish-contact-directory.html">Open Contact Directory ↗</a></div>
      ${workflowPanel(true)}
      <button type="button" class="admin-reset-link" data-action="reset-demo">Clear this tab’s demo changes</button>`;
  }

  function listRecords(kind) {
    const source = kind === 'calendar' ? demoState.calendar : demoState.news;
    const baseline = kind === 'calendar' ? baseEvents : baseArticles;
    const changed = baseline.filter(item => !source.deleted.includes(item.id)).map(item => ({ ...item, ...(source.updated[item.id] || {}), id: item.id, _origin: 'repository' }));
    let generated = [];
    if (kind === 'calendar' && window.churchRecurrence) {
      try { generated = (source.series || []).flatMap(series => window.churchRecurrence.expandSeries(series, source.exceptions || [], {includeDrafts:true})); }
      catch { sharedCalendar.message = 'The repeat pattern needs correction before publishing.'; }
    }
    return [...changed, ...source.created.map(item => ({ ...item, _origin: 'demo' })), ...generated];
  }
  function eventCategory(item) {
    const title = `${item.title || ''} ${item.location || ''}`.toLowerCase();
    if (/baptis|wedding|funeral|christmas|easter|special/.test(title)) return 'Special service';
    if (/chapel/.test(title)) return 'Weekly worship';
    if (/worship|communion|prayer|service/.test(title)) return 'Worship & Services';
    return 'Parish event';
  }
  function eventFields(item) {
    return {
      id: item.id,
      title: item.title || '',
      date: String(item.start || '').slice(0, 10),
      startTime: String(item.start || '').slice(11, 16),
      endTime: String(item.end || '').slice(11, 16),
      endDate: String(item.end || '').slice(0, 10),
      location: item.location || '',
      description: item.description || '',
      category: item.category || eventCategory(item),
      image: item.image || '',
      externalLink: item.externalLink || item.sourceUrl || '',
      status: item.status || 'published',
      timeZone: item.timeZone || 'Europe/London',
      allDay: item.allDay === true, homeService:item.homeService === true, seriesId: item.seriesId, occurrenceStart: item.occurrenceStart,
      _origin: item._origin
    };
  }
  function eventStart(value) { return `${value.date}T${value.startTime}`; }
  function eventEnd(value) { return value.endTime ? `${value.date}T${value.endTime}` : ''; }
  function calendarView() {
    if (!googleSync.statusLoaded && !googleSync.statusBusy && window.churchGoogleSyncApi?.status) void loadGoogleSyncStatus();
    const today = new Date().toISOString().slice(0, 10);
    const records = listRecords('calendar').map(eventFields).sort((a, b) => {
      const aFuture = a.date >= today;
      const bFuture = b.date >= today;
      return aFuture !== bFuture ? (aFuture ? -1 : 1) : eventStart(a).localeCompare(eventStart(b));
    });
    const action = `<div class="admin-heading-actions"><a class="admin-button secondary" href="../calendar.html" target="_blank" rel="noopener noreferrer">Preview public calendar ↗</a><button class="admin-button secondary" type="button" data-action="reload-calendar" ${sharedCalendar.busy || googleSync.busy ? 'disabled' : ''}>Reload shared Calendar</button><button class="admin-button" type="button" data-action="add" data-kind="calendar" ${calendarCanEdit() ? '' : 'disabled'}>＋ Add event</button><button class="admin-button" type="button" data-action="publish-calendar" ${calendarCanEdit() && sharedCalendar.dirty ? '' : 'disabled'}>${sharedCalendar.busy ? 'Please wait…' : 'Publish changes'}</button></div>`;
    return `${pageHeading('PREVIEW WEBSITE', 'Events', 'Add, edit or remove events, then publish your staged changes to the shared website.', action)}
      ${sharedCalendar.dirty ? `<div class="admin-calendar-pending" role="status" aria-live="polite"><div><strong>${sharedCalendar.busy ? 'Publishing Calendar changes…' : sharedCalendar.error ? 'Publication not confirmed' : 'Unpublished Calendar changes'}</strong><p>${sharedCalendar.error ? 'Do not assume the website has changed. Your staged changes remain here; check the message below before continuing.' : sharedCalendar.busy ? 'Please wait for confirmation. The public website updates after deployment.' : 'Removing an event here does not remove it from the website yet. Choose Publish changes to save your edits and removals.'}</p></div><button class="admin-button" type="button" data-action="publish-calendar-pending" ${calendarCanEdit() ? '' : 'disabled'}>${sharedCalendar.busy ? 'Publishing…' : 'Publish changes'}</button></div>` : ''}
      <div class="admin-section-note"><strong>${sharedCalendar.mode==='google'?'Google Calendar is authoritative.':'Calendar changes require publication.'}</strong> ${sharedCalendar.mode==='google'?'The existing management controls become available in Manual Admin mode.':'Add, edit and delete work in this preview first. Publish changes saves them to the shared website; deployment follows. Draft events stay out of the public Calendar.'}</div>
      <p role="status">${safe(sharedCalendar.message || 'Sign in, then load the shared Calendar.')}</p>
      <div class="admin-list-toolbar"><label for="calendar-filter">Find an event</label><input id="calendar-filter" type="search" placeholder="Search title, date or location"><span>${records.length} items shown</span></div>
      ${calendarModePanel()}${googleSyncPanel()}${calendarSeriesPanel()}<fieldset class="admin-calendar-records" aria-label="Calendar events"><div class="admin-cms-list" id="calendar-records">${sharedCalendar.loaded ? records.map(item => recordCard('calendar', item)).join('') || '<p class="admin-empty">No calendar items match this view.</p>' : ''}</div></fieldset>`;
  }
  function articleDateToInput(value) {
    const match = String(value || '').match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
    if (!match) return '';
    const parsed = new Date(`${match[1]} ${match[2]} ${match[3]} 12:00:00`);
    if (Number.isNaN(parsed.valueOf())) return '';
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  function articleFields(item) {
    return {
      id: item.id || item.slug,
      slug: item.slug || '',
      title: item.title || '',
      summary: item.excerpt || '',
      content: (item.paragraphs || []).join('\n\n'),
      category: item.category || 'Parish news',
      date: item.date || articleDateToInput(item.dateLabel),
      image: item.image || '',
      expires: item.expires || '',
      status: item.status || 'published',
      demo: item.demo !== false,
      galleryLink: item.galleryLink || '',
      _origin: item._origin
    };
  }
  function newsView() {
    const records = (sharedNews.loaded ? listRecords('news') : []).map(articleFields).sort((a, b) => b.date.localeCompare(a.date));
    const action = '<button class="admin-button" type="button" data-action="add" data-kind="news">＋ Add news story</button>';
    return `${pageHeading('PARISH STORIES & UPDATES', 'News', 'Create and manage parish news stories.', action)}
      <p class="admin-section-note" id="news-publishing-unavailable">${safe(sharedNews.message || (sharedNews.loaded ? 'News loaded. Save a draft or publish an approved story.' : 'Sign in and reload shared news before publishing.'))} <button type="button" class="admin-button secondary small" data-action="reload-news">Reload shared news</button></p><h2>News stories</h2><div class="admin-section-note"><strong>Current news:</strong> Preview your changes, then save a draft or publish. The website updates after publishing.</div>
      <div class="admin-list-toolbar"><label for="news-filter">Find an article</label><input id="news-filter" type="search" placeholder="Search title, category or summary"><span>${records.length} items shown</span></div>
      <div class="admin-cms-list news-list" id="news-records">${records.map(item => recordCard('news', item)).join('') || '<p class="admin-empty">No news items match this view.</p>'}</div>`;
  }
  function contactData() {
    return JSON.parse(JSON.stringify(demoState.contacts.working || baseContacts));
  }
  function contactRecords() { return contactData().contacts || []; }
  function contactsView() {
    const data = contactData();
    const published = data.contacts.filter(item => item.status === 'published').length + data.pccMembers.filter(item => item.status === 'published').length;
    const drafts = data.contacts.filter(item => item.status === 'draft').length + data.pccMembers.filter(item => item.status === 'draft').length;
    const sectionViews = data.sections.filter(section => section.id !== 'pcc-members').map(section => {
      const records = data.contacts.filter(item => item.section === section.id);
      return `<section class="admin-contact-section"><div class="admin-contact-section-head"><div><p class="admin-kicker">${safe(section.eyebrow)}</p><h2>${safe(section.title)}</h2></div><button class="admin-button secondary small" type="button" data-action="add-contact" data-section="${escAttr(section.id)}">＋ Add contact</button></div><div class="admin-contact-grid">${records.map(item => contactCard(item)).join('') || '<p class="admin-empty">No contacts in this section.</p>'}</div></section>`;
    }).join('');
    const pcc = data.pccMembers.map((item, index) => `<li class="admin-pcc-row"><strong>${safe(item.name)}</strong><span class="admin-status ${item.status === 'draft' ? 'draft' : 'feed'}">${item.status === 'draft' ? 'Draft' : 'Published'}</span><div class="admin-actions"><button class="admin-button secondary small" type="button" data-action="move-pcc" data-id="${escAttr(item.id)}" data-direction="-1" aria-label="Move ${escAttr(item.name)} up" ${index === 0 ? 'disabled' : ''}>↑</button><button class="admin-button secondary small" type="button" data-action="move-pcc" data-id="${escAttr(item.id)}" data-direction="1" aria-label="Move ${escAttr(item.name)} down" ${index === data.pccMembers.length - 1 ? 'disabled' : ''}>↓</button><button class="admin-button secondary small" type="button" data-action="edit-pcc" data-id="${escAttr(item.id)}">Edit</button><button class="admin-button secondary small" type="button" data-action="toggle-pcc-status" data-id="${escAttr(item.id)}">${item.status === "draft" ? "Restore from draft" : "Move to draft"}</button><button class="admin-button danger small" type="button" data-action="delete-pcc" data-id="${escAttr(item.id)}">Delete</button></div></li>`).join('');
    const downloadLink = `<button class="admin-button" type="button" data-action="download-contacts">Download Contacts backup</button>`;
    return `${pageHeading('PEOPLE & PARISH CONTACTS', 'Parish Contacts', 'Review and prepare contact updates for the shared Parish Contact Directory.', '<a class="admin-button" href="../parish-contact-directory.html" target="_blank" rel="noopener noreferrer">Preview public directory ↗</a>')}
      <div class="admin-section-note" id="contacts-shared-status" role="status">${safe(sharedContacts.message || "Loading shared website Contacts…")} ${sharedContacts.dirty ? "Unsaved / staged changes." : ""}<div class="admin-actions"><button class="admin-button secondary" type="button" data-action="reload-contacts" ${sharedContacts.busy ? "disabled" : ""}>Reload shared Contacts</button><button class="admin-button" type="button" data-action="publish-contacts" ${contactsCanEdit() && sharedContacts.dirty ? "" : "disabled"}>${sharedContacts.busy ? "Please wait…" : "Publish changes"}</button></div></div><fieldset style="border:0;padding:0;margin:0;min-width:0" ${contactsCanEdit() ? "" : "disabled"}>
      <div class="admin-section-note"><strong>${published} published · ${drafts} draft</strong><br>Published items appear in the public directory after the repository update is built. Draft contacts and draft PCC members are left out of the public page and search index.</div>
      <div class="admin-contact-toolbar"><button class="admin-button" type="button" data-action="add-contact">＋ Add contact</button><button class="admin-button secondary" type="button" data-action="add-pcc">＋ Add PCC member</button></div>
      ${sectionViews}
      <section class="admin-contact-section admin-pcc-section"><div class="admin-contact-section-head"><div><p class="admin-kicker">PARISH COUNCIL</p><h2>PCC members</h2><p>Names only; no phone or email fields are collected for this separate list.</p></div><button class="admin-button secondary small" type="button" data-action="add-pcc">＋ Add PCC member</button></div><ol class="admin-pcc-list">${pcc || '<li class="admin-empty">No PCC members are listed.</li>'}</ol></section>
      </fieldset><p class="admin-contact-note">Changes are staged in this tab until Publish changes. Move to draft to temporarily hide an entry.</p><details class="admin-technical-details"><summary>Advanced backup and source</summary>${downloadLink}<a class="admin-button secondary" href="${githubEdit}_content/contacts.json" target="_blank" rel="noopener noreferrer">Open source on GitHub ↗</a></details>`;
  }
  function contactCard(item) {
    return `<article class="admin-contact-card"><div class="admin-record-meta"><span class="admin-status ${item.status === 'draft' ? 'draft' : 'feed'}">${item.status === 'draft' ? 'Draft' : 'Published'}</span></div><p class="admin-contact-role">${safe(item.role)}</p><h3>${safe(item.name)}</h3>${item.phone ? `<p>${safe(item.phone)}</p>` : ''}${item.email ? `<p>${safe(item.email)}</p>` : ''}<div class="admin-actions"><button class="admin-button secondary small" type="button" data-action="edit-contact" data-id="${escAttr(item.id)}">Edit</button><button class="admin-button secondary small" type="button" data-action="toggle-contact-status" data-id="${escAttr(item.id)}">${item.status === 'draft' ? 'Restore from draft' : 'Move to draft'}</button><button class="admin-button danger small" type="button" data-action="delete-contact" data-id="${escAttr(item.id)}">Delete</button></div></article>`;
  }
  function recordCard(kind, item) {
    const fields = item;
    const date = kind === 'calendar' ? dateLabel(fields.date) : dateLabel(fields.date);
    const time = kind === 'calendar' ? ` · ${safe(fields.allDay ? 'All day' : fields.startTime || 'Time not set')}` : '';
    const title = fields.title || 'Untitled';
    const description = kind === 'calendar' ? fields.location : fields.summary;
    const origin = kind === 'calendar' ? '<span class="admin-status feed">Shared Dev / staged content</span>' : item._origin === 'repository' ? '<span class="admin-status feed">Current website content</span>' : '<span class="admin-status demo">Website item</span>';
    const sample = kind === 'news' && item.demo ? '<span class="admin-status demo">Illustration</span>' : '';
    const image = fields.image ? `<figure class="admin-record-media"><img class="admin-record-image" src="${escAttr(fields.image)}" alt="${safe(imageAlt(fields.image))}">${images.some(item => item.value === fields.image) ? '<figcaption class="admin-image-caption">Illustrative image</figcaption>' : ''}</figure>` : '';
    return `<article class="admin-cms-card ${fields.image ? 'has-image' : ''}" data-record-card data-search="${escAttr(`${title} ${fields.category} ${fields.location || ''} ${fields.summary || ''} ${fields.date}`.toLowerCase())}">${image}<div class="admin-cms-card-main"><div class="admin-record-meta"><span>${safe(fields.category)}</span><span>${safe(date)}${time}</span>${origin}${sample}<span class="admin-status ${fields.status === 'draft' ? 'draft' : ''}">${fields.status === 'draft' ? 'Draft' : kind === 'calendar' ? 'Public after publishing' : 'Published'}</span></div><h2>${safe(title)}</h2><p>${safe(description || (kind === 'calendar' ? 'No location supplied' : 'No summary supplied'))}</p><div class="admin-actions"><button class="admin-button secondary small" type="button" data-action="preview" data-kind="${kind}" data-id="${escAttr(fields.id)}">Preview</button><button class="admin-button secondary small" type="button" data-action="edit" ${kind === 'calendar' && !calendarCanEdit() ? 'disabled' : ''} data-kind="${kind}" data-id="${escAttr(fields.id)}">Edit</button>${kind === 'news' ? '' : `<button class="admin-button secondary small" type="button" data-action="toggle-status" ${kind === 'calendar' && !calendarCanEdit() ? 'disabled' : ''} data-kind="${kind}" data-id="${escAttr(fields.id)}">${fields.status === 'draft' ? (kind === 'calendar' ? 'Mark for publication' : 'Restore from draft') : 'Move to draft'}</button><button class="admin-button danger small" type="button" data-action="delete" ${kind === 'calendar' && !calendarCanEdit() ? 'disabled' : ''} data-kind="${kind}" data-id="${escAttr(fields.id)}">Delete</button>`}</div></div></article>`;
  }
  function imageAlt(path) { return images.find(item => item.value === path)?.alt || 'News story image'; }

  function sourceForPage(page) {
    const route = String(page.url || '').replace(/^\//, '');
    const slug = route.replace(/\.html?$/i, '');
    if (slug === 'calendar') return '_content/calendar.json';
    if (slug === 'news' || route.startsWith('news/')) return '_content/news.json';
    if (slug === 'parish-contact-directory') return '_content/contacts.json';
    if (contentManagedSlugs.has(slug)) return 'content-pages.json';
    return route || 'index.html';
  }

  function pagesView() {
    const cards = basePages.map(page => {
      const route = String(page.url || '').replace(/^\//, '');
      const source = sourceForPage(page);
      const search = `${page.title || ''} ${page.description || ''} ${route}`.toLowerCase();
      return `<article class="admin-page-record" data-managed-card data-search="${escAttr(search)}"><div><span class="admin-status">Website page</span><h2>${safe(page.title || route)}</h2><p>${safe(page.description || '')}</p><small>${safe(route)}</small></div><div class="admin-actions"><a class="admin-button secondary small" href="../${escAttr(route)}" target="_blank" rel="noopener noreferrer">View page ↗</a><a class="admin-button small" href="${githubEdit}${escAttr(source)}" target="_blank" rel="noopener noreferrer">Manage content source ↗</a></div></article>`;
    }).join('');
    return `${pageHeading('WEBSITE INFORMATION', 'Pages', 'Browse the public pages and open the repository source used to maintain each one.', '<a class="admin-button secondary" href="../index.html" target="_blank" rel="noopener noreferrer">Open website ↗</a>')}
      <div class="admin-section-note"><strong>Current capability:</strong> pages are maintained in repository files or generated from the shared page content file. This screen links to the right source; it does not edit or publish page content in the browser.</div>
      <div class="admin-list-toolbar"><label for="page-filter">Find a page</label><input id="page-filter" type="search" placeholder="Search page title or topic"><span>${basePages.length} pages</span></div>
      <div class="admin-managed-list" id="page-records">${cards || '<p class="admin-empty">No public pages were found in the current search index.</p>'}</div>`;
  }

  function documentsView() {
    const groups = documentGroups.map(group => `<section class="admin-document-group"><h2>${safe(group.section)}</h2><div class="admin-document-grid">${group.items.map(item => `<article class="admin-document-card" data-managed-card data-search="${escAttr(`${group.section} ${item.title} ${item.kind} ${item.note || ''}`.toLowerCase())}"><div class="admin-document-icon" aria-hidden="true">▤</div><div class="admin-document-copy"><span class="admin-status">${safe(item.kind)}</span><h3>${safe(item.title)}</h3><p>${safe(item.note || '')}</p></div><div class="admin-actions"><a class="admin-button secondary small" href="../${escAttr(item.path)}" target="_blank" rel="noopener noreferrer">View ${item.kind === 'Web page' ? 'page' : 'file'} ↗</a><a class="admin-button small" href="https://github.com/micklehamchurch/website/blob/Dev/${escAttr(item.source)}" target="_blank" rel="noopener noreferrer">${item.kind === 'Web page' ? 'Manage page source' : 'Open repository file'} ↗</a></div></article>`).join('')}</div></section>`).join('');
    const count = documentGroups.reduce((total, group) => total + group.items.length, 0);
    return `${pageHeading('PARISH RESOURCES', 'Documents', 'Find the forms, policies and guidance currently held in the website repository.')}
      <div class="admin-section-note"><strong>Repository-managed documents:</strong> view the current public file or open its source location for an authorised editor to replace it. This dashboard does not upload files or change the shared website.</div>
      <div class="admin-list-toolbar"><label for="document-filter">Find a document</label><input id="document-filter" type="search" placeholder="Search forms, policies or guidance"><span>${count} resources</span></div>${groups}`;
  }

  function mediaView() {
    const samples = images.map(image => `<article class="admin-media-card"><img src="${escAttr(image.value)}" alt="${safe(image.alt)}"><div><strong>${safe(image.label)}</strong><p>Available in the development image selector. Use Photo Albums for album uploads and Parish Contacts for portraits.</p></div></article>`).join('');
    return `${pageHeading('PHOTOGRAPHS & VIDEO', 'Media', 'Review current media and understand how it is managed for the website.', '<a class="admin-button secondary" href="../sunday-services.html" target="_blank" rel="noopener noreferrer">Open Sunday Services ↗</a>')}
      <div class="admin-section-note"><strong>Photo Albums has a dedicated upload manager. This reference catalogue is not a general media editor.</strong> Images and video links are maintained in repository content. The event and article forms can select from the existing labelled demo images, but cannot upload a photograph or publish a replacement. A future CMS will need secure media storage.</div>
      <section class="admin-media-section"><p class="admin-kicker">CURRENT PHOTO OPTIONS</p><h2>Illustrative development images</h2><p>These are the existing illustrative images used to demonstrate layouts. They are not presented as official parish photographs.</p><div class="admin-media-grid">${samples}</div><a class="admin-source-link" href="${githubEdit}assets/demo/README.txt" target="_blank" rel="noopener noreferrer">View media notes in the repository ↗</a></section>
      <section class="admin-media-section"><p class="admin-kicker">VIDEO</p><h2>Sunday Services on YouTube</h2><p>The Sunday Services page embeds the parish playlist and links to the church’s YouTube content.</p><a class="admin-button secondary" href="../sunday-services.html" target="_blank" rel="noopener noreferrer">Preview Media page ↗</a></section>`;
  }

  const futureAreas = {
    services: ['Worship & Services', 'Help visitors find worship information and life events.', [['Sunday Services', '../sunday-services.html'], ['Weekly Worship', '../weekly-worship.html'], ['Baptisms', '../baptisms.html'], ['Weddings', '../weddings.html'], ['Funerals', '../funerals.html'], ['Prayer', '../prayer.html'], ['Edit Prayer content on GitHub', `${githubEdit}content-pages.json`], ['Recurring Cycle of Prayer', '../prayer.html#full-prayer-cycle'], ['Cycle of Prayer data on GitHub', `${githubEdit}prayer-cycle.json`], ['Pastoral Care', '../pastoral-care.html'], ['Edit Pastoral Care content on GitHub', `${githubEdit}content-pages.json`], ['View Privacy & GDPR page', '../privacy.html'], ['Edit Privacy & GDPR source on GitHub', `${githubEdit}content-pages.json`], ['View Data Privacy Consent Form', '../assets/documents/privacy/data-privacy-consent-form.pdf'], ['Replace Data Privacy Consent Form PDF on GitHub', 'https://github.com/micklehamchurch/website/blob/Dev/assets/documents/privacy/data-privacy-consent-form.pdf'], ['Electoral Roll', '../electoral-roll.html'], ['Edit Electoral Roll page content on GitHub', `${githubEdit}content-pages.json`], ['Electoral Roll Application Form', '../assets/documents/electoral-roll/electoral-roll-application-form.pdf'], ['Electoral Roll Privacy Notice', '../assets/documents/electoral-roll/electoral-roll-privacy-notice.pdf'], ['Application Form source on GitHub', 'https://github.com/micklehamchurch/website/blob/Dev/assets/documents/electoral-roll/electoral-roll-application-form.pdf'], ['Privacy Notice source on GitHub', 'https://github.com/micklehamchurch/website/blob/Dev/assets/documents/electoral-roll/electoral-roll-privacy-notice.pdf'], ['Eco Church', '../eco-church.html'], ['Edit Eco Church source on GitHub', `${githubEdit}content-pages.json`], ['Fellowship & Bible Study Groups', '../bible-study-fellowship.html'], ['Edit Fellowship & Bible Study Groups source on GitHub', `${githubEdit}content-pages.json`], ['Churchyard Trail document', '../assets/documents/eco-church/churchyard-trail-2024.docx'], ['Sustainable Flowers guidance', '../assets/documents/eco-church/sustainable-church-flowers-guidance.docx'], ['Churchyard Trail source on GitHub', 'https://github.com/micklehamchurch/website/blob/Dev/assets/documents/eco-church/churchyard-trail-2024.docx'], ['Sustainable Flowers source on GitHub', 'https://github.com/micklehamchurch/website/blob/Dev/assets/documents/eco-church/sustainable-church-flowers-guidance.docx'], ['Finding us', '../finding-us.html'], ['Contact', '../contact.html'], ['Search the website', '../search.html']]],
    gallery: ['Gallery', 'Explore the current public gallery and the approved-image workflow.', [['Open the public gallery', '../gallery.html'], ['Image notes in the repository', `${githubEdit}assets/demo/README.txt`]]],
    community: ['Our Community', 'Explore existing community pages and their current source content.', [['Children & Families', '../children-families.html'], ['Alpha Course', '../alpha.html'], ['Bible Study & Fellowship', '../bible-study-fellowship.html'], ['Pastoral Care', '../pastoral-care.html'], ['Prayer', '../prayer.html'], ['Community Events', '../whats-on.html'], ['Volunteering', '../volunteering.html'], ['Supporting the Community', '../supporting-community.html']]],
    settings: ['Website Settings', 'A future signed-in CMS could manage approved site-wide details and publishing preferences.', [['Public website', '../index.html'], ['Calendar', '../calendar.html'], ['News & Magazine', '../news.html'], ['Give', '../give.html']]]
  };
  function futureView(view) {
    const [title, desc, links] = futureAreas[view];
    return pageHeading('OWNER REFERENCE',title,'Reference links only. This area does not have a browser editor.')+'<div class="admin-link-grid">'+links.map(([label,href])=>'<a class="admin-dashboard-card" href="'+escAttr(href)+'"><strong>'+safe(label)+'</strong></a>').join('')+'</div>';
  }

  function publishingView() { return pageHeading('OWNER REFERENCE','Publishing information','Technical publishing and recovery information for Website Owners.')+workflowPanel(); }
  function render({ focus = true } = {}) {
    const view = currentView();
    if (!window.AdminShell?.session?.access) { root.innerHTML='<p role="status">Checking your website access…</p>';return; }
    document.body.dataset.cmsView=view;
    nav.innerHTML=window.AdminShell.navigation();
    setNavigation(view);
    if (!window.AdminShell.canView(view)) { root.innerHTML='<h1>Section not available</h1><p>Your account does not have access to this section.</p><button class="admin-button" data-go="dashboard">Return to Dashboard</button>';return; }
    const moduleTarget=()=>{const target=document.createElement('section');target.className='cms-module';root.replaceChildren(target);return target;};
    if(view==='users'){ void window.AdminUsers.mount(moduleTarget()); return; }
    if(view==='owner'){root.innerHTML=window.AdminShell.administration()+googleSyncPanel();if(!googleSync.statusLoaded&&!googleSync.statusBusy)void loadGoogleSyncStatus();return;}
    if(view==='dashboard'){root.innerHTML=window.AdminShell.dashboard();setNavigation(view);if(focus)document.querySelector('#admin-main').focus({preventScroll:true});return;}
    if(view==='publications'){ root.innerHTML=pageHeading('PDF EDITIONS','Publications','Upload Pews News and Parish Magazine PDFs. Full web editions are managed separately.')+(window.publicationsAdmin?.render()||'<p>Loading publications…</p>');return;}
    document.body?.classList?.toggle('archive-admin-active', view === 'archive');
    const topbarTitle = document.querySelector('.admin-topbar-title');
    if (topbarTitle) topbarTitle.textContent='Preview environment';
    setNavigation(view);
    if (!recordsReady) {
      root.innerHTML = `<p class="admin-loading" role="status">Loading the church calendar and sample articles…</p>`;
      return;
    }
    if (view === 'contacts' && !sharedContacts.loaded && !sharedContacts.busy && !sharedContacts.error) { void loadSharedContacts(); return; }
    if (view === 'calendar' && !sharedCalendar.loaded && !sharedCalendar.busy && !sharedCalendar.error) { void loadSharedCalendar(); return; }
    if (view === 'verses') { window.churchHomepageVersesAdmin.mount(moduleTarget()); if (focus) document.querySelector('#admin-main').focus({preventScroll:true}); return; }
    if (view === 'gallery') { window.churchPhotoAlbumsAdmin.mount(moduleTarget()); if (focus) document.querySelector('#admin-main').focus({preventScroll:true}); return; }
    if (view === 'feedback') {if(window.churchFeedbackAdmin)void window.churchFeedbackAdmin.mount(moduleTarget());else root.innerHTML='<p>Sign in to manage website feedback.</p>';return;}
    if (view === 'archive') { window.churchClergyAdmin.mount(moduleTarget()); if (focus) document.querySelector('#admin-main').focus({preventScroll:true}); return; }
    const markup = view === 'dashboard' ? window.AdminShell.dashboard()
      : view === 'calendar' ? calendarView()
        : view === 'news' ? newsView()
      : view === 'contacts' ? contactsView()
          : view === 'pages' ? pagesView()
            : view === 'documents' ? documentsView()
              : view === 'media' ? mediaView()
          : view === workflowView ? publishingView() : futureView(view);
    root.innerHTML = markup;
    if (focus) document.querySelector('#admin-main').focus({ preventScroll: true });
  }

  function field(label, name, value = '', options = {}) {
    const { type = 'text', required = false, full = false, hint = '', choices = null, rows = 4, placeholder = '' } = options;
    const id = `admin-field-${name}`;
    const control = choices
      ? `<select id="${id}" name="${name}" ${required ? 'required' : ''}>${choices.map(([key, text]) => `<option value="${escAttr(key)}" ${value === key ? 'selected' : ''}>${safe(text)}</option>`).join('')}</select>`
      : type === 'textarea'
        ? `<textarea id="${id}" name="${name}" rows="${rows}" ${required ? 'required' : ''} placeholder="${escAttr(placeholder)}">${safe(value)}</textarea>`
        : `<input id="${id}" name="${name}" type="${type}" value="${escAttr(value)}" ${required ? 'required' : ''} placeholder="${escAttr(placeholder)}">`;
    return `<div class="admin-field ${full ? 'full' : ''}"><label for="${id}">${safe(label)}${required ? ' <span aria-hidden="true">*</span>' : ''}</label>${control}${hint ? `<span class="admin-field-hint">${safe(hint)}</span>` : ''}</div>`;
  }
  function profileControls(item) {
    const pending = item && contactUploads.get(item.id), photo = item?.photo;
    const src = pending ? 'data:'+pending.mimeType+';base64,'+pending.base64 : typeof photo === 'string' ? '../'+photo : photo?.variants?.length ? window.churchAdminImagePreview('contacts',photo.variants[0].src,sharedContacts.headSha) : '';
    const framing = item?.photoFraming || {zoom:1,x:50,y:({top:0,center:50,bottom:100})[pending?.position || photo?.position] ?? 50};
    const sliders = [['zoom','Zoom',1,3,0.01],['x','Horizontal position',0,100,1],['y','Vertical position',0,100,1]].map(([key,label,min,max,step]) => '<div class="admin-field"><label for="contact-photo-'+key+'">'+label+' <output id="contact-photo-'+key+'-value" for="contact-photo-'+key+'"></output></label><input id="contact-photo-'+key+'" name="photo'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+framing[key]+'" aria-describedby="contact-framing-help"></div>').join('');
    return '<fieldset class="admin-field full admin-profile-photo"><legend>Profile photograph</legend><div id="contact-photo-frame" class="admin-profile-frame" '+(src?'':'hidden')+'><img id="contact-photo-preview" class="admin-profile-preview" alt="'+escAttr(item?.name || '')+'" '+(src?'src="'+escAttr(src)+'"':'hidden')+'></div><div id="contact-framing-controls" '+(src?'':'hidden')+'>'+sliders+'<button type="button" class="admin-button secondary" id="contact-photo-reset">Reset framing</button><p id="contact-framing-help">Use the arrow keys to fine-tune. Horizontal: left to right; vertical: top to bottom. The preview matches the public portrait. Stage changes, then Publish changes to save. Your photograph stays intact.</p></div><label for="contact-photo-upload">Upload / Replace photo</label><input id="contact-photo-upload" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-describedby="contact-photo-help"><p id="contact-photo-help">Optional. JPEG, PNG or static WebP, up to 10 MB. For HEIC/HEIF, export as JPEG first. Keep the original separately. The church should have permission to publish this person’s photograph.</p><button type="button" class="admin-button secondary" id="contact-photo-remove">Remove photo</button><p id="contact-photo-status" role="status"></p></fieldset>';
  }
  function bindProfileControls(form,item) {
    form.profileUpload = item ? contactUploads.get(item.id) : null;
    const input=form.querySelector('#contact-photo-upload'), preview=form.querySelector('#contact-photo-preview'), status=form.querySelector('#contact-photo-status');
    if(!input)return;
    const container=form.querySelector('#contact-photo-frame'), controls=form.querySelector('#contact-framing-controls');
    const sliders=Object.fromEntries(['zoom','x','y'].map(key=>[key,form.querySelector('#contact-photo-'+key)]));
    form.profileFraming=item?.photoFraming ? {...item.photoFraming} : null;
    const defaults=()=>({zoom:1,x:50,y:form.profileUpload ? 0 : ({top:0,center:50,bottom:100})[item?.photo?.position] ?? 50});
    const frame=()=>{
      const f=form.profileFraming || defaults();
      const cover=!!form.profileUpload || typeof item?.photo==='object';
      preview.style.objectFit=cover?'cover':'contain';
      preview.style.objectPosition=f.x+'% '+f.y+'%';
      preview.style.width=(100*f.zoom)+'%';preview.style.height=(100*f.zoom)+'%';
      preview.style.left=((1-f.zoom)*f.x)+'%';preview.style.top=((1-f.zoom)*f.y)+'%';
      for(const key of ['zoom','x','y']){sliders[key].value=f[key];form.querySelector('#contact-photo-'+key+'-value').textContent=key==='zoom'?Math.round(f[key]*100)+'%':f[key]+'%';}
    };
    frame();
    for(const key of ['zoom','x','y']) sliders[key].addEventListener('input',()=>{form.profileFraming=Object.fromEntries(['zoom','x','y'].map(k=>[k,Number(sliders[k].value)]));frame();});
    form.querySelector('#contact-photo-reset').addEventListener('click',()=>{form.profileFraming=null;frame();status.textContent='Default framing restored. Stage changes, then Publish changes.';});
    input.addEventListener('change',async()=>{
      const file=input.files[0];if(!file)return;
      if(!/\.(jpe?g|png|webp)$/i.test(file.name)||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024||!file.size) {status.textContent='Choose JPEG, PNG or static WebP up to 10 MB. For HEIC/HEIF, export as JPEG first.';input.value='';return;}
      form.profileReading=true;input.disabled=true;status.textContent='Reading photograph…';
      try { const result=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
        form.profileUpload={fileName:file.name,mimeType:file.type,base64:result.split(',')[1]};form.profileFraming=null;form.profileRemoved=false;preview.src=result;preview.hidden=false;container.hidden=false;controls.hidden=false;frame();status.textContent='Photograph selected. Stage changes, then Publish changes.';
      } catch {status.textContent='Could not read this photograph. Select it again.';} finally {form.profileReading=false;input.disabled=false;}
    });
    form.querySelector('#contact-photo-remove').addEventListener('click',()=>{if(form.profileReading)return;form.profileUpload=null;form.profileFraming=null;form.profileRemoved=true;input.value='';preview.removeAttribute('src');preview.hidden=true;container.hidden=true;controls.hidden=true;status.textContent='Photo removal selected. Stage changes, then Publish changes.';input.focus();});
  }
  function stageProfile(form,record) {
    if(form.profileReading){const error=document.querySelector('#admin-form-error');error.hidden=false;error.textContent='Wait for the photograph to finish loading.';return false;}
    const position=form.profileUpload?.position || 'top';
    if(form.profileFraming && !form.profileRemoved && (record.photo || form.profileUpload))record.photoFraming={...form.profileFraming};else delete record.photoFraming;
    if(form.profileRemoved){delete record.photo;contactUploads.delete(record.id);}
    else if(form.profileUpload){contactUploads.set(record.id,{...form.profileUpload,contactId:record.id,position});}
    return true;
  }
  function openContactEditor(id = '', sectionId = '') {
    if (!contactsCanEdit()) return;
    const data = contactData();
    const item = id ? data.contacts.find(contact => contact.id === id) : null;
    if (id && !item) return showToast('That contact is no longer available in this preview.', true);
    const sectionChoices = data.sections.filter(section => section.id !== 'pcc-members').map(section => [section.id, section.title]);
    const dialog = document.querySelector('#admin-dialog');
    dialog.innerHTML = `<form id="admin-contact-form" novalidate><div class="admin-dialog-inner"><div class="admin-dialog-head"><div><p class="admin-kicker">PARISH CONTACTS · PREVIEW WEBSITE</p><h2 id="admin-dialog-title">${item ? 'Edit contact' : 'Add contact'}</h2><p>Stage changes, then choose Publish changes to update shared website.</p></div><button type="button" class="admin-icon-button" data-action="close-dialog" aria-label="Close editor">×</button></div><input type="hidden" name="id" value="${escAttr(item?.id || '')}"><input type="hidden" name="groupId" value="${escAttr(item?.groupId || '')}"><div class="admin-form-grid">${field('Role', 'role', item?.role || '', { required: true, full: true, placeholder: 'For example, Parish Administrator' })}${field('Name', 'name', item?.name || '', { required: true })}${field('Section', 'section', item?.section || sectionId || sectionChoices[0]?.[0] || '', { required: true, choices: sectionChoices })}${field('Telephone', 'phone', item?.phone || '', { type: 'tel', hint: 'Optional. Use normal UK telephone formatting.' })}${field('Email', 'email', item?.email || '', { type: 'email', hint: 'Optional.' })}${field('Status', 'status', item?.status || 'published', { required: true, choices: [['published', 'Published'], ['draft', 'Draft']] })}${profileControls(item)}</div><p class="admin-form-error" id="admin-form-error" role="alert" hidden></p><div class="admin-form-actions"><button type="button" class="admin-button secondary" data-action="close-dialog">Cancel</button><button type="submit" class="admin-button">Stage changes</button></div></div></form>`;
    dialog.showModal();
    const form = dialog.querySelector('#admin-contact-form');
    form.addEventListener('submit', event => { event.preventDefault(); saveContactForm(form); });
    bindProfileControls(form, item);
    form.querySelector('[name="role"]')?.focus();
  }
  function openPccEditor(id = '') {
    if (!contactsCanEdit()) return;
    const data = contactData();
    const item = id ? data.pccMembers.find(member => member.id === id) : null;
    if (id && !item) return showToast('That PCC member is no longer available in this preview.', true);
    const dialog = document.querySelector('#admin-dialog');
    dialog.innerHTML = `<form id="admin-pcc-form" novalidate><div class="admin-dialog-inner"><div class="admin-dialog-head"><div><p class="admin-kicker">PCC MEMBERS · PREVIEW WEBSITE</p><h2 id="admin-dialog-title">${item ? 'Edit PCC member' : 'Add PCC member'}</h2><p>Stage changes, then choose Publish changes.</p></div><button type="button" class="admin-icon-button" data-action="close-dialog" aria-label="Close editor">×</button></div><input type="hidden" name="id" value="${escAttr(item?.id || '')}"><div class="admin-form-grid">${field('Name', 'name', item?.name || '', { required: true, full: true, placeholder: 'Enter the member’s name' })}${field('Status', 'status', item?.status || 'published', { required: true, choices: [['published', 'Published'], ['draft', 'Draft']] })}${profileControls(item)}</div><p class="admin-form-error" id="admin-form-error" role="alert" hidden></p><div class="admin-form-actions"><button type="button" class="admin-button secondary" data-action="close-dialog">Cancel</button><button type="submit" class="admin-button">Stage changes</button></div></div></form>`;
    dialog.showModal();
    const form = dialog.querySelector('#admin-pcc-form');
    form.addEventListener('submit', event => { event.preventDefault(); savePccForm(form); });
    bindProfileControls(form, item);
    form.querySelector('[name="name"]')?.focus();
  }
  function saveContactData(data, message) {
    if (!contactsCanEdit()) return;
    demoState.contacts.working = data;
    sharedContacts.dirty = true;
    sharedContacts.message = `${message}. Changes are staged; choose Publish changes to update shared website.`;
    document.querySelector('#admin-dialog').close();
    render({ focus: false });
    showToast(sharedContacts.message);
  }
  function contactIdFor(data, role, name) {
    const stem = slugify(`${role}-${name}`);
    let id = stem, suffix = 2;
    while ([...data.contacts, ...data.pccMembers].some(item => item.id === id)) id = `${stem}-${suffix++}`;
    return id;
  }
  function saveContactForm(form) {
    if (!contactsCanEdit()) return;
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form).entries());
    const error = document.querySelector('#admin-form-error');
    let message = '';
    if (!values.name.trim() || values.name.trim().length > 180 || /[<>\u0000-\u001f\u007f]/.test(values.name)) message = 'Enter a plain-text name of at most 180 characters.';
    else if (!values.role.trim() || values.role.trim().length > 180 || /[<>\u0000-\u001f\u007f]/.test(values.role)) message = 'Enter a plain-text role of at most 180 characters.';
    else if (!baseContacts.sections.some(section => section.id === values.section && section.id !== 'pcc-members')) message = 'Choose one of the supported contact sections.';
    else if (!['published', 'draft'].includes(values.status)) message = 'Choose Published or Draft.';
    else if (values.email && (values.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))) message = 'Enter a valid email address.';
    else if (values.phone && (values.phone.length > 60 || values.phone.replace(/\D/g, '').length > 20 || !/^[+0-9().\s-]+$/.test(values.phone) || values.phone.replace(/\D/g, '').length < 7)) message = 'Enter a valid telephone number using normal UK formatting.';
    error.textContent = message; error.hidden = !message;
    if (message) return;
    const data = contactData();
    const index = data.contacts.findIndex(item => item.id === values.id);
    const old = index >= 0 ? data.contacts[index] : null;
    const entry = { ...old, id: old?.id || contactIdFor(data, values.role.trim(), values.name.trim()), role: values.role.trim(), name: values.name.trim(), phone: values.phone.trim(), email: values.email.trim(), section: values.section, status: values.status };
    if (old?.groupId && (old.role !== entry.role || old.section !== entry.section)) delete entry.groupId;
    if (!stageProfile(form,entry)) return;
    if (index >= 0) data.contacts[index] = entry; else data.contacts.push(entry);
    saveContactData(data, old ? 'Contact updated' : 'Contact added');
  }
  function savePccForm(form) {
    if (!contactsCanEdit()) return;
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form).entries());
    const error = document.querySelector('#admin-form-error');
    const message = !values.name.trim() || values.name.trim().length > 180 || /[<>\u0000-\u001f\u007f]/.test(values.name) ? 'Enter a plain-text name of at most 180 characters.' : !['published', 'draft'].includes(values.status) ? 'Choose Published or Draft.' : '';
    error.textContent = message; error.hidden = !message;
    if (message) return;
    const data = contactData();
    const index = data.pccMembers.findIndex(member => member.id === values.id);
    let memberId = index >= 0 ? data.pccMembers[index].id : `pcc-${slugify(values.name)}`;
    if (index < 0) { let suffix = 2; const stem = memberId; while ([...data.contacts, ...data.pccMembers].some(existing => existing.id === memberId)) memberId = `${stem}-${suffix++}`; }
    const member = { ...(index >= 0 ? data.pccMembers[index] : {}), id: memberId, name: values.name.trim(), status: values.status };
    if (!stageProfile(form,member)) return;
    if (index >= 0) data.pccMembers[index] = member; else data.pccMembers.push(member);
    saveContactData(data, index >= 0 ? 'PCC member updated' : 'PCC member added');
  }
  function changeContactStatus(id, type = 'contact') {
    if (!contactsCanEdit()) return;
    const data = contactData();
    const item = (type === 'pcc' ? data.pccMembers : data.contacts).find(contact => contact.id === id);
    if (!item) return;
    item.status = item.status === 'draft' ? 'published' : 'draft';
    saveContactData(data, item.status === 'draft' ? 'Contact moved to draft' : 'Contact restored from draft');
  }
  function confirmContactDelete(id, type = 'contact') {
    if (!contactsCanEdit()) return;
    const data = contactData();
    const item = type === 'pcc' ? data.pccMembers.find(member => member.id === id) : data.contacts.find(contact => contact.id === id);
    if (!item) return;
    const dialog = document.querySelector('#admin-dialog');
    dialog.innerHTML = `<div class="admin-dialog-inner"><div class="admin-dialog-head"><div><p class="admin-kicker">PARISH CONTACTS · PREVIEW WEBSITE</p><h2 id="admin-dialog-title">Delete ${type === 'pcc' ? 'PCC member' : 'contact'}?</h2><p>${safe(type === 'pcc' ? item.name : `${item.role} · ${item.name}`)}</p></div><button type="button" class="admin-icon-button" data-action="close-dialog" aria-label="Cancel deletion">×</button></div><div class="admin-section-note">This stages permanent deletion. Publishing will remove the record from shared Contacts data. Use Move to draft instead to hide it temporarily.</div><div class="admin-form-actions"><button type="button" class="admin-button secondary" data-action="close-dialog">Cancel</button><button type="button" class="admin-button danger" data-action="confirm-contact-delete" data-kind="${type}" data-id="${escAttr(id)}">Stage permanent deletion</button></div></div>`;
    dialog.showModal();
  }
  function deleteContactFromPreview(id, type) {
    const data = contactData();
    if (type === 'pcc') data.pccMembers = data.pccMembers.filter(item => item.id !== id);
    else data.contacts = data.contacts.filter(item => item.id !== id);
    saveContactData(data, `${type === 'pcc' ? 'PCC member' : 'Contact'} deleted`);
  }
  function reorderPcc(id, direction) {
    if (!contactsCanEdit()) return;
    const data = contactData();
    const index = data.pccMembers.findIndex(item => item.id === id);
    const next = index + Number(direction);
    if (index < 0 || next < 0 || next >= data.pccMembers.length) return;
    [data.pccMembers[index], data.pccMembers[next]] = [data.pccMembers[next], data.pccMembers[index]];
    saveContactData(data, 'PCC order updated');
  }
  function downloadContactsSource() {
    const data = contactData();
    const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = 'contacts.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Contacts backup downloaded. Normal publishing uses Publish changes.');
  }
  function openEditor(kind, id = '', scope = '') {
    if (kind === 'calendar' && !calendarCanEdit()) return;
    const collection = listRecords(kind);
    let item = id ? collection.find(record => record.id === id || (kind === 'news' && record.slug === id)) : null;
    if (kind === 'calendar' && item?.seriesId && !scope) return chooseSeriesScope(item, 'edit');
    if (kind === 'calendar' && scope === 'series') item = demoState.calendar.series.find(series => series.id === (item?.seriesId || id));
    if (id && !item) return showToast('That item is no longer available in this preview.', true);
    const event = kind === 'calendar';
    const current = item ? (event ? eventFields(item) : articleFields(item)) : {};
    const dialog = document.querySelector('#admin-dialog');
    const title = item ? (event ? 'Edit event' : 'Edit article') : (event ? 'Add event' : 'Add article');
    const commonImage = `<div class="admin-field full"><label for="admin-field-image">${event ? 'Image' : 'Featured image'}</label><select id="admin-field-image" name="image">${optionsForImages(current.image || '')}</select><span class="admin-field-hint">Choose from existing DEMO images. Church photography upload and cloud storage will belong to the future CMS.</span><div class="admin-image-select-preview" id="admin-image-preview"></div></div>`;
    const form = event ? `
      <div class="admin-form-grid">
        ${field('Event name', 'title', current.title, { required: true, full: true, placeholder: 'Enter a clear event name' })}
        ${field('Date', 'date', current.date, { type: 'date', required: true })}
        ${field('All day', 'allDay', current.allDay ? 'true' : '', {choices: [['','Timed event'],['true','All-day event']]})}
        ${field('Homepage Sunday service', 'homeService', current.homeService ? 'true' : '', {choices: [['','Not shown in Next Sunday card'],['true','Main-church Sunday service']],hint:'Select only for a main-church Sunday service. The homepage design is unchanged.'})}
        ${field('Start time', 'startTime', current.startTime, { type: 'time', required: true })}
        ${field('End date', 'endDate', current.endDate, { type: 'date', hint: 'Timed events: blank means the same date. All-day events: choose the following date (exclusive end).' })}
        ${field('End time', 'endTime', current.endTime, { type: 'time', required: true })}
        ${field('Category', 'category', current.category || 'Parish event', { required: true, choices: ['Worship & Services', 'Weekly worship', 'Special service', 'Parish event', 'Community', 'Children & families', 'Other'].map(value => [value, value]) })}
        ${field('Status', 'status', current.status || 'published', { required: true, choices: [['published', 'Public after publishing'], ['draft', 'Draft']] })}
        ${field('Location', 'location', current.location, { required: !/^google-[a-f0-9]{32}$/.test(current.id || ''), full: true, placeholder: 'Add a confirmed venue' })}
        ${field('Description', 'description', current.description, { type: 'textarea', required: true, full: true, placeholder: 'Add useful event details' })}
        ${field('Optional YouTube or external link', 'externalLink', current.externalLink, { type: 'url', full: true, placeholder: 'https://…' })}
        ${commonImage}
        <div class="admin-field full">${scope === 'occurrence' ? '<p>Editing this date only. The repeat rule is unchanged.</p>' : window.churchRecurrence?.controls(item?.recurrence ? item : null) || '<p>Repeat controls are loading. Reopen the editor to create a series.</p>'}</div>
      </div>` : `
      <div class="admin-form-grid">
        ${field('Slug / ID', 'slug', current.slug, { full: true, placeholder: 'Generated from the title if left blank', hint: 'Existing article slugs are permanent.' })}
        ${field('Article title', 'title', current.title, { required: true, full: true, placeholder: 'Enter an article title' })}
        ${field('Summary', 'summary', current.summary, { type: 'textarea', required: true, full: true, rows: 2, placeholder: 'A short introduction for the News listing' })}
        ${field('Article content', 'content', current.content, { type: 'textarea', required: true, full: true, rows: 8, placeholder: 'Write the article. Separate paragraphs with a blank line.' })}
        ${field('Category', 'category', current.category || 'Parish news', { required: true, choices: ['Weekly announcements', 'Upcoming parish events', 'Reflection', 'Community news', 'Seasonal notice', 'Parish life & photos', 'Parish news', 'Other'].map(value => [value, value]) })}
        ${field('Date', 'date', current.date || new Date().toISOString().slice(0, 10), { type: 'date', required: true })}
        ${field('Status', 'status', current.status || 'draft', { required: true, choices: [['published', 'Public after publishing'], ['draft', 'Draft']] })}
        ${field('Archive after (optional)', 'expires', current.expires, { type: 'date', hint: 'The story leaves the current listing after this date; its article remains accessible.' })}
        ${commonImage}
      </div>`;
    dialog.innerHTML = `<form id="admin-editor-form" novalidate><div class="admin-dialog-inner"><div class="admin-dialog-head"><div><p class="admin-kicker">${event ? 'EVENTS' : 'NEWS'}</p><h2 id="admin-dialog-title">${title}</h2><p>${event ? 'Changes are staged. Publish changes from Calendar to update the shared website.' : 'Preview stays local. Publish saves the story or draft to shared website content.'}</p></div><button type="button" class="admin-icon-button" data-action="close-dialog" aria-label="Close editor">×</button></div><input type="hidden" name="kind" value="${kind}"><input type="hidden" name="seriesScope" value="${scope}"><input type="hidden" name="id" value="${escAttr(id)}"><div class="admin-form-grid">${form}</div><p class="admin-form-error" id="admin-form-error" role="alert" hidden></p><div class="admin-form-actions"><button type="button" class="admin-button secondary" data-action="preview-form">Preview</button><button type="button" class="admin-button secondary" data-action="close-dialog">Cancel</button>${event ? '<button type="submit" class="admin-button">Save changes for publication</button>' : ''}${event ? '' : '<button type="button" class="admin-button" data-action="publish-news" '+ (sharedNews.loaded ? '' : 'disabled') +'>Save draft or publish</button>'}</div></div></form>`;
    dialog.showModal();
    const editorForm = dialog.querySelector('#admin-editor-form');
    editorForm.addEventListener('submit', event => {
      event.preventDefault();
      if(kind==='news')void publishNewsForm();else saveForm(editorForm);
    });
    if(kind==='news'){const control=editorForm.querySelector('[name=status]'),publish=editorForm.querySelector('[data-action=publish-news]');const label=()=>publish.textContent=control.value==='draft'?(item?.status==='published'?'Unpublish story':'Save draft'):'Publish story';control.addEventListener('change',label);label();}
    if (event) window.churchRecurrence?.wire(editorForm);
    updateImagePreview(dialog.querySelector('[name="image"]')?.value || '');
    dialog.querySelector('[name="image"]')?.addEventListener('change', event => updateImagePreview(event.target.value));
    dialog.querySelector(kind==='news'?'[name=title]':'input:not([type="hidden"]),textarea,select')?.focus();
  }
  function calendarSeriesPanel() {
    const series = demoState.calendar.series || [], cancelled = (demoState.calendar.exceptions || []).filter(e=>e.cancelled);
    if (!series.length) return '';
    return '<section class="admin-section-note"><h2>Recurring series</h2><p>Occurrences are displayed from '+(new Date().getUTCFullYear()-1)+' through '+(new Date().getUTCFullYear()+2)+'. Rules remain stored beyond this window; each website build advances it. Use this list to manage series outside the displayed window.</p>'+series.map(s=>'<div class="admin-record-card"><strong>'+safe(s.title)+'</strong><p>'+safe(window.churchRecurrence?.summary(s)||'Repeating event')+'</p><div class="admin-actions"><button class="admin-button secondary" data-action="edit-calendar-series" data-id="'+escAttr(s.id)+'" '+(calendarCanEdit()?'':'disabled')+'>Edit entire series</button><button class="admin-button danger" data-action="delete-calendar-series" data-id="'+escAttr(s.id)+'" '+(calendarCanEdit()?'':'disabled')+'>Delete entire series</button></div></div>').join('')+(cancelled.length?'<h3>Cancelled dates</h3>'+cancelled.map(e=>'<p>'+safe(series.find(s=>s.id===e.seriesId)?.title)+' · '+safe(e.occurrenceStart)+' <button class="admin-button secondary small" data-action="restore-calendar-occurrence" data-id="'+escAttr(e.seriesId)+'" data-start="'+escAttr(e.occurrenceStart)+'" '+(calendarCanEdit()?'':'disabled')+'>Restore this event</button></p>').join(''):'')+'</section>';
  }
  function calendarFormTimes(values) {
    if (window.churchRecurrence) return { ...window.churchRecurrence.eventValues(values), allDay: values.allDay === 'true' };
    return { start: values.date+'T'+values.startTime, end:(values.endDate||values.date)+'T'+values.endTime, timeZone:'Europe/London' };
  }
  function stageOccurrence(item, changes = null) {
    demoState.calendar.exceptions ||= [];
    const previous = demoState.calendar.exceptions.find(e=>e.seriesId===item.seriesId && e.occurrenceStart===item.occurrenceStart);
    demoState.calendar.exceptions = demoState.calendar.exceptions.filter(e=>e!==previous);
    demoState.calendar.exceptions.push({seriesId:item.seriesId,occurrenceStart:item.occurrenceStart,...(changes ? {changes:{...previous?.changes,...changes}} : {cancelled:true})});
  }
  function chooseSeriesScope(item, action) {
    const dialog = document.querySelector('#admin-dialog');
    dialog.innerHTML = '<div class="admin-dialog-inner"><h2 id="admin-dialog-title">'+(action==='edit'?'Edit recurring event':'Remove recurring event')+'</h2><p>Choose this date only or the entire series. This and future events is not available yet.</p><div class="admin-form-actions"><button class="admin-button secondary" data-action="close-dialog">Cancel</button><button class="admin-button" data-series-scope="occurrence">This event</button><button class="admin-button danger" data-series-scope="series">Entire series</button></div></div>';
    dialog.showModal();
    const select = event => {
      const button=event.target.closest('[data-series-scope]');if(!button)return;
      cleanup();dialog.close();
      if(action==='edit') { openEditor('calendar',item.id,button.dataset.seriesScope); return; }
      if(!window.confirm(button.dataset.seriesScope==='series'?'Remove the entire recurring series and all its date exceptions? This is staged until Publish changes.':'Cancel this occurrence only? The recurring series remains. This is staged until Publish changes.'))return;
      if(button.dataset.seriesScope==='series') { demoState.calendar.series=demoState.calendar.series.filter(s=>s.id!==item.seriesId);demoState.calendar.exceptions=demoState.calendar.exceptions.filter(e=>e.seriesId!==item.seriesId); }
      else stageOccurrence(item);
      calendarStaged('Recurring event removal staged');render({focus:false});
    };
    const cleanup = () => { dialog.removeEventListener('click',select); dialog.removeEventListener('cancel',cleanup); };
    dialog.addEventListener('click',select);
    dialog.addEventListener('cancel',cleanup,{once:true});
    dialog.querySelector('[data-action="close-dialog"]').addEventListener('click',cleanup,{once:true});
  }
  function updateImagePreview(path) {
    const target = document.querySelector('#admin-image-preview');
    if (!target) return;
    const chosen = images.find(image => image.value === path);
    target.innerHTML = chosen ? `<img src="${escAttr(path)}" alt="${safe(chosen.alt)}"><span>DEMO IMAGE</span>` : '<span>No image selected</span>';
  }
  function readForm(form) {
    return Object.fromEntries(new FormData(form).entries());
  }
  function validateForm(form) {
    if (!form.reportValidity()) return false;
    const data = readForm(form);
    let message = '';
    if (data.kind === 'calendar') {
      try { const details = calendarFormTimes(data); if (details.end <= details.start) throw new Error(); const rule = window.churchRecurrence?.read(data); if (rule) window.churchRecurrence.validateCollections([{id:'preview-series',...details,recurrence:rule}],[],()=>{}); }
      catch { message = 'Check the start/end dates, times, repeat pattern and ending. All-day events need an end date after the start.'; }
    }
    if (data.kind === 'calendar' && data.externalLink) {
      try { if (!['http:', 'https:'].includes(new URL(data.externalLink).protocol)) message = 'Use a web link beginning with http:// or https://.'; }
      catch { message = 'Enter a valid web link.'; }
    }
    if (data.kind === 'news' && !data.content.trim()) message = 'Add the article content before saving.';
    const error = document.querySelector('#admin-form-error');
    error.textContent = message;
    error.hidden = !message;
    return !message;
  }
  function updateRecord(kind, id, value, created) {
    const { _origin, ...clean } = value;
    value = clean;
    const collection = demoState[kind];
    if (created) collection.created = [...collection.created, value];
    else if (collection.created.some(item => item.id === id)) collection.created = collection.created.map(item => item.id === id ? value : item);
    else collection.updated[id] = value;
  }
  function dateLabelForArticle(iso) {
    return `SAMPLE DATE · ${dateLabel(iso, { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}`;
  }
  function saveForm(form) {
    if (!validateForm(form)) return;
    const values = readForm(form);
    const kind = values.kind;
    if (kind === 'calendar' && !calendarCanEdit()) return;
    const id = values.id;
    const isNew = !id;
    let oldItem = id ? listRecords(kind).find(item => item.id === id || (kind === 'news' && item.slug === id)) : null;
    if (kind === 'calendar' && values.seriesScope === 'series') oldItem = demoState.calendar.series.find(s => s.id === (oldItem?.seriesId || id));
    let value;
    if (kind === 'calendar') {
      const recordId = id || idFor('event');
      value = { ...oldItem, id: recordId, title: values.title.trim(), ...calendarFormTimes(values), timeZone: oldItem?.timeZone || 'Europe/London', location: values.location.trim(), description: values.description.trim(), category: values.category, image: values.image, externalLink: values.externalLink.trim(), status: values.status,homeService:values.homeService==='true' };
      const model = window.churchRecurrence;
      if (oldItem?.seriesId && values.seriesScope === 'occurrence') {
        const {id: generatedId, seriesId, occurrenceStart, _origin, timeZone, uid, ...changes} = value; stageOccurrence(oldItem, changes);
      } else {
        const rule = model?.read(values);
        if (oldItem?.recurrence || rule) {
          const seriesId = oldItem?.recurrence ? oldItem.id : idFor('series');
          const {id: unusedId, _origin, ...fields} = value; const series = { ...fields, id:seriesId, recurrence:rule };
          if (oldItem?.recurrence) {
            if (!rule && !window.confirm('Replace the entire recurring series with one non-repeating event? All other occurrences will be removed after publishing.')) return;
            const obsolete = (demoState.calendar.exceptions || []).filter(e => e.seriesId === seriesId && (!rule || !model.targetExists(series,e.occurrenceStart)));
            if (obsolete.length && !window.confirm('This rule change would remove '+obsolete.length+' existing date exceptions. Continue?')) return;
            demoState.calendar.exceptions = (demoState.calendar.exceptions || []).filter(e=>!obsolete.includes(e));
            demoState.calendar.series = demoState.calendar.series.filter(s=>s.id!==seriesId);
          } else if (!isNew) {
            if (demoState.calendar.created.some(e=>e.id===recordId)) demoState.calendar.created=demoState.calendar.created.filter(e=>e.id!==recordId);
            else demoState.calendar.deleted.push(recordId); delete demoState.calendar.updated[recordId];
          }
          if(rule) { demoState.calendar.series ||= []; demoState.calendar.series.push(series); }
          else { const {recurrence,...oneOff}=series; demoState.calendar.created.push(oneOff); }
        } else updateRecord('calendar', recordId, value, isNew);
      }
    } else {
      const priorSlug = oldItem?.slug;
      let slug = priorSlug || slugify(values.title);
      const existingSlugs = new Set(listRecords('news').filter(item => item.id !== id && item.slug !== id).map(item => item.slug));
      if (isNew) { let suffix = 2; const stem = slug; while (existingSlugs.has(slug)) slug = `${stem}-${suffix++}`; }
      const recordId = id || slug;
      value = { id: recordId, slug, title: values.title.trim(), excerpt: values.summary.trim(), paragraphs: values.content.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean), category: values.category, date: values.date, expires: values.expires || undefined, dateLabel: dateLabelForArticle(values.date), image: values.image, status: values.status, demo: true };
      updateRecord('news', recordId, value, isNew);
    }
    if (kind !== 'calendar' && !persistDemoState()) return;
    document.querySelector('#admin-dialog').close();
    render({ focus: false });
    if (kind === 'calendar') { calendarStaged('Event saved'); render({ focus: false }); }
    else savedToast('Item saved');
  }
  function previewMarkup(kind, item) {
    const isEvent = kind === 'calendar';
    const image = item.image ? `<img class="admin-preview-image" src="${escAttr(item.image)}" alt="${safe(imageAlt(item.image))}">${images.some(image => image.value === item.image) ? '<p class="admin-image-caption">Illustrative image</p>' : ''}` : '';
    const body = isEvent
      ? `<p><strong>${safe(dateLabel(item.date))} · ${safe(item.allDay ? 'All day' : item.startTime || 'Time not set')}${item.endTime ? `–${safe(item.endTime)}` : ''}</strong></p><p>${safe(item.location)}</p><p>${safe(item.description)}</p>${item.externalLink ? `<p><a href="${escAttr(item.externalLink)}" target="_blank" rel="noopener noreferrer">Open event link ↗</a></p>` : ''}`
      : `${item.demo ? '<p class="admin-demo-caption">Illustration ARTICLE · FICTIONAL CONTENT</p>' : ''}<p>${safe(item.summary)}</p>${item.content.split(/\n\s*\n/).filter(Boolean).map(paragraph => `<p>${safe(paragraph)}</p>`).join('')}`;
    return `<div class="admin-dialog-head"><div><p class="admin-kicker">PREVIEW ONLY · ${isEvent ? 'CALENDAR EVENT' : 'NEWS ARTICLE'}</p><h2 id="admin-dialog-title">${safe(item.title)}</h2><p>${safe(item.category)} · ${safe(dateLabel(item.date))} · ${item.status === 'draft' ? 'Draft preview' : 'Preview status'}</p></div></div><article class="admin-preview-card">${image}${!isEvent && item.demo ? '<p class="admin-demo-caption">Illustration — this local preview is not a published church announcement.</p>' : ''}<h3>${safe(item.title)}</h3>${body}</article>`;
  }
  function previewRecord(kind, value) {
    const isEvent = kind === 'calendar';
    const item = isEvent ? eventFields(value) : articleFields(value);
    const dialog = document.querySelector('#admin-dialog');
    dialog.innerHTML = `<div class="admin-dialog-inner"><div class="admin-preview-close"><button type="button" class="admin-icon-button" data-action="close-dialog" aria-label="Close preview">×</button></div>${previewMarkup(kind, item)}<div class="admin-form-actions"><button type="button" class="admin-button secondary" data-action="close-dialog">Close preview</button></div></div>`;
    if (!dialog.open) dialog.showModal();
  }
  function recurringPreviewMarkup(values) {
    const details = window.churchRecurrence?.previewDetails(values);
    if (!details) return '';
    return '<section class="admin-preview-card" aria-label="Recurring event"><p class="admin-kicker">RECURRING EVENT</p><h3>Repeats</h3><p>'+safe(details.pattern)+'</p><p>'+safe(details.time)+' · Europe/London</p><p>'+safe(details.ending)+'</p><h3>Next occurrences</h3>'+(details.dates.length?'<ol>'+details.dates.map(date=>'<li>'+safe(date)+'</li>').join('')+'</ol>':'<p>No scheduled dates remain.</p>')+'</section>';
  }
  function previewFromForm() {
    const form = document.querySelector('#admin-editor-form');
    if (!validateForm(form)) return;
    const data = readForm(form);
    const item = data.kind === 'calendar'
      ? { ...data, id: data.id || 'preview', ...calendarFormTimes(data) }
      : { ...data, id: data.id || 'preview', slug: slugify(data.title), excerpt: data.summary, paragraphs: data.content.split(/\n\s*\n/).filter(Boolean), dateLabel: dateLabelForArticle(data.date), demo: true };
    const preview = document.createElement('section');
    preview.className = 'admin-inline-preview';
    preview.innerHTML = `${previewMarkup(data.kind, data.kind === 'calendar' ? eventFields(item) : articleFields(item))}${data.kind === 'calendar' ? recurringPreviewMarkup(data) : ''}<div class="admin-form-actions"><button type="button" class="admin-button secondary" data-action="back-to-editor">Back to editing</button></div>`;
    form.hidden = true;
    document.querySelector('#admin-dialog').append(preview);
  }
  function toggleStatus(kind, id) {
    if (kind === 'calendar' && !calendarCanEdit()) return;
    const item = listRecords(kind).find(record => record.id === id || (kind === 'news' && record.slug === id));
    if (!item) return;
    const next = { ...item, status: item.status === 'draft' ? 'published' : 'draft' };
    if (kind === 'calendar' && item.seriesId) { stageOccurrence(item, {status:next.status}); calendarStaged('Occurrence status changed'); render({focus:false}); return; }
    updateRecord(kind, id, next, false);
    if (kind !== 'calendar' && !persistDemoState()) return;
    render({ focus: false });
    if (kind === 'calendar') { calendarStaged('Event status changed'); render({ focus: false }); }
    else savedToast(next.status === 'draft' ? 'Moved to draft' : 'Published in this preview');
  }
  function deleteRecord(kind, id) {
    if (kind === 'calendar' && !calendarCanEdit()) return;
    const item = listRecords(kind).find(record => record.id === id || (kind === 'news' && record.slug === id));
    if (!item) return;
    if (kind === 'calendar' && item.seriesId) return chooseSeriesScope(item, 'delete');
    const dialog = document.querySelector('#admin-dialog');
    dialog.innerHTML = `<div class="admin-dialog-inner"><div class="admin-dialog-head"><div><p class="admin-kicker">${kind === 'calendar' ? 'CALENDAR · PREVIEW WEBSITE' : 'DEVELOPMENT DEMO · PREVIEW ONLY'}</p><h2 id="admin-dialog-title">Remove this ${kind === 'calendar' ? 'event' : 'article'}?</h2><p>${safe(item.title)}</p></div><button type="button" class="admin-icon-button" data-action="close-dialog" aria-label="Cancel removal">×</button></div><div class="admin-section-note">${kind === 'calendar' ? 'This stages an event removal. Choose Publish changes from Calendar to remove it from the shared website.' : 'This removes the item from this browser tab’s preview only. It will not change the repository or the shared public website.'}</div><div class="admin-form-actions"><button type="button" class="admin-button secondary" data-action="close-dialog">Keep item</button><button type="button" class="admin-button danger" data-action="confirm-delete" data-kind="${kind}" data-id="${escAttr(id)}">${kind === 'calendar' ? 'Stage removal' : 'Remove from preview'}</button></div></div>`;
    dialog.showModal();
  }
  function removeRecordFromPreview(kind, id) {
    if (kind === 'calendar' && !calendarCanEdit()) return;
    const collection = demoState[kind];
    if (collection.created.some(entry => entry.id === id)) collection.created = collection.created.filter(entry => entry.id !== id);
    else if (!collection.deleted.includes(id)) collection.deleted.push(id);
    delete collection.updated[id];
    if (kind !== 'calendar' && !persistDemoState()) return;
    if (kind === 'calendar') calendarStaged('Event removal staged');
    render({ focus: false });
    if (kind !== 'calendar') savedToast('Item removed from this preview');
  }
  function resetDemo() {
    const dialog = document.querySelector('#admin-dialog');
    dialog.innerHTML = `<div class="admin-dialog-inner"><div class="admin-dialog-head"><div><p class="admin-kicker">DEVELOPMENT DEMO · PREVIEW ONLY</p><h2 id="admin-dialog-title">Clear this tab’s demo changes?</h2></div><button type="button" class="admin-icon-button" data-action="close-dialog" aria-label="Cancel clearing demo changes">×</button></div><div class="admin-section-note">This resets News demo changes made in this tab. Calendar and staged Contacts changes are preserved. Repository files and the public website will not be changed.</div><div class="admin-form-actions"><button type="button" class="admin-button secondary" data-action="close-dialog">Keep changes</button><button type="button" class="admin-button danger" data-action="confirm-reset">Clear demo changes</button></div></div>`;
    dialog.showModal();
  }
  function resetDemoState() {
    demoState = { ...initialState(), calendar: demoState.calendar, contacts: demoState.contacts };
    try { sessionStorage.removeItem(stateKey); }
    catch { /* State resets for the current page even if the browser blocks session storage. */ }
    render({ focus: false });
    showToast('This tab’s preview changes have been cleared. Repository content is unchanged.');
  }
  function filterCards(input) {
    const target = document.querySelector(input.id === 'calendar-filter' ? '#calendar-records' : '#news-records');
    if (!target) return;
    const query = input.value.trim().toLowerCase();
    let shown = 0;
    target.querySelectorAll('[data-record-card]').forEach(card => {
      const visible = !query || card.dataset.search.includes(query);
      card.hidden = !visible;
      if (visible) shown++;
    });
    const count = input.closest('.admin-list-toolbar')?.querySelector('span');
    if (count) count.textContent = `${shown} item${shown === 1 ? '' : 's'} shown`;
  }

  /* Legacy navigation construction retained below for source reference only. */
  const legacyNavigation = `${sections.map(([id, icon, label]) => `<button type="button" data-view="${id}" class="${id === 'dashboard' ? 'is-active' : ''}"><span aria-hidden="true">${icon}</span>${safe(label)}</button>`).join('')}<button type="button" data-view="${workflowView}"><span aria-hidden="true">◇</span>How publishing works</button>`;
  nav.innerHTML=window.AdminShell?.navigation()||'';
  window.addEventListener('admin-access-change',()=>render({focus:false}));
  nav.addEventListener('click', event => {
    const button = event.target.closest('[data-view]');
    if (!button) return;
    location.hash = button.dataset.view;
    sidebar.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open administration menu');
  });
  let previousView = currentView();
  window.addEventListener('hashchange', () => {
    const view = currentView();
    if (view === 'calendar' && previousView !== view) void loadGoogleSyncStatus();
    previousView = view;
    render();
  });
  window.addEventListener('admin-feedback-ready',()=>{if(currentView()==='feedback')render();});
  root.addEventListener('click', event => {
    const go = event.target.closest('[data-go]');
    if (go) { location.hash = go.dataset.go; return; }
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action, kind, id } = button.dataset;
    if (kind === 'news' && ['toggle-status','delete','reset-demo'].includes(action)) return;
    if (action === 'reload-contacts') { void loadSharedContacts(); return; }
    if (action === 'publish-contacts') { void publishContacts(); return; }
    if (action === 'toggle-pcc-status') { changeContactStatus(id, 'pcc'); return; }
    if (action === 'reload-news') { void loadSharedNews(); return; }
    if (action === 'edit-calendar-series') { if (calendarCanEdit()) openEditor('calendar',id,'series'); return; }
    if (action === 'delete-calendar-series') {
      if (calendarCanEdit() && window.confirm('Delete the entire recurring series and its date exceptions? This remains staged until Publish changes.')) {
        demoState.calendar.series=demoState.calendar.series.filter(s=>s.id!==id);demoState.calendar.exceptions=demoState.calendar.exceptions.filter(e=>e.seriesId!==id);calendarStaged('Series deletion staged');render({focus:false});
      } return;
    }
    if (action === 'restore-calendar-occurrence') { if (calendarCanEdit()) {demoState.calendar.exceptions=demoState.calendar.exceptions.filter(e=>e.seriesId!==id||e.occurrenceStart!==button.dataset.start);calendarStaged('Occurrence restored');render({focus:false});} return; }
    if (action === 'google-check' || action === 'google-apply') { void googleSyncAction(action === 'google-apply'); return; }
    if (action === 'switch-calendar-mode') { void switchCalendarMode(); return; }
    if (action === 'reload-calendar') { void loadSharedCalendar(); return; }
    if (action === 'publish-calendar' || action === 'publish-calendar-pending') { void publishCalendar(); return; }
    if (action === 'add-contact') { openContactEditor('', button.dataset.section || ''); return; }
    if (action === 'edit-contact') { openContactEditor(id); return; }
    if (action === 'toggle-contact-status') { changeContactStatus(id); return; }
    if (action === 'delete-contact') { confirmContactDelete(id); return; }
    if (action === 'add-pcc') { openPccEditor(); return; }
    if (action === 'edit-pcc') { openPccEditor(id); return; }
    if (action === 'delete-pcc') { confirmContactDelete(id, 'pcc'); return; }
    if (action === 'move-pcc') { reorderPcc(id, button.dataset.direction); return; }
    if (action === 'download-contacts') { downloadContactsSource(); return; }
    if (action === 'add' || action === 'edit') openEditor(kind, action === 'edit' ? id : '');
    else if (action === 'preview') {
      const item = listRecords(kind).find(record => record.id === id || (kind === 'news' && record.slug === id));
      if (item) previewRecord(kind, item);
    } else if (action === 'toggle-status') toggleStatus(kind, id);
    else if (action === 'delete') deleteRecord(kind, id);
    else if (action === 'reset-demo') resetDemo();
  });
  root.addEventListener('input', event => { if (event.target.matches('#calendar-filter,#news-filter')) filterCards(event.target); });
  root.addEventListener('input', event => {
    if (!event.target.matches('#page-filter,#document-filter')) return;
    const container = event.target.id === 'page-filter' ? '#page-records' : '.admin-document-grid';
    const query = event.target.value.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll(`${container} [data-managed-card]`).forEach(card => {
      card.hidden = query && !card.dataset.search.includes(query);
      if (!card.hidden) shown++;
    });
    const count = event.target.closest('.admin-list-toolbar')?.querySelector('span');
    if (count) count.textContent = `${shown} item${shown === 1 ? '' : 's'} shown`;
  });
  document.querySelector('#admin-dialog').addEventListener('cancel', event => { if (sharedNews.busy) event.preventDefault(); });
  document.querySelector('#admin-dialog').addEventListener('click', event => {
    if (event.target.closest('[data-action="close-dialog"]')) { if (!sharedNews.busy) document.querySelector('#admin-dialog').close(); }
    else if (event.target.closest('[data-action="publish-news"]')) void publishNewsForm();
    else if (event.target.closest('[data-action="preview-form"]')) previewFromForm();
    else if (event.target.closest('[data-action="back-to-editor"]')) {
      document.querySelector('.admin-inline-preview')?.remove();
      const form = document.querySelector('#admin-editor-form');
      form.hidden = false;
      form.querySelector('input:not([type="hidden"]),textarea,select')?.focus();
    } else if (event.target.closest('[data-action="confirm-delete"]')) {
      const { kind, id } = event.target.closest('[data-action="confirm-delete"]').dataset;
      document.querySelector('#admin-dialog').close();
      removeRecordFromPreview(kind, id);
    } else if (event.target.closest('[data-action="confirm-contact-delete"]')) {
      const { kind, id } = event.target.closest('[data-action="confirm-contact-delete"]').dataset;
      document.querySelector('#admin-dialog').close();
      deleteContactFromPreview(id, kind);
    } else if (event.target.closest('[data-action="confirm-reset"]')) {
      document.querySelector('#admin-dialog').close();
      resetDemoState();
    }
  });
  demoState = readDemoState();
  Promise.all([
    fetch('../events.json').then(response => { if (!response.ok) throw new Error('The generated calendar is unavailable.'); return response.json(); }),
    fetch('../news-data.json').then(response => { if (!response.ok) throw new Error('The published news list is unavailable.'); return response.json(); }),
    Promise.resolve({articles:[]}),
    fetch('./contacts-data.json').then(response => { if (!response.ok) throw new Error('The generated contact source is unavailable.'); return response.json(); }),
    fetch('../search-index.json').then(response => { if (!response.ok) throw new Error('The public page list is unavailable.'); return response.json(); }),
    fetch('../content-pages.json').then(response => { if (!response.ok) throw new Error('The managed page list is unavailable.'); return response.json(); }),
    fetch('./documents-data.json').then(response => { if (!response.ok) throw new Error('The document list is unavailable.'); return response.json(); })
  ]).then(([calendar, news, newsSamples, contacts, pages, managedPages, documents]) => {
    baseEvents = calendar.items || [];
    if (!sharedNews.loaded) baseArticles = [
      ...(news.articles || []).map((article, index) => ({ ...article, id: article.slug, image: article.image || images[(index + 1) % images.length].value, demo: article.demo === true })),
      ...(newsSamples.articles || []).map((article, index) => ({ ...article, id: article.slug, image: article.image || images[(index + 1) % images.length].value, demo: true }))
    ];
    if (!sharedContacts.loaded) baseContacts = contacts || { sections: [], contacts: [], pccMembers: [] };
    basePages = Array.isArray(pages) ? pages : (pages.pages || []);
    contentManagedSlugs = new Set((managedPages.pages || []).map(page => page.slug));
    documentGroups = Array.isArray(documents) ? documents : [];
    recordsReady = true;
    root.setAttribute('aria-busy', 'false');
    render({ focus: false });
  }).catch(error => {
    console.error(error);
    recordsReady = true;
    root.setAttribute('aria-busy', 'false');
    render({focus:false});
  });
})();
