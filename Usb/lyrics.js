'use strict';
function timedVerses(text){
 const rows=[];
 for(const raw of (text||'').split(/\r?\n/)){
  const stamp=/\[(\d+):(\d\d)(?:[.:](\d{1,3}))?\]/g;
  const line=raw.replace(stamp,'').trim();
  let hit;
  while((hit=stamp.exec(raw)))rows.push({at:+hit[1]*60+(+hit[2])+Number('0.'+(hit[3]||0)),line:line||'•••'});
 }
 return rows.sort((a,b)=>a.at-b.at);
}
// The PC issues a new trackId after a skip or restart. Preserve edition names and
// album information, but ignore casing, spacing and Unicode composition.
function lyricKey(s){
 const normalize=value=>(value||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
 return 'p4.lyric.v1.'+JSON.stringify([s.artist,s.title,s.album].map(normalize));
}
function lyricLookupChanged(earlier,next){
 if(!earlier||earlier.trackId!==next.trackId||lyricKey(earlier)!==lyricKey(next))return true;
 const a=earlier.trackSeconds||0,b=next.trackSeconds||0;
 return Boolean(a)!==Boolean(b)||Math.abs(a-b)>3||
  Boolean(a&&earlier.progress!=null)!==Boolean(b&&next.progress!=null);
}
function mountLyrics(prefs){
 const tile=make('section'),full=make('dialog');
 const icon=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
 const expand=icon('M4 10V4H10 M14 4H20V10 M20 14V20H14 M10 20H4V14');
 tile.id='lyricTile';tile.hidden=true;tile.tabIndex=0;tile.setAttribute('role','button');
 tile.innerHTML='<div class="lyHead">'+icon('M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4')+'Tekst utworu'+expand+'</div><div class="lyFrame"></div>';
 full.id='lyricView';full.setAttribute('aria-label','Tekst utworu');
 full.innerHTML='<button class="lyBack" aria-label="Wróć">'+icon('M4 10H10V4 M14 4V10H20 M20 14H14V20 M10 20V14H4')+'</button>'+
 '<aside><img alt=""><strong></strong><small></small><div class="lyTrack"><div></div></div><div class="lyKeys">'+
 '<button aria-label="Poprzedni" data-key="prev">'+icon('M5 5V19M19 5L9 12L19 19Z')+'</button><button data-key="play"></button>'+
 '<button aria-label="Następny" data-key="next">'+icon('M19 5V19M5 5L15 12L5 19Z')+'</button></div><output></output></aside><div class="lyFrame"></div>';
 document.body.append(full);
 const frames=[tile.lastChild,full.lastChild],img=full.querySelector('img'),status=full.querySelector('output');
 const row=make('label'),check=make('input');
 row.className='pref';check.type='checkbox';check.id='showLyrics';check.checked=design.showLyrics!==false;
 row.append(check,document.createTextNode('Tekst utworu'));prefs.append(row,make('small','Po zmianie utworu komputer automatycznie szuka tekstu w LRCLIB. Gdy brakuje tekstu, sprawdza też wykonawcę i tytuł w lyrics.ovh.'));
 window.lyricsEnabled=check.checked;
 let song=null,lastQuery=null,rows=[],current=-2,stamp=0,base=0,retry=0,misses=0,generation=0,loading=false;
 check.onchange=()=>{
  window.lyricsEnabled=design.showLyrics=check.checked;saveDesign();
  if(!check.checked)clear();else updateMini();
 };
 function clear(){
  if(full.open)full.close();
  tile.hidden=true;lastQuery=null;song=null;generation++;loading=false;rows=[];retry=0;
 }
 function position(){
  return base+(song.playing?Math.min(3,(performance.now()-stamp)/1000):0);
 }
 function tick(){
  if(!song||tile.hidden||mode!=='daily'||document.hidden)return;
  const seconds=position();
  if(full.open)full.querySelector('.lyTrack div').style.width=Math.min(100,seconds*100/song.trackSeconds||0)+'%';
  if(!rows.length)return;
  let next=-1;
  while(next+1<rows.length&&rows[next+1].at<=seconds)next++;
  // Keep the first line visible during a long musical intro on a short tile.
  if(next<0)next=0;
  if(current===next)return;
  current=next;
  for(const frame of frames){
   for(const node of [...frame.children]){
    if(Math.abs(+node.dataset.n-current)>5)node.remove();
   }
   for(let i=Math.max(0,current-5);i<=Math.min(rows.length-1,current+5);i++){
    let node=frame.querySelector('[data-n="'+i+'"]');
    if(!node){
     node=make('div',rows[i].line);node.dataset.n=i;node.className='lyLine';
     if(frame===frames[1])node.onclick=()=>seek(i);
     frame.append(node);
    }
    const distance=i-current;
    node.style.setProperty('--step',distance);
    node.style.opacity=[1,.62,.35,.17,.08][Math.abs(distance)]||0;
    node.classList.toggle('active',distance===0);
   }
  }
 }
 function message(text,plain=false){
  rows=[];
  for(const f of frames){
   f.textContent='';f.classList.toggle('plain',plain);
   f.append(make('div',text));f.scrollTop=0;
  }
 }
 async function seek(i){
  if(!song.canSeek){status.textContent='Spotify nie pozwala przewijać';return;}
  const id=song.trackId,rev=generation;
  const value=Math.min(10000,Math.round(10000*rows[i].at/song.trackSeconds));
  const ok=await act('seek',id+'.'+value);
  if(!song||id!==song.trackId||generation!==rev)return;
  if(ok){base=rows[i].at;stamp=performance.now();tick();updateMini();}
  else status.textContent=notice.textContent;
 }
 async function lookup(){
  const rev=++generation;
  if(lyricLookupChanged(lastQuery,song))misses=0;
  lastQuery=song;loading=true;retry=0;status.textContent='';
  message('Szukam tekstu…');
  let result;
  try{result=await api('lyrics/'+song.trackId);}catch{result={status:'offline'};}
  if(rev!==generation)return;
  loading=false;
  if(result.status==='changed'){lastQuery=null;return;}
  if(result.status==='offline'){message('Nie udało się pobrać tekstu');retry=Date.now()+30000;return;}
  if(result.status==='instrumental'){message('Utwór instrumentalny');return;}
  const parsed=timedVerses(result.synced);
  if(!parsed.length||!song.trackSeconds||song.progress==null){
   const text=result.plain||parsed.map(r=>r.line).join('\n');
   if(!text){
    retry=Date.now()+(++misses===1?30000:120000);
    const length=song.trackSeconds?Math.round(song.trackSeconds)+' s':'brak czasu nagrania';
    status.textContent='Spotify · '+length+' · ponowię próbę';
   }
   message(text||'Tekst niedostępny',!!text);return;
  }
  for(const frame of frames){frame.textContent='';frame.classList.remove('plain');}
  rows=parsed;current=-2;tick();
 }
 window.paintLyrics=s=>{
  if(!check.checked||!s.open||!s.artist||!s.trackId){clear();return;}
  song=s;tile.hidden=false;
  stamp=performance.now();base=(s.progress||0)*(s.trackSeconds||0)/100;
  if(lyricLookupChanged(lastQuery,s)||(!loading&&retry&&Date.now()>=retry)){
   lookup();
  }
  full.querySelector('strong').textContent=s.title;
  full.querySelector('small').textContent=[s.artist,s.album].filter(Boolean).join(' · ');
  img.hidden=!s.cover;
  if(s.cover&&img.getAttribute('src')!==s.cover)img.src=s.cover;
  full.querySelector('.lyTrack').hidden=!s.trackSeconds;
  for(const b of full.querySelectorAll('[data-key]')){
   b.disabled=!s[b.dataset.key];
   if(b.dataset.key==='play'){
    b.setAttribute('aria-label',s.playing?'Pauza':'Wznów');
    b.innerHTML=icon(s.playing?'M8 5V19M16 5V19':'M6 4L19 12L6 20Z');
   }
  }
  tick();
 };
 tile.onclick=()=>{full.showModal();tick();};
 tile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tile.click();}};
 full.querySelector('.lyBack').onclick=()=>full.close();
 for(const button of full.querySelectorAll('[data-key]'))button.onclick=async()=>{
  if(await act('media',button.dataset.key)){status.textContent='';updateMini();}
  else status.textContent=notice.textContent;
 };
 setInterval(tick,90);
 return tile;
}
