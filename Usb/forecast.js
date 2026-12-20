'use strict';
// Open-Meteo's timestamps are local to Nisko. Do not parse them in the phone's timezone.
function forecastRows(data,week){
 const series=week?data.daily:data.hourly;
 if(!series||!Array.isArray(series.time))return [];
 const observed=data.current&&data.current.time;
 const start=typeof observed==='string'?observed.slice(0,week?10:13):'';
 const rows=[];
 for(let i=0;i<series.time.length;i++){
  const time=series.time[i];
  if(typeof time!=='string'||time<start||!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(time))continue;
  const get=key=>series[key]&&Number.isFinite(series[key][i])?series[key][i]:null;
  const temp=get(week?'temperature_2m_max':'temperature_2m');
  const code=get('weather_code');
  if(temp===null&&code===null)continue;
  const label=week?new Date(time+'T12:00Z').toLocaleDateString('pl-PL',{timeZone:'Europe/Warsaw',weekday:'short'}):time.slice(11,16);
  rows.push({label:week&&time===start?'Dzisiaj':label,time,temp,code,
   night:!week&&get('is_day')===0,low:week?get('temperature_2m_min'):null,
   chance:get(week?'precipitation_probability_max':'precipitation_probability')});
  if(rows.length===(week?7:24))break;
 }
 return rows;
}

