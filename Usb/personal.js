'use strict';
const designKey='pulpit4.design.v1';
let design={};
try{const saved=JSON.parse(localStorage.getItem(designKey));if(saved && typeof saved==='object'&&!Array.isArray(saved))design=saved;}catch{}
const originalButtons=new Map(all('.grid button').map((button,i)=>[apps[i],button]));
let custom=[],catalogReady=false;
const lists=key=>Array.isArray(design[key])?design[key]:[];
function saveDesign(){
 try{localStorage.setItem(designKey,JSON.stringify(design));$('#savedInfo').textContent='Zapisano na tym telefonie.';}
 catch{$('#savedInfo').textContent='Zapis niedostępny. Zmiany obowiązują w tej sesji.';}
}
function make(tag,text){const e=document.createElement(tag);if(text)e.textContent=text;return e;}
function setting(parent,title,key,choices,fallback,apply){
 const label=make('label',title),select=make('select');label.className='setting';select.dataset.option=key;
 for(const [value,name] of choices){const option=make('option',name);option.value=value;select.append(option);}
 select.value=choices.some(([v])=>v===design[key])?design[key]:fallback;
 function update(){apply(select.value);}
 select.onchange=()=>{design[key]=select.value;update();saveDesign();};
 label.append(select);parent.append(label);update();
}
const musicOptions=$('#musicOptions'),dailyOptions=$('#dailyOptions'),clockOptions=$('#clockOptions');
const garageOptions=make('div');garageOptions.id='garageOptions';clockOptions.after(garageOptions);
const autoOptions=make('div');autoOptions.id='autoOptions';clockOptions.after(autoOptions);
const themeOptions=make('div');themeOptions.id='themeOptions';clockOptions.after(themeOptions);
function tab(id){
 $('#personal').scrollTop=0;
 if($('#optionsBody'))$('#optionsBody').scrollTop=0;
 if(id==='daily'&&$('#daily .mini').previewBars)$('#daily .mini').previewBars();
 for(const [key,box] of Object.entries({music:musicOptions,daily:dailyOptions,clock:clockOptions,theme:themeOptions,auto:autoOptions,garage:garageOptions})){
  box.hidden=key!==id;$('#tabs [data-page="'+key+'"]').setAttribute('aria-pressed',String(key===id));
 }
}
for(const [id,title] of [['music','Muzyka'],['daily','Na co dzień'],['clock','Zegar'],['theme','Wygląd'],['auto','Automatyzacje'],['garage','Garaż']]){
 const b=make('button',title);b.dataset.page=id;b.onclick=()=>tab(id);$('#tabs').append(b);
}
$('#personalOpen').onclick=()=>{$('#settingsDlg').close();tab(mode==='discord'?'daily':mode);$('#personal').showModal();$('#personal').scrollTop=0;loadApps();};
const attr=(key,value)=>document.documentElement.dataset[key]=value;
const css=(key,value)=>document.documentElement.style.setProperty(key,value);
setting(musicOptions,'Kompozycja odtwarzacza','musicLayout',[['studio','Studio'],['classic','Klasyczna'],['sleeve','Duża okładka po lewej'],['reverse','Okładka po prawej']],'studio',v=>attr('musicLayout',v));
setting(musicOptions,'Szerokość paska postępu','progressWidth',[['100','Cała szerokość'],['75','Trzy czwarte'],['50','Połowa']],'100',v=>css('--progress-width',v+'%'));
setting(musicOptions,'Wysokość przycisków','musicKeys',[['48','Standardowa'],['62','Duża'],['74','Bardzo duża']],'48',v=>css('--music-key',v+'px'));
const block=make('div');block.className='dailyGroups';dailyOptions.append(block);
function dailyGroup(name){
 const box=make('div');box.className='groupBox';box.append(make('h3',name));block.append(box);return box;
}
const stripPrefs=dailyGroup('Pasek muzyki'),layoutPrefs=dailyGroup('Układ i skróty');
const meterPrefs=dailyGroup('Komputer na żywo'),otherPrefs=dailyGroup('Widoczne kafelki');
setting(layoutPrefs,'Rozmiar ikon','iconSize',[['25','Standardowe'],['36','Duże'],['48','Bardzo duże']],'25',v=>css('--icon-size',v+'px'));
setting(layoutPrefs,'Kolumny skrótów','columns',[['1','Jedna'],['2','Dwie'],['3','Trzy']],'2',v=>css('--columns',v));

