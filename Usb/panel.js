'use strict';
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
let key=sessionStorage.usbKey;
function readSession(){
 if(location.hash.length>1){key=location.hash.slice(1);sessionStorage.usbKey=key;history.replaceState(null,'','/');}
}
readSession();
window.addEventListener('hashchange',()=>{readSession();refresh();});
const notice=$('#notice');
async function api(path,method='GET'){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 try{
 const r=await fetch('/api/'+path,{method,headers:{Authorization:'Bearer '+key},signal:controller.signal});
 if(r.status===401 && location.pathname==='/panel'){
  sessionStorage.removeItem('usbKey');
  location.replace('/');
  throw Error('Połącz iPada ponownie.');
 }
 if(!r.ok)throw Error(r.status===401?'Połącz ponownie kabel i uruchom START-USB.':(r.status===409 && (r.headers.get('content-type')||'').includes('text/plain')?await r.text():'PC odrzucił polecenie ('+r.status+').'));
 if((r.headers.get('content-type')||'').includes('json'))return await r.json();
 }finally{clearTimeout(timeout);}
}
let online=false;
async function act(type,value=''){
 try{await api('action/'+type+'?value='+encodeURIComponent(value),'POST');notice.textContent='';return true;}
 catch(e){notice.textContent=e.message;return false;}
}
const themeImage=new Image();
function applyCover(){
 if(mode==='music')return;
 dailyAccent(themeImage.dataset.color);
 for(const mini of all('.mini'))mini.style.setProperty('--album',document.body.style.getPropertyValue('--orbit'));
}
themeImage.onload=()=>{themeImage.dataset.color=coverAccent(themeImage);applyCover();};
themeImage.onerror=()=>{themeImage.dataset.color='';applyCover();};
function syncCover(song){
 if(window.panelRules)panelRules.spotify(song.playing);
 if(mode==="daily"&&window.paintLyrics)window.paintLyrics(song);
 const url=song.open&&song.cover||'';
 if(!url){themeImage.removeAttribute('src');themeImage.dataset.color='';}
 else if(themeImage.getAttribute('src')!==url)themeImage.src=url;
 applyCover();
}
const views={music:['musicMode','Muzyka'],daily:['daily','Na co dzień'],clock:['clockMode','Zegar'],discord:['discordMode','Discord']};
let mode=Object.prototype.hasOwnProperty.call(views,localStorage.usbMode)?localStorage.usbMode:'music';
function dailyAccent(color){
 const accent=window.fixedAccent||color||'#b69afa';
 document.body.style.setProperty('--orbit',accent);
 $('#clockStrip').style.setProperty('--art-color',accent);
}
addWave($('#daily .mini'));
function select(next,temporary=false){
 if(!temporary){
  localStorage.usbMode=next;
  if(window.panelRules)panelRules.manual(next);
 }
 if(mode!==next){
  showClockVoice(false);
  $('#clockStrip').style.removeProperty('--art-color');
  playbackMotion(false);
  if(next==='music'||next==='daily')dailyAccent(next==='music'&&!$('.art').hidden?$('.music').style.getPropertyValue('--album'):'');
 }
 mode=next;$('#compactViews').value=mode;
 for(const [k,[id]] of Object.entries(views))$('#'+id).hidden=k!==mode;
 document.body.dataset.view=mode;window.p4Island?.refresh();setTimeout(syncVoice,0);updateMini();refresh();
}
for(const [k,[,title]] of Object.entries(views)){
 $('#compactViews').add(new Option(title,k));
 const b=document.createElement('button');b.textContent=title;b.onclick=()=>{select(k);$('#settingsDlg').close()};$('#modeButtons').append(b);
}
$('#compactViews').onchange=function(){select(this.value);$('#settingsDlg').close();};
$('#dailyLock').onclick=()=>act('lock');
$('#settings').onclick=()=>{
 all('#modeButtons button').forEach((button,i)=>button.setAttribute('aria-pressed',String(Object.keys(views)[i]===mode)));
 $('#settingsDlg').showModal();
};
all('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
let drawerMotion;
$('#sound').onclick=()=>{
 const panel=$('.side section'),trigger=$('#sound');
 const open=trigger.getAttribute('aria-expanded')!=='true';
 if(drawerMotion)drawerMotion.cancel();trigger.setAttribute('aria-expanded',String(open));panel.hidden=false;
 const closed={opacity:0,transform:'translateX(26px) scale(.94)'},shown={opacity:1,transform:'translateX(0) scale(1)'};
 drawerMotion=panel.animate(open?[closed,shown]:[shown,closed],{duration:document.documentElement.dataset.uiMotion==='quiet'||matchMedia('(prefers-reduced-motion: reduce)').matches?0:200,easing:'ease-out'});
 drawerMotion.onfinish=()=>{panel.hidden=!open;};
};
const audio=$('#volume'), meters=$('.meters');
function ring(e,label,color){
 e.classList.add('ring');e.style.setProperty('--tone',color);
 e.innerHTML='<span><strong>—</strong><small></small></span>';e.querySelector('small').textContent=label;
 return n=>{e.style.setProperty('--pct',(n||0)+'%');e.querySelector('strong').textContent=n==null?'—':Math.round(n)+'%';};
}
const gauges=['CPU','GPU','RAM','Dysk'].map((name,i)=>{const e=document.createElement('div');meters.append(e);const update=ring(e,name,['#81dcb2','#ad9be7','#efb580','#81bfdb'][i]);
 const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
 chart.setAttribute('viewBox','0 0 90 32');chart.setAttribute('preserveAspectRatio','none');
 const line=document.createElementNS(chart.namespaceURI,'path');chart.append(line);e.append(chart);
 const history=[];return value=>{update(value);history.push(value);if(history.length>30)history.shift();
 line.setAttribute('d',history.map((v,j)=>v==null?'':((j===0||history[j-1]==null)?'M':'L')+(90*j/Math.max(1,history.length-1))+' '+(31-.30*v)).join(' '));};});
const volume=ring(audio,'GŁOŚNOŚĆ','#44d62c');
let desired=null,sending=false,level=0,drag=false;
async function sendLevel(){
 if(sending)return;sending=true;
 try{while(desired!==null){const v=desired;desired=null;if(!await act('volume',v)){desired=null;break;}}}finally{sending=false;}
}
function adjust(n){level=Math.min(100,Math.max(0,Math.round(n)));volume(level);audio.setAttribute('aria-valuenow',level);desired=level;sendLevel();}
function turn(e){const r=audio.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;if(Math.hypot(x,y)>8)adjust((Math.atan2(x,-y)*180/Math.PI+135)/270*100);}
audio.onpointerdown=e=>{if(online){drag=true;audio.setPointerCapture(e.pointerId);turn(e);}};
audio.onpointermove=e=>{if(drag)turn(e);};audio.onlostpointercapture=()=>drag=false;
audio.onkeydown=e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();adjust(level+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1));}};
$('#mute').onclick=()=>act('mute');const lock=$('.side .buttons button:last-child');lock.disabled=false;lock.onclick=()=>{act('lock');};
const transport=all('.music .buttons button');
['prev','play','next'].forEach((a,i)=>transport[i].onclick=async()=>{if(await act('media',a))refresh(true);});

