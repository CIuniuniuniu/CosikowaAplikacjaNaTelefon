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
 if(!r.ok)throw Error(r.status===401?'Połącz ponownie kabel i uruchom START-USB.':(r.status===409 && (r.headers.get('content-type')||'').includes('text/plain')?await r.text():'PC odrzucił polecenie ('+r.status+').'));
 if((r.headers.get('content-type')||'').includes('json'))return await r.json();
 }finally{clearTimeout(timeout);}
}
let online=false;
async function act(type,value=''){
 try{await api('action/'+type+'?value='+encodeURIComponent(value),'POST');notice.textContent='';return true;}
 catch(e){notice.textContent=e.message;return false;}
}
const views={music:['musicMode','Muzyka'],daily:['daily','Na co dzień'],clock:['clockMode','Zegar'],discord:['discordMode','Discord']};
let mode=Object.prototype.hasOwnProperty.call(views,localStorage.usbMode)?localStorage.usbMode:'music';
function select(next){
 if(mode==='discord'&&next!=='discord')stopPreview();
 mode=next;localStorage.usbMode=mode;
 for(const [k,[id]] of Object.entries(views))$('#'+id).hidden=k!==mode;
 document.body.dataset.view=mode;setTimeout(syncVoice,0);updateMini();refresh();
}
for(const [k,[,title]] of Object.entries(views)){
 const b=document.createElement('button');b.textContent=title;b.onclick=()=>{select(k);$('#settingsDlg').close()};$('#modeButtons').append(b);
}
$('#settings').onclick=()=>$('#settingsDlg').showModal();
all('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
let drawerMotion;
$('#sound').onclick=()=>{
 const panel=$('.side section'),trigger=$('#sound');
 const open=trigger.getAttribute('aria-expanded')!=='true';
 if(drawerMotion)drawerMotion.cancel();trigger.setAttribute('aria-expanded',String(open));panel.hidden=false;
 const closed={opacity:0,transform:'translateX(26px) scale(.94)'},shown={opacity:1,transform:'translateX(0) scale(1)'};
 drawerMotion=panel.animate(open?[closed,shown]:[shown,closed],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:200,easing:'ease-out'});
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
 line.setAttribute('d',history.map((v,j)=>v==null?'':((j===0||history[j-1]==null)?'M':'L')+((30-history.length+j)*3)+' '+(31-.30*v)).join(' '));};});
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
['prev','play','next'].forEach((a,i)=>transport[i].onclick=()=>act('media',a));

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
 if(!wanted){miniBusy=false;return;}
 bar.querySelector('.mini-buttons').hidden=mode==='clock' && !$('#clockSkip').checked;
 try{
  miniBusy=true;const song=await api('state/mini');
  if(request!==miniRequest)return;
  bar.hidden=mode==='daily'?!song.open:!song.playing;
  if(bar.hidden)return;
  const image=bar.querySelector('img');image.hidden=!song.cover;
  bar.querySelector('.mini-note').hidden=!!song.cover;
  if(song.cover && image.getAttribute('src')!==song.cover)image.src=song.cover;
  if(mode==='daily'){
   bar.querySelector('.byline').textContent=[song.artist,song.album].filter(Boolean).join(' · ');
   const toggle=bar.querySelector('[data-skip="play"]');
   toggle.textContent=song.playing?'❚❚':'▶';toggle.setAttribute('aria-label',song.playing?'Pauza':'Wznów');
   if(!song.cover)bar.style.removeProperty('--album');
  }
  const title=bar.querySelector('.mini-title');if(title)title.textContent=song.title;
  for(const button of bar.querySelectorAll('button'))button.disabled=!song[button.dataset.skip];
 }catch{if(request===miniRequest)bar.hidden=true;}finally{if(request===miniRequest)miniBusy=false;}
}
let polling=false;
async function refresh(){
 if(mode==='discord'||polling)return;polling=true;const requested=mode;
 try{
 const s=await api('state/'+requested);
 if(requested!==mode)return;
 if(!online)notice.textContent='';online=true;
 if(mode==='music'){
 $('.music h2').textContent=s.title;$('.music p').textContent=s.artist;const art=$('.art');
 if(s.cover && art.getAttribute('src')!==s.cover)art.src=s.cover;
 if(!s.cover)document.body.style.removeProperty('--album');
 art.hidden=!s.cover;$('.disc').hidden=!!s.cover;
 [s.prev,s.play,s.next].forEach((ok,i)=>transport[i].disabled=!ok);
 transport[1].textContent=s.playing?'❚❚':'▶';transport[1].setAttribute('aria-label',s.playing?'Pauza':'Wznów');
 $('.progress').hidden=s.progress==null;$('.line').style.setProperty('--progress',Math.max(0,Math.min(100,s.progress||0))+'%');$('#times').textContent=s.times;
 if(!drag&&!sending){level=s.volume||0;volume(s.volume);}$('#mute').setAttribute('aria-label',s.muted?'Włącz dźwięk':'Wycisz');$('#mute').title=$('#mute').getAttribute('aria-label');$('.side').classList.toggle('muted',!!s.muted);
 }else if(mode==='daily'){s.metrics.forEach((v,i)=>gauges[i](v));$('.quota').textContent=s.quota;}
 else{$('#degrees').textContent=s.outside;$('#feels').textContent=s.feels;}
 }catch(e){online=false;notice.textContent='Połączenie USB · '+e.message;}finally{polling=false;}
}
function clock(){const t=new Date().toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'});$('header time').textContent=$('#big').textContent=t;}
clock();select(mode);setInterval(clock,1000);setInterval(()=>{refresh();if(!miniBusy)updateMini();},2000);
let wake;
async function keepAwake(){try{if(!document.hidden && (!wake||wake.released))wake=navigator.wakeLock && await navigator.wakeLock.request('screen');}catch{}}
document.addEventListener('visibilitychange',keepAwake);keepAwake();

function colorFromArt(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
 const ctx=canvas.getContext('2d');ctx.drawImage(this,0,0,32,32);
 const pixels=ctx.getImageData(0,0,32,32).data,bins=new Map();
 for(let i=0;i<pixels.length;i+=4){
  const rgb=[pixels[i],pixels[i+1],pixels[i+2]],max=Math.max(...rgb),min=Math.min(...rgb);
  if(pixels[i+3]<128||max<35||max-min<20)continue;
  const key=rgb.map(v=>v>>6).join('-'),b=bins.get(key)||[0,0,0,0];
  b[0]++;rgb.forEach((v,j)=>b[j+1]+=v);bins.set(key,b);
 }
 const top=[...bins.values()].sort((a,b)=>b[0]-a[0])[0];
 (this.closest('.mini')||document.body).style.setProperty('--album',top?'rgb('+top.slice(1).map(v=>Math.round(v/top[0])).join(',')+')':'#44d62c');
};

$('.art').onload=colorFromArt;$('#daily .mini img').onload=colorFromArt;
$('#pairDiscord').onclick=async()=>{
 if(await act('pair-discord'))$('#pairDiscord').textContent='Dokończ w oknie na komputerze';
};
const dcShapes={
 mute:'<rect x="9" y="2" width="6" height="13" rx="3" fill="currentColor"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/>',
 deaf:'<path d="M3 16v-5a9 9 0 0 1 18 0v5"/><g fill="currentColor"><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></g>',
 leave:'<path fill="currentColor" d="M2 14c1-6 19-6 20 0l-1 3-5-1v-3a15 15 0 0 0-8 0v3l-5 1Z"/>',
 join:'<path d="M4 5l3-2 4 5-2 3 4 4 3-2 5 4-2 3C13 23 1 10 4 5Z" fill="currentColor"/>',
 watch:'<rect x="2" y="4" width="20" height="14" rx="3"/><path d="M9 21h6M10 8l5 3-5 3Z" fill="currentColor"/>'
};
function dcIcon(kind,off=false){
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+dcShapes[kind]+(off?'<path d="M3 3l18 18" stroke="#401f32" stroke-width="5"/><path d="M3 3l18 18" stroke-width="2.8"/>':'')+'</svg>';
}
let voicePending=false,voiceAction=false,voiceKey='',previewId=0,watching=false,frameUrl='',currentRoom=null;
const joinInput=$('#dcJoin input');
joinInput.value=localStorage.dcLastId||'';
$('#watch').innerHTML=dcIcon('watch');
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
function renderVoice({voice,status,rpcCode}){
 const active=!!voice,idle=status==='idle';
 if(watching&&(!active||currentRoom!==voice.id))stopPreview();
 currentRoom=voice?.id;
 $('#dcSignal').hidden=!active&&!idle;
 $('#dcWelcome').hidden=active;
 $('#pairDiscord').hidden=active||idle;
 $('#dcJoin').hidden=!idle;
 $('#voiceState').textContent=({idle:localStorage.dcLastRoom?'Wróć na kanał „'+localStorage.dcLastRoom+'”':'Dołącz do kanału głosowego',configuration:'Połącz swoje konto z panelem',connection:'Uruchom Discord na komputerze',authentication:'Sesja wygasła. Połącz konto ponownie.',permissions:'Brak dostępu do rozmowy',busy:'Łączenie…'}[status]||'Połączenie niedostępne')+(rpcCode?' · RPC '+rpcCode:'');
 $('#room').textContent=voice?.channel|| (active?'Rozmowa głosowa':'Discord');
 $('#people').hidden=!active||watching;
 for(const row of all('.voiceActions'))row.hidden=!active;
 const members=voice?.members||[];
 $('#dcCount').textContent=active?members.length:'';
 if(!active){voiceKey='';$('#people').replaceChildren();$('#smallFaces').replaceChildren();return;}
 if(voice.id&&(localStorage.dcLastId!==voice.id||localStorage.dcLastRoom!==(voice.channel||''))){localStorage.dcLastRoom=voice.channel||'';localStorage.dcLastId=voice.id;joinInput.value=voice.id;}
 const key=JSON.stringify(voice);
 if(key===voiceKey)return;
 voiceKey=key;
 for(const b of all('.voiceActions button[data-voice]')){
  const kind=b.dataset.voice,off=!!voice[kind]||(kind==='mute'&&voice.deaf);
  b.innerHTML=dcIcon(kind,off);
  if(kind==='leave')continue;
  b.setAttribute('aria-pressed',String(!!off));
  b.setAttribute('aria-label',(off?'Włącz ':'Wycisz ')+(kind==='mute'?'mikrofon':'słuchawki'));
 }
 const people=$('#people'),small=$('#smallFaces');
 people.replaceChildren();small.replaceChildren();
 members.forEach((p,i)=>{
  const card=document.createElement('div'),label=document.createElement('b');
  card.className='dcPerson';label.textContent=p.name;
  card.append(makeFace(p),label);
  if(p.deaf||p.muted){
   const badge=document.createElement('span');badge.className='dcBadge';
   badge.innerHTML=dcIcon(p.deaf?'deaf':'mute',true);card.append(badge);
  }
  if(p.live){const live=document.createElement('em');live.textContent='LIVE';card.append(live);}
  people.append(card);
  if(i<4)small.append(makeFace(p));
 });
 if(members.length>4)small.append(' +'+(members.length-4));
}
async function syncVoice(){
 if(voiceAction||voicePending||document.hidden||!['daily','discord'].includes(mode))return;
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
function stopPreview(){
 if(!watching)return;
 watching=false;previewId++;$('#screen').classList.remove('enlarged');
 $('#watch').setAttribute('aria-pressed','false');
 $('#watch').setAttribute('aria-label','Podgląd streama');
 $('#screen').hidden=true;$('#people').hidden=!currentRoom;
 $('#screen img').hidden=true;$('#screen img').removeAttribute('src');
 if(frameUrl)URL.revokeObjectURL(frameUrl);frameUrl='';
 api('preview/stop','POST').catch(()=>{});
}
$('#screen img').onclick=()=>$('#screen').classList.toggle('enlarged');
$('#watch').onclick=async()=>{
 if(watching){stopPreview();return;}
 const id=++previewId;
 watching=true;notice.textContent='';
 $('#watch').setAttribute('aria-pressed','true');$('#watch').setAttribute('aria-label','Zatrzymaj podgląd');
 $('#people').hidden=true;$('#screen').hidden=false;
 const hint=$('#screen span'),img=$('#screen img');
 hint.hidden=false;hint.textContent='Na PC wybierz wydzielone okno transmisji Discorda';
 try{
  const start=await fetch('/api/preview/start',{method:'POST',headers:{Authorization:'Bearer '+key}});
  if(id!==previewId)return;
  if(!start.ok)throw Error(start.status===409?await start.text():'Nie udało się uruchomić podglądu.');
  hint.textContent='Czekam na obraz…';
  while(id===previewId){
   const r=await fetch('/api/preview/frame',{headers:{Authorization:'Bearer '+key}});
   if(!r.ok)throw Error('Podgląd zakończony.');
   if(r.status===200){
    const data=await r.blob();if(id!==previewId)return;
    const old=frameUrl;frameUrl=URL.createObjectURL(data);img.src=frameUrl;
    img.hidden=false;hint.hidden=true;if(old)URL.revokeObjectURL(old);
   }
   await new Promise(resolve=>setTimeout(resolve,200));
  }
 }catch(e){if(id===previewId){stopPreview();notice.textContent=e.message;}}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPreview();else syncVoice();});
window.addEventListener('pagehide',stopPreview);
syncVoice();setInterval(syncVoice,2200);
