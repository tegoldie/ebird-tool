/* Day-only All Birds UI. Install after unified_cards.js and before night-mode.js. */
'use strict';
const allSpeciesScores = new Map();
let hotspotPreviews;
async function loadHotspotPreviews() {
  try {
    hotspotPreviews=await fetchJson('data/hotspot-previews.json?v=50c2e209e3a3');
  } catch (error) {
    console.warn('Hotspot photo previews could not be loaded.',error);
  }
}
function isAllBirds() { return document.body.dataset.mode !== 'night' && state.birdMode === 'all'; }
function speciesScoreName() { return isAllBirds() ? 'Expected species' : 'Total rarity points'; }
function siteScore(site) { return isAllBirds() ? allSpeciesScores.get(site.id)[0] : site.score; }
function siteScoreMonths(site) { return isAllBirds() ? allSpeciesScores.get(site.id).slice(1) : site.monthly; }
const tierColors = ['#E9B83A', '#3B1F33', '#B4513A', '#FFFFFF'];
const tierRadii = [8, 7, 6, 5];
const tierSwatchSizes = [13, 11, 9, 8];
function legendSwatches(bands) {
  return bands.map(({label},index) => `<div class="legend-row"><span class="swatch" style="--tier-color:${tierColors[index]};--tier-size:${tierSwatchSizes[index]}px" aria-hidden="true"></span>${esc(label)}</div>`).join('');
}
const rarityBands = [
  {minimum: 5, label: 'Excellent'}, {minimum: 3.5, label: 'Good'},
  {minimum: 2, label: 'Fair'}, {minimum: -Infinity, label: 'Quiet'}
];
const expectedBands = [
  {minimum: 30, label: '30 or more'}, {minimum: 25, label: '25 to under 30'},
  {minimum: 20, label: '20 to under 25'}, {minimum: -Infinity, label: 'Under 20'}
];
const probabilityBands = [
  {minimum: .5, label: '50%+'}, {minimum: .3, label: '30%–50%'},
  {minimum: .1, label: '10%–30%'}, {minimum: -Infinity, label: '<10%'}
];
function scoreBands() { return isAllBirds() ? expectedBands : rarityBands; }
function scoreQualifies(value) { return value >= scoreBands()[1].minimum; }
function tierIndex(value, bands) { return bands.findIndex(band => value >= band.minimum); }
const hotspotWarnings = new Map([
  ['restricted access', 'Restricted access'],
  ['no public access', 'No public access']
]);
const singleObserverFlag = 'all checklists submitted by one observer';
function hotspotIdentity(site) {
  const warnings = new Set();
  const name = site.name.replace(/\s*\((restricted access|no public access)\b([^()]*)\)/gi,
    (_, label, note) => {
      warnings.add(hotspotWarnings.get(label.toLowerCase()));
      const detail = note.replace(/^\s*[-–—,:]+\s*/, '').trim();
      return detail ? ` (${detail})` : '';
    }).replace(/\s*\((?:general (?:area|location)\s*[-–—,:]+\s*)?please use (?:a )?more (?:precise|specific) location(?: if possible)?\)/gi, () => {
      warnings.add('Vague location');
      return '';
    }).trim();
  if (Number.isFinite(site.checklists) && site.checklists <= 20) warnings.add('Limited data');
  if (site.flags?.includes(singleObserverFlag)) warnings.add('All data from one observer');
  return {name, warnings: [...warnings]};
}
function reportWarnings(labels) {
  return labels.filter(label => !/^all records at this hotspot were made\b/i.test(label))
    .map(label => `<span class="badge badge-orange report-warning">${esc(label)}</span>`).join('');
}
const reportChevron = '<svg class="report-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function reportIdentity(site,{sticky=false,monthControl='',score,preview=''}={}) {
  const name = esc(hotspotIdentity(site).name);
  const band = score === undefined ? tierColors.length - 1 : tierIndex(score, scoreBands());
  const mapAction = state.hotspot && state.selectedSite === site.id ? `Return to ${name} in the hotspot list` : `Show ${name} on map`;
  const marker = `<button class="report-map-marker" type="button" aria-label="${mapAction}" style="--marker-fill:${tierColors[band]};--pin-color:${band === 1 || band === 2 ? '#FFFFFF' : '#231E1A'}" onclick="toggleHotspotOnMap('${site.id}')">${controlIcon('pin')}</button>`;
  const title = sticky ? `<button type="button" data-sticky-name aria-expanded="false" title="${name}">${name}</button>` : name;
  const open = !!state.siteDetails[site.id];
  const chevron = sticky ? '' : `<button class="report-collapse-arrow" type="button" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${name}" onclick="toggleSiteDetails('${site.id}')">${reportChevron}</button>`;
  return `<div class="report-identity">${marker}<h2 class="report-name">${title}</h2>${preview}${chevron}${monthControl}</div>`;
}