function addButton(parent,title,fn){const b=document.createElement('button');b.textContent=title;b.onclick=fn;parent.append(b);return b;}
function menu(){
 const box=$('#links');box.textContent='';
 for(const site of ['Messenger','YouTube','Instagram'])addButton(box,site,()=>{act('site',site.toLowerCase());$('#bookmarks').close();});
 addButton(box,'✉ Maile · GM',async()=>{box.textContent='';try{const mail=await api('mail');for(const m of mail)addButton(box,m.name,()=>{act('mail',m.id);$('#bookmarks').close();});if(!mail.length)box.textContent='Folder GM w Brave nie zawiera zakładek.';}catch(e){box.textContent=e.message;}});
 if(!$('#bookmarks').open)$('#bookmarks').showModal();
}
const apps=['Brave','Discord','Spotify','League of Legends','Eksplorator','ChatGPT'];
all('.grid button').forEach((b,i)=>{
 b.disabled=false;b.textContent='';const img=new Image();img.alt='';img.src='/icons/'+['brave','discord','spotify','leagueoflegends','folder','openai'][i]+'.svg';b.append(img,apps[i]);
 let held=false,timer;
 b.onclick=()=>{if(!held)act('launch',apps[i]);held=false;};
 if(apps[i]!=='ChatGPT')albumShortcut(b,img);
 if(i===0){b.id='brave';b.onpointerdown=()=>{held=false;timer=setTimeout(()=>{held=true;menu();},550);};b.onpointerup=b.onpointerleave=b.onpointercancel=()=>clearTimeout(timer);b.oncontextmenu=e=>{e.preventDefault();clearTimeout(timer);held=true;menu();};}
});
const miniPrefs=['dailyMusic','clockMusic','clockSkip'];
let miniRequest=0,miniBusy=false;
for(const pref of miniPrefs){
 const input=$('#'+pref);
 input.checked=localStorage.getItem(pref)===null?pref!=='clockSkip':localStorage.getItem(pref)==='true';
 input.onchange=()=>{localStorage.setItem(pref,String(input.checked));updateMini();};
}
for(const button of all('[data-skip]'))button.onclick=async()=>{if(await act('media',button.dataset.skip))updateMini();};
async function updateMini(){
 const request=++miniRequest;
 $('#clockSkip').disabled=!$('#clockMusic').checked;
 const wanted=mode==='daily' && $('#dailyMusic').checked || mode==='clock' && $('#clockMusic').checked;
 const bar=mode==='daily'?$('#daily .mini'):$('#clockMode .mini');
 for(const item of all('.mini'))if(!wanted || item!==bar)item.hidden=true;
 if(!wanted){
  // The accent still follows Spotify when its transport strip is hidden.
  if(mode!=='music'&&(!window.fixedAccent||(mode==='daily'&&window.lyricsEnabled)||window.p4WatchMusic)){
   try{const song=await api('state/mini');if(request===miniRequest)syncCover(song);}catch{}
  }
  if(mode==='daily')playbackMotion(false);
  miniBusy=false;return;
 }
 bar.querySelector('.mini-buttons').hidden=mode==='clock' && !$('#clockSkip').checked;
 try{
  miniBusy=true;const song=await api('state/mini');
  if(request!==miniRequest)return;
  syncCover(song);
  bar.hidden=mode==='daily'?!song.open:!song.playing;
  if(mode==='daily'){
   bar.style.setProperty('--album',document.body.style.getPropertyValue('--orbit'));
   playbackMotion(song.open&&song.playing);
  }
  if(bar.hidden)return;
  const image=bar.querySelector('img');image.hidden=!song.cover;
  bar.querySelector('.mini-note').hidden=!!song.cover;
  if(!song.cover)image.removeAttribute('src');
  else if(image.getAttribute('src')!==song.cover)image.src=song.cover;
  if(mode==='daily'){
   if(bar.updateRibbon)bar.updateRibbon(song);
   else bar.pendingTrack=song;
   bar.querySelector('.byline').textContent=[song.artist,song.album].filter(Boolean).join(' · ');
   const toggle=bar.querySelector('[data-skip="play"]');
   toggle.textContent=song.playing?'❚❚':'▶';toggle.setAttribute('aria-label',song.playing?'Pauza':'Wznów');
   if(!song.cover)bar.style.removeProperty('--album');
  }
  const title=bar.querySelector('.mini-title');if(title)title.textContent=song.title;
  for(const button of bar.querySelectorAll('button'))button.disabled=!song[button.dataset.skip];
 }catch{if(request===miniRequest){bar.hidden=true;if(mode==='daily')playbackMotion(false);}}finally{if(request===miniRequest)miniBusy=false;}
}
const updatePlayer=spotifyPlayer($('.music'),$('.art'),$('#times'),act);
let polling=false,refreshQueued=false;
async function refresh(force=false){
 if(mode==='discord')return;
 if(polling){if(force)refreshQueued=true;return;}
 polling=true;const requested=mode;
 try{
 const s=await api('state/'+requested);
 if(requested!==mode)return;
 if(!online)notice.textContent='';online=true;
 if(mode==='music'){
 $('.music h2').textContent=s.title;$('.music p').textContent=s.artist;const art=$('.art');
 if(s.cover && art.getAttribute('src')!==s.cover)art.src=s.cover;
 if(!s.cover)art.removeAttribute('src');
 art.hidden=!s.cover;$('.disc').hidden=!!s.cover;
 [s.prev,s.play,s.next].forEach((ok,i)=>transport[i].disabled=!ok);
 transport[1].textContent=s.playing?'❚❚':'▶';transport[1].setAttribute('aria-label',s.playing?'Pauza':'Wznów');
 updatePlayer(s,!!s.cover);
 if(window.panelRules)panelRules.spotify(s.playing);
 if(!drag&&!sending){level=s.volume||0;volume(s.volume);}$('#mute').setAttribute('aria-label',s.muted?'Włącz dźwięk':'Wycisz');$('#mute').title=$('#mute').getAttribute('aria-label');$('.side').classList.toggle('muted',!!s.muted);
 }else if(mode==='daily'){s.metrics.forEach((v,i)=>gauges[i](v));$('.quota').textContent=s.quota;}
 else{$('#degrees').textContent=s.outside;$('#feels').textContent=s.feels;}
 }catch(e){online=false;notice.textContent='Połączenie USB · '+e.message;}finally{
  polling=false;
  if(refreshQueued||requested!==mode){refreshQueued=false;refresh();}
 }
}
function clock(){const t=new Date().toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'});clockDigits($('#clockStrip'),t);if(window.paintClock)window.paintClock();else $('#big').textContent=t;}
clock();select(mode);setInterval(clock,1000);setInterval(()=>{
 if(document.hidden)return;
 refresh();if(!miniBusy)updateMini();
},2000);
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden){refresh();updateMini();}
});
let wake;
async function keepAwake(){try{if(!document.hidden && (!wake||wake.released))wake=navigator.wakeLock && await navigator.wakeLock.request('screen');}catch{}}
document.addEventListener('visibilitychange',keepAwake);keepAwake();

