// The same workspace runs in Android WebView and in the original iPad mini.
function mountStudio(settings,token,closeSettings){
 'use strict';
 function add(parent,tag,cls,text){
  var e=document.createElement(tag);e.className=cls||'';
  if(text!=null)e.textContent=text;parent.appendChild(e);return e;
 }
 function button(parent,title,fn,cls){
  var b=add(parent,'button',cls,title);b.type='button';b.onclick=fn;return b;
 }
 function select(parent,items,value,fn){
  var e=add(parent,'select');
  items.forEach(function(a){e.add(new Option(a[1],a[0]));});
  if(value!=null)e.value=value;
  e.onchange=function(){fn(e.value);};return e;
 }
 function stored(k,fallback){try{return JSON.parse(localStorage.getItem('p4.studio.'+k))||fallback;}catch(e){return fallback;}}
 function save(k,value){try{localStorage.setItem('p4.studio.'+k,JSON.stringify(value));return true;}catch(e){alertBox.textContent='Brak miejsca na zapis.';return false;}}
 var root=add(document.body,'div');root.id='studio';root.hidden=true;
 var header=add(root,'div','stHeader'),nav=add(header,'div','stNav');
 var live=add(header,'small','stLive'),exit=button(header,'×',close,'stClose');
 exit.id='studioExit';exit.setAttribute('aria-label','Zamknij Studio');
 var alertBox=add(root,'div','stError'),body=add(root,'div','stBody');
 var area='',epoch=0,timer,requests=[],sample,charts={},quota='',mixer=stored('mix','on')==='on';
 var tabs={monitor:'Monitoring',mixer:'Mikser',ai:'AI',custom:'Moje panele'},buttons={};
 Object.keys(tabs).forEach(function(k){buttons[k]=button(nav,tabs[k],function(){open(k);});});
 var launch=button(settings,'Studio · monitoring i AI',function(){closeSettings();open(stored('tab','monitor'));});
 launch.id='studioOpen';
 var mixLabel=add(settings,'label','pref','Mikser dźwięku'),check=add(mixLabel,'input');
 check.type='checkbox';check.id='studioMixer';check.checked=mixer;
 check.onchange=function(){mixer=check.checked;save('mix',mixer?'on':'off');};
 if(settings.id==='prefs'){
  settings.insertBefore(launch,settings.children[1]);settings.insertBefore(mixLabel,launch.nextSibling);
 }
 function close(){
  epoch++;clearTimeout(timer);requests.splice(0).forEach(function(x){x.abort();});
  area='';root.hidden=true;body.textContent='';
 }
 function api(route,data,done){
  var id=epoch;
  function finish(error,value){if(id===epoch)done(error,value);}
  if(window.studioPreview)return window.studioPreview(route,data,finish);
  var x=new XMLHttpRequest();requests.push(x);
  x.open(data?'POST':'GET','/api/'+route,true);x.timeout=route==='ask'?95000:14000;
  x.setRequestHeader('Authorization','Bearer '+token());
  if(data)x.setRequestHeader('Content-Type','application/json');
  x.onloadend=function(){
   var idx=requests.indexOf(x);if(idx>=0)requests.splice(idx,1);
   if(x.status<200||x.status>=300)return finish(x.status===401?'Połącz panel ponownie.':x.status===409?'Model jest zajęty.':'Brak odpowiedzi · '+x.status);
   var value;try{value=x.responseText?JSON.parse(x.responseText):null;}catch(e){return finish('Błąd danych');}
   finish(null,value);
  };x.send(data?JSON.stringify(data):null);
 }
 function open(k){
  close();area=Object.prototype.hasOwnProperty.call(tabs,k)&&!(k==='mixer'&&!mixer)?k:'monitor';
  save('tab',area);root.hidden=false;body.scrollTop=0;alertBox.textContent='';
  live.textContent=window.studioPreview?'DEMO':'';
  buttons.mixer.hidden=!mixer;
  Object.keys(tabs).forEach(function(t){buttons[t].setAttribute('aria-pressed',String(t===area));});
  root.setAttribute('data-page',area);root.setAttribute('data-theme','violet');
  if(area==='mixer')mixPage();
  else if(area==='ai')aiPage();
  else if(area==='custom')customPage();
  else monitorPage();
 }
 function poll(route,ms,update){
  var id=epoch;
  function tick(){
   if(id!==epoch)return;
   if(document.hidden){timer=setTimeout(tick,ms);return;}
   api(route,null,function(error,result){
    if(id!==epoch)return;
    if(error){
     var stale=body.querySelectorAll('.stMetric .stNumber');
     for(var i=0;i<stale.length;i++)stale[i].textContent='—';
    }
    if(!window.studioPreview)live.textContent=error?'OFFLINE':new Date().toTimeString().slice(0,8);
    alertBox.textContent=error||'';
    if(!error)update(result);
    if(id===epoch)timer=setTimeout(tick,ms);
   });
  }tick();
 }
 var units={Temperature:'°C',Power:'W',Fan:'RPM',Clock:'MHz',Load:'%',Data:'GB',SmallData:'MB',Throughput:'B/s'};
 var labels={Temperature:'Temperatury',Power:'Pobór mocy',Fan:'Wentylatory',Clock:'Taktowanie',Load:'Obciążenie',Data:'Pamięć',SmallData:'Pamięć GPU',Throughput:'Transfer'};
 var catalog=[
  ['cpu','CPU','%','◈'],['gpu','GPU','%','⬡'],['ram','RAM','%','▥'],['disk','Dysk','%','◉'],
  ['fps','Klatki','FPS','▷'],['cpuTemp','CPU','°C','♨︎'],['gpuTemp','GPU','°C','♨︎'],
  ['watts','CPU','W','ϟ'],['gpuW','GPU','W','ϟ'],['fan','Wentylator','RPM','✣'],
  ['time','Zegar','','◷'],['quota','Codex','','✦'],['song','Spotify','','♫'],['audio','Mikser','','≋'],['ai','Asystent AI','','✧']
 ];
 function index(id){return catalog.map(function(a){return a[0];}).indexOf(id);}
 function read(d){
  sample=d;
  var values=d.metrics.concat([d.fps]);
  function sensor(type,match){
   var rows=d.sensors.filter(function(r){return r.kind===type&&match.test(r.name+' '+r.device);});
   var primary=rows.filter(function(r){return /package|gpu core|board power|gpu power/i.test(r.name);})[0];
   return primary?primary.value:rows.length?Math.max.apply(null,rows.map(function(r){return r.value;})):null;
  }
  values.push(sensor('Temperature',/cpu|ryzen|core i|xeon/i),sensor('Temperature',/gpu|geforce|radeon|arc a/i),
   sensor('Power',/cpu|ryzen|core i|xeon/i),sensor('Power',/gpu|geforce|radeon|arc a/i),sensor('Fan',/./));
  values.forEach(function(v,i){
   var line=charts[i]||(charts[i]=[]);line.push(v);if(line.length>50)line.shift();
  });
  return values;
 }
 function graph(node,i,color){
  var ctx=node.getContext('2d'),line=charts[i],w=node.width,h=node.height;
  ctx.clearRect(0,0,w,h);
  if(!line||!line.length)return;
  if(line.length===1&&line[0]!=null){
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(w-12,h*.52,5,0,Math.PI*2);ctx.fill();return;
  }
  var max=Math.max.apply(null,line.concat([i<4?100:1]));
  var fill=ctx.createLinearGradient(0,0,0,h);fill.addColorStop(0,color);fill.addColorStop(1,'transparent');
  var start=-1,last=0;
  line.concat([null]).forEach(function(v,n){
   if(v==null){
    if(start>=0){ctx.strokeStyle=color;ctx.lineWidth=3;ctx.stroke();ctx.lineTo(last,h);ctx.lineTo(start,h);ctx.globalAlpha=.32;ctx.fillStyle=fill;ctx.fill();ctx.globalAlpha=1;start=-1;}return;
   }
   var x=n*w/Math.max(1,line.length-1),y=h-4-v/max*(h-10);
   if(start<0){ctx.beginPath();start=x;ctx.moveTo(x,y);}
   last=x;ctx.lineTo(x,y);
  });
 }
 var palette=['#ac98ff','#66dcc2','#83bfff','#ffb67e','#f79ac2'];
 function metric(parent,i,icon,accent){
  var desc=catalog[i],c=accent||palette[i%5],card=add(parent,'div','stMetric');
  var name=add(card,'div','stName');add(name,'span','',icon||desc[3]).style.color=c;add(name,'b','',desc[1]+(i===7||i===8?' · moc':i===5||i===6?' · temp.':''));
  var number=add(card,'strong','stNumber','—');add(card,'small','',desc[2]);
  var canvas=add(card,'canvas');canvas.width=400;canvas.height=90;
  return function(values){
   var v=values[i];number.textContent=v==null?'—':Math.round(v);graph(canvas,i,c);
   canvas.hidden=v==null;card.classList.toggle('emptyMetric',v==null);
  };
 }
 function monitorPage(){
  var bar=add(body,'div','stBar'),grid=add(body,'div','stMetrics'),rows=add(body,'div','stRows');
  var cards=catalog.slice(0,10).map(function(a,i){return metric(grid,i);}),filter='all';
  function sensors(){
   rows.textContent='';if(!sample)return;
   if(sample.fps==null && filter==='all')add(rows,'p','','FPS · Uruchom RivaTuner Statistics Server i grę obsługiwaną przez RTSS.');
   if(!sample.sensors.length)return add(rows,'p','','Temperatury, moc i obroty · uruchom Libre Hardware Monitor z dostępem WMI.');
   var visible=sample.sensors.filter(function(s){return filter==='all'||s.kind===filter;});
   if(!visible.length)add(rows,'p','','Brak czujników tego typu na komputerze.');
   visible.forEach(function(s){
    var line=add(rows,'div','stRow');add(line,'small','',s.device);add(line,'span','',s.name);add(line,'b','',s.value+' '+units[s.kind]);
   });
  }
  add(bar,'b','','Komputer na żywo');
  select(bar,[['all','Wszystkie czujniki']].concat(Object.keys(labels).map(function(k){return [k,labels[k]];})),'all',function(k){filter=k;grid.hidden=k!=='all';sensors();});
  poll('studio',2100,function(d){var values=read(d);cards.forEach(function(update){update(values);});sensors();});
 }
 function mixPage(){
  var list=add(body,'div','stMix'),items={};
  function channel(c){
   var card=add(list,'div','stChannel'),top=add(card,'div','stBar'),title=add(top,'div');
   add(title,'b','',c.name);add(title,'small','',c.device);
   var mute=button(top,'',function(){c.muted=!c.muted;paint();send();});
   var line=add(card,'div','stRange'),slider=add(line,'input'),value=add(line,'b');
   var peak=add(add(card,'div','stPeak'),'div');
   slider.type='range';slider.min=0;slider.max=100;slider.setAttribute('aria-label',c.name);
   var sending=false,dirty=false,drag=false,until=0;
   function paint(){
    slider.value=c.volume;value.textContent=c.volume+'%';
    mute.textContent=c.muted?'Włącz':'Wycisz';mute.setAttribute('aria-pressed',String(c.muted));
   }
   function send(){
    if(sending){dirty=true;return;}
    sending=true;
    api('mixer',{id:c.id,volume:c.volume,muted:c.muted},function(error){
     sending=false;until=Date.now()+650;
     if(error)alertBox.textContent=error;
     if(dirty){dirty=false;send();}
    });
   }
   slider.oninput=function(){drag=true;c.volume=Number(slider.value);value.textContent=c.volume+'%';send();};
   slider.onchange=slider.ontouchcancel=slider.onblur=function(){drag=false;};
   paint();
   return {card:card,update:function(next){
    peak.style.width=Math.round(next.peak*100)+'%';
    if(!sending&&!drag&&Date.now()>until){c=next;paint();}
   }};
  }
  poll('mixer',660,function(channels){
   var seen={};
   channels.forEach(function(c){seen[c.id]=true;(items[c.id]||(items[c.id]=channel(c))).update(c);});
   Object.keys(items).forEach(function(k){if(!seen[k]){list.removeChild(items[k].card);delete items[k];}});
   if(!channels.length)alertBox.textContent='Brak aktywnych wyjść audio.';
  });
 }
 var messages=[],tokens=0,speed=0;
 function aiPage(){
  var layout=add(body,'div','stAI'),side=add(layout,'div','stAside'),chat=add(layout,'div','stChat');
  add(side,'b','','Codex · wykorzystanie');
  var usage=add(side,'p','',quota||'Odczyt…'),stats=add(side,'small'),usageDue=0;
  add(side,'b','','Stan PC');
  var advice=add(side,'p','','Zbieranie danych…');
  var option=add(side,'label','stOpt'),sensor=add(option,'input');sensor.type='checkbox';
  add(option,'span','','Dołącz pomiary PC');
  var top=add(chat,'div','stBar'),model=select(top,[['','Ollama · łączenie…']],'',function(){save('model',model.value);});
  button(top,'Wyczyść',function(){messages=[];tokens=0;speed=0;display();});
  var log=add(chat,'div','stLog'),prompts=add(chat,'div','stPrompts');
  ['Co ogranicza FPS?','Sprawdź temperatury','Jak wyciszyć PC?'].forEach(function(q){button(prompts,q,function(){field.value=q;field.focus();});});
  var form=add(chat,'div','stBar'),field=add(form,'textarea');field.placeholder='Zapytaj lokalny model…';field.maxLength=2000;
  var send=button(form,'Wyślij',ask,'stPrimary');send.disabled=true;
  function display(){
   stats.textContent=tokens+' tokenów odpowiedzi · '+messages.length+' pytań'+(speed?' · '+speed+' tok./s':'');
   log.textContent='';
   if(!model.value)add(log,'p','','Uruchom Ollama na PC i pobierz lokalny model, np. ollama pull qwen3:4b. Lista odświeży się po ponownym wejściu.');
   else if(!messages.length)add(log,'p','','Model działa przez Ollama na komputerze. Zaznacz „Dołącz pomiary PC”, aby przeanalizować bieżące odczyty.');
   messages.forEach(function(m){add(log,'div','stQ',m.q);add(log,'div','stA',m.a);});
   log.scrollTop=log.scrollHeight;
  }
  function ask(){
   var q=field.value.trim();if(!model.value||!q||send.disabled)return;
   send.disabled=true;field.value='';
   var msg={q:q,a:'Generowanie…'};
   var context=messages.slice(-3).map(function(m){return 'Pytanie: '+m.q.slice(0,200)+'\nOdpowiedź: '+m.a.slice(0,400);}).join('\n');
   messages.push(msg);display();
   api('ask',{question:q,model:model.value,includeStats:sensor.checked,history:context},function(err,r){
    send.disabled=false;
    if(messages.indexOf(msg)===-1)return;
    msg.a=err||r.answer||'Brak odpowiedzi.';if(r){tokens+=r.tokens||0;speed=r.speed||0;}display();
   });
  }
  api('models',null,function(e,models){
   model.textContent='';
   if(e||!models.length)model.add(new Option('Brak modelu lokalnego',''));
   else{
    models.forEach(function(n){model.add(new Option(n,n));});
    var last=stored('model','');if(models.indexOf(last)>=0)model.value=last;
    send.disabled=false;
   }display();
  });
  poll('studio',3500,function(d){
   var v=read(d),alerts=[];
   ['CPU','GPU','RAM','Dysk'].forEach(function(n,i){if(v[i]>=90)alerts.push(n+' '+Math.round(v[i])+'%');});
   [5,6].forEach(function(i){if(v[i]>=85)alerts.push(catalog[i][1]+' '+Math.round(v[i])+'°C');});
   advice.textContent=alerts.length?'Wysokie odczyty · '+alerts.join(', '):'CPU '+(v[0]==null?'—':Math.round(v[0])+'%')+' · GPU '+(v[1]==null?'—':Math.round(v[1])+'%')+' · RAM '+(v[2]==null?'—':Math.round(v[2])+'%');
   if(Date.now()>usageDue){
    usageDue=Date.now()+60000;
    api('state/daily',null,function(err,data){quota=usage.textContent=err||data.quota||'Brak odczytu';});
   }
  });
 }
 var themes=[['violet','Irys','#b7a0ff'],['ocean','Laguna','#5de4cd'],['sun','Bursztyn','#ffc27a'],['ice','Lodowiec','#90caff'],['rose','Malina','#ff93b9']];
 function valid(p){
  if(!p||p.version!==1||typeof p.name!=='string'||!p.name.trim()||p.name.length>28||
    !themes.some(function(t){return t[0]===p.theme;})||!Array.isArray(p.widgets)||p.widgets.length>24)throw Error();
  return {version:1,name:p.name,theme:p.theme,widgets:p.widgets.map(function(w){
   if(!w||index(w.id)<0||[1,2,4].indexOf(w.size)<0||typeof w.icon!=='string'||w.icon.length>12)throw Error();
   return {id:w.id,size:w.size,icon:w.icon};
  })};
 }
 function preset(name,theme,ids){
  return {version:1,name:name,theme:theme,widgets:ids.map(function(id){return {id:id,size:index(id)>=10?2:1,icon:''};})};
 }
 var panels;
 try{panels=stored('panels',[]).map(valid);}catch(ignore){panels=[];}
 if(!panels.length)panels=[preset('Gra','ocean',['cpu','gpu','fps','ram','cpuTemp','gpuTemp','watts','fan']),preset('Praca','violet',['song','time','quota','ai'])];
 var active=Math.min(panels.length-1,Math.max(0,Number(stored('active',0))||0)),editing=false;
 function customPage(){
  var panel=panels[active],widgets=panel.widgets;
  root.setAttribute('data-theme',panel.theme);
  var bar=add(body,'div','stBar stTools'),areaBox=add(body,'div'),wrap=add(body,'div','stWidgets');
  function persist(){save('panels',panels);save('active',active);}
  function redraw(){persist();open('custom');}
  function create(p){
   if(panels.length>=12){alertBox.textContent='Maksymalnie 12 paneli.';return;}
   active=panels.push(p)-1;editing=true;redraw();
  }
  select(bar,panels.map(function(p,i){return [String(i),p.name];}),active,function(v){active=Number(v);editing=false;redraw();});
  button(bar,'＋ Panel',function(){create(preset('Panel '+(panels.length+1),'ice',['time','cpu','ram']));});
  button(bar,'Udostępnij',function(){
   areaBox.textContent='';
   var box=add(areaBox,'div','stShare');
   add(box,'small','','Skopiuj kod panelu lub wklej kod od innej osoby. Import tworzy nowy panel.');
   var code=add(box,'textarea');code.maxLength=5000;code.value=JSON.stringify(valid(panel));
   var line=add(box,'div','stBar');
   button(line,'Kopiuj kod',function(){
    code.focus();code.select();code.setSelectionRange(0,code.value.length);
    try{if(document.execCommand('copy')){this.textContent='Skopiowano';return;}}catch(ignore){}
    this.textContent='Przytrzymaj tekst i skopiuj';
   });
   button(line,'Importuj',function(){
    try{create(valid(JSON.parse(code.value)));}catch(e){this.textContent='Błędny kod';}
   },'stPrimary');
   button(line,'Zamknij',function(){areaBox.textContent='';});
  });
  button(bar,editing?'Gotowe':'Edytuj',function(){editing=!editing;redraw();},'stPrimary');
  if(editing){
   var tools=add(areaBox,'div','stBar stTools');
   var name=add(tools,'input');name.value=panel.name;name.maxLength=28;name.setAttribute('aria-label','Nazwa panelu');
   name.oninput=function(){if(name.value.trim()){panel.name=name.value;bar.firstChild.options[active].textContent=name.value;persist();}};
   select(tools,themes,panel.theme,function(v){panel.theme=v;redraw();});
   var choice=select(tools,catalog.map(function(a){return [a[0],a[1]+' '+a[2]];}),'cpu',function(){});
   button(tools,'＋ Widżet',function(){
    if(widgets.length>=24){alertBox.textContent='Maksymalnie 24 widżety.';return;}
    widgets.push({id:choice.value,size:1,icon:''});redraw();body.scrollTop=body.scrollHeight;
   });
   if(panels.length>1)button(tools,'Usuń panel',function(){
    if(this.textContent!=='Potwierdź'){this.textContent='Potwierdź';return;}
    panels.splice(active,1);active=0;editing=false;redraw();
   });
   add(areaBox,'small','stHint','Przeciągnij za ⠿ na inny kafelek. Wpisz symbol lub emoji, aby zmienić ikonę.');
  }
  var updates=[],texts={},accent=themes.filter(function(t){return t[0]===panel.theme;})[0][2];
  function move(from,to){
   if(from===to||to<0||to>=widgets.length)return;
   widgets.splice(to,0,widgets.splice(from,1)[0]);redraw();
  }
  function drag(handle,card,n){
   function start(e){
    e.preventDefault();
    var touch=e.type==='touchstart',target=null,ghost=card.cloneNode(true);
    ghost.className+=' stGhost';ghost.style.width=card.offsetWidth+'px';root.appendChild(ghost);
    function hover(ev){
     if(ev.cancelable)ev.preventDefault();
     var pt=touch?ev.touches[0]:ev;
     ghost.style.left=pt.clientX-36+'px';ghost.style.top=pt.clientY-16+'px';
     if(target)target.classList.remove('stDrop');
     target=document.elementFromPoint(pt.clientX,pt.clientY);
     while(target&&target.parentNode!==wrap)target=target.parentNode;
     if(target)target.classList.add('stDrop');
     var r=body.getBoundingClientRect();
     if(pt.clientY>r.bottom-28)body.scrollTop+=24;
     if(pt.clientY<r.top+28)body.scrollTop-=24;
    }
    function stop(ev){
     document.removeEventListener(touch?'touchmove':'mousemove',hover);
     document.removeEventListener(touch?'touchend':'mouseup',stop);
     document.removeEventListener('touchcancel',stop);root.removeChild(ghost);
     if(target){target.classList.remove('stDrop');if(ev.type!=='touchcancel')move(n,Number(target.getAttribute('data-pos')));}
    }
    document.addEventListener(touch?'touchmove':'mousemove',hover,false);
    document.addEventListener(touch?'touchend':'mouseup',stop);
    document.addEventListener('touchcancel',stop);hover(e);
   }
   handle.addEventListener('touchstart',start,false);handle.onmousedown=start;
   handle.onkeydown=function(e){if(e.key==='ArrowRight')move(n,n+1);if(e.key==='ArrowLeft')move(n,n-1);};
  }
  widgets.forEach(function(w,n){
   var i=index(w.id),desc=catalog[i],card=add(wrap,'div','stWidget stSize'+w.size);card.setAttribute('data-pos',n);
   if(editing){
    var actions=add(card,'div','stEdit');
    drag(button(actions,'⠿',function(){},'stGrip'),card,n);
    var icon=add(actions,'input');icon.value=w.icon;icon.placeholder=desc[3];icon.maxLength=12;icon.setAttribute('aria-label','Ikona');
    icon.oninput=function(){w.icon=icon.value;card.querySelector('.stName span').textContent=w.icon||desc[3];persist();};
    button(actions,w.size+'×',function(){w.size=w.size===4?1:w.size*2;redraw();},'stResize');
    button(actions,'×',function(){widgets.splice(n,1);redraw();},'stRemove');
   }
   if(i<10)updates.push(metric(card,i,w.icon,accent));
   else{
    var tile=add(card,'div','stMetric'),title=add(tile,'div','stName');
    add(title,'span','',w.icon||desc[3]).style.color=accent;add(title,'b','',desc[1]);
    var text=add(tile,'div','stText','—');
    (texts[w.id]||(texts[w.id]=[])).push(text);
    if(w.id==='time')text.className+=' stNumber';
    if(w.id==='audio'||w.id==='ai'){
     text.textContent=w.id==='audio'&&!mixer?'Włącz w ustawieniach':'Otwórz  ›';
     if(!editing&&(w.id==='ai'||mixer))tile.onclick=function(){open(w.id==='ai'?'ai':'mixer');};
    }
   }
  });
  function write(id,value){(texts[id]||[]).forEach(function(el){el.textContent=value;});}
  var due=0;
  poll('studio',2100,function(d){
   var v=read(d);updates.forEach(function(u){u(v);});
   write('time',new Date().toTimeString().slice(0,5));
   if(texts.song)api('state/mini',null,function(e,s){write('song',e||[s.title,s.artist].filter(Boolean).join(' · '));});
   if(texts.quota&&Date.now()>due){
    due=Date.now()+60000;
    api('state/daily',null,function(e,s){write('quota',e||s.quota);});
   }
  });
 }
}