function intervalKey() {
  return '<span class="interval-key"><i class="interval-swatch" aria-hidden="true"></i><button type="button" class="text-button" data-show-uncertainty>80% interval</button></span>';
}

function reportLocationDetails(site,count,label,{countFirst=false,includeInterval=false}={}) {
  const region = esc(regionDisplayName(site.region));
  const ebird = `<a href="https://ebird.org/hotspot/${site.id}" target="_blank" rel="noopener noreferrer">eBird link</a>`;
  const checklist = count == null ? '' : `<span class="report-checklist-count">${count.toLocaleString('en-AU')} ${esc(label)}</span>`;
  const parts = countFirst ? [checklist,region,ebird] : [region,checklist,ebird];
  if(includeInterval)parts.unshift(intervalKey());
  const metadata = parts.filter(Boolean).map(part => `<span>${part}</span>`).join(' <span aria-hidden="true">·</span> ');
  return `<div class="site-meta report-location-details"><span class="report-location-meta">${metadata}</span></div>`;
}
const controlIcons = {
  map:'<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14m6-12v14"/>',
  month:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4 4"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>'
};
function controlIcon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${controlIcons[name]}</svg>`;
}
let syncReportHeadings;
async function loadAllSpeciesScores() {
  const data = await fetchJson('data/all-species-scores.json');
  if (data.version !== 1 || !data.scores) throw new Error('Invalid expected species data');
  for (const site of sites) {
    const values = data.scores[site.id];
    if (!Array.isArray(values) || values.length !== 13 || !values.every(x => Number.isFinite(x) && x >= 0)) {
      throw new Error(`Missing expected species data for ${site.id}`);
    }
    allSpeciesScores.set(site.id, values);
  }
}

function initPopup(control, trigger, options, {alignRight=false}={}) {
  const items=()=>[...options.querySelectorAll('button:not([hidden]):not(:disabled),a:not([hidden])')];
  function position() {
    const anchor=trigger.getBoundingClientRect();
    const windowWidth=document.documentElement.clientWidth;
    const width=options.offsetWidth;
    const left=alignRight?anchor.right-width:anchor.left;
    options.style.left=Math.max(8,Math.min(left,windowWidth-width-8))+'px';
    const below=innerHeight-anchor.bottom-14;
    const above=anchor.top-14;
    const openAbove=below<145&&above>below;
    options.style.top=openAbove?'auto':anchor.bottom+6+'px';
    options.style.bottom=openAbove?innerHeight-anchor.top+6+'px':'auto';
    options.style.maxHeight=Math.max(40,openAbove?above:below)+'px';
  }
  function close(restoreFocus=false) {
    options.hidden=true;
    trigger.setAttribute('aria-expanded','false');
    if(restoreFocus)trigger.focus({preventScroll:true});
  }
  function open() {
    options.hidden=false;
    trigger.setAttribute('aria-expanded','true');
    position();
    const item=options.querySelector('[aria-pressed="true"]:not([hidden])')||items()[0];
    if(!item)return;
    item.focus({preventScroll:true});
    item.scrollIntoView({block:'nearest'});
  }
  trigger.addEventListener('click',()=>options.hidden?open():close(true));
  control.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!options.hidden){
      event.preventDefault();
      close(true);
    }else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      if(options.hidden && event.target!==trigger)return;
      event.preventDefault();
      if(options.hidden){open();return;}
      const choices=items();
      const step=event.key==='ArrowDown'?1:-1;
      const next=(choices.indexOf(document.activeElement)+step+choices.length)%choices.length;
      choices[next]?.focus();
    }
  });
  control.addEventListener('focusout',event=>{
    if(!control.contains(event.relatedTarget))close();
  });
  document.addEventListener('pointerdown',event=>{
    if(!options.hidden&&!control.contains(event.target))close();
  });
  window.addEventListener('resize',()=>{if(!options.hidden)position()});
  window.addEventListener('scroll',()=>{if(!options.hidden)position()},{passive:true});
  return {close};
}

function initTitleMenu() {
  const button=qs('#titleMenuButton'), options=qs('#titleMenuOptions');
  const popup=initPopup(qs('#titleMenu'),button,options,{alignRight:true});
  options.addEventListener('click',event=>{
    if(event.target.closest('a,button'))popup.close(options.contains(document.activeElement));
  });
}

function initReportPicker(id,label,items,valueOf,displayText,choose,allowReselect=false) {
  const control=qs('#'+id+'Picker');
  control.classList.add('report-select-picker');
  control.innerHTML=`<button type="button" id="${id}Button" class="report-select-button" aria-expanded="false" aria-controls="${id}Options"><span></span></button><span id="${id}Options" class="site-popup report-select-options" role="group" aria-label="${label}" hidden>${items.map(({value,text})=>`<button type="button" value="${esc(value)}">${esc(text)}</button>`).join('')}</span>`;
  const trigger=control.firstElementChild, options=control.lastElementChild;
  const buttons=[...options.querySelectorAll('button')];
  const popup=initPopup(control,trigger,options);
  options.addEventListener('click',event=>{
    const option=event.target.closest('button');
    if(!option)return;
    popup.close(true);
    if(allowReselect||option.value!==valueOf())choose(option.value);
  });
  return {
    trigger, buttons,
    sync(){
      const value=valueOf();
      for(const button of buttons)button.setAttribute('aria-pressed',String(button.value===value));
      const text=displayText(value,items.find(item=>item.value===value)?.text||'');
      trigger.firstElementChild.textContent=text;
      trigger.setAttribute('aria-label',label+': '+text);
    }
  };
}

(() => {
  const original = {initControls, syncControls, applyHashState, syncHash, monthScore, peakMonth,
    card, toggleSiteDetails};
  let supportingCardScrollSpacer;
  const reportPickers = [];
  const INITIAL_ROWS = 5;
  const BATCH_ROWS = 8;
  const CARD_THRESHOLD = .1;
  const supportingSelections = new Map();
  const day = () => document.body.dataset.mode !== 'night';
  const batchKey = id => `${state.birdMode}:${id}`;
  function records() {
    state.cardBatches ||= {};
    state.cardShown ||= {};
    state.reportDisclosures ||= {};
  }
  function probability(sp, month) { return month && sp.monthly ? sp.monthly[month - 1] : sp.overallProb; }
  function speciesRow(sp, month, focal) {
    const prob = probability(sp, month);
    return {sp, prob, contrib:month && sp.monthly ? prob * sp.rarity : sp.contribution,
      focal:sp.name === focal?.name};
  }
  function reportRows(site, view) {
    const all = isAllBirds();
    const main = [], supporting = [];
    for (const sp of site.species) {
      const row = speciesRow(sp, view.month, view.speciesView?.sp);
      const annual = all ? sp.overallProb : sp.contribution;
      const monthlyWeight = all ? 1 : sp.rarity;
      if (row.focal || annual > CARD_THRESHOLD || sp.monthly?.some(prob => prob * monthlyWeight > CARD_THRESHOLD)) {
        main.push(row);
      } else {
        supporting.push(row);
      }
    }
    const annual = ({sp}) => all ? sp.overallProb : sp.contribution;
    main.sort((a,b) => Number(b.focal)-Number(a.focal) || annual(b)-annual(a)
      || a.sp.name.localeCompare(b.sp.name));
    supporting.sort((a,b) => b.prob-a.prob || a.sp.name.localeCompare(b.sp.name));
    return {main, supporting};
  }
  function supportingContent(site, rows) {
    const selected = supportingSelections.get(site.id);
    return `<div class="chip-wrap">${rows.map(row => `<button type="button" class="species-chip" data-supporting-species="${esc(row.sp.name)}" aria-pressed="${row.sp.name === selected}">${esc(row.sp.name)} <b>${fmtPct(row.prob)}</b></button>`).join('') || '<span class="empty">None.</span>'}</div><p class="section-foot">Select a species to see its card.</p>`;
  }
  function speciesListHeading() {
    return `<div class="species-list-heading"><h3>Species ordered by <button type="button" class="text-button" data-show-rarity>rarity points</button></h3>${intervalKey()}</div>`;
  }
  function setSupportingCard(detail, name) {
    const id = detail.dataset.supportingSite;
    const article = detail.closest('.day-report');
    const grid = article.querySelector('.species-grid');
    if (name) {
      const site = sites.find(site => site.id === id), view = siteDisplayView(site);
      const row = reportRows(site, view).supporting.find(row => row.sp.name === name);
      if (!row) return;
      supportingCardScrollSpacer?.remove();
      supportingCardScrollSpacer = null;
      grid.querySelector('[data-supporting-card]')?.remove();
      supportingSelections.set(id, name);
      grid.insertAdjacentHTML('beforeend', card({...row, supporting:true}, view.month, site));
      const openedCard = grid.lastElementChild;
      restoreDisclosures(openedCard);
      requestAnimationFrame(() => {
        if (openedCard.isConnected) {
          const stickyHeader = openedCard.closest('.day-report')?.querySelector('.report-sticky');
          const topOffset = stickyHeader && getComputedStyle(stickyHeader).position === 'sticky'
            ? stickyHeader.offsetHeight + filterHeight + 12 : filterHeight + 12;
          openedCard.style.scrollMarginTop = `${topOffset}px`;
          const root = document.documentElement;
          const targetScrollTop = window.scrollY + openedCard.getBoundingClientRect().top - topOffset;
          const maxScrollTop = Math.max(0, root.scrollHeight - window.innerHeight);
          const extraScroll = Math.ceil(targetScrollTop - maxScrollTop);
          if (extraScroll > 0) {
            // At the end of the page, start alignment can be clamped before
            // the card reaches its position below the sticky header.
            supportingCardScrollSpacer = document.createElement('div');
            supportingCardScrollSpacer.setAttribute('aria-hidden', 'true');
            supportingCardScrollSpacer.style.cssText = `height:${extraScroll + 8}px;pointer-events:none`;
            els.reports.append(supportingCardScrollSpacer);
          }
          openedCard.scrollIntoView({behavior:'smooth',block:'start'});
        }
      });
    } else {
      supportingCardScrollSpacer?.remove();
      supportingCardScrollSpacer = null;
      grid.querySelector('[data-supporting-card]')?.remove();
      supportingSelections.delete(id);
    }
    for (const chip of detail.querySelectorAll('[data-supporting-species]')) {
      chip.setAttribute('aria-pressed', String(chip.dataset.supportingSpecies === supportingSelections.get(id)));
    }
  }
  function columnCount(grid) {
    const columns = getComputedStyle(grid).gridTemplateColumns;
    return columns && columns !== 'none' ? Math.max(1,columns.split(/\s+/).length) : 1;
  }
  function restoreDisclosures(container) {
    container.querySelectorAll('details[data-species-key]').forEach(detail => {
      detail.open = !!state.reportDisclosures[detail.dataset.speciesKey];
    });
  }
  function fillGrid(article, {clicked=false}={}) {
    if (!day() || !article?.isConnected) return;
    const site = sites.find(s => s.id === article.dataset.reportId);
    const grid = article.querySelector('.species-grid');
    if (!site || !grid || !grid.clientWidth) return;
    records();
    const key = batchKey(site.id), view = siteDisplayView(site), {main:rows} = reportRows(site,view);
    const target = Math.min(rows.length, Math.max(state.cardShown[key] || 0,
      (state.cardBatches[key] || INITIAL_ROWS) * columnCount(grid)));
    const supporting = grid.querySelector('[data-supporting-card]');
    const oldCount = grid.children.length - Number(!!supporting);
    if (target > oldCount) {
      const html = rows.slice(oldCount,target).map(r => card(r,view.month,site)).join('');
      if (supporting) supporting.insertAdjacentHTML('beforebegin', html);
      else grid.insertAdjacentHTML('beforeend', html);
    }
    state.cardShown[key] = target;
    // Restore only newly appended cards: resizing an open disclosure must not close it.
    Array.from(grid.children).slice(oldCount,target).forEach(restoreDisclosures);
    const button = article.querySelector('[data-load-more]');
    button.hidden = target >= rows.length;
    if (clicked && button.hidden) grid.children[oldCount]?.querySelector('summary')?.focus({preventScroll:true});
    article.querySelector('.load-status').textContent = clicked ? 'Additional species shown.' : '';
  }
  toggleSiteDetails = function(id) {
    if (day() && state.siteDetails[id]) {
      records();
      const key = batchKey(id);
      delete state.cardBatches[key];
      delete state.cardShown[key];
      supportingSelections.delete(id);
    }
    return original.toggleSiteDetails(id);
  };
  window.showMoreBirds = id => {
    records(); const key = batchKey(id);
    state.cardBatches[key] = (state.cardBatches[key] || INITIAL_ROWS) + BATCH_ROWS;
    fillGrid(els.reports.querySelector(`[data-report-id="${CSS.escape(id)}"]`), {clicked:true});
  };

  function prepareChooseField(input,selection,icon){
    const block=input.closest('.filter-block');
    const control=input.closest('.suggest-wrap');
    block.classList.add('choose-control');
    input.insertAdjacentHTML('beforebegin',controlIcon(icon));
    const suggestions=block.querySelector('.suggestions');
    const restoreSelection=()=>{
      input.value=selection();
      suggestions.classList.add('hidden');
    };
    const selectCurrentValue=()=>{
      if(input.value && input.value===selection())input.select();
    };
    input.addEventListener('focus',selectCurrentValue);
    input.addEventListener('click',selectCurrentValue);
    control.addEventListener('focusout',event=>{
      if(!control.contains(event.relatedTarget))restoreSelection();
    });
    control.addEventListener('keydown',event=>{
      if(event.key!=='Escape')return;
      event.preventDefault();
      input.focus();
      restoreSelection();
      selectCurrentValue();
    });
    return block;
  }

  initControls = function() {
    original.initControls();
    records();
    const grid=qs('.filter-grid');
    prepareChooseField(els.species,()=>state.species,'search');
    prepareChooseField(els.hotspot,()=>state.hotspot,'pin');
    grid.classList.add('main-filter-grid');
    const shortSearch=matchMedia('(max-width:560px)');
    function updateSearchPlaceholders() {
      els.species.placeholder=shortSearch.matches?'Species':'Search species';
      els.hotspot.placeholder=shortSearch.matches?'Hotspots':'Search hotspots';
    }
    shortSearch.addEventListener('change',updateSearchPlaceholders);
    updateSearchPlaceholders();
    initTitleMenu();
    const regionOptions=[{value:'sydney-core',text:'Sydney and surrounds'},{value:'sydney-and-surrounds',text:'All regions'},
      ...individualRegionOptions().map(([value,text])=>({value,text}))];
    reportPickers.push(initReportPicker('reportRegion','Region',regionOptions,
      ()=>state.region==='choose-region'?state.regionChoice:state.region,
      (value,text)=>regionPhrase(value==='sydney-and-surrounds'?'all regions':text).name,
      value=>{
        const single=!['sydney-core','sydney-and-surrounds'].includes(value);
        els.region.value=single?'choose-region':value;
        if(single)els.regionChoice.value=value;
        readAndRender({target:els.region});
      }));
    const monthOptions=[{value:'overall',text:'Average month'},{value:'peak',text:'Best month'},
      ...MONTH_FULL.map((text,index)=>({value:String(index+1),text}))];
    reportPickers.push(initReportPicker('reportMonth','Month',monthOptions,
      ()=>state.sort==='month'?String(state.month):state.sort==='peak'?'peak':'overall',
      (value,text)=>value==='overall'?'an average month':value==='peak'?'the best month':text,
      value=>{
        const namedMonth=value!=='overall' && value!=='peak';
        els.sort.value=namedMonth?'month':value;
        if(namedMonth)els.month.value=value;
        readAndRender({target:els.sort});
      },true));
    els.reports.addEventListener('toggle', event => {
      if (!day() || !event.target.matches('details')) return;
      records(); const detail = event.target;
      if (detail.dataset.speciesKey) state.reportDisclosures[detail.dataset.speciesKey] = detail.open;
      if (detail.dataset.supportingSite) {
        state.reportDisclosures[`more:${detail.dataset.supportingSite}`] = detail.open;
        if (detail.open && !detail.dataset.loaded) {
          const site = sites.find(s => s.id === detail.dataset.supportingSite);
          const {supporting} = reportRows(site, siteDisplayView(site));
          detail.querySelector('.supporting-content').innerHTML = supportingContent(site, supporting);
          detail.dataset.loaded = 'true';
        }
        if (!detail.open && supportingSelections.has(detail.dataset.supportingSite)) setSupportingCard(detail);
      }
    }, true);
    qs('#modeWorkspace').addEventListener('click', event => {
      if (day() && event.target.closest('[data-show-rarity]')) qs('#dayRarityDetails').showModal();
    });
    els.reports.addEventListener('click', event => {
      const uncertainty = day() && event.target.closest('[data-show-uncertainty]');
      if (uncertainty) {
        qs('#dayUncertainty').showModal();
        return;
      }
      const chartMonth = day() && event.target.closest('[data-chart-month]');
      if (chartMonth) {
        const card = chartMonth.closest('article[data-species-key]');
        const report = chartMonth.closest('[data-report-id]');
        const id = report.dataset.reportId, key = card?.dataset.speciesKey;
        const month = Number(chartMonth.dataset.chartMonth);
        if (!month || chartMonth.getAttribute('aria-pressed') === 'true') resetSiteMonth(id);
        else setSiteMonth(id, month);
        const replacement = els.reports.querySelector(`[data-report-id="${CSS.escape(id)}"]`);
        const scope = key ? [...(replacement?.querySelectorAll('article[data-species-key]') || [])].find(item => item.dataset.speciesKey === key) : replacement?.querySelector('.header-monthly-profile');
        scope?.querySelector(`[data-chart-month="${month}"]`)?.focus({preventScroll:true});
        return;
      }
      const chip = day() && event.target.closest('[data-supporting-species]');
      if (chip) {
        const detail = chip.closest('details[data-supporting-site]');
        if (chip.getAttribute('aria-pressed') !== 'true') setSupportingCard(detail, chip.dataset.supportingSpecies);
        return;
      }
      const name = event.target.closest('[data-sticky-name]');
      if (!name) return;
      const full = name.closest('.report-sticky').querySelector('.sticky-full-name');
      full.hidden = !full.hidden; name.setAttribute('aria-expanded',String(!full.hidden));
    });
  };
  window.selectDayBirdMode = function(choice) {
    if (!day() || state.birdMode === choice) return;
    const drafts = {species:els.species.value,hotspot:els.hotspot.value};
    // A scoring change must not cancel a pending species/hotspot selection.
    supportingSelections.clear();
    state.returnedHotspot = null;
    state.birdMode = choice;
    if (thresholdOn()) state.threshold = isAllBirds() ? '25' : '3.5';
    // Keep the user's map viewport; markers and scores still refresh.
    render();
    els.species.value = drafts.species; els.hotspot.value = drafts.hotspot;
    if(typeof renderSpeciesSuggestions==='function')renderSpeciesSuggestions(); if(typeof renderHotspotSuggestions==='function')renderHotspotSuggestions();
  };
  applyHashState = function() {
    original.applyHashState();
    const p = new URLSearchParams(location.hash.slice(1));
    const linkedMode = p.get('birds');
    // Older Rare Birds links encoded the filters but omitted the mode.
    const legacyRare = !linkedMode && (p.get('t') === '3.5' ||
      (p.get('t') === 'off' && p.has('r') && p.has('sort')));
    state.birdMode = linkedMode === 'rare' || legacyRare ? 'rare' : 'all';
    if (state.species) state.threshold = 'off';
    else if (state.threshold !== 'off') state.threshold = isAllBirds() ? '25' : '3.5';
  };
  syncHash = function() {
    original.syncHash(); if (!state.hashReady) return;
    const p = new URLSearchParams(location.hash.slice(1));
    p.set('birds',state.birdMode);
    history.replaceState(null,'',`${location.pathname}${location.search}#${p}`);
  };
  syncControls = function() {
    original.syncControls();
    document.body.dataset.birds=isAllBirds()?'all':'rare';
    if(day() && thresholdOn())state.threshold=isAllBirds()?'25':'3.5';
    reportPickers.forEach(picker=>picker.sync());
    const region=state.region==='choose-region'?els.regionChoice.selectedOptions[0]?.text:
      state.region==='sydney-core'?'Sydney and surrounds':'all regions';
    qs('#reportRegionPreposition').textContent=regionPhrase(region||'all regions').preposition;
    qs('#reportMonthPhrase').hidden=!day();
    if (day()) {
      const label = els.threshold.closest('.best-hotspots');
      const all = isAllBirds();
      label.querySelector('.best-hotspots-text').textContent = all ? 'Show best hotspots only' : 'Show good or excellent only';
      label.querySelector('.best-hotspots-note').hidden = !all;
    }
  };
  monthScore = (site,month) => isAllBirds() ? siteScoreMonths(site)[month-1] : original.monthScore(site,month);
  peakMonth = function(site) {
    if (!isAllBirds()) return original.peakMonth(site);
    const values=siteScoreMonths(site);
    if (Math.max(...values)-Math.min(...values)<1e-12) return null;
    return values.indexOf(Math.max(...values))+1;
  };

  card = function(row,month,site) {
    const html = original.card(row,month,site).replace(/\b(?:rare species )?score contribution/g,'rarity points');
    const all = isAllBirds();
    if (!all && !row.supporting) return html;
    const template = document.createElement('template'); template.innerHTML = html;
    const article = template.content.firstElementChild;
    if (row.supporting) article.setAttribute('data-supporting-card', '');
    if (!all) return article.outerHTML;
    const details = article.querySelector('details');
    article.classList.add('all-birds-card');
    article.querySelector('.detail-row')?.remove();
    if (details?.querySelector('.photo-credit')) details.querySelector('summary').textContent = 'Photo credit';
    else details?.remove();
    return article.outerHTML;
  };

  function monthlyChart(values, average, month, format, label, className) {
    if (values?.length !== 12 || !values.every(Number.isFinite)) return '';
    const peak = Math.max(average, ...values, .01);
    const bars = values.map((value,index) => {
      const selected = month === index + 1, name = MONTH_FULL[index];
      return `<button type="button" class="month-bar" data-chart-month="${index + 1}" aria-pressed="${selected}" aria-label="${name}: ${format(value)}. ${selected ? 'Show Average month' : `Show ${name}`} for this hotspot"><span class="month-tip" role="tooltip">${name} · ${format(value)}</span><span class="month-track"><span style="height:${value/peak*100}%"></span></span><span class="month-letter">${MONTHS[index][0]}</span></button>`;
    }).join('');
    return `<div class="monthly-chart ${className}" role="group" aria-label="${esc(label)}"><div class="month-bars-grid" style="--average-ratio:${average/peak}" data-average="${!month}">${bars}</div><button type="button" class="average-month-button month-bar" data-chart-month="0" aria-pressed="${!month}" aria-label="Average month: ${format(average)}. Show Average month for this hotspot">Avg</button></div>`;
  }
  speciesMonthChart = function(sp,month) {
    return monthlyChart(sp.monthly, sp.overallProb, month, fmtPct, 'Monthly chance on a visit. Choose a month for this hotspot.', 'species-monthly-profile');
  };

  function monthChip(site,view) {
    const label = view.month ? MONTHS[view.month - 1] : 'avg month';
    const options = [`<option value="overall" ${view.month ? '' : 'selected'}>avg month</option>`, ...MONTHS.map((name,index) => `<option value="${index + 1}" ${view.month === index + 1 ? 'selected' : ''}>${name}</option>`)].join('');
    if (!site.hasSeasonality) return `<span class="hotspot-month-static">${label}</span>`;
    return `<span class="hotspot-month-chip"><select class="report-month" aria-label="Hotspot month for ${esc(site.name)}" onchange="setSiteView('${site.id}',this.value)">${options}</select></span>`;
  }
  function headerMonthlyProfile(site,view) {
    return monthlyChart(siteScoreMonths(site), siteScore(site), view.month, fmtScore, `Monthly ${speciesScoreName().toLowerCase()} for ${site.name}`, 'header-monthly-profile');
  }
  function hotspotPhotoPreview(site) {
    const picks=hotspotPreviews?.hotspots[site.id]?.[isAllBirds()?1:0];
    if (!picks?.length) return '';
    const photos=picks.map(index=>speciesImages[hotspotPreviews.taxa[index]]?.src).filter(Boolean);
    if (!photos.length) return '';
    return `<span class="hotspot-photo-preview" aria-hidden="true">${photos.map(src=>`<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`).join('')}</span>`;
  }
  function header(site,view,open) {
    const points = fmtScore(view.score);
    const band = tierIndex(view.score, scoreBands());
    const score = `${isAllBirds() ? `<b>${points} expected species in</b>` : `<b>${rarityBands[band].label}</b><span class="report-rarity-score">${points} total <button type="button" class="text-button" data-show-rarity aria-label="About rarity points">rarity points</button> in</span>`}${monthChip(site,view)}`;
    const target = view.speciesView?.sp;
    const speciesSummary = `<p class="report-target-name">${esc(state.species)}</p><div class="report-score-line report-target-score">${target ? `<span><b>${fmtPct(probability(target,view.month))}</b> chance on a visit in</span>` : '<span>No data for this species</span>'}${monthChip(site,view)}</div>`;
    const identity = hotspotIdentity(site);
    const warnings = reportWarnings([...identity.warnings, ...(site.flags || []).filter(flag => flag !== singleObserverFlag)]);
    return `<header class="day-report-header${open ? ' expanded-day-header' : ''}"><button class="header-toggle-hit" type="button" aria-expanded="${open}" aria-label="${open?'Collapse':'Expand'} ${esc(identity.name)}" onclick="toggleSiteDetails('${site.id}')"></button><div class="day-header-summary">${reportIdentity(site,{score:view.score,preview:open?'':hotspotPhotoPreview(site)})}<div class="day-header-context">${state.species && !open ? speciesSummary : `<div class="report-score-line">${score}</div>`}${warnings?`<div class="day-header-warnings">${warnings}</div>`:''}</div></div>${open?`<div class="day-header-chart">${headerMonthlyProfile(site,view)}</div>${reportLocationDetails(site,view.checklists,view.checklistLabel.toLowerCase(),{includeInterval:isAllBirds()})}`:''}</header>`;
  }
  siteHtml = function(site) {
    records(); const view = siteDisplayView(site), open = !!state.siteDetails[site.id];
    if (!open) return `<article class="site-card day-report" data-report-id="${site.id}">${header(site,view,false)}</article>`;
    const {main:rows, supporting} = reportRows(site,view), key = batchKey(site.id);
    const count = Math.min(rows.length,state.cardShown[key] || INITIAL_ROWS);
    const moreOpen = state.reportDisclosures[`more:${site.id}`];
    const selected = moreOpen && supporting.find(row => row.sp.name === supportingSelections.get(site.id));
    const preview = selected ? card({...selected, supporting:true}, view.month, site) : '';
    return `<article class="site-card site-card-open day-report day-report-open" data-report-id="${site.id}"><div class="report-sticky" aria-hidden="true" inert><div class="sticky-summary">${reportIdentity(site,{sticky:true,monthControl:monthChip(site,view),score:view.score})}</div><div class="sticky-full-name" hidden>${esc(hotspotIdentity(site).name)}</div></div>${header(site,view,true)}${isAllBirds()?'':speciesListHeading()}<div class="day-report-body"><section class="section"><div class="species-grid">${rows.slice(0,count).map(row=>card(row,view.month,site)).join('')}${preview}</div><button class="btn show-more-species" type="button" data-load-more onclick="showMoreBirds('${site.id}')" ${count>=rows.length?'hidden':''}>Show more</button><span class="load-status" role="status" aria-live="polite"></span></section><section class="section supporting-section"><details class="supporting" data-supporting-site="${site.id}" ${moreOpen?'open data-loaded="true"':''}><summary><span class="more-species-label">Other species</span>${reportChevron}</summary><div class="supporting-content">${moreOpen?supportingContent(site,supporting):''}</div></details></section></div></article>`;
  };

  const filterBar = qs('#activeFilterBar');
  const mainControls = qs('.filter-grid');
  const workspace = qs('#modeWorkspace');
  let filterHeight = 0, gridObserver, headerFrame;
  let reportHeaders = [];
  const stickyObserver = new ResizeObserver(entries => entries.forEach(({target}) => {
    target.parentElement.style.setProperty('--sticky-height', `${target.offsetHeight}px`);
  }));
  function measureFilterBar() {
    const height = filterBar.offsetHeight;
    if (height === filterHeight) return;
    filterHeight = height;
    workspace.style.setProperty('--active-filter-height', `${height}px`);
    updateReportHeaders();
  }
  function updateFilterBar() {
    filterBar.hidden = !filterBar.childElementCount || mainControls.getBoundingClientRect().bottom > 0;
    measureFilterBar();
  }
  function queueStickyUpdate() {
    if (headerFrame) return;
    headerFrame = requestAnimationFrame(() => {
      headerFrame = 0;
      updateFilterBar();
      updateReportHeaders();
    });
  }
  window.addEventListener('scroll', queueStickyUpdate, {passive:true});
  window.addEventListener('resize', queueStickyUpdate);
  new ResizeObserver(measureFilterBar).observe(filterBar);
  new ResizeObserver(queueStickyUpdate).observe(mainControls);
  function activeFilterTags() {
    const site = state.hotspot && sites.find(item => item.id === state.selectedSite);
    const tag = (kind,label,value) => `<span class="active-filter-tag">${label ? `<span class="active-filter-kind">${label}</span>` : ''}<strong>${esc(value)}</strong><button type="button" data-clear-filter="${kind}" aria-label="Clear ${kind}">×</button></span>`;
    return (day() && (state.species || site) ? '<span class="active-filter-kind filter-strip-label">Filters</span>' : '')
      + (state.species ? tag('species','Species',state.species) : '')
      + (site ? tag('hotspot',day() ? 'Only this hotspot' : 'Selected hotspot',hotspotIdentity(site).name) : '');
  }
  function renderActiveFilters() {
    const tags = activeFilterTags();
    if (filterBar.dataset.tags !== tags) {
      filterBar.dataset.tags = tags;
      filterBar.innerHTML = tags;
    }
    updateFilterBar();
  }
  function clearFromFilterBar(kind) {
    if (kind === 'species') clearSpecies();
    else clearHotspot();
    const remaining = !filterBar.hidden && filterBar.querySelector('button');
    (remaining || (kind === 'species' ? els.species : els.hotspot)).focus({preventScroll:true});
  }
  filterBar.addEventListener('click', event => {
    const kind = event.target.closest('[data-clear-filter]')?.dataset.clearFilter;
    if (kind) clearFromFilterBar(kind);
  });
  function updateReportHeaders() {
    // A jump from the map to the middle of a long report can skip the point
    // where the ordinary heading intersects the viewport entirely.
    for (const {header,report,sticky} of reportHeaders) {
      const stuck = header.getBoundingClientRect().bottom <= filterHeight && report.getBoundingClientRect().bottom > filterHeight;
      sticky.classList.toggle('is-stuck',stuck);
      sticky.setAttribute('aria-hidden',String(!stuck));
      sticky.inert = !stuck;
    }
  }
  function watchReportHeaders() {
    reportHeaders = [...els.reports.querySelectorAll('.day-report-open')].map(report => ({
      report, header:report.querySelector('.day-report-header .report-identity'), sticky:report.querySelector('.report-sticky')
    }));
    updateReportHeaders();
  }
  syncReportHeadings = function() {
    stickyObserver.disconnect();
    els.reports.querySelectorAll('.sticky-summary').forEach(summary => {
      summary.parentElement.style.setProperty('--sticky-height', `${summary.offsetHeight}px`);
      stickyObserver.observe(summary);
    });
    if (state.returnedHotspot) {
      const note=document.createElement('p');
      note.className='summary-line returned-hotspot-note';
      note.textContent='The hotspot below is outside the current results.';
      els.reports.prepend(note);
    }
    renderActiveFilters();
    watchReportHeaders();
  };
  function watchReports() {
    gridObserver?.disconnect();
    gridObserver = new ResizeObserver(entries => entries.forEach(entry => fillGrid(entry.target.closest('.day-report'))));
    els.reports.querySelectorAll('.day-report-open').forEach(article => {
      gridObserver.observe(article.querySelector('.species-grid'));
      fillGrid(article);
    });
    syncReportHeadings();
  }
  renderReports = function(rows) {
    records();
    els.reports.querySelectorAll('details[data-species-key]').forEach(d => {state.reportDisclosures[d.dataset.speciesKey]=d.open;});
    els.reports.innerHTML = rows.map(site=>siteHtml(site)).join('');
    restoreDisclosures(els.reports); watchReports();
  };
})();
