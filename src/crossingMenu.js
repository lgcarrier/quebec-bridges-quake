import { REGIONS, area } from './sim/regions.js';

const skyline = {
  jc:'M4 34H158 M4 36H158 M8 34L49 6 69 26H108L128 6 154 34 M49 4V49H39M128 4V49H138 M12 33L24 24 32 34 41 14 49 34 56 14 65 34 75 26 84 34 94 26 104 34 114 20 121 34 128 7 137 34 144 25 153 34 M53 36L66 41H110L127 36 M23 35V48M33 35V48',
  ch:'M4 33H158M5 36H157 M68 48V4M65 48H71 M68 5L12 33M68 8L24 33M68 11L36 33M68 14L47 33M68 17L57 33M68 5L119 33M68 8L108 33M68 11L98 33M68 14L88 33M68 17L79 33 M12 36L18 48 24 36 M111 36L117 48 123 36M135 36L141 48 147 36',
  vi:'M4 34H158 M6 21H156V34H6Z M6 34L14 21 22 34 30 21 38 34 46 21 54 34 62 21 70 34 78 21 86 34 94 21 102 34 110 21 118 34 126 21 134 34 142 21 150 34 M36 34V47H40V34 M68 34V47H72V34 M100 34V47H104V34 M132 34V47H136V34',
  hm:'M4 34H158 M4 37H158 M12 34L44 17 65 10H95L116 17 150 34M39 34V48 M42 34V48M118 34V48M121 34V48 M25 27L39 34 49 16 59 34 69 10 80 34 92 10 103 34 112 16 121 34 135 27M61 34V12M99 34V12',
  lt:'M3 34H159 M3 37H159 M15 34Q81 -21 147 34 M25 34Q81 -10 137 34 M34 21V47 M128 21V47 M47 34V20M60 34V15 M73 34V12 M89 34V12M102 34V15M115 34V20 M47 15L60 15 58 10 73 12 81 7 89 12 104 10 102 15 115 15 M10 37V48 M152 37V48',
  cf:'M4 36Q42 33 63 25T105 23Q128 32 158 35 M4 38L15 37 20 39 26 35 43 32 50 34 56 29 75 24 82 26 89 24 107 29 114 34 121 32 137 36 144 40 151 37 158 37 M20 39V44L16 48H24L20 44 M50 34V43L46 48H54L50 43M82 26V43L78 48H86L82 43M114 34V43L110 48H118L114 43M144 40V45L140 48H148L144 45',
};

export function addCrossings() {
  const field=document.querySelector('.routes');
  for (const {id} of Object.values(REGIONS)) {
    const label=document.createElement('label');
    label.dataset.area=area(id);
    label.innerHTML=`<input type="radio" name="route" id="route-${id}" value="${id}">
      <svg viewBox="0 0 162 54" aria-hidden="true"><path stroke-width="2.3" d="${skyline[id]}"/></svg>
      <span><b></b><small></small></span>`;
    field.appendChild(label);
  }
}

export function showCrossing(id,lang) {
  const spec=REGIONS[id],fr=lang==='fr';
  const text=(key,value)=>{document.getElementById(key).textContent=value;};
  for (const bridge of Object.values(REGIONS)) {
    const copy=document.getElementById('route-'+bridge.id).parentNode.querySelector('span');
    copy.firstElementChild.textContent=fr ? bridge.name : bridge.english;
    copy.lastElementChild.textContent=bridge.id==='cf'
      ? (fr?'Nouveau-Brunswick → Île-du-Prince-Édouard':'New Brunswick → Prince Edward Island')
      : bridge.road+' · '+bridge.from+' → '+bridge.to;
  }
  text('origin',spec ? spec.from+' → '+spec.to : fr?'Lévis → Québec':'Lévis → Québec City');
  text('explore-text',fr?'Explorer les rives':'Explore both shores');
  text('view-name',document.getElementById('route-'+id).parentNode.querySelector('b').textContent);
  text('view-from',spec?.from ?? 'Lévis');
  text('view-to',spec?.to ?? (fr?'Québec':'Québec City'));
  text('view-span',fr?'Pont':'Bridge');
  text('view-back',fr?'Retour':'Back');
  text('pause-region',spec ? (fr?spec.name:spec.english) : '');
  text('island',fr?'Î.-P.-É.':'P.E.I.');
  document.querySelectorAll('#area button').forEach(b=>b.setAttribute('aria-pressed',area(b.dataset.bridge)===area(id)));
  document.querySelectorAll('.routes label').forEach(l=>l.hidden=(l.dataset.area??'qc')!==area(id));
  if (!spec) return;
  for(const label of document.querySelectorAll('[data-i=k_train]')) label.textContent=fr?'Vue panoramique':'Panorama';
  text('area-side',fr?'Vue de côté':'Side view');
}

export function initViews() {
  const title=document.getElementById('title'), dock=document.getElementById('views');
  const explore=document.getElementById('b-explore');
  const buttons=[...dock.querySelectorAll('[data-view]')];
  function show(view) {
    title.classList.toggle('exploring',!!view);
    dock.hidden=!view;
    for(const b of buttons) b.setAttribute('aria-pressed',b.dataset.view===view);
    (view ? buttons.find(b=>b.dataset.view===view) : explore).focus({preventScroll:true});
    dock.dataset.view=view;
  }
  explore.onclick=()=>show('departure');
  for(const b of buttons) b.onclick=()=>show(b.dataset.view);
  document.getElementById('view-back').onclick=()=>show('');
  window.addEventListener('keydown',event=>{
    if(!dock.hidden && event.key==='Escape') {event.preventDefault();show('');}
  });
  return ()=>dock.dataset.view || 'title';
}
