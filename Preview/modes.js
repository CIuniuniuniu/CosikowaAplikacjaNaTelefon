const byId=id=>document.getElementById(id);
const modes={musicMode:'Muzyka',daily:'Na co dzień',clockMode:'Zegar'};
let selected, nextWeather=0;
function selectMode(id){
 selected=Object.hasOwn(modes,id)?id:'musicMode';
 for(const key of Object.keys(modes)){
   byId(key).hidden=key!==selected;
   byId('choose-'+key).setAttribute('aria-pressed',String(key===selected));
 }
 document.querySelector('header time').hidden=selected==='clockMode';
 localStorage.setItem('panelMode',selected);update();
}
for(const [id,title] of Object.entries(modes)){
 const btn=document.createElement('button');btn.id='choose-'+id;btn.textContent=title;
 btn.onclick=()=>{selectMode(id);byId('settingsDlg').close()};byId('modeButtons').append(btn);
}
byId('settings').onclick=()=>byId('settingsDlg').showModal();
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
const track=byId('trackSetting');track.value=localStorage.getItem('previewTrack')||'Nocna linia';
function updateTitle(){document.querySelector('.music h2').textContent=track.value.trim()||'Nocna linia';}
track.oninput=()=>{localStorage.setItem('previewTrack',track.value);updateTitle()};updateTitle();
byId('sound').onclick=e=>{const panel=document.querySelector('.side section');panel.hidden=!panel.hidden;e.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));};
function update(){
 const time=new Date().toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'});
 document.querySelector('header time').textContent=byId('big').textContent=time;
 if(selected==='clockMode' && Date.now()>nextWeather)weather();
}
async function weather(){
 nextWeather=Date.now()+600000;
 try{
 const res=await fetch('https://api.open-meteo.com/v1/forecast?latitude=50.52&longitude=22.14&current=temperature_2m,apparent_temperature,weather_code,is_day&timezone=Europe%2FWarsaw',{signal:AbortSignal.timeout(9000)});
 if(!res.ok)throw Error();const {current:c}=await res.json();const code=c.weather_code;
 const icon=code===0?(c.is_day?'☀':'☾'):code<=2?'⛅':code===3?'☁':code<=48?'🌫':code>=95?'⚡':(code>=71&&code<=77)||code===85||code===86?'❄':'🌧';
 byId('degrees').textContent=icon+' '+c.temperature_2m+'°C';byId('feels').textContent='Odczuwalna '+c.apparent_temperature+'°C';byId('weatherNote').textContent='Open-Meteo · '+c.time.replace('T',' ');
 }catch{nextWeather=Date.now()+60000;if(!byId('feels').textContent)byId('degrees').textContent='Pogoda niedostępna';byId('weatherNote').textContent='Brak aktualizacji · ponowienie za minutę';}
}
const brave=document.querySelector('.grid button');brave.id='brave';brave.disabled=false;
const links=byId('links');
function braveMenu(){
 links.replaceChildren();
 for(const [name,url] of [['Messenger','https://www.messenger.com/'],['YouTube','https://www.youtube.com/'],['Instagram','https://www.instagram.com/']]){
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>window.open(url,'_blank','noopener');links.append(b);}
 const mail=document.createElement('button');mail.textContent='✉  Maile · GM';
 mail.onclick=()=>{links.replaceChildren();const info=document.createElement('p');info.textContent='W aplikacji Windows pojawią się tu zakładki z folderu GM w Twoim Brave.';links.append(info);};links.append(mail);
 byId('bookmarks').showModal();
}
let hold;function cancelHold(){clearTimeout(hold)}
brave.onpointerdown=()=>{cancelHold();hold=setTimeout(braveMenu,550)};
brave.onpointerup=brave.onpointerleave=brave.onpointercancel=cancelHold;
brave.oncontextmenu=e=>{e.preventDefault();cancelHold();if(!byId('bookmarks').open)braveMenu()};
brave.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();braveMenu()}};
selectMode(localStorage.getItem('panelMode'));setInterval(update,1000);
