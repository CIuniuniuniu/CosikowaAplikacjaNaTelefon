'use strict';
(function(){
 const cars=['Toyota Avensis T25','BMW E90','Lexus IS 500','Fiat Panda I','Mazda MX-5 NA','Porsche 911 Turbo','Volkswagen Golf II GTI'];
 const scenes=['Neonowe miasto','Pustynia','Alpy','Wybrzeże','Tokio','Orbita','Leśna droga'];
 const specs=[
  ['model','Samochód',cars],
  ['place','Sceneria',scenes],
  ['drive','Styl jazdy',['Drift','Spokojna jazda','Slalom','Długi poślizg','Prezentacja']],
  ['weather','Pogoda',['Czyste niebo','Deszcz','Śnieg','Płatki wiśni','Burza','Meteory']],
  ['pace','Tempo',['Normalne','Wolne','Szybkie','Turbo']],
  ['zoom','Kamera',['Standardowa','Panorama','Zbliżenie']],
  ['paint','Lakier',['Fabryczny','Biały','Grafitowy','Czerwony','Bursztynowy','Niebieski','Miętowy','Jak interfejs']],
  ['light','Podświetlenie',['Delikatne','Wyłączone','Neon']],
  ['tyres','Efekt poślizgu',['Dym','Bez efektu','Iskry']],
  ['rotate','Zmieniaj co 20 s',['Bez zmian','Samochód','Scenerię','Auto i scenerię']],
  ['fps','Płynność',['Do 30 kl./s','Do 15 kl./s','Do 45 kl./s']],
  ['traces','Ślady opon',['Na zakrętach','Wyłączone','Smugi światła']]
 ];
 const initial=Array.isArray(design.garage)?design.garage:[];
 const values=window.p4Garage=specs.map(([, ,options],i)=>Number.isInteger(initial[i])&&options[initial[i]]?initial[i]:0);
 const d=garageOptions,personal=$('#personal');
 const icons={
  back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
  full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  close:'M6 6l12 12M6 18 18 6',
  shuffle:'M3 5h3c6 0 6 14 12 14h3m-3-3 3 3-3 3M3 19h3q2 0 4-4M14 9q2-4 4-4h3m-3-3 3 3-3 3',
  reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  pause:'M9 5v14m6-14v14',play:'M7 5l11 7-11 7z'
 };
 function icon(id){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[id]+'"/></svg>';}
 const left=make('div'),right=make('div'),windowBox=make('div'),cab=make('div');
 left.className='grLeft';right.className='grRight';cab.className='grBar';windowBox.className='grScreen';
 const img=make('iframe');img.title='Podgląd jazdy';img.tabIndex=-1;
 const info=make('div'),model=make('b'),environment=make('span');
 info.append(model,environment);info.className='grTitle';windowBox.append(img);
 function button(where,label,path,action){
  const b=addButton(where,'',action);b.setAttribute('aria-label',label);b.title=label;b.innerHTML=icon(path);return b;
 }
 function accentColor(){
  const raw=getComputedStyle(document.body).getPropertyValue('--orbit').trim();
  if(/^#[0-9a-f]{6}$/i.test(raw))return parseInt(raw.slice(1),16);
  const c=raw.match(/\d+/g);return c&&c.length>=3?(Number(c[0])<<16)+(Number(c[1])<<8)+Number(c[2]):0xb69afa;
 }
 let live=false,paused=false,cycleTimer=0,previous='';
 function driver(){return live&&img.contentWindow&&img.contentWindow.configure?img.contentWindow:null;}
 function label(){
  const frame=driver(),data=frame&&frame.document.querySelector('canvas').dataset;
  const pos=data?Number(data.position):NaN,route=data?Number(data.route):NaN;
  const n=cars[pos]&&values[9]?pos:values[0],r=scenes[route]&&values[9]?route:values[1];
  model.textContent=cars[n];environment.textContent=scenes[r]+' · '+specs[2][2][values[2]];
 }
 function sync(){
  const frame=driver();
  if(frame){frame.accent(accentColor());frame.configure(values);frame.play(!paused);}
  label();
 }
 img.onload=sync;
 function show(){
  const visible=personal.open&&!d.hidden&&!document.hidden;
  if(live===visible)return;
  live=visible;
  if(!live){
   clearInterval(cycleTimer);
   if(img.contentWindow&&img.contentWindow.play)img.contentWindow.play(false);
   img.removeAttribute('src');expand(false);return;
  }
  paused=false;pauseIcon();
  img.src='/garage/avensis.html?setup='+encodeURIComponent(JSON.stringify(values))+'#'+accentColor();
  previous=String(accentColor());
  cycleTimer=setInterval(()=>{
   const frame=driver(),next=String(accentColor());
   if(frame&&next!==previous){frame.accent(+next);previous=next;}
   if(values[9])label();
  },500);
 }
 const watch=new MutationObserver(show);
 watch.observe(personal,{attributes:true,attributeFilter:['open']});
 watch.observe(d,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',show);
 const tabs=make('div'),groups=[];
 tabs.className='grTabs';right.append(tabs);
 function open(i){
  groups.forEach((g,j)=>{g.hidden=i!==j;tabs.children[j].setAttribute('aria-pressed',String(i===j));});
 }
 for(const title of ['Auto','Trasa','Ruch']){
  const i=groups.length,group=make('div');
  addButton(tabs,title,()=>open(i));
  group.className='groupBox';group.append(make('h3',title));right.append(group);groups.push(group);
 }
 window.showGarageControl=node=>open(groups.indexOf(node.closest('.groupBox')));
 const controls=[];
 for(const [part,indices] of [[0,[0,6,7,9]],[1,[1,3,5,10]],[2,[2,4,8,11]]]){
  for(const i of indices){
   const [key,title,list]=specs[i],row=make('label',title),select=make('select');
   row.className='setting';select.id='garage-'+key;
   for(const name of list)select.add(new Option(name));
   select.selectedIndex=values[i];
   select.onchange=()=>{values[i]=select.selectedIndex;apply();};
   row.append(select);groups[part].append(row);controls[i]=select;
  }
 }
 const colors=make('div'),swatches=['#b5bfc9','#fff','#23304c','#ff4766','#ffb632','#312aff','#4ad9a5','var(--orbit)'];
 colors.className='grColors';
 swatches.forEach((color,i)=>{
  const chip=addButton(colors,'',()=>{values[6]=i;apply();});
  chip.style.setProperty('--swatch',color);chip.setAttribute('aria-label',specs[6][2][i]);chip.title=specs[6][2][i];
 });
 const silver=make('small','Avensis z 2006 roku zachowuje srebrny lakier. Kolor okładki podświetla trasę.');
 controls[6].closest('label').after(colors,silver);
 const off=make('small');
 groups[0].append(off);
 function apply(save=true){
  controls.forEach((item,i)=>{item.selectedIndex=values[i];});
  const toyota=values[0]===0;
  colors.hidden=controls[6].closest('label').hidden=toyota;
  silver.hidden=!toyota;
  Array.from(colors.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(values[6]===i)));
  if(save){design.garage=values.slice();saveDesign();}
  sync();
 }
 const pause=button(windowBox,'Zatrzymaj animację','pause',()=>{
  paused=!paused;pauseIcon();
  const frame=driver();if(frame)frame.play(!paused);
 });
 function pauseIcon(){
  pause.innerHTML=icon(paused?'play':'pause');
  pause.title=paused?'Wznów animację':'Zatrzymaj animację';pause.setAttribute('aria-label',pause.title);
 }
 const full=button(windowBox,'Powiększ podgląd','full',()=>expand(!personal.classList.contains('grFull')));
 function expand(on){
  personal.classList.toggle('grFull',on);
  full.innerHTML=icon(on?'close':'full');full.title=on?'Wróć do garażu':'Powiększ podgląd';full.setAttribute('aria-label',full.title);
 }
 personal.addEventListener('cancel',e=>{if(personal.classList.contains('grFull')){e.preventDefault();expand(false);}});
 function step(by){values[0]=(values[0]+by+cars.length)%cars.length;apply();}
 let dragX=null;
 windowBox.onpointerdown=e=>{if(e.target===windowBox)dragX=e.clientX;};
 windowBox.onpointercancel=()=>{dragX=null;};
 windowBox.onpointerup=e=>{
  if(dragX!==null&&absDistance(e.clientX,dragX)>45)step(e.clientX<dragX?1:-1);
  dragX=null;
 };
 function absDistance(a,b){return Math.abs(a-b);}
 button(cab,'Poprzedni samochód','back',()=>step(-1));cab.append(info);
 button(cab,'Następny samochód','next',()=>step(1));
 const tools=make('div');tools.className='grTools';
 const choose=button(tools,'Losuj zestaw','shuffle',()=>{
  for(const i of [0,1,2,3,7,8,11])values[i]=Math.floor(Math.random()*specs[i][2].length);
  values[9]=0;apply();
 });
 choose.append('Losuj zestaw');
 const restore=button(tools,'Przywróć ustawienia garażu','reset',()=>{values.fill(0);apply();});
 restore.append('Domyślne');
 const note=make('small'),idle=$('[data-option=idleScene]');
 const use=addButton(groups[0],'Pokaż w pustym Messengerze',()=>{
  idle.value='car';idle.dispatchEvent(new Event('change',{bubbles:true}));describe();
 });
 function describe(){
  const enabled=!!idle&&navigator.userAgent.includes('Garage/1');
  use.hidden=!enabled||idle.value==='car';
  note.textContent=enabled?'Animacja rusza po 30 s pustej skrzynki Messengera.':'Podgląd garażu. Automatyczna animacja wymaga Androida z panelem 1.9.';
  off.textContent=!enabled?'':!$('#showMessenger').checked?'Kafelek Messenger jest wyłączony. Włącz go w „Na co dzień”.':idle.value==='car'?'Nowa wiadomość przywróci listę.':'W skrzynce jest wybrany zwierzak.';
 }
 if(idle)idle.addEventListener('change',describe);
 new MutationObserver(describe).observe(d,{attributes:true,attributeFilter:['hidden']});
 left.append(windowBox,cab,tools,note);d.append(left,right);
 open(0);apply(false);describe();
})();