(()=>{
 const dialog=make('dialog');dialog.id='forecast';dialog.setAttribute('aria-label','Prognoza pogody dla Niska');
 dialog.innerHTML='<div class="fcTop"><div class="fcNow"></div>'+
  '<div class="fcTabs" role="group" aria-label="Zakres prognozy"><button data-range="hours">24 godziny</button><button data-range="week">7 dni</button></div>'+
  '<button class="fcClose" aria-label="Zamknij prognozę"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'+
  '<div class="fcList" tabindex="0" role="list"></div>'+
  '<div class="fcFoot"><span class="fcSource" role="status"></span><span class="fcPager">'+
  '<button aria-label="Wcześniejsze godziny"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>'+
  '<span></span><button aria-label="Późniejsze godziny"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></span></div>';
 document.body.append(dialog);
 const now=dialog.querySelector('.fcNow'),list=dialog.querySelector('.fcList'),pager=dialog.querySelector('.fcPager');
 const tabs=[...dialog.querySelectorAll('[data-range]')],source=dialog.querySelector('.fcSource');
 const temperature=n=>Number.isFinite(n)?Math.round(n)+'°':'—';
 const svg=path=>'<svg aria-hidden="true" viewBox="0 0 48 48">'+path+'</svg>';
 const sun='<g stroke="#ffd079" fill="#ffb947"><circle cx="24" cy="24" r="10"/><path d="M24 3v6M24 39v6M3 24h6M39 24h6M9 9l4 4M35 35l4 4M39 9l-4 4M13 35l-4 4"/></g>';
 const moon='<path d="M30 7a17 17 0 1 0 11 26A17 17 0 0 1 30 7Z" stroke="#e9ddff" fill="#b3a5ff"/>';
 const cloud='<path d="M13 32a9 9 0 1 1 2-18 12 12 0 0 1 23 3 8 8 0 0 1-2 15Z" stroke="#e8ecff" fill="#aebfde"/>';
 function weather(code,night){
  if(code==null)return ['',svg('<path d="M15 24h18"/>')];
  const sky=night?moon:sun;
  if(code===0)return [night?'Bezchmurnie':'Słonecznie',svg(sky)];
  if(code<3)return ['Przejaśnienia',svg('<g transform="translate(18 -1) scale(.66)">'+sky+'</g><g transform="translate(-1 8) scale(.9)">'+cloud+'</g>')];
  if(code===3)return ['Pochmurno',svg('<g transform="translate(0 4)">'+cloud+'</g>')];
  if(code===45||code===48)return ['Mgła',svg('<path d="M10 12h26M5 20h38M10 28h23M6 36h35" stroke="#b1c9df"/>')];
  if(code>=95)return ['Burza',svg(cloud+'<path d="M26 25l-9 12h7l-2 9 10-13h-7l4-8Z" stroke="#ffd680" fill="#ffb748"/>')];
  if((code>=71&&code<=77)||code===85||code===86)return ['Śnieg',svg(cloud+'<path d="M13 38v5M10 40h6M24 36v5M21 39h6M35 38v5M32 40h6" stroke="#b1edff"/>')];
  return [code<=57?'Mżawka':'Deszcz',svg(cloud+'<path d="M16 36l-3 6M26 36l-4 9M36 36l-3 6" stroke="#61caff"/>')];
 }
 let week=false,latest=null,busy=false;
 function updatePager(){
  const stride=list.children[1]?list.children[1].offsetLeft-list.children[0].offsetLeft:0;
  pager.hidden=!stride||list.scrollWidth<=list.clientWidth+1;
  if(pager.hidden)return;
  const first=Math.round(list.scrollLeft/stride);
  const last=Math.min(list.childElementCount,first+Math.round(list.clientWidth/stride));
  pager.firstChild.disabled=first===0;
  pager.lastChild.disabled=last===list.childElementCount;
  pager.querySelector('span').textContent=(first+1)+'–'+last+' / '+list.childElementCount;
 }
 function paint(){
  const data=latest&&latest.data,current=(data&&data.current)||{};
  now.textContent='';
  const [condition,art]=weather(current.weather_code,!current.is_day);
  if(current.weather_code!=null)now.innerHTML=art;
  const place=make('div');place.append(make('strong','Nisko'),make('small',condition));
  now.append(place);
  if(Number.isFinite(current.temperature_2m))now.append(make('b',temperature(current.temperature_2m)));
  tabs.forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.range==='week')===week)));
  list.textContent='';
  const rows=data?forecastRows(data,week):[];
  if(!rows.length){
   const msg=make('div',busy?'Pobieram prognozę…':'Prognoza chwilowo niedostępna');
   msg.className='fcMessage';
   if(!busy){
    const retry=make('button','Spróbuj ponownie');retry.onclick=load;msg.append(retry);
   }
   list.append(msg);
  }
  for(const entry of rows){
   const card=make('div');card.className='fcCard';card.setAttribute('role','listitem');
   const [description,icon]=weather(entry.code,entry.night);
   const detail=entry.time.slice(8,10)+'.'+entry.time.slice(5,7);
   card.append(make('strong',entry.label),make('small',detail));
   const glyph=make('div');glyph.className='fcIcon';glyph.innerHTML=icon;glyph.title=description;
   const value=make('b',temperature(entry.temp));
   if(week)value.append(make('span',' / '+temperature(entry.low)));
   const chance=make('div');chance.className='fcChance';
   chance.innerHTML=svg('<path fill="#79d7ff" stroke="#79d7ff" d="M24 5C20 14 10 23 10 30a14 14 0 0 0 28 0C38 23 28 14 24 5Z"/>');
   chance.append(entry.chance==null?'—':entry.chance+'%');
   card.append(glyph,value,chance);
   card.setAttribute('aria-label',[detail,entry.label,description,value.textContent,'Szansa opadów '+chance.textContent].join(', '));
   list.append(card);
  }
  source.textContent=(latest&&latest.stale?'Zapisana prognoza · ':'')+'Open-Meteo'+(current.time?' · '+current.time.slice(11,16):'');
  list.scrollLeft=0;updatePager();
 }
 async function load(){
  if(busy)return;
  busy=true;if(!latest)paint();
  try{
   const result=await api('forecast');
   if(!result||!result.data)throw Error();
   latest=result;
  }catch{
   if(latest&&Date.now()-Date.parse(latest.updated)<10800000)latest.stale=true;
   else latest=null;
  }finally{busy=false;if(dialog.open)paint();}
 }
 function show(event){
  if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  if(dialog.open)return;
  dialog.showModal();
  if(latest)paint();
  load();
 }
 tabs.forEach(b=>b.onclick=()=>{week=b.dataset.range==='week';paint();});
 dialog.querySelector('.fcClose').onclick=()=>dialog.close();
 list.onscroll=updatePager;
 new ResizeObserver(updatePager).observe(list);
 for(const [index,b] of [...pager.querySelectorAll('button')].entries()){
  b.onclick=()=>list.scrollBy({left:(index?1:-1)*list.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 }
 function trigger(element,enabled){
  element.classList.toggle('forecastTrigger',enabled);
  element.onclick=element.onkeydown=enabled?show:null;
  if(enabled){
   element.tabIndex=0;
   element.setAttribute('role','button');element.setAttribute('aria-haspopup','dialog');
   element.setAttribute('aria-label','Pokaż prognozę pogody dla Niska');
  }else ['tabindex','role','aria-haspopup','aria-label'].forEach(attr=>element.removeAttribute(attr));
 }
 function bindStrip(){trigger($('#clockStrip'),design.stripWeather!=='none');}
 bindStrip();
 $('[data-option="stripWeather"]').addEventListener('change',bindStrip);
 trigger($('#clockMode #degrees').parentNode,true);
})();
