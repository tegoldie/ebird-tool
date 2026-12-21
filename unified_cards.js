/* The interval is conditional on the retained seasonal shape. */
function probabilityInterval(sp,month,prob){
  const bounds=month?sp.monthlyIntervals?.[month-1]:sp.interval;
  if(!Array.isArray(bounds)||bounds.length!==2||!bounds.every(Number.isFinite))return '';
  const [lo,hi]=bounds;const label=`Chance on a visit ${fmtPct(prob)}. 80% interval: ${fmtPct(lo)} to ${fmtPct(hi)}.`;
  const chance = Math.min(1, Math.max(0, prob));
  return `<div class="prob-interval" role="img" aria-label="${esc(label)}" title="${esc(label)}"><div class="interval-rail"><span class="interval-band" style="left:${lo*100}%;width:${(hi-lo)*100}%"></span><span class="interval-tick" style="left:${chance*100}%"></span></div><div class="interval-limits" data-low="${lo}" data-high="${hi}"><span>${fmtPct(lo)}</span><span>${fmtPct(hi)}</span></div></div>`;
}
function layoutIntervalLabels(card){
  const row=card.querySelector('.interval-limits');if(!row||!row.clientWidth)return;
  const labels=row.querySelectorAll('span'),width=row.clientWidth;
  const halfA=labels[0].getBoundingClientRect().width/2,halfB=labels[1].getBoundingClientRect().width/2;
  let a=Math.max(halfA,Math.min(width-halfA,width*Number(row.dataset.low)));
  let b=Math.max(halfB,Math.min(width-halfB,width*Number(row.dataset.high)));
  const minimum=halfA+halfB+6;
  if(b-a<minimum){const middle=(a+b)/2;a=middle-minimum/2;b=middle+minimum/2;
    if(a<halfA){b+=halfA-a;a=halfA;}
    if(b>width-halfB){a-=b-(width-halfB);b=width-halfB;}
  }
  labels[0].style.left=`${a}px`;labels[1].style.left=`${b}px`;
}
(()=>{
  const root=document.getElementById('reports');if(!root)return;
  const watched=new Set(),resize=new ResizeObserver(entries=>entries.forEach(entry=>layoutIntervalLabels(entry.target)));
  function scan(){
    for(const card of watched)if(!card.isConnected){resize.unobserve(card);watched.delete(card);}
    for(const card of root.querySelectorAll('.unified-card'))if(!watched.has(card)){watched.add(card);resize.observe(card);layoutIntervalLabels(card);}
  }
  new MutationObserver(scan).observe(root,{childList:true,subtree:true});scan();
  document.fonts?.ready.then(()=>watched.forEach(layoutIntervalLabels));
})();
function occurrenceLabel(sp) {
  if (!(sp.flags || []).some(flag => flag === 'one off' || flag === 'one off occurrence')) return '';
  if (!Array.isArray(sp.recordedDates) || sp.recordedDates.length !== 2) return 'One-off occurrence';
  const dates = sp.recordedDates.map(date => String(date).split('-').map(Number));
  if (!dates.every(date => date.length === 3 && date.every(Number.isFinite) && date[1] >= 1 && date[1] <= 12)) return 'One-off occurrence';
  const [[startYear,startMonth],[endYear,endMonth]] = dates;
  const start = MONTHS[startMonth - 1], end = MONTHS[endMonth - 1];
  if (startYear !== endYear) return `One-off occurrence: ${start} ${startYear}–${end} ${endYear}`;
  return `One-off occurrence: ${startMonth === endMonth ? start : `${start}–${end}`} ${startYear}`;
}
function card(r,month,site){
  const sp=r.sp,image=speciesImages[sp.taxonName||sp.name.replace(/ \(exotic\)$/,'')],oneOff=occurrenceLabel(sp);
  const photo=image?`<a class="species-photo-link" href="${esc(image.source)}" target="_blank" rel="noopener noreferrer"><img class="species-photo" src="${image.src}" alt="${esc(sp.name)}" loading="lazy" decoding="async"></a>`:'';
  const credit=image?`<span class="photo-credit">Photo: ${image.author||'Wikimedia Commons contributor'} · <a href="${esc(image.source)}" target="_blank" rel="noopener noreferrer">${esc(image.license||'Wikimedia Commons')}</a> · cropped</span>`:'';
  const interval=probabilityInterval(sp,month,r.prob),chart=speciesMonthChart(sp,month,site);
  const key=esc(JSON.stringify([site.id,sp.name]));
  return `<article class="species-card unified-card ${r.focal?'species-card-focal':''}" data-site-id="${esc(site.id)}" data-species-key="${key}"><div class="species-top ${image?'has-photo':''}">${photo}<div class="species-card-stats"><div class="species-name">${esc(sp.name)}</div><div class="probability"><span>${fmtPct(r.prob)}</span><button type="button" class="visit-caption text-button" data-show-uncertainty aria-haspopup="dialog">chance on<br>a visit</button></div>${interval}</div></div>${chart?`<div class="species-main">${chart}</div>`:''}${oneOff?'<div class="species-callout occurrence-callout">'+esc(oneOff)+'</div>':''}<details data-site-id="${esc(site.id)}" data-species-key="${key}"><summary>More details</summary><div class="detail-row detail-row-compact"><span><b>${fmtSpeciesScore(r.contrib)}</b> ${month?`rarity points in ${MONTHS[month-1]}`:'rarity points'}</span><span><b>${fmtSpeciesScore(sp.rarity)}</b> rarity weight</span></div>${credit}</details></article>`;
}
