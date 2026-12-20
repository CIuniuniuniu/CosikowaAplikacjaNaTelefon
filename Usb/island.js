'use strict';
// One existing Discord connection supplies the tile, full screen and top controls.
(()=>{
 const header=$('.desk>header'),clock=$('#clockStrip');
 const dock=make('div'),home=document.createComment('clock');
 clock.before(home);dock.id='talkIsland';dock.hidden=true;header.append(dock);
 dock.innerHTML='<button class="islandToggle" aria-controls="islandActions" type="button">'+
  '<span class="islandMark"></span><span class="islandRoom"></span><span class="islandFaces"></span>'+
  '<span class="islandState"></span><svg class="islandArrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l5 5-5 5"/></svg></button>'+
  '<div id="islandActions" role="group" aria-label="Sterowanie rozmową"></div>';
 const summary=dock.querySelector('button'),controls=$('#islandActions'),room=$('.islandRoom');
 const faces=$('.islandFaces'),signal=$('.islandState');
 let style='off',lastId='',lastMembers='',expanded=false,timeout=0;
 function arm(){
  clearTimeout(timeout);
  if(style==='auto'&&expanded)timeout=setTimeout(()=>{
   if(controls.matches(':active')||controls.querySelector(':focus-visible'))arm();
   else reveal(false);
  },8000);
 }
 function reveal(open){
  expanded=open;
  dock.classList.toggle('islandOpen',open);
  summary.setAttribute('aria-expanded',String(open));
  controls.setAttribute('aria-hidden',String(!open));
  controls.inert=!open;
  for(const key of controls.children)key.tabIndex=open?0:-1;
  arm();
 }
 for(const kind of ['mute','deaf','leave']){
  const key=addButton(controls,'',()=>{arm();dcAction(kind);});
  key.dataset.voice=kind;
  if(kind==='leave'){key.innerHTML=dcIcon(kind);key.setAttribute('aria-label','Rozłącz');}
 }
 summary.onclick=()=>reveal(!expanded);
 dock.addEventListener('keydown',e=>{
  if(e.key==='Escape'){summary.focus();reveal(false);}
 });
 const watch=()=>style!=='off'&&!clock.hidden&&mode==='music';
 function paint(voice){
  const enabled=style!=='off'&&!clock.hidden&&mode!=='discord'&&
   (mode!=='clock'||(clockDiscord.checked&&!!voice));
  if(enabled&&clock.parentNode!==dock)dock.prepend(clock);
  if(!enabled&&clock.parentNode===dock)home.after(clock);
  dock.hidden=!enabled;
  const active=enabled&&!!voice;
  dock.classList.toggle('islandCall',active);
  summary.hidden=!active;
  if(!active){
   if(lastId){lastId=lastMembers='';faces.textContent=room.textContent='';reveal(false);}
   return false;
  }
  const id=voice.id||voice.channel||'call',people=voice.members||[];
  const name=voice.channel||'Rozmowa';
  if(room.textContent!==name)room.textContent=name;
  const fingerprint=JSON.stringify(people.map(({id,name,avatar})=>[id,name,avatar]));
  if(lastMembers!==fingerprint){
   lastMembers=fingerprint;faces.textContent='';
   for(const p of people.slice(0,3)){
    const face=makeFace(p);face.title=p.name;faces.append(face);
   }
   if(people.length>3)faces.append(make('b','+'+(people.length-3)));
  }
  const warning=voice.deaf?'deaf':voice.mute?'mute':'';
  if(signal.dataset.state!==warning){
   signal.dataset.state=warning;signal.innerHTML=warning?dcIcon(warning,true):'';
  }
  const state=voice.deaf?'Wyciszone słuchawki':voice.mute?'Wyciszony mikrofon':'Mikrofon aktywny';
  summary.setAttribute('aria-label','Discord · '+name+' · '+people.length+' os. · '+state);
  for(const key of controls.children){
   const kind=key.dataset.voice;
   if(kind==='leave')continue;
   const muted=!!voice[kind]||(kind==='mute'&&!!voice.deaf);
   if(key.getAttribute('aria-pressed')===String(muted))continue;
   key.innerHTML=dcIcon(kind,muted);
   key.setAttribute('aria-pressed',String(muted));
   key.setAttribute('aria-label',(muted?'Włącz ':'Wycisz ')+(kind==='mute'?'mikrofon':'słuchawki'));
  }
  if(id!==lastId){lastId=id;reveal(style!=='compact');}
  return true;
 }
 window.p4Island={paint,watch,refresh:placeCall};
 setting(clockOptions,'Dynamiczna wyspa · Discord','callIsland',[
   ['off','Wyłączona'],['auto','Auto · 8 s'],['compact','Zwinięta'],['pinned','Rozwinięta']
 ],'off',value=>{
  style=value;lastId='';reveal(false);placeCall();
  if(watch())syncVoice();
 });
 const pref=$('[data-option=callIsland]');
 function sync(){
  pref.disabled=clock.hidden;placeCall();
  if(watch())syncVoice();
 }
 $('[data-option=stripVisible]').addEventListener('change',sync);sync();
})();