for(const [id,parent] of [['dailyMusic',dailyOptions],['clockMusic',clockOptions],['clockSkip',clockOptions],['clockDiscord',clockOptions]]){
 const row=$('#'+id).closest('label');parent.append(row);row.hidden=false;
}
const visualizer=make('label'),barsSwitch=make('input');
visualizer.className='pref';
barsSwitch.type='checkbox';barsSwitch.id='spotifyBars';
visualizer.append(barsSwitch,document.createTextNode('Wizualizator Spotify'));
const playbackKeys=make('label'),keysInput=make('input');
keysInput.type='checkbox';keysInput.id='dailyTransport';playbackKeys.className='pref';
playbackKeys.append(keysInput,document.createTextNode('Przyciski odtwarzania'));
stripPrefs.append($('#dailyMusic').closest('label'),visualizer,playbackKeys,
 make('small','Dotknij, aby wstrzymać lub wznowić. Przesuń w bok, aby zmienić utwór. W wąskim kafelku z przyciskami wizualizator trafia pod tytuł.'));

spotifyBars($('#daily .mini'),$('#daily .song-info'),$('#daily .mini-buttons'),barsSwitch,()=>key);

function toggleTile(parent,title,key,target){
 const row=make('label');row.className='pref';const input=make('input');input.dataset.option=key;input.type='checkbox';input.checked=design[key]!==false;
 function apply(){target.hidden=!input.checked;}
 input.onchange=()=>{design[key]=input.checked;apply();saveDesign();};
 row.append(input,document.createTextNode(title));parent.append(row);apply();
}
toggleTile(otherPrefs,'Komputer na żywo','showMetrics',$('.meters').closest('section'));
toggleTile(otherPrefs,'Uruchom aplikację','showApps',$('.grid').closest('section'));
otherPrefs.append($('#dailyMusic').closest('label'));
toggleTile(otherPrefs,'Limity Codex','showQuota',$('.quota').closest('section'));
toggleTile(clockOptions,'Temperatura odczuwalna','showFeels',$('#feels'));
// One saved accent for the dashboard, player, Studio and Android inbox.
const paletteBox=make('div'),choices=make('div'),hex=make('input'),hint=make('small');
paletteBox.className='paletteBox';choices.className='swatches';
hex.id='accentHex';hex.maxLength=7;hex.spellcheck=false;hex.setAttribute('aria-label','Kolor HEX');
const validHex=v=>/^#[0-9a-f]{6}$/i.test(v);
hex.value=validHex(design.hex)?design.hex:'#44D62C';
let themeMode;
function repaintTheme(){
 window.fixedAccent=themeMode==='fixed'?hex.value:'';
 if(window.fixedAccent){
  const rgb=hex.value.slice(1).match(/../g).map(x=>parseInt(x,16));
  const l=.213*rgb[0]+.715*rgb[1]+.072*rgb[2];
  if(l<92)window.fixedAccent='#'+rgb.map(x=>Math.round(x+(255-x)*(92-l)/(255-l)).toString(16).padStart(2,'0')).join('');
 }
 document.body.classList.toggle('fixedTheme',!!window.fixedAccent);
 $('.music').refreshTheme();
 if(mode!=='music')applyCover();
 for(const b of choices.children)b.setAttribute('aria-pressed',String(themeMode==='fixed'&&b.dataset.hex===hex.value.toUpperCase()));
 hint.textContent=window.fixedAccent?'Bardzo ciemne odcienie rozjaśniamy dla czytelności.':'Kolor zmieni się wraz z okładką Spotify.';
}
setting(themeOptions,'Kolor interfejsu','themeMode',[['auto','Z okładki Spotify'],['fixed','Własny kolor']],'auto',v=>{
 themeMode=v;if(!validHex(hex.value))hex.value=design.hex||'#44D62C';repaintTheme();
});
function chooseHex(value){
 const normalized='#'+value.trim().replace(/^#/,'').toUpperCase();
 if(!validHex(normalized)){hint.textContent='Wpisz sześć cyfr HEX, np. #44D62C.';return;}
 hex.value=design.hex=normalized;themeOptions.querySelector('select').value=design.themeMode=themeMode='fixed';
 repaintTheme();saveDesign();
}
hex.oninput=()=>chooseHex(hex.value);
hex.onchange=()=>{if(!validHex(hex.value))hex.value=design.hex||'#44D62C';};
for(const [name,value] of Object.entries({Czerwony:'#FF414A',Pomarańczowy:'#FF903F',Żółty:'#FFDA37',Limonka:'#44D62C',Zielony:'#28D987',Turkus:'#38E5DF',Błękit:'#42BEFF',Niebieski:'#467BFF',Fiolet:'#A98BFF',Róż:'#FF75BC',Biały:'#FFFFFF',Srebrny:'#B0BCCA'})){
 const b=make('button');b.title=name;b.setAttribute('aria-label',name);b.dataset.hex=value;
 b.style.setProperty('--chip',value);b.onclick=()=>chooseHex(value);choices.append(b);
}
const preview=make('div','Pulpit 4'),field=make('label','Twój kolor HEX');
preview.className='themePreview';field.className='setting';field.append(hex);
paletteBox.append(preview,choices,field,hint);themeOptions.append(paletteBox);repaintTheme();

const face=$('#big'),sample=$('#fontSample'),weatherBox=$('#clockMode>div:nth-child(2)');
face.classList.add('digits');sample.classList.add('clockScene');$('#clockMode').classList.add('clockScene');
const demoFace=make('div');demoFace.className='digits';sample.textContent='';sample.append(demoFace);
const timePrefs=make('div');timePrefs.className='timePrefs';sample.after(timePrefs);
const controls={};
function clockOption(title,key,values){
 setting(timePrefs,title,key,values,values[0][0],v=>{controls[key]=v;attr(key,v);if(window.paintClock)window.paintClock();});
}
clockOption('Styl zegara','dial',[['plain','Klasyczny'],['cards','Karty'],['neon','Neon'],['outline','Kontur'],['stack','Piętrowy'],['line','Podkreślenie']]);
clockOption('Tło','scene',[['black','Głęboka czerń'],['aurora','Zorza'],['dusk','Zachód słońca'],['ocean','Głębia oceanu'],['matrix','Siatka'],['halo','Poświata okładki'],['cosmos','Gwiazdy']]);
clockOption('Animacja','motion',[['off','Bez animacji'],['pulse','Puls światła'],['float','Unoszenie'],['tick','Migający dwukropek'],['shift','Przepływ tła']]);
clockOption('Format','hourMode',[['24','24 godziny'],['12','12 godzin']]);
clockOption('Sekundy','seconds',[['no','Ukryj'],['yes','Pokaż']]);
clockOption('Data','calendar',[['no','Ukryj'],['short','Dzień i miesiąc'],['long','Dzień tygodnia i data']]);
clockOption('Pogoda','weatherMode',[['yes','Pokaż'],['no','Ukryj i wyśrodkuj czas']]);
window.paintClock=()=>{
 const d=new Date(),two=x=>String(x).padStart(2,'0'),h=d.getHours(),twelve=controls.hourMode==='12';
 const hour=two(twelve?h%12||12:h),minute=two(d.getMinutes());
 const extra=(controls.seconds==='yes'?two(d.getSeconds()):'')+(twelve?(h<12?' AM':' PM'):'');
 const date=controls.calendar==='no'?'':d.toLocaleDateString('pl-PL',{weekday:controls.calendar==='long'?'long':undefined,day:'numeric',month:'long'});
 weatherBox.hidden=controls.weatherMode==='no';
 for(const node of [face,demoFace]){
  if(!node.firstElementChild){
   const line=make('div');line.className='digitLine';line.append(make('span'),make('i',':'),make('span'),make('small'));
   node.textContent='';node.append(line,make('div'));node.lastChild.className='dialDate';
  }
  const line=node.firstChild,parts=line.children;
  for(const [el,value] of [[parts[0],hour],[parts[2],minute],[parts[3],extra],[node.lastChild,date]])if(el.textContent!==value)el.textContent=value;
  const factor=Math.min(1,(node.clientWidth-4)/Math.max(1,line.offsetWidth));
  line.style.transform='scale('+Math.max(.15,factor)+')';
 }
};
new ResizeObserver(window.paintClock).observe(face);
new ResizeObserver(window.paintClock).observe(sample);
document.fonts.ready.then(window.paintClock);window.paintClock();

const fontNames=[['Space Grotesk','Space Grotesk'],['Orbitron','Orbitron'],['Rajdhani','Rajdhani'],['DM Mono','DM Mono'],['Bodoni Moda','Bodoni Moda'],['Barlow Condensed','Barlow Condensed']];
setting(clockOptions,'Pasek Discorda','clockVoiceStyle',[['full','Kanał i awatary'],['faces','Awatary i przyciski'],['keys','Same przyciski']],'full',v=>attr('clockVoiceStyle',v));
setting(clockOptions,'Krój cyfr','clockFont',fontNames,'Space Grotesk',v=>css('--clock-font','"'+v+'"'));
const sizeRow=make('label','Wielkość zegara'),size=make('input');
sizeRow.className='setting';size.type='range';size.min=9;size.max=20;size.step=.5;
size.value=design.clockSize||12;size.oninput=()=>css('--clock-size',size.value+'vw');
size.onchange=()=>{design.clockSize=size.value;saveDesign();};sizeRow.append(size);clockOptions.append(sizeRow);size.oninput();

setting(clockOptions,'Strona zegara','clockSide',[['left','Lewa'],['right','Prawa']],'left',v=>attr('clockSide',v));
setting(clockOptions,'Kolor cyfr i pogody','clockColor',[['theme','Jak interfejs'],['#ffffff','Biały'],['#44d62c','Zielony'],['#bdebd9','Miętowy'],['#f5dab0','Szampański'],['#cbc6ff','Lawendowy']],'theme',v=>document.body.style.setProperty('--clock-color',v==='theme'?'var(--orbit)':v));
dailyOptions.append(make('h3','Twoje przyciski'));
const editor=make('div');dailyOptions.append(editor);
const add=make('button','＋ Dodaj program z komputera'),feedback=make('p');dailyOptions.append(add,feedback);
add.onclick=async()=>{if(await act('pick-app'))feedback.textContent='Wybierz program lub skrót w oknie Windows.';await loadApps();};
function catalog(){return [...apps.map(name=>({id:name,name})),...custom];}
function ordered(){
 const items=catalog(),byId=new Map(items.map(item=>[item.id,item]));
 return [...new Set([...lists('order'),...byId.keys()])].filter(id=>byId.has(id)).map(id=>byId.get(id));
}
function changeOrder(index,step){
 const items=ordered().map(x=>x.id);
 [items[index],items[index+step]]=[items[index+step],items[index]];
 design.order=items;saveDesign();renderTiles();
}
function renderTiles(){
 const grid=$('.grid'),items=ordered();editor.textContent='';
 items.forEach(({id,name,icon},index)=>{
  let button=originalButtons.get(id);
  if(!button){button=make('button');const symbol=make('span',name.slice(0,1).toUpperCase());symbol.className='custom-symbol';button.append(symbol,document.createTextNode(name));button.onclick=()=>act('custom',id);originalButtons.set(id,button);}
  if(icon && (button.firstElementChild && button.firstElementChild.getAttribute('src'))!==icon){
   const image=new Image();image.alt='';image.src=icon;button.firstElementChild.replaceWith(image);
  }
  grid.append(button);button.hidden=lists('off').includes(id);
  const row=make('div');row.className='shortcut-row';const label=make('label'),check=make('input');check.type='checkbox';check.checked=!button.hidden;
  check.onchange=()=>{design.off=lists('off').filter(x=>x!==id);if(!check.checked)design.off.push(id);saveDesign();renderTiles();};
  label.append(check,document.createTextNode(name));row.append(label);
  for(const [step,icon] of [[-1,'↑'],[1,'↓']]){
   const move=make('button',icon);move.disabled=index+step<0||index+step>=items.length;move.setAttribute('aria-label',(step<0?'Przesuń wcześniej: ':'Przesuń później: ')+name);move.onclick=()=>changeOrder(index,step);row.append(move);
  }
  editor.append(row);
 });
}
let loadingApps=false;
async function loadApps(){
 if(loadingApps)return;loadingApps=true;
 try{
  const result=await api('custom');if(!Array.isArray(result))return;
  if(!catalogReady || JSON.stringify(result)!==JSON.stringify(custom)){
   custom=result;catalogReady=true;renderTiles();if(custom.length)feedback.textContent='';
  }
 }catch{if($('#personal').open)feedback.textContent='Lista programów z PC jest niedostępna.';}
 finally{loadingApps=false;}
}
renderTiles();loadApps();
setInterval(()=>{if(!catalogReady||$('#personal').open)loadApps();},2500);

toggleTile(otherPrefs,'Blokada komputera','dailyLock',$('#dailyLock'));
const hideViews=$('#hideViews');
hideViews.checked=design.hideViews===true;
function applyViews(){
 $('#modeButtons').hidden=hideViews.checked;
 $('#compactViews').hidden=!hideViews.checked;
}
hideViews.onchange=()=>{design.hideViews=hideViews.checked;applyViews();saveDesign();};
applyViews();
const hideGear=$('#hideGear'),gear=$('#settings');
hideGear.checked=design.hideGear===true;
function applyGear(){gear.hidden=hideGear.checked;document.body.classList.toggle('clean-hud',hideGear.checked);}
hideGear.onchange=()=>{design.hideGear=hideGear.checked;applyGear();saveDesign();};
applyGear();
let edgeStart=null;
document.addEventListener('touchstart',e=>{
 const touch=e.touches[0];edgeStart=e.touches.length===1 && touch.clientX<=50?[touch.clientX,touch.clientY]:null;
},{passive:true});
document.addEventListener('touchcancel',()=>edgeStart=null);
document.addEventListener('touchend',e=>{
 if(!edgeStart)return;
 const t=e.changedTouches[0];
 if(t.clientX-edgeStart[0]>65 && Math.abs(t.clientY-edgeStart[1])<50 && hideGear.checked && !document.querySelector('dialog[open]')){
  gear.hidden=false;document.body.classList.remove('clean-hud');
 }
 edgeStart=null;
},{passive:true});
$('#settingsDlg').addEventListener('close',applyGear);
for(const [title,key,selector] of [['Regulacja głośności','showVolume','#volume'],['Wyciszenie','showMute','#mute'],['Blokada komputera','showLock','.side button[aria-label="Zablokuj PC"]']]){
 toggleTile(musicOptions,title,key,$(selector));
}
setting(meterPrefs,'Widok','meterStyle',[['rings','Pierścienie'],['charts','Wykresy']],'rings',v=>attr('meterStyle',v));
['CPU','GPU','RAM','Dysk'].forEach((name,i)=>toggleTile(meterPrefs,name,'show'+name,meters.children[i]));

toggleTile(otherPrefs,'Discord podczas rozmowy','showDiscord',$('#voiceTile'));
clockOptions.append(make('h3','Pasek przy górnej krawędzi'));
const strip=$('#clockStrip');
let stripData={},stripDue=0,stripBusy=false;
async function drawStrip(){
 if(strip.hidden||mode==='clock'||document.hidden)return;
 const weather=design.stripWeather||'outside';
 if(weather!=='none'&&!stripBusy&&Date.now()>=stripDue){
  stripBusy=true;stripDue=Date.now()+60000;
  try{stripData=await api('state/clock');}catch{stripData={};}finally{stripBusy=false;}
 }
 const choice=design.stripWeather||'outside';
 const fields={none:'',outside:stripData.temperature,feels:stripData.feels,condition:stripData.condition,all:[stripData.condition,stripData.temperature,stripData.feels].filter(Boolean).join(' · ')};
 const compact=choice==='all'?stripData.temperature:choice==='feels'?stripData.feels?.replace(/^Odczuwalna/i,'Odcz.'):fields[choice];
 $('#stripWeather').dataset.short=compact||fields[choice]||'';
 $('#stripWeather').textContent=fields[choice]||'';
}
setting(clockOptions,'Widoczność paska','stripVisible',[['off','Wyłączony'],['on','Włączony']],'on',v=>{strip.hidden=v==='off';drawStrip()});
setting(clockOptions,'Wygląd zegara','stripStyle',[['lines','Linie'],['capsule','Kapsuła'],['wave','Fala'],['digital','Cyfrowy'],['bare','Minimalny'],['led','Segmentowy'],['glass','Szkło'],['deco','Art déco'],['serif','Szeryfowy'],['race','Sportowy']],'wave',v=>styleClock(strip,v));
setting(clockOptions,'Kolor zegara','stripColor',[['auto','Z okładki Spotify'],['fixed','Jak w zegarze'],['white','Biały'],['mint','Miętowy'],['amber','Bursztynowy']],'auto',v=>attr('stripColor',v));
setting(clockOptions,'Położenie paska','stripSide',[['center','Środek'],['left','Lewa'],['right','Prawa']],'center',v=>attr('stripSide',v));
setting(clockOptions,'Rozmiar paska','stripSize',[['12','Mały'],['15','Średni'],['18','Duży'],['22','Bardzo duży']],'18',v=>css('--strip-size',v+'px'));
setting(clockOptions,'Pogoda w pasku','stripWeather',[['none','Bez pogody'],['outside','Na zewnątrz'],['feels','Odczuwalna'],['condition','Warunki i opady'],['all','Wszystkie']],'outside',drawStrip);
setInterval(drawStrip,2000);
document.documentElement.dataset.panelReady='yes';

// Acknowledge this launch only after the selected view has had a chance to paint.
async function confirmDisplay(){
 if(document.hidden||!document.querySelector('.mode:not([hidden])'))return;
 try{await api('display','POST');}
 catch{setTimeout(confirmDisplay,2000);}
}
function afterPaint(){
 requestAnimationFrame(()=>requestAnimationFrame(confirmDisplay));
}
document.addEventListener('visibilitychange',afterPaint);
afterPaint();

const musicSlot=make('label','Położenie panelu muzyki'),musicLane=make('select');
musicLane.id='musicLane';musicSlot.className='setting';
['Góra · cała szerokość','Lewa kolumna','Prawa kolumna','Dół · cała szerokość'].forEach((label,i)=>musicLane.add(new Option(label,i)));
musicSlot.append(musicLane);stripPrefs.firstChild.after(musicSlot);
const editLayout=make('button','Edytuj układ kafelków');
editLayout.id='editLayout';
layoutPrefs.firstChild.after(editLayout);
const statsTile=meters.closest('section'),appsTile=$('.grid').closest('section');
const defaultBoard=[['music'],['stats','quota'],['voice','apps'],[]];
if(design.appSide==='left')defaultBoard.splice(1,2,defaultBoard[2],defaultBoard[1]);
const dailyTiles={
 music:$('#daily .mini'),stats:statsTile,quota:$('.quota').closest('section'),
 apps:appsTile,voice:$('#voiceTile')
};
if(/\bInboxTile\/1\b/.test(navigator.userAgent)){
 const tile=make('section'),row=make('label'),input=make('input'),setup=make('button','Ustaw dostęp do powiadomień');
 dailyTiles.messenger=tile;
 defaultBoard.find(lane=>lane.includes('stats')).unshift('messenger');
 tile.hidden=true;
 input.type='checkbox';input.id='showMessenger';input.disabled=true;
 row.className='pref';row.append(input,document.createTextNode('Messenger'));
 otherPrefs.firstChild.after(row);
 if(navigator.userAgent.includes('Companion/1')){
  const pet=make('button','Wczytaj zwierzaka z telefonu');
  pet.id='pickPet';pet.onclick=()=>{location.href='pulpit4://companion';};
  const pets=dailyGroup('Messenger · pusta skrzynka');
  if(navigator.userAgent.includes('Drive/1')){
   setting(pets,'Po 30 sekundach ciszy','idleScene',[['car','Garaż'],['pet','Zwierzak']],'car',v=>{
    window.p4Drive=v==='car';pet.hidden=window.p4Drive;
   });
  }
  if(navigator.userAgent.includes('Drive/1'))addButton(pets,'Otwórz garaż',()=>tab('garage'));
  pets.append(pet,make('small','Animacja wypełni pusty kafelek po 30 sekundach. Nowa wiadomość przywróci listę. Dotknij podglądu, aby go usunąć. Kosz od razu usuwa wszystkie podglądy.'));
 }
 const reveal=make('button','Messenger · pokaż wiadomości');
 reveal.className='inboxReveal';
 reveal.onclick=()=>tile.scrollIntoView({block:'center',behavior:'smooth'});
 setup.id='messengerSetup';tile.append(setup,reveal);
 setup.onclick=()=>{location.href='pulpit4://messenger';};
 input.onchange=()=>{location.href=input.checked?'pulpit4://messenger':'pulpit4://messenger-off';};
 // Android retains the enabled state and owns all notification data.
 window.p4InboxState=(enabled,allowed)=>{
  input.disabled=false;input.checked=enabled;tile.hidden=!enabled;
  setup.hidden=allowed;reveal.hidden=!allowed;
 };
 window.p4InboxRect=()=>{
  if(document.hidden||mode!=='daily'||tile.hidden||!setup.hidden||document.querySelector('dialog[open],.layoutEditor,#studio:not([hidden])'))return null;
  const r=tile.getBoundingClientRect(),viewport=tile.closest('main').getBoundingClientRect();
  if(!r.width||!r.height||r.left<0||r.top<viewport.top-1||r.right>innerWidth+1||r.bottom>viewport.bottom+1)return null;
  return [r.left/innerWidth,r.top/innerHeight,r.width/innerWidth,r.height/innerHeight];
 };
}
dailyTiles.lyrics=mountLyrics(otherPrefs);
dailyTiles.network=mountNetwork(otherPrefs);
defaultBoard[3].push('network');
defaultBoard.find(lane=>lane.includes('apps')).unshift('lyrics');
dailyBoard($('#daily'),dailyTiles,defaultBoard,editLayout,()=>{$('#personal').close();select('daily');});
addButton($('#layoutActions'),'Edytuj układ kafelków',()=>{
 $('#settingsDlg').close();editLayout.click();
});

// Size against the actual free rectangle after Spotify, Codex and Discord lay out.
function fitMeters(){
 const n=meters.querySelectorAll('.ring:not([hidden])').length;
 const w=meters.clientWidth,h=meters.clientHeight;
 if(!w||!h||!n)return;
 const charts=design.meterStyle==='charts',gap=6;
 let cols=1,best=0;
 for(let c=1;c<=n;c++){
  const size=Math.min((w-gap*(c-1))/c,(h-gap*(Math.ceil(n/c)-1))/Math.ceil(n/c));
  if(size>best){best=size;cols=c;}
 }
 if(charts)cols=n===4&&h>94?2:n;
 const rows=Math.ceil(n/cols);
 const diameter=Math.floor(best*(Number(design.ringSize)||100)/100);
 meters.style.gridTemplateColumns='repeat('+cols+',minmax(0,1fr))';
 meters.style.gridTemplateRows='repeat('+rows+',minmax(0,1fr))';
 meters.style.setProperty('--diameter',diameter+'px');
 meters.style.setProperty('--readout',Math.max(14,Math.min(42,Math.round((charts?h/rows:diameter)*.25)))+'px');
}
const scaleRow=make('label','Rozmiar pierścieni'),scale=make('input'),percent=make('span');
scaleRow.className='setting';scale.type='range';scale.min=65;scale.max=100;scale.step=5;scale.value=design.ringSize||100;
scale.id='ringSize';
scale.oninput=()=>{design.ringSize=Number(scale.value);percent.textContent=scale.value+'%';fitMeters();};
scale.onchange=saveDesign;scaleRow.append(scale,percent);meterPrefs.querySelector('.setting').after(scaleRow);scale.oninput();
new ResizeObserver(fitMeters).observe(meters);
new MutationObserver(fitMeters).observe(meters,{attributes:true,attributeFilter:['hidden'],subtree:true});
new MutationObserver(fitMeters).observe(document.documentElement,{attributes:true,attributeFilter:['data-meter-style']});
