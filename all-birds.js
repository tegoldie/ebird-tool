/* Day-only All Birds UI. Install after unified_cards.js and before night-mode.js. */
'use strict';
const allSpeciesScores = new Map();
function isAllBirds() { return document.body.dataset.mode !== 'night' && state.birdMode === 'all'; }
function speciesScoreName() { return isAllBirds() ? 'Expected species' : 'Total rarity points'; }
function siteScore(site) { return isAllBirds() ? allSpeciesScores.get(site.id)[0] : site.score; }
function siteScoreMonths(site) { return isAllBirds() ? allSpeciesScores.get(site.id).slice(1) : site.monthly; }
function scoreQualifies(value) { return isAllBirds() ? value > 20 : value >= 3.5; }
function allBirdsLegend() {
  return isAllBirds()
    ? [['<15', 'white'], ['15–20', '#1e3a8a'], ['20–25', 'yellow'], ['25–30', 'red'], ['30+', '#ff1493']]
    : rarityBands.map(({label, range, color}) => [`${label} (${range})`, color]);
}
const rarityBands = [
  {minimum: 5, label: 'Excellent', range: '5+', color: 'red'},
  {minimum: 3.5, label: 'Good', range: '3.5–5', color: 'yellow'},
  {minimum: 2, label: 'Fair', range: '2–3.5', color: '#1e3a8a'},
  {minimum: -Infinity, label: 'Quiet', range: '<2', color: 'white'}
];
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
  if (site.checklists <= 20) warnings.add('Limited data');
  if (site.flags?.includes(singleObserverFlag)) warnings.add('All data from one observer');
  return {name, warnings: [...warnings]};
}
async function loadAllSpeciesScores() {
  const data = await fetchJson('data/all-species-scores.json');
  if (data.version !== 1 || !data.scores) throw new Error('Invalid All Species Score data');
  for (const site of sites) {
    const values = data.scores[site.id];
    if (!Array.isArray(values) || values.length !== 13 || !values.every(x => Number.isFinite(x) && x >= 0)) {
      throw new Error(`Missing All Species Scores for ${site.id}`);
    }
    allSpeciesScores.set(site.id, values);
  }
}

