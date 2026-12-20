'use strict';
(function(){
 const svg=d=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
 const speaker='M11 4 5 9H2v6h3l6 5z ';
 const audible=svg(speaker+'M15 8q4 4 0 8M18 5q7 7 0 14');
 const muted=svg(speaker+'M15 9l6 6M21 9l-6 6');
 const studio=$('#studioMixer'),button=make('button'),pref=make('label'),enable=make('input');
 button.id='miniAudioOpen';button.innerHTML=audible;
 button.setAttribute('aria-label','Mikser dźwięku');button.setAttribute('aria-haspopup','dialog');
 $('#settings').after(button);
 enable.type='checkbox';enable.id='miniAudioEnabled';enable.checked=design.miniAudio!==false;
 pref.className='pref';pref.append(enable,document.createTextNode('Mikser obok ustawień'));
 studio.closest('label').after(pref);
 function visibility(){
  pref.hidden=!studio.checked;
  button.hidden=!studio.checked||!enable.checked;
  button.parentNode.classList.toggle('hasMiniAudio',!button.hidden);
 }
 enable.onchange=()=>{design.miniAudio=enable.checked;saveDesign();visibility();};
 studio.addEventListener('change',visibility);visibility();

 const popup=make('dialog');popup.id='miniAudio';popup.setAttribute('aria-labelledby','miniAudioTitle');
 popup.innerHTML='<div class="maHead"><h2 id="miniAudioTitle">Mikser dźwięku</h2><button aria-label="Zamknij">'+svg('M6 6l12 12M6 18 18 6')+'</button></div>'+
  '<label class="maRoute">'+svg('M3 16v-4a9 9 0 0 1 18 0v4M3 13h4v8H5a2 2 0 0 1-2-2zM21 13h-4v8h2a2 2 0 0 0 2-2z')+
  '<select aria-label="Domyślne wyjście dźwięku Windows"></select></label>'+
  '<div class="maMaster"></div><div class="maApps"></div><output role="status"></output>';
 document.body.append(popup);
 const route=popup.querySelector('select'),master=popup.querySelector('.maMaster');
 const list=popup.querySelector('.maApps'),notice=popup.querySelector('output');
 const rows=new Map();
 let epoch=0,timer=0,changing=false,errorUntil=0;
 function error(text){
  notice.textContent=text;errorUntil=Date.now()+3200;
 }
 function channel(data,isMaster){
  const row=make('div'),mute=make('button'),name=make('b'),slide=make('input'),percent=make('span');
  const label=isMaster?'Głośność PC':data.name;
  row.className='maRow';name.textContent=label;name.title=label;
  slide.type='range';slide.min=0;slide.max=100;slide.setAttribute('aria-label',label);
  row.append(mute,name,slide,percent);
  (isMaster?master:list).append(row);
  let volume=data.volume,off=data.muted,writing=false,queued=false,hold=0,drag=false;
  function paint(){
   mute.setAttribute('aria-pressed',String(off));
   mute.setAttribute('aria-label',(off?'Włącz dźwięk · ':'Wycisz · ')+label);
   mute.innerHTML=off?muted:audible;
   slide.value=volume;slide.style.setProperty('--level',volume+'%');
   percent.textContent=volume+'%';
  }
  async function write(){
   if(writing){queued=true;return;}
   writing=true;
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4500);
   try{
    const response=await fetch('/api/mixer',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
     signal:controller.signal,body:JSON.stringify({id:data.id,volume,muted:off})});
    if(!response.ok)throw Error();
    hold=Date.now()+800;
   }catch{if(row.isConnected)error('Nie udało się zmienić głośności. Sprawdź połączenie z PC.');}
   finally{clearTimeout(timeout);writing=false;if(queued){queued=false;write();}}
  }
  mute.onclick=()=>{off=!off;paint();write();};
  slide.oninput=()=>{volume=Number(slide.value);paint();write();};
  slide.onpointerdown=()=>{drag=true;};
  slide.onchange=slide.onpointerup=slide.onpointercancel=slide.onblur=()=>{drag=false;};
  paint();
  return {row,update(next){
   if(writing||drag||Date.now()<hold)return;
   if(next.volume!==volume||next.muted!==off){volume=next.volume;off=next.muted;paint();}
  }};
 }
 function render({channels,selected}){
  const outputs=channels.filter(c=>c.id===c.endpointId);
  const selectedOutput=outputs.find(c=>c.id===selected);
  const options=outputs.map(o=>[o.id,o.device]);
  if(!selectedOutput)options.unshift(['',outputs.length?'Wybierz wyjście dźwięku':'Brak wyjść dźwięku']);
  if(options.length!==route.length||options.some(([id,name],i)=>route[i].value!==id||route[i].text!==name)){
   route.textContent='';
   for(const [id,name] of options){
    const option=new Option(name,id);option.disabled=!id;route.add(option);
   }
  }
  route.disabled=!outputs.length;route.value=selectedOutput?selected:'';
  const visible=channels.filter(c=>c.endpointId===selected&&selectedOutput);
  const ids=new Set(visible.map(c=>c.id));
  for(const [id,item] of rows)if(!ids.has(id)){item.row.remove();rows.delete(id);}
  for(const c of visible){
   if(!rows.has(c.id))rows.set(c.id,channel(c,c.id===selected));
   rows.get(c.id).update(c);
  }
  if(Date.now()>errorUntil)notice.textContent=!outputs.length?'Podłącz słuchawki lub głośniki.':
   !selectedOutput?'Wybierz urządzenie do odtwarzania.':visible.length===1?'Brak aplikacji na tym wyjściu.':'';
 }
 async function refresh(){
  clearTimeout(timer);
  if(!popup.open||document.hidden||changing)return;
  const run=++epoch;
  try{
   const data=await api('mixer/quick');
   if(run===epoch)render(data);
  }catch{if(run===epoch)error('Nie udało się odczytać miksera Windows.');}
  finally{if(run===epoch)timer=setTimeout(refresh,1100);}
 }
 route.onchange=async()=>{
  if(changing||!route.value)return;
  ++epoch;changing=true;route.disabled=true;
  notice.textContent='Przełączam wyjście…';errorUntil=0;
  for(const {row} of rows.values())row.remove();
  rows.clear();
  try{await api('mixer/output?value='+encodeURIComponent(route.value),'POST');}
  catch(e){if(popup.open)error(e.message&&e.message.startsWith('Windows')?e.message:'Nie udało się przełączyć wyjścia audio.');}
  finally{changing=false;refresh();}
 };
 button.onclick=()=>{
  popup.showModal();
  route.disabled=true;notice.textContent=changing?'Przełączam wyjście…':'Odczytuję mikser…';errorUntil=0;refresh();
 };
 popup.querySelector('.maHead button').onclick=()=>popup.close();
 popup.addEventListener('click',e=>{
  if(e.target!==popup)return;
  const r=popup.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)popup.close();
 });
 popup.onclose=()=>{
  clearTimeout(timer);++epoch;
  rows.clear();list.textContent=master.textContent=route.textContent='';
 };
 document.addEventListener('visibilitychange',()=>{if(popup.open)refresh();});
})();
