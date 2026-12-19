'use strict';
// Manual choices suppress only the currently active events. A fresh start re-arms a rule.
function viewRules(initial, now){
 let base=initial, playing=false, call=false, ignoreSong=false, ignoreCall=false;
 let lastInput=now, pausedAt=null, idleClock=false;
 return {
  manual(view,at){
   base=view;idleClock=false;ignoreSong=playing;ignoreCall=call;lastInput=at;
  },
  touch(at,wake=false){lastInput=at;if(wake)idleClock=false;},
  spotify(active,at){
   if(active){
    if(!playing&&pausedAt===null)lastInput=at;
    playing=true;pausedAt=null;
   }else if(playing&&pausedAt===null)pausedAt=at;
  },
  discord(active,at){
   if(active!==call){ignoreCall=false;lastInput=at;}
   call=active;
  },
  change(key,at){
   lastInput=at;
   if(key==='onPlay')ignoreSong=false;
   if(key==='onCall')ignoreCall=false;
  },
  resolve(prefs,at){
   if(pausedAt!==null&&at-pausedAt>=5000){
    playing=false;ignoreSong=false;pausedAt=null;lastInput=at;
   }
   if(call&&!ignoreCall&&prefs.onCall==='discord'){idleClock=false;return 'discord';}
   if(playing&&!ignoreSong&&prefs.onPlay==='music'){idleClock=false;return 'music';}
   idleClock=Number(prefs.idleAfter)>0&&(idleClock||at-lastInput>=Number(prefs.idleAfter)*1000);
   if(idleClock)return 'clock';
   return base;
  }
 };
}
function isNightTime(start,end,at){
 return start<end ? at>=start&&at<end : at>=start||at<end;
}
function mountRules(){
 const now=()=>performance.now();
 const start=Object.hasOwnProperty.call(views,design.startView)?design.startView:mode;
 const rules=viewRules(start,now());
 window.panelRules={
  manual:next=>rules.manual(next,now()),
  spotify:active=>rules.spotify(!!active,now())
 };
 window.p4CallState=active=>rules.discord(active,now());
 function activity(){rules.touch(now());}
 let touching=false;
 document.addEventListener('pointerdown',()=>{touching=true;activity();},true);
 // Tapping the call or music controls must not dismiss an idle clock.
 document.getElementById('clockMode').addEventListener('click',e=>{
  if(!e.target.closest('button,.mini'))rules.touch(now(),true);
 });
 for(const type of ['pointerup','pointercancel','keydown','visibilitychange']){
  document.addEventListener(type,()=>{touching=false;activity();},true);
 }
 window.addEventListener('blur',()=>{touching=false;});
 const lock='dialog[open],.layoutEditor,#studio:not([hidden])';
 function evaluate(){
  if(document.hidden)return;
  const time=new Date(),at=time.getHours()*60+time.getMinutes();
  const minute=v=>parseInt(v,10)*60+Number(v.slice(-2));
  const dim=Number(design.nightDim)||0;
  const night=dim&&isNightTime(minute(design.nightStart||'22:00'),minute(design.nightEnd||'07:00'),at);
  const brightness=night?1-dim/100:1;
  document.body.classList.toggle('p4Dim',!!night);
  if(document.body.style.getPropertyValue('--panel-brightness')!==String(brightness))
   document.body.style.setProperty('--panel-brightness',brightness);
  if(touching||document.querySelector(lock)){activity();return;}
  const desired=rules.resolve(design,now());
  if(desired!==mode)select(desired,true);
 }
 function group(title){
  const box=make('div');box.className='groupBox';box.append(make('h3',title));autoOptions.append(box);return box;
 }
 const viewsBox=group('Zmiana widoku');
 const nightBox=group('Przyciemnienie nocne');
 const off=['off','Bez zmian'];
 setting(viewsBox,'Po uruchomieniu','startView',[['last','Ostatni widok'],['daily','Na co dzień'],['music','Muzyka'],['clock','Zegar'],['discord','Discord']],'last',()=>{});
 setting(viewsBox,'Po bezczynności','idleAfter',[off,['30','Zegar po 30 s'],['60','Zegar po 1 min'],['180','Zegar po 3 min'],['300','Zegar po 5 min'],['900','Zegar po 15 min']],'off',()=>{});
 setting(viewsBox,'Gdy gra Spotify','onPlay',[off,['music','Pokaż muzykę']],'off',v=>{window.p4WatchMusic=v==='music';});
 setting(viewsBox,'W rozmowie','onCall',[off,['discord','Pokaż Discord']],'off',v=>{window.p4WatchCalls=v==='discord';});
 viewsBox.append(make('small','Rozmowa ma pierwszeństwo przed muzyką. Po wyjściu z rozmowy lub 5 s pauzy wraca poprzedni widok. Ręczny wybór jest ważniejszy.'));
 viewsBox.append(make('small','Dotknij cyfr zegara po bezczynności, aby wrócić.'));
 const hours=make('div');hours.className='p4Hours';
 setting(nightBox,'Przyciemnij o','nightDim',[['0','Wyłączone'],['20','20%'],['40','40%'],['60','60%']],'0',v=>{hours.hidden=v==='0';});
 for(const [key,title,initial] of [['nightStart','Od','22:00'],['nightEnd','Do','07:00']]){
  const row=make('label',title),time=make('input');
  row.className='setting';time.type='time';time.value=design[key]||initial;
  time.onchange=()=>{
   if(!time.value){time.value=design[key]||initial;return;}
   design[key]=time.value;saveDesign();
  };
  row.append(time);hours.append(row);
 }
 nightBox.append(hours,make('small','Według godziny telefonu. Przyciemnia widoki panelu bez zmiany jasności systemowej. Jednakowe godziny oznaczają całą dobę.'));
 autoOptions.addEventListener('change',e=>{
  rules.change(e.target.dataset.option,now());
  if(e.target.dataset.option==='onCall')syncVoice();
  if(e.target.dataset.option==='onPlay')updateMini();
  evaluate();
 });
 evaluate();setInterval(evaluate,500);
}