$('#pairDiscord').onclick=async()=>{
 if(await act('pair-discord'))$('#pairDiscord').textContent='Dokończ w oknie na komputerze';
};
const dcShapes={
 mute:'<rect x="9" y="2" width="6" height="13" rx="3" fill="currentColor"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/>',
 deaf:'<path d="M3 16v-5a9 9 0 0 1 18 0v5"/><g fill="currentColor"><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></g>',
 leave:'<path fill="currentColor" d="M2 14c1-6 19-6 20 0l-1 3-5-1v-3a15 15 0 0 0-8 0v3l-5 1Z"/>',
 join:'<path d="M4 5l3-2 4 5-2 3 4 4 3-2 5 4-2 3C13 23 1 10 4 5Z" fill="currentColor"/>',
};
function dcIcon(kind,off=false){
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+dcShapes[kind]+(off?'<path d="M3 3l18 18" stroke="#401f32" stroke-width="5"/><path d="M3 3l18 18" stroke-width="2.8"/>':'')+'</svg>';
}
let voicePending=false,voiceAction=false,voiceKey='';
const joinInput=$('#dcJoin input');
joinInput.value=localStorage.dcLastId||'';
$('[data-voice=join]').insertAdjacentHTML('afterbegin',dcIcon('join'));
function makeFace(person){
 const face=document.createElement('span');face.className='dcFace';
 face.textContent=Array.from(person.name||'?')[0].toUpperCase();
 if(/^\d{1,20}$/.test(person.id)&&/^(a_)?[0-9a-f]{32}$/i.test(person.avatar)){
  const img=new Image();img.alt='';img.referrerPolicy='no-referrer';
  img.onerror=()=>img.remove();img.src='https://cdn.discordapp.com/avatars/'+person.id+'/'+person.avatar+'.png?size=128';
  face.append(img);
 }
 return face;
}
// The clock shares the same call state and commands as the Discord view.
// Use the existing header so the clock and its music strip never sit behind controls.
const clockDock=$('#clockVoice'),clockRoster=document.createElement('span'),clockRoom=document.createElement('span');
clockRoster.className='callRoster';clockRoom.className='callChannel';
clockDock.setAttribute('role','group');
clockDock.setAttribute('aria-label','Rozmowa na Discordzie');
clockDock.querySelector('img').after(clockRoom,clockRoster);
$('.desk>header').append(clockDock);
function showClockVoice(show){
 $('#clockVoice').hidden=!show;
 document.body.classList.toggle('hasClockVoice',show);
}
let lastCall=null;
function placeCall(){
 const inClock=!!lastCall&&mode==='clock'&&clockDiscord.checked;
 const inStrip=!!window.p4Island?.paint(lastCall);
 for(const row of all('.voiceActions:not(#clockVoice)')){
  const hide=!lastCall||(inStrip && mode==='daily' && !!row.closest('#voiceTile'));
  if(row.hidden!==hide)row.hidden=hide;
 }
 clockDock.hidden=!inClock||inStrip;
 document.body.classList.toggle('hasClockVoice',inClock);
}
function renderVoice({voice,status,rpcCode}){
 const active=!!voice,idle=status==='idle';
 if(status!=='busy'&&status!=='offline'&&window.p4CallState)window.p4CallState(active);
 $('#dcSignal').hidden=!active&&!idle;
 $('#dcWelcome').hidden=active;
 $('#pairDiscord').hidden=active||idle;
 $('#dcJoin').hidden=!idle;
 $('#voiceState').textContent=({idle:localStorage.dcLastRoom?'Wróć na kanał „'+localStorage.dcLastRoom+'”':'Dołącz do kanału głosowego',configuration:'Połącz swoje konto z panelem',connection:'Uruchom Discord na komputerze',authentication:'Sesja wygasła. Połącz konto ponownie.',permissions:'Brak dostępu do rozmowy',busy:'Łączenie…'}[status]||'Połączenie niedostępne')+(rpcCode?' · RPC '+rpcCode:'');
 $('#room').textContent=voice?.channel|| (active?'Rozmowa głosowa':'Discord');
 $('#people').hidden=!active;
 lastCall=voice||null;placeCall();
 const members=voice?.members||[];
 $('#dcCount').textContent=active?members.length:'';
 if(!active){clockRoom.textContent='';clockRoster.textContent='';voiceKey='';$('#people').textContent='';$('#smallFaces').textContent='';return;}
 if(voice.id&&(localStorage.dcLastId!==voice.id||localStorage.dcLastRoom!==(voice.channel||''))){localStorage.dcLastRoom=voice.channel||'';localStorage.dcLastId=voice.id;joinInput.value=voice.id;}
 const key=JSON.stringify(voice);
 if(key===voiceKey)return;
 voiceKey=key;
 clockRoom.textContent=voice.channel||'Rozmowa';
 clockRoster.textContent='';
 if(clockDiscord.checked){
  for(const person of members.slice(0,3)){
   const avatar=makeFace(person);
   avatar.title=person.name;avatar.setAttribute('aria-label',person.name);
   clockRoster.append(avatar);
  }
  if(members.length>3)clockRoster.append('+'+(members.length-3));
 }
 for(const b of all('.voiceActions button[data-voice]')){
  const kind=b.dataset.voice,off=!!voice[kind]||(kind==='mute'&&voice.deaf);
  b.innerHTML=dcIcon(kind,off);
  if(kind==='leave')continue;
  b.setAttribute('aria-pressed',String(!!off));
  b.setAttribute('aria-label',(off?'Włącz ':'Wycisz ')+(kind==='mute'?'mikrofon':'słuchawki'));
 }
 const people=$('#people'),small=$('#smallFaces');
 people.textContent='';small.textContent='';
 members.forEach((p,i)=>{
  const card=document.createElement('div'),label=document.createElement('b');
  card.className='dcPerson';label.textContent=p.name;
  card.append(makeFace(p),label);
  if(p.deaf||p.muted){
   const badge=document.createElement('span');badge.className='dcBadge';
   badge.innerHTML=dcIcon(p.deaf?'deaf':'mute',true);card.append(badge);
  }
  people.append(card);
  if(i<4)small.append(makeFace(p));
 });
 if(members.length>4)small.append(' +'+(members.length-4));
}
const clockDiscord=$('#clockDiscord');
clockDiscord.checked=localStorage.clockDiscord!=='false';
clockDiscord.onchange=()=>{
 localStorage.clockDiscord=String(clockDiscord.checked);
 voiceKey='';placeCall();
 syncVoice();
};
async function syncVoice(){
 if(voiceAction||voicePending||document.hidden||(!window.p4WatchCalls&&!window.p4Island?.watch()&&!['daily','discord'].includes(mode)&&!(mode==='clock'&&clockDiscord.checked)))return;
 voicePending=true;
 try{const response=await api('discord');if(!voiceAction&&response.status!=='busy')renderVoice(response);}
 catch{renderVoice({status:'offline'});}
 finally{voicePending=false;}
}
async function dcAction(action){
 if(voiceAction)return;
 voiceAction=true;
 for(const b of all('[data-voice]'))b.disabled=true;
 try{await act('discord',action);}
 finally{
  voiceAction=false;
  for(const b of all('[data-voice]'))b.disabled=false;
  syncVoice();
 }
}
all('.voiceActions [data-voice]').forEach(b=>b.onclick=()=>dcAction(b.dataset.voice));
$('#dcJoin').onsubmit=e=>{
 e.preventDefault();
 const m=joinInput.value.trim().match(/^(?:https:\/\/(?:(?:canary|ptb)\.)?discord\.com\/channels\/(?:@me|\d+)\/)?(\d{1,20})\/?$/);
 if(!m){notice.textContent='Wklej ID kanału lub link z opcji „Kopiuj link do kanału”.';return;}
 dcAction('join:'+m[1]);
};
document.addEventListener('visibilitychange',syncVoice);
syncVoice();setInterval(syncVoice,2200);

function gestureAction(type){
 const buttons=mode==='music'?transport:all('#daily .mini-buttons button');
 const b=buttons[{prev:0,play:1,next:2}[type]];
 if(b&&!b.disabled)b.click();
}
musicGestures($('#musicMode'),gestureAction);
musicGestures($('#daily .mini'),gestureAction);
