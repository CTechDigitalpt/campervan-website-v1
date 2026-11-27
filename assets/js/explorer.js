"use strict";
const $ = id => document.getElementById(id);
const state = {views:[],services:{},polygons:new Map(),current:0,swapTimer:null,focused:null};
const language = document.documentElement.lang.toLowerCase().startsWith('pt') ? 'pt' : 'en';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LOADER_DELAY_MS = 4500;
const asText = value => String(value ?? '');
const configured = view => view.enabled && Number.isFinite(view.width) && Number.isFinite(view.height) && view.width>0 && view.height>0;
async function getJSON(path){ const r=await fetch(path,{cache:'no-cache'}); if(!r.ok) throw new Error(`Cannot load ${path} (HTTP ${r.status})`); return r.json(); }
function getService(polygon){
  const english=state.services[polygon.serviceId];
  const portuguese=state.servicesPt?.[polygon.serviceId];
  if(language==='pt'&&portuguese){
    return {
      name:portuguese.name,
      tooltip:{title:portuguese.tooltip||portuguese.name,description:portuguese.description||''},
      modal:{
        title:portuguese.name,
        description:portuguese.description||'',
        buttonText:'Ver informações do serviço',
        link:`service-detail-pt.html?service=${encodeURIComponent(polygon.serviceId)}&view=${encodeURIComponent(state.views[state.current]?.id||'')}`
      }
    };
  }
  return english || {name:polygon.serviceId,tooltip:{},modal:{}};
}
function pick(service,part,key,fallback=''){return asText(service[part]?.[key] || fallback);}
// Highlight all polygons that share the same serviceId as the hovered polygon.
function highlightServiceGroup(serviceId){
  document.querySelectorAll('.zone').forEach(zone => {
    const isMatch = zone.dataset.serviceId === serviceId;
    zone.classList.toggle('selected', isMatch);
  });
}
function hideTip(){ $('tooltip').classList.remove('visible');document.querySelectorAll('.zone').forEach(z=>z.classList.remove('selected')); }
function placeTip(ev){ const el=$('tooltip'), rect=el.getBoundingClientRect(); const x=Math.max(10,Math.min(ev.clientX+16,innerWidth-rect.width-10)); const y=Math.max(10,Math.min(ev.clientY+14,innerHeight-rect.height-10));el.style.left=x+'px';el.style.top=y+'px'; }
function previewImage(container,polygon,view,explicitPath,maxW,maxH,alt){
  container.replaceChildren();
  if(explicitPath){const img=document.createElement('img');img.src=explicitPath;img.alt=alt;img.loading='lazy';img.onerror=()=>{container.replaceChildren();previewImage(container,polygon,view,'',maxW,maxH,alt)};container.append(img);return;}
  // Crop from the main WebP without canvas, inline images or Base64 data.
  const pts=polygon.points.trim().split(/\s+/).map(pair=>pair.split(',').map(Number));
  if(!pts.length||pts.some(p=>p.length!==2||p.some(n=>!Number.isFinite(n))))return;
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const x=Math.max(0,Math.min(...xs)-35),y=Math.max(0,Math.min(...ys)-35);
  const w=Math.min(view.width-x,Math.max(...xs)-x+35),h=Math.min(view.height-y,Math.max(...ys)-y+35);
  const scale=Math.min(maxW/w,maxH/h,2);
  const frame=document.createElement('div');frame.className='crop-frame';frame.style.width=Math.max(1,Math.round(w*scale))+'px';frame.style.height=Math.max(1,Math.round(h*scale))+'px';
  const img=document.createElement('img');img.src=view.image;img.alt=alt;img.style.width=(view.width*scale)+'px';img.style.height=(view.height*scale)+'px';img.style.maxWidth='none';img.style.maxHeight='none';img.style.transform=`translate(${-x*scale}px,${-y*scale}px)`;
  frame.append(img);container.append(frame);
}
// changed const to let in the following function to allow for the serviceId to be passed in and highlight all polygons with that serviceId
function showTip(ev,polygon,element){
  const view=state.views[state.current],service=getService(polygon);hideTip();highlightServiceGroup(polygon.serviceId);element.classList.add('selected');
  $('tiptitle').textContent=pick(service,'tooltip','title',service.name);
  $('tipdesc').textContent=pick(service,'tooltip','description','Select for more information.');
  previewImage($('tipimage'),polygon,view,pick(service,'tooltip','image'),235,115,service.name);
  $('tooltip').classList.add('visible');placeTip(ev);
}
// changed hidetip to hideTip and added highlightServiceGroup to remove the highlight from all polygons when the tooltip is hidden from above const changed const to let in the following function to allow for the serviceId to be passed in and highlight all polygons with that serviceId
function openModal(polygon){
  hideTip();state.focused=document.activeElement;highlightServiceGroup(polygon.serviceId);
  const view=state.views[state.current],service=getService(polygon);
  $('modal-title').textContent=pick(service,'modal','title',service.name);
  $('modal-description').textContent=pick(service,'modal','description','Learn more about this service.');
  previewImage($('modal-image'),polygon,view,pick(service,'modal','image'),480,210,service.name);
  const link=$('modal-link');link.textContent=pick(service,'modal','buttonText','View service information')+' ↗';
  const target=pick(service,'modal','link',`service-detail.html?service=${encodeURIComponent(polygon.serviceId)}&view=${encodeURIComponent(view.id)}`);
  // Prevent unsafe URI schemes if JSON is edited incorrectly.
  try {const uri=new URL(target,location.href);link.href=['http:','https:'].includes(uri.protocol)?uri.href:'service-detail.html';}catch{link.href='service-detail.html';}
  $('modal').classList.add('open');$('modal').setAttribute('aria-hidden','false');document.body.style.overflow='hidden';$('close').focus();
}
function closeModal(){ $('modal').classList.remove('open');$('modal').setAttribute('aria-hidden','true');document.body.style.overflow='';state.focused?.focus(); }
function renderTabs(){
  const tabs=$('tabs');tabs.replaceChildren();state.views.forEach((v,i)=>{
    const b=document.createElement('button');b.type='button';b.className='view-tab'+(i===state.current?' active':'');b.setAttribute('aria-pressed',String(i===state.current));
    const label=document.createElement('b');label.textContent=v.label;const status=document.createElement('span');status.textContent=configured(v)?(language==='pt'?'Explorar mapa':'Explore map'):(language==='pt'?'Em breve':'Coming soon');b.append(label,status);
    b.onclick=()=>switchView(i);tabs.append(b);
  });
}
function buildStage(view,polygons){
  const stage=$('stage');stage.replaceChildren();
  if(!configured(view)){
    const panel=document.createElement('div');panel.className='empty-state';const inner=document.createElement('div');const name=document.createElement('strong');name.textContent=view.label+' view';const explanation=document.createElement('p');explanation.textContent='This perspective is prepared for a future WebP image and polygon map. Configure the image dimensions and enable it in data/views.json.';inner.append(name,explanation);panel.append(inner);stage.append(panel);return;
  }
  const img=document.createElement('img');img.id='vehicle-img';img.src=view.image;img.width=view.width;img.height=view.height;img.alt=`Campervan ${view.label} view`;img.decoding='async';img.onerror=()=>{ $('view-subtitle').textContent=`Image missing: ${view.image}`;};
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox',`0 0 ${view.width} ${view.height}`);svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-label',view.label+' service areas');
  polygons.forEach((p,i)=>{
    if(typeof p.points!=='string')return;
  // Changed const s=getService(p) with new const and poly.dataset and poly.setAttribute to let above changes for polygon shared serviceId highlighting and tooltip behavior
    const s=getService(p),poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');
    poly.dataset.serviceId = asText(p.serviceId || '');
    poly.setAttribute('points',p.points);poly.setAttribute('class','zone');poly.setAttribute('tabindex','0');poly.setAttribute('role','button');poly.setAttribute('aria-label',asText(s.name||`Area ${i+1}`));
    poly.addEventListener('mouseenter',e=>showTip(e,p,poly));poly.addEventListener('mousemove',placeTip);poly.addEventListener('mouseleave',hideTip);
    poly.addEventListener('focus',()=>{const r=poly.getBoundingClientRect();showTip({clientX:r.left+r.width/2,clientY:r.top+r.height/2},p,poly)});
    poly.addEventListener('blur',hideTip);poly.addEventListener('click',()=>openModal(p));poly.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openModal(p)}});svg.append(poly);
  });stage.append(img,svg);
}
function triggerPolygonFlash(){
  const polygons=[...document.querySelectorAll('.zone')];
  if(!polygons.length)return;
  polygons.forEach((polygon,index)=>{
    polygon.classList.remove('flash');
    polygon.style.setProperty('--flash-delay', `${index * 35}ms`);
    requestAnimationFrame(()=>{
      polygon.classList.add('flash');
      clearTimeout(polygon._flashTimer);
      polygon._flashTimer=setTimeout(()=>polygon.classList.remove('flash'),2000);
    });
  });
}
function renderView(){
  hideTip();const view=state.views[state.current],polygons=state.polygons.get(view.id)||[];
  $('view-name').textContent=language==='pt'?view.label:view.label+' view';
  $('view-subtitle').textContent=configured(view)?(language==='pt'?`Explorar ${polygons.length} áreas de serviço mapeadas`:`Explore ${polygons.length} mapped service areas`):(language==='pt'?'Imagem e mapa de polígonos ainda não fornecidos':'Image and polygon map not yet supplied');
  $('view-count').textContent=`${String(state.current+1).padStart(2,'0')} / ${String(state.views.length).padStart(2,'0')}`;
  $('count').textContent=polygons.length;buildStage(view,polygons);renderTabs();
}
function switchView(index){if(index<0||index>=state.views.length||index===state.current)return;
  closeIfOpen();hideTip();clearTimeout(state.swapTimer);const swap=$('view-swap');swap.classList.add('changing');
  state.swapTimer=setTimeout(()=>{state.current=index;renderView();requestAnimationFrame(()=>{swap.classList.remove('changing');triggerPolygonFlash();});},reducedMotion?0:200);
}
function closeIfOpen(){if($('modal').classList.contains('open'))closeModal();}
function loadingDone(){ $('loader').classList.add('done'); }
async function init(){
  $('previous').onclick=()=>switchView((state.current-1+state.views.length)%state.views.length);
  $('next').onclick=()=>switchView((state.current+1)%state.views.length);
  $('close').onclick=closeModal;
  $('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){closeIfOpen();hideTip();return;}
    if($('modal').classList.contains('open')){if(e.key==='Tab'){const els=[...$('modal').querySelectorAll('button,a[href]')];const first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}return;}
    if(e.target.closest('input,textarea,select'))return;
    if(e.key==='ArrowRight')switchView((state.current+1)%state.views.length);
    if(e.key==='ArrowLeft')switchView((state.current-1+state.views.length)%state.views.length);
  });
  try{
    const isPortuguese=language==='pt';
    const [config,content,ptConfig,ptContent]=await Promise.all([
      getJSON('data/views.json'),
      getJSON('data/services.json'),
      isPortuguese?getJSON('data/views-pt.json'):Promise.resolve(null),
      isPortuguese?getJSON('data/services-pt.json'):Promise.resolve(null)
    ]);
    state.views=(isPortuguese&&ptConfig?ptConfig.views:config.views);
    state.services=content.services||{};
    state.servicesPt=ptContent||{};
    await Promise.all(state.views.map(async v=>{
      if(!configured(v)){state.polygons.set(v.id,[]);return;}
      const data=await getJSON(`data/${v.polygons}`);state.polygons.set(v.id,data.polygons||[]);
    }));
    state.current=Math.max(0,state.views.findIndex(v=>v.id===config.defaultView));renderView();
    const img=$('vehicle-img');if(img&&!img.complete){await Promise.race([new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true})}),new Promise(resolve=>setTimeout(resolve,LOADER_DELAY_MS))]);}
  }catch(err){console.error(err);$('stage').innerHTML='';const p=document.createElement('p');p.className='fatal';p.textContent='Could not load the explorer configuration. Browsers cannot fetch JSON from a file:// address. Publish with GitHub Pages or access an HTTP website URL. Details: '+err.message;$('stage').append(p);}
  finally{
    // Change the loader delay here in milliseconds. Example: 1200 = 1.2s.
    setTimeout(() => loadingDone(), LOADER_DELAY_MS);
  }
}
init();
