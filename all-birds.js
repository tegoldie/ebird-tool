/* Day-only All Birds UI. Install after unified_cards.js and before night-mode.js. */
'use strict';
const allSpeciesScores = new Map();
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
  return labels.map(label => `<span class="badge badge-orange report-warning">${esc(label)}</span>`).join('');
}
function reportIdentity(site,{sticky=false,monthControl="",includeWarnings=true}={}) {
  const {name: displayName, warnings: labels} = hotspotIdentity(site);
  const name = esc(displayName);
  const warnings = sticky || !includeWarnings ? '' : reportWarnings(labels);
  return `<div class="report-identity">${sticky?'':`<button class="report-collapse-arrow" type="button" aria-expanded="${!!state.siteDetails[site.id]}" aria-label="${state.siteDetails[site.id]?'Collapse':'Expand'} ${name}" onclick="toggleSiteDetails('${site.id}')"><svg class="report-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`}<h2 class="report-name">${sticky
    ? `<button type="button" data-sticky-name aria-expanded="false" title="${name}">${name}</button>` : name}</h2>${warnings}${monthControl}</div>`;
}

function reportLocationDetails(site,count,label,{countFirst=false}={}) {
  const region = esc(regionDisplayName(site.region));
  const ebird = `<a href="https://ebird.org/hotspot/${site.id}" target="_blank" rel="noopener noreferrer">eBird link</a>`;
  const checklist = count == null ? '' : `<span class="report-checklist-count">${count.toLocaleString('en-AU')} ${esc(label)}</span>`;
  const parts = countFirst ? [checklist,region,ebird] : [region,checklist,ebird];
  const metadata = parts.filter(Boolean).map(part => `<span>${part}</span>`).join(' <span aria-hidden="true">·</span> ');
  return `<div class="site-meta report-location-details">${reportMapLink(site)}<span class="report-location-meta">${metadata}</span></div>`;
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
function reportMapLink(site) {
  return `<a class="report-show-map" href="#mapPanel" onclick="event.preventDefault();showSingleHotspot('${site.id}')">${controlIcon('pin')}<span>Show on map</span></a>`;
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

(() => {
  const original = {initControls, syncControls, applyHashState, syncHash, monthScore, peakMonth,
    card, toggleSiteDetails};
  let bestMonthNote;
  let supportingCardScrollSpacer;
  const reportMonthPickers = [];
  const INITIAL_ROWS = 5;
  const BATCH_ROWS = 8;
  const CARD_THRESHOLD = .1;
  const supportingSelections = new Map();
  const day = () => document.body.dataset.mode !== 'night';
  const batchKey = id => `${state.birdMode || 'rare'}:${id}`;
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
  function thresholdNote() {
    return isAllBirds() ? 'Species with a 10% or more chance on a visit in any month'
      : 'Species with more than 0.1 rarity points in any month';
  }
  function speciesKey() {
    const cutoff = isAllBirds() ? '10% chance' : '0.1 rarity points';
    const rarityLink = isAllBirds() ? '' : ' · <button type="button" class="text-button" data-show-rarity aria-label="Learn more about rarity points">Learn more</button>';
    return `<div class="species-key"><span><i class="interval-swatch" aria-hidden="true"></i>80% interval · <button type="button" class="text-button" data-show-uncertainty aria-label="Learn more about the 80% interval">Learn more</button></span><span><i class="below-cutoff-swatch" aria-hidden="true"></i>Under ${cutoff} in the selected month${rarityLink}</span></div>`;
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

  function initReportMonthPicker(select, control, id, label) {
    select.hidden = true;
    control.classList.add('report-month-picker');
    control.insertAdjacentHTML('beforeend', `<button type="button" id="${id}Button" class="report-month-button" aria-expanded="false" aria-controls="${id}Options">${controlIcon('month')}<span></span></button><div id="${id}Options" class="report-month-options" role="group" aria-label="${label}" hidden>${[...select.options].filter(option => option.value).map(option => `<button type="button" data-report-month="${option.value}">${esc(option.text)}</button>`).join('')}</div>`);
    const trigger = control.querySelector('.report-month-button'), options = control.querySelector('.report-month-options');
    const buttons = [...options.querySelectorAll('button')];
    reportMonthPickers.push({select,trigger,buttons,label});
    function toggle(open, restoreFocus = false) {
      options.hidden = !open;
      trigger.setAttribute('aria-expanded', String(open));
      if (open) buttons.find(button => button.dataset.reportMonth === select.value)?.focus();
      if (restoreFocus) trigger.focus({preventScroll:true});
    }
    trigger.addEventListener('click', () => toggle(options.hidden));
    options.addEventListener('click', event => {
      const choice = event.target.closest('[data-report-month]');
      if (!choice) return;
      const reselecting = choice.dataset.reportMonth === select.value;
      select.value = choice.dataset.reportMonth;
      readAndRender({target:select});
      toggle(false, true);
      if (select === els.sort && !reselecting && state.sort === 'month') qs('#reportCalendarButton').focus({preventScroll:true});
    });
    control.addEventListener('keydown', event => {
      if (options.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        toggle(false, true);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = buttons.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1);
        buttons[(next + buttons.length) % buttons.length].focus();
      }
    });
    control.addEventListener('focusout', event => {
      if (!control.contains(event.relatedTarget)) toggle(false);
    });
    document.addEventListener('pointerdown', event => {
      if (!control.contains(event.target)) toggle(false);
    });
  }

  initControls = function() {
    original.initControls();
    records(); state.birdMode ||= 'rare';
    initReportMonthPicker(els.sort,els.sort.closest('.month-filter-box'),'reportMonth','Report month');
    initReportMonthPicker(els.month,els.month.closest('.control'),'reportCalendar','Choose month');
    const grid = qs('.filter-grid');
    const speciesBlock = prepareChooseField(els.species,()=>state.species,'search');
    const hotspotBlock = prepareChooseField(els.hotspot,()=>state.hotspot,'pin');
    els.region.insertAdjacentHTML('beforebegin',controlIcon('map'));
    els.regionChoice.insertAdjacentHTML('beforebegin',controlIcon('map'));
    grid.append(els.region.closest('.filter-block'),els.sort.closest('.filter-block'),speciesBlock,hotspotBlock);
    grid.classList.add('main-filter-grid');
    bestMonthNote=document.createElement('p');bestMonthNote.id='bestMonthNote';bestMonthNote.className='best-month-note';bestMonthNote.hidden=true;
    els.sort.closest('.month-filter-box').after(bestMonthNote);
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
    els.reports.addEventListener('click', event => {
      const clear = day() && event.target.closest('[data-clear-filter]');
      if (clear) return clearFromFilterBar(clear.dataset.clearFilter);
      const uncertainty = day() && event.target.closest('[data-show-uncertainty]');
      if (uncertainty) {
        qs('#dayUncertainty').showModal();
        return;
      }
      if (day() && event.target.closest('[data-show-rarity]')) {
        const dialog = qs('#dayRarityDetails');
        dialog.querySelector('.rarity-dialog-content').replaceChildren(qs('#rare-details .technical-section-body').cloneNode(true));
        dialog.showModal();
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
    state.birdMode = p.get('birds') === 'all' ? 'all' : 'rare';
    if (state.species) state.threshold = 'off';
    else if (state.threshold !== 'off') state.threshold = isAllBirds() ? '25' : '3.5';
  };
  syncHash = function() {
    original.syncHash(); if (!state.hashReady) return;
    const p = new URLSearchParams(location.hash.slice(1));
    if (isAllBirds()) p.set('birds','all'); else p.delete('birds');
    history.replaceState(null,'',`${location.pathname}${location.search}#${p}`);
  };
  syncControls = function() {
    original.syncControls();
    if (!bestMonthNote) return;
    document.body.dataset.birds = isAllBirds() ? 'all' : 'rare';
    bestMonthNote.hidden=!day() || state.sort!=='peak';
    bestMonthNote.textContent=state.species ? 'Each hotspot is shown in its best month for this species' : 'Each hotspot is shown in its own best month';
    if (day() && thresholdOn()) state.threshold = isAllBirds() ? '25' : '3.5';
    if (day()) {
      for (const {select,trigger,buttons,label} of reportMonthPickers) {
        const value = select.selectedOptions[0]?.text || 'Average month';
        trigger.querySelector('span').textContent = value;
        trigger.setAttribute('aria-label', `${label}: ${value}`);
        buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.reportMonth === select.value)));
      }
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
    const belowThreshold = !row.focal && (all ? row.prob : row.contrib) < CARD_THRESHOLD;
    if (!all && !belowThreshold && !row.supporting) return html;
    const template = document.createElement('template'); template.innerHTML = html;
    const article = template.content.firstElementChild;
    if (belowThreshold) article.classList.add('species-card-below-threshold');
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
  function header(site,view,open) {
    const points = fmtScore(view.score);
    const band = tierIndex(view.score, scoreBands());
    const score = `<span class="report-tier-dot" style="--tier-color:${tierColors[band]}" aria-hidden="true"></span>${isAllBirds() ? `<b>${points} expected species in</b>` : `<b>${rarityBands[band].label}</b><span>${points} total rarity points in</span>`}${monthChip(site,view)}`;
    const target = view.speciesView?.sp;
    const speciesSummary = `<p class="report-target-name">${esc(state.species)}</p><div class="report-score-line report-target-score">${target ? `<span><b>${fmtPct(probability(target,view.month))}</b> chance on a visit in</span>` : '<span>No data for this species</span>'}${monthChip(site,view)}</div>`;
    const identity = hotspotIdentity(site);
    const warnings = reportWarnings([...identity.warnings, ...(site.flags || []).filter(flag => flag !== singleObserverFlag)]);
    return `<header class="day-report-header${open ? ' expanded-day-header' : ''}"><button class="header-toggle-hit" type="button" aria-expanded="${open}" aria-label="${open?'Collapse':'Expand'} ${esc(identity.name)}" onclick="toggleSiteDetails('${site.id}')"></button><div class="day-header-summary">${reportIdentity(site,{includeWarnings:false})}<div class="day-header-context">${state.species && !open ? speciesSummary : `<div class="report-score-line">${score}</div>`}${warnings?`<div class="day-header-warnings">${warnings}</div>`:''}</div></div>${open?`<div class="day-header-chart">${headerMonthlyProfile(site,view)}</div>${reportLocationDetails(site,view.checklists,view.checklistLabel.toLowerCase())}`:''}</header>`;
  }
  siteHtml = function(site) {
    records(); const view = siteDisplayView(site), open = !!state.siteDetails[site.id];
    if (!open) return `<article class="site-card day-report" data-report-id="${site.id}">${header(site,view,false)}</article>`;
    const {main:rows, supporting} = reportRows(site,view), key = batchKey(site.id);
    const count = Math.min(rows.length,state.cardShown[key] || INITIAL_ROWS);
    const moreOpen = state.reportDisclosures[`more:${site.id}`];
    const selected = moreOpen && supporting.find(row => row.sp.name === supportingSelections.get(site.id));
    const preview = selected ? card({...selected, supporting:true}, view.month, site) : '';
    return `<article class="site-card site-card-open day-report day-report-open" data-report-id="${site.id}"><div class="report-sticky" aria-hidden="true" inert><div class="sticky-summary">${state.hotspot ? `<div class="active-filter-bar" role="group" aria-label="Active filters">${activeFilterTags(true)}</div>` : ''}${reportIdentity(site,{sticky:true,monthControl:monthChip(site,view)})}${speciesKey()}</div><div class="sticky-full-name" hidden>${esc(hotspotIdentity(site).name)}</div></div>${header(site,view,true)}<div class="day-report-body"><section class="section">${speciesKey()}<p class="section-caption">${thresholdNote()}</p><div class="species-grid">${rows.slice(0,count).map(row=>card(row,view.month,site)).join('')}${preview}</div><button class="btn show-more-species" type="button" data-load-more onclick="showMoreBirds('${site.id}')" ${count>=rows.length?'hidden':''}>Show more</button><span class="load-status" role="status" aria-live="polite"></span></section></div><section class="section supporting-section"><details class="supporting" data-supporting-site="${site.id}" ${moreOpen?'open data-loaded="true"':''}><summary><span class="more-species-label">Other species</span></summary><div class="supporting-content">${moreOpen?supportingContent(site,supporting):''}</div></details></section></article>`;
  };

  const filterBar = qs('#activeFilterBar');
  const workspace = qs('#modeWorkspace');
  let filterAnchor, filterHeight = 0, gridObserver, headerFrame;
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
    filterBar.hidden = !filterAnchor || filterAnchor.getBoundingClientRect().bottom > 0;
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
  function activeFilterTags(inReport = false) {
    const site = state.hotspot && sites.find(item => item.id === state.selectedSite);
    const tag = (kind,label,value) => `<span class="active-filter-tag">${label ? `<span class="active-filter-kind">${label}</span>` : ''}<strong>${esc(value)}</strong><button type="button" data-clear-filter="${kind}" aria-label="Clear ${kind}">×</button></span>`;
    return (day() && (state.species || site) ? '<span class="active-filter-kind filter-strip-label">Filters</span>' : '')
      + (state.species ? tag('species','Species',state.species) : '')
      + (site ? tag('hotspot',inReport ? '' : 'Selected hotspot',inReport ? 'Only this hotspot' : hotspotIdentity(site).name) : '');
  }
  function renderActiveFilters() {
    const site = state.hotspot && sites.find(item => item.id === state.selectedSite);
    // A selected hotspot's day-mode filters live in its sticky report header.
    if (day() && site) {
      filterAnchor = null;
      updateFilterBar();
      return;
    }
    filterAnchor = site ? els.hotspot.closest('.filter-block')
      : state.species ? els.species.closest('.filter-block') : null;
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