(() => {
  const original = {initControls, syncControls, applyHashState, syncHash, monthScore, peakMonth,
    color, card, monthBars, renderReports, layoutSpeciesCallouts, toggleSiteDetails, speciesMonthChart};
  let bestMonthNote;
  let supportingCardScrollSpacer;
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
    return `<div class="chip-wrap">${rows.map(row => `<button type="button" class="species-chip" data-supporting-species="${esc(row.sp.name)}" aria-pressed="${row.sp.name === selected}">${esc(row.sp.name)} <b>${fmtPct(row.prob)}</b></button>`).join('') || '<span class="empty">None.</span>'}</div><p class="section-foot">Select a species to show more details above.</p>`;
  }
  function thresholdNote() {
    return isAllBirds() ? 'Species ordered by probability (10% or more)'
      : 'Species ordered by rarity points (0.1 or more)';
  }
  function darkerCardNote() {
    const measure = isAllBirds() ? 'a 10% probability' : '0.1 rarity points';
    return `Darker cards have less than ${measure} in the selected month`;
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

  const searchIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4 4"/></svg>';
  function prepareChooseField(input,selection){
    const block=input.closest('.filter-block');
    const control=input.closest('.suggest-wrap');
    block.classList.add('choose-control');
    input.insertAdjacentHTML('beforebegin',searchIcon);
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
    records(); state.birdMode ||= 'rare';
    const grid = qs('.filter-grid');
    const speciesBlock = prepareChooseField(els.species,()=>state.species);
    const hotspotBlock = prepareChooseField(els.hotspot,()=>state.hotspot);
    const speciesFilter = document.createElement('div');
    speciesFilter.className = 'choose-toolbar species-filter';
    speciesFilter.append(speciesBlock);
    grid.append(speciesFilter);
    qs('.map-filters').append(els.region.closest('.filter-block'),hotspotBlock);
    grid.classList.add('main-filter-grid');
    bestMonthNote=document.createElement('p');bestMonthNote.id='bestMonthNote';bestMonthNote.className='best-month-note';bestMonthNote.hidden=true;
    els.sort.closest('.month-filter-box').after(bestMonthNote);
    els.reports.addEventListener('toggle', event => {
      if (!day() || !event.target.matches('details')) return;
      records(); const detail = event.target;
      if (detail.dataset.speciesKey) state.reportDisclosures[detail.dataset.speciesKey] = detail.open;
      if (detail.dataset.supportingSite) {
        state.reportDisclosures[`more:${detail.dataset.supportingSite}`] = detail.open;
        toggleMoreSpeciesLabel(detail);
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
      if (!day()) return;
      const chip = event.target.closest('[data-supporting-species]');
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
    if (thresholdOn()) state.threshold = isAllBirds() ? '20' : '3.5';
    // Keep the user's map viewport; markers and scores still refresh.
    render();
    els.species.value = drafts.species; els.hotspot.value = drafts.hotspot;
    if(typeof renderSpeciesSuggestions==='function')renderSpeciesSuggestions(); if(typeof renderHotspotSuggestions==='function')renderHotspotSuggestions();
  };
  applyHashState = function() {
    original.applyHashState();
    const p = new URLSearchParams(location.hash.slice(1));
    state.birdMode = p.get('birds') === 'all' ? 'all' : 'rare';
    if (state.threshold !== 'off') state.threshold = isAllBirds() ? '20' : '3.5';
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
    if (day() && thresholdOn()) state.threshold = isAllBirds() ? '20' : '3.5';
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
  color = value => !isAllBirds() ? original.color(value)
    : value >= 30 ? '#ff1493' : value >= 25 ? 'red' : value >= 20 ? 'yellow' : value >= 15 ? '#1e3a8a' : 'white';
  monthBars = (site,month) => original.monthBars(isAllBirds()
    ? {...site,score:siteScore(site),monthly:siteScoreMonths(site),hasSeasonality:true} : site, month);

  occurrenceLabel = function(sp) {
    if (!(sp.flags || []).some(f => f === 'one off' || f === 'one off occurrence')) return '';
    if (!Array.isArray(sp.recordedDates) || sp.recordedDates.length !== 2) return 'One off occurrence';
    const [a,b]=sp.recordedDates.map(s => String(s).split('-').map(Number));
    if (![a,b].every(d => d.length===3 && d.every(Number.isFinite) && d[1]>=1 && d[1]<=12)) return 'One off occurrence';
    if (a[0]===b[0] && a[1]===b[1]) return `One off occurrence: ${MONTHS[a[1]-1]} ${a[0]}`;
    if (a[0]===b[0]) return `One off occurrence: ${MONTHS[a[1]-1]}–${MONTHS[b[1]-1]} ${a[0]}`;
    return `One off occurrence: ${MONTHS[a[1]-1]} ${a[0]}–${MONTHS[b[1]-1]} ${b[0]}`;
  };
  card = function(row,month,site) {
    const html = original.card(row,month,site).replace(/\b(?:rare species )?score contribution/g,'rarity points');
    const all = isAllBirds();
    const belowThreshold = (all ? row.prob : row.contrib) < CARD_THRESHOLD;
    if (!all && !belowThreshold && !row.supporting) return html;
    const template = document.createElement('template'); template.innerHTML = html;
    const article = template.content.firstElementChild;
    if (belowThreshold) article.classList.add('species-card-below-threshold');
    if (row.supporting) article.setAttribute('data-supporting-card', '');
    if (!all) return article.outerHTML;
    const details = article.querySelector('details');
    article.classList.add('all-birds-card');
    article.querySelector('.detail-row')?.remove();
    if (details) details.querySelector('summary').textContent = 'Photo credit';
    return article.outerHTML;
  };

  let nameMeasureContext;
  function layoutAdaptiveSpeciesName(article) {
    if (!day() || !article.clientWidth) return;
    const top=article.querySelector('.species-top'),name=article.querySelector('.species-name'),prob=article.querySelector('.probability');
    if (!top || !name || !prob) return;
    article.classList.remove('name-fallback','name-full-width');name.style.paddingBottom='';
    nameMeasureContext ||= document.createElement('canvas').getContext('2d');
    const style=getComputedStyle(name);
    nameMeasureContext.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const tracking=parseFloat(style.letterSpacing)||0;
    const words=name.textContent.split(/[\s/\-–()]+/).filter(Boolean);
    const widest=Math.max(0,...words.map(word=>nameMeasureContext.measureText(word).width+tracking*(word.length-1)));
    if (widest>name.clientWidth+.25) {
      article.classList.add('name-fallback');
      if (widest>name.clientWidth+.25) article.classList.add('name-full-width');
      else name.style.paddingBottom=(prob.getBoundingClientRect().height+4)+'px';
    }
  }
  layoutSpeciesCallouts = function(article) {
    layoutAdaptiveSpeciesName(article);
    original.layoutSpeciesCallouts(article);
  };

  // Average month shares the probability/score scale with the twelve months.
  speciesMonthChart = function(sp,month,site) {
    if (!Array.isArray(sp.monthly) || sp.monthly.length!==12) return original.speciesMonthChart(sp,month,site);
    const values=sp.monthly,all=sp.overallProb,peak=Math.max(all,...values,.01);
    return `<div class="species-season"><div class="species-months has-all-months" style="--all-ratio:${all/peak}" role="group" aria-label="Monthly probability and Average month; select a month to change this hotspot view"><span class="all-months-reference" aria-hidden="true"></span>${[...values,all].map((p,i)=>{
      const annual=i===12,selected=annual?!month:month===i+1,label=annual?'Average month':MONTH_FULL[i];
      return `<button type="button" class="species-month ${annual?'all-months-column ':''}${selected?'active':''}" data-month="${annual?0:i+1}" aria-pressed="${selected}" aria-label="${label}: ${fmtPct(p)}. ${annual||selected?'Show hotspot for Average month':`Show hotspot in ${label}`}" onclick="${annual?'selectAllSpeciesMonths(this)':`selectSpeciesMonth(this,${i+1})`}"><span class="species-month-tip" role="tooltip">${label} · ${fmtPct(p)}</span><span class="species-month-track"><span class="species-month-fill" style="--height:${p/peak*100}%"></span></span><span class="species-month-label">${annual?'Avg':MONTHS[i][0]}</span></button>`;
    }).join('')}</div></div>`;
  };
  window.selectAllSpeciesMonths = function(button) {
    const article=button.closest('article[data-species-key]');if(!article)return;
    const key=article.dataset.speciesKey;resetSiteMonth(article.dataset.siteId);
    Array.from(els.reports.querySelectorAll('article[data-species-key]')).find(a=>a.dataset.speciesKey===key)?.querySelector('.all-months-column')?.focus({preventScroll:true});
  };

  function reportMonthChip(site,view) {
    return `<span class="report-rarity-period"><select class="report-month report-rarity-month ${view.month ? 'is-month' : ''}" aria-label="Hotspot rarity month for ${esc(site.name)}" onchange="setSiteView('${site.id}',this.value)">${siteViewOptions(view,'average month')}</select></span>`;
  }
  function monthChip(site,view) {
    return `<select class="report-month" aria-label="Hotspot month for ${esc(site.name)}" onchange="setSiteView('${site.id}',this.value)">${siteViewOptions(view)}</select>`;
  }
  function headerMonthlyProfile(site,view) {
    const values=siteScoreMonths(site);if(!Array.isArray(values)||values.length!==12)return '';
    const all=siteScore(site),peak=Math.max(all,...values,.01);
    return `<div class="header-monthly-profile" style="--all-ratio:${all/peak}" role="group" aria-label="Monthly ${speciesScoreName().toLowerCase()} and Average month for ${esc(site.name)}"><span class="all-months-reference" aria-hidden="true"></span>${[...values,all].map((value,i)=>{
      const annual=i===12,selected=annual?!view.month:view.month===i+1,label=annual?'Average month':MONTH_FULL[i];
      return `<button class="header-month-column ${annual?'all-months-column ':''}${selected?'active':''}" type="button" aria-pressed="${selected}" aria-label="${label}: ${fmtScore(value)}. ${annual||selected?'Show hotspot in Average month':`Show hotspot in ${label}`}" onclick="${annual||selected?'resetSiteMonth':'setSiteMonth'}('${site.id}'${annual||selected?'':`,${i+1}`})"><span class="header-month-tip" role="tooltip">${label} · ${fmtScore(value)}</span><span class="header-month-track"><span class="header-month-fill" style="height:${value/peak*100}%"></span></span><span class="header-month-letter">${annual?'Avg':MONTHS[i][0]}</span></button>`;
    }).join('')}</div>`;
  }
  function reportWarnings(labels) {
    return labels.map(label => `<span class="badge badge-orange report-warning">${esc(label)}</span>`).join('');
  }
  function identity(site,view,rank,{sticky=false}={}) {
    const {name: displayName, warnings: labels} = hotspotIdentity(site);
    const name = esc(displayName);
    const warnings = !sticky && isAllBirds() ? reportWarnings(labels) : '';
    return `<div class="report-identity">${sticky?'':`<button class="report-collapse-arrow" type="button" aria-expanded="${!!state.siteDetails[site.id]}" aria-label="${state.siteDetails[site.id]?'Collapse':'Expand'} ${esc(site.name)}" onclick="toggleSiteDetails('${site.id}')"><svg class="report-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`}<h2 class="report-name">${sticky
      ? `<button type="button" data-sticky-name aria-expanded="false" title="${name}">${name}</button>` : name}</h2>${warnings}${sticky ? monthChip(site,view) : ''}</div>`;
  }
  function header(site,view,rank,open) {
    const points = fmtScore(view.score);
    const band = rarityBands.find(band => view.score >= band.minimum);
    const category = band.label;
    const score = isAllBirds()
      ? `<span class="report-expected-summary"><span><b>${points}</b> ${speciesScoreName()} in</span>${reportMonthChip(site,view)}</span>`
      : `<span class="report-rarity-summary"><span class="report-rarity-chip" style="--band-color:${band.color}"><span class="report-rarity-swatch" aria-hidden="true"></span>${category}</span> <span class="report-rarity-count">${points} total rarity points in</span>${reportMonthChip(site,view)}</span>`;
    const scoreOverview = isAllBirds() ? score : `<span class="report-rarity-overview">${score}${reportWarnings(hotspotIdentity(site).warnings)}</span>`;
    const region = `<span>${esc(regionDisplayName(site.region))}</span>`;
    const checklistCount = `<span class="report-checklist-count">${view.checklists.toLocaleString()} ${esc(view.checklistLabel.toLowerCase())}</span>`;
    const ebirdLink = `<a href="https://ebird.org/hotspot/${site.id}" target="_blank" rel="noopener noreferrer">eBird link</a>`;
    const locationDetails = open
      ? `<div class="site-meta report-location-details">${region} <span class="report-location-item"><span aria-hidden="true">·</span> ${checklistCount}</span> <span class="report-location-item"><span aria-hidden="true">·</span> ${ebirdLink}</span></div>`
      : '';
    const svg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
    return `<header class="day-report-header"><button class="header-toggle-hit" type="button" aria-expanded="${open}" aria-label="${open?'Collapse':'Expand'} ${esc(site.name)}" onclick="toggleSiteDetails('${site.id}')"></button>${identity(site,view,rank)}<div class="report-secondary"><div class="report-inline-score">${scoreOverview}</div></div>${open
      ? `<div class="report-metric-row"><div class="report-metrics metric-stack"><button class="metric location-chip" type="button" onclick="showSingleHotspot('${site.id}')">${svg}<span>see location</span></button></div>${headerMonthlyProfile(site,view)}</div>${locationDetails}<div class="site-action-row">${state.hotspot?'<button class="btn site-location-action clear-hotspot-action" type="button" onclick="clearHotspot()">Clear hotspot</button>':''}${state.species?'<button class="btn site-location-action clear-hotspot-action" type="button" onclick="clearSpecies()">Clear species</button>':''}</div>` : ''}</header>`;
  }
  siteHtml = function(site,rank) {
    records(); const view = siteDisplayView(site), open = !!state.siteDetails[site.id];
    if (!open) return `<article class="site-card day-report" data-report-id="${site.id}">${header(site,view,rank,false)}</article>`;
    const {main:rows, supporting} = reportRows(site,view), key = batchKey(site.id);
    const count = Math.min(rows.length,state.cardShown[key] || INITIAL_ROWS);
    const moreOpen = state.reportDisclosures[`more:${site.id}`];
    const selected = moreOpen && supporting.find(row => row.sp.name === supportingSelections.get(site.id));
    const preview = selected ? card({...selected, supporting:true}, view.month, site) : '';
    const remainingFlags = (site.flags || []).filter(flag => flag !== singleObserverFlag);
    return `<article class="site-card site-card-open day-report day-report-open" data-report-id="${site.id}"><div class="report-sticky" aria-hidden="true">${identity(site,view,rank,{sticky:true})}<div class="sticky-full-name" hidden>${esc(hotspotIdentity(site).name)}</div></div>${header(site,view,rank,true)}<div class="day-report-body"><section class="section">${remainingFlags.length?`<div class="badges hotspot-warnings">${remainingFlags.map(f=>`<span class="badge badge-orange">${esc(f)}</span>`).join('')}</div>`:''}<p class="section-caption">${thresholdNote()}</p><div class="species-grid">${rows.slice(0,count).map(row=>card(row,view.month,site)).join('')}${preview}</div><p class="section-caption darker-card-caption">${darkerCardNote()}</p><button class="btn show-more-species" type="button" data-load-more onclick="showMoreBirds('${site.id}')" ${count>=rows.length?'hidden':''}>Show more ↓</button><span class="load-status" role="status" aria-live="polite"></span></section></div><section class="section supporting-section"><details class="supporting" data-supporting-site="${site.id}" ${moreOpen?'open data-loaded="true"':''}><summary><span class="more-species-label">More Species - ${moreOpen?'hide':'show'}</span></summary><div class="supporting-content">${moreOpen?supportingContent(site,supporting):''}</div></details></section></article>`;
  };

  const filterBar = qs('#activeFilterBar');
  const workspace = qs('#modeWorkspace');
  let filterAnchor, filterHeight = 0, gridObserver, headerObserver;
  function measureFilterBar() {
    const height = filterBar.offsetHeight;
    if (height === filterHeight) return;
    filterHeight = height;
    workspace.style.setProperty('--active-filter-height', `${height}px`);
    watchReportHeaders();
  }
  function updateFilterBar() {
    filterBar.hidden = !day() || !filterAnchor || filterAnchor.getBoundingClientRect().bottom > 0;
    workspace.classList.toggle('sticky-hotspot-filter', !filterBar.hidden && !!state.hotspot);
    measureFilterBar();
  }
  window.addEventListener('scroll', updateFilterBar, {passive:true});
  window.addEventListener('resize', updateFilterBar);
  new ResizeObserver(measureFilterBar).observe(filterBar);
  function renderActiveFilters() {
    const site = state.hotspot && sites.find(item => item.id === state.selectedSite);
    const tag = (label,value) => {
      const kind = label.toLowerCase();
      return `<span class="active-filter-tag"><span class="active-filter-kind">${label}</span><strong>${esc(value)}</strong><button type="button" data-clear-filter="${kind}" aria-label="Clear ${kind}">×</button></span>`;
    };
    filterAnchor = site ? els.hotspot.closest('.filter-block')
      : state.species ? els.species.closest('.filter-block') : null;
    const tags = (state.species ? tag('Species',state.species) : '') + (site ? tag('Hotspot',hotspotIdentity(site).name) : '');
    if (filterBar.dataset.tags !== tags) {
      filterBar.dataset.tags = tags;
      filterBar.innerHTML = tags;
    }
    updateFilterBar();
  }
  filterBar.addEventListener('click', event => {
    const kind = event.target.closest('[data-clear-filter]')?.dataset.clearFilter;
    if (!kind) return;
    if (kind === 'species') clearSpecies();
    else clearHotspot();
    const remaining = !filterBar.hidden && filterBar.querySelector('button');
    (remaining || (kind === 'species' ? els.species : els.hotspot)).focus({preventScroll:true});
  });
  function watchReportHeaders() {
    headerObserver?.disconnect();
    headerObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      const sticky = entry.target.closest('.day-report').querySelector('.report-sticky');
      const stuck = !workspace.classList.contains('sticky-hotspot-filter') && entry.boundingClientRect.bottom <= filterHeight;
      sticky.classList.toggle('is-stuck',stuck);
      sticky.setAttribute('aria-hidden',String(!stuck));
      sticky.inert = !stuck;
    }), {rootMargin:`-${filterHeight}px 0px 0px 0px`,threshold:[0,1]});
    els.reports.querySelectorAll('.day-report-open .day-report-header .report-identity').forEach(header => headerObserver.observe(header));
  }
  function watchReports() {
    gridObserver?.disconnect();
    gridObserver = new ResizeObserver(entries => entries.forEach(entry => fillGrid(entry.target.closest('.day-report'))));
    els.reports.querySelectorAll('.day-report-open').forEach(article => {
      article.querySelector('.report-sticky').inert = true;
      gridObserver.observe(article.querySelector('.species-grid'));
      fillGrid(article);
    });
    watchReportHeaders();
  }
  renderReports = function(rows) {
    records();
    els.reports.querySelectorAll('details[data-species-key]').forEach(d => {state.reportDisclosures[d.dataset.speciesKey]=d.open;});
    els.reports.innerHTML = rows.map((site,i)=>siteHtml(site,i+1)).join('') || '<p class="empty">No matching sites.</p>';
    restoreDisclosures(els.reports); renderActiveFilters(); watchReports();
  };
})();
