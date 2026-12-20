'use strict';
function mountNetwork(prefs){
 const tile=make('section');
 tile.id='networkTile';tile.hidden=true;tile.setAttribute('aria-label','Monitor sieci');
 function glyph(path){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="'+path+'"/></svg>';
 }
 tile.innerHTML='<span class="netIdentity">'+glyph('M3 19V15M9 19V11M15 19V7M21 19V3')+'<b>Sieć</b></span>'+
  '<span class="netDirection" aria-label="Pobieranie">'+glyph('M12 3V20M5 13L12 20L19 13')+'<b>—</b> Mb/s</span>'+
  '<svg class="netGraph" aria-hidden="true" viewBox="0 0 230 22" preserveAspectRatio="none"><polyline/><polyline/></svg>'+
  '<span class="netDirection" aria-label="Wysyłanie">'+glyph('M12 21V4M5 11L12 4L19 11')+'<b>—</b> Mb/s</span>'+
  '<span class="netDirection" aria-label="Ping">'+glyph('M2 12H7L10 3L14 21L17 12H22')+'<b>—</b> ms</span>';
 const label=tile.querySelector('b'),fields=tile.querySelectorAll('.netDirection b');
 const lines=tile.querySelectorAll('polyline'),history=[];
 const digits=new Intl.NumberFormat('pl-PL',{maximumFractionDigits:2});
 function toggle(id,name){
  const row=make('label'),input=make('input');
  row.className='pref';input.type='checkbox';input.id=id;input.dataset.option=id;
  input.checked=design[id]===true;
  row.append(input,document.createTextNode(name));prefs.append(row);
  input.onchange=()=>{design[id]=input.checked;saveDesign();update();};
  return input;
 }
 const enabled=toggle('showNetwork','Monitor sieci'),ping=toggle('networkPing','Ping do 1.1.1.1 co 5 s');
 const help=make('small','Ruch karty sieciowej PC obejmuje też sieć lokalną. Ping działa tylko po włączeniu, gdy widać panel.');
 prefs.append(help);
 function update(){
  tile.hidden=!enabled.checked;
  ping.closest('label').hidden=help.hidden=tile.hidden;
  fields[2].parentElement.hidden=!ping.checked;
  $('#daily').classList.toggle('hasNetwork',enabled.checked);
  wake();
 }
 function draw(sample){
  const active=sample && sample.connected;
  label.textContent=active?'Sieć':sample?'Brak sieci':'Brak danych';
  tile.classList.toggle('netOffline',!active);
  const speed=[sample&&sample.down,sample&&sample.up];
  fields[0].textContent=Number.isFinite(speed[0])?digits.format(speed[0]):'—';
  fields[1].textContent=Number.isFinite(speed[1])?digits.format(speed[1]):'—';
  fields[2].textContent=active&&Number.isFinite(sample.ping)?sample.ping:'—';
  if(!active||!speed.every(Number.isFinite))history.length=0;
  else history.push(speed);
  if(history.length>24)history.shift();
  const max=history.reduce((v,pair)=>Math.max(v,...pair),.1);
  lines.forEach((line,i)=>{
   const points=history.map((pair,j)=>((24-history.length+j)*10)+','+(20-18*pair[i]/max).toFixed(1));
   line.setAttribute('points',points.join(' '));
  });
 }
 let timer=0,request=0;
 function visible(){return !tile.hidden && !document.hidden && mode==='daily';}
 function wake(){
  clearTimeout(timer);
  const id=++request;
  if(!visible()){history.length=0;return;}
  async function poll(){
   let sample=null;
   try{sample=await api('network'+(ping.checked?'?ping=true':''));}catch{}
   if(id!==request||!visible())return;
   draw(sample);
   timer=setTimeout(poll,sample?1000:3500);
  }
  poll();
 }
 document.addEventListener('visibilitychange',wake);
 new MutationObserver(wake).observe($('#daily'),{attributes:true,attributeFilter:['hidden']});
 update();
 return tile;
}
