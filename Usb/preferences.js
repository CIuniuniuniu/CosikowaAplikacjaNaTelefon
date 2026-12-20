'use strict';
mountRules();
(function(){
 const icons={
  music:'M9 17V5l12-3v13M9 9l12-3M9 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M21 15a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  daily:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  discord:'M3 12v-1a9 9 0 0 1 18 0v5a3 3 0 0 1-3 3h-2v-8h5M3 11h5v8H6a3 3 0 0 1-3-3v-4M18 19q0 3-6 3',
  theme:'M4 13a9 9 0 1 1 17-5q1 6-4 6h-3q-2 0 0 3 2 5-4 4-6-2-6-8ZM8 11h.3M11 7h.3M16 8h.3',
  garage:'M3 16v-4l2-2 2-5h10l2 5 2 2v4M3 16h18M3 16v3h3v-3m12 0v3h3v-3M5 10h14M6 13h2m8 0h2',
  auto:'M14 2 4 14h7l-1 8 10-12h-7z',
  edit:'M3 3h8v8H3ZM15 3h6v5M3 15h5v6H3ZM12 18l7-7 3 3-7 7h-3z',
  studio:'M4 19V9M10 19V4M16 19v-7M22 19V7',
  adjust:'M3 6h3m5 0h10M3 12h10m5 0h3M3 18h4m5 0h9M10 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'
 };
 function glyph(node,id){
  node.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>');
 }
 all('#modeButtons button').forEach((b,i)=>glyph(b,Object.keys(views)[i]));
 for(const b of all('#tabs button'))glyph(b,b.dataset.page);
 glyph($('#personalOpen'),'adjust');glyph($('#layoutActions button:nth-child(2)'),'edit');glyph($('#studioOpen'),'studio');
 const quickAuto=addButton($('#layoutActions'),'Automatyzacje',()=>{$('#personalOpen').click();tab('auto');});
 glyph(quickAuto,'auto');
 $('.settingsPrefs').prepend($('#studioMixer').closest('label'));
 $('#settingsDlg .settingsPrefs small').textContent='Przesuń od lewej krawędzi w prawo, żeby przywrócić ikonę ustawień.';
 const dlg=$('#personal'),top=dlg.querySelector('.dialogtop'),body=make('div'),save=$('#savedInfo');
 const pages={daily:dailyOptions,music:musicOptions,clock:clockOptions,theme:themeOptions,auto:autoOptions,garage:garageOptions};
 body.id='optionsBody';dlg.append(body);body.append(...Object.values(pages));top.querySelector('h2').after(save);
 function group(name,...children){
  const box=make('div');box.className='groupBox';box.append(make('h3',name),...children);return box;
 }
 function pack(page,title,nodes){
  const groupBox=group(title,...nodes);page.append(groupBox);return groupBox;
 }
 const byOption=key=>$('[data-option="'+key+'"]').closest('label');
 pack(musicOptions,'Odtwarzacz',all('#musicOptions .setting'));
 pack(musicOptions,'Sterowanie komputerem',all('#musicOptions .pref'));
 const extras=group('W zegarze',...['clockDiscord','clockMusic','clockSkip'].map(id=>$('#'+id).closest('label')));
 clockOptions.append(extras);
 $('#clockDiscord').closest('label').after(byOption('clockVoiceStyle'));
 const enableStyle=()=>{$('[data-option=clockVoiceStyle]').disabled=!$('#clockDiscord').checked;};
 $('#clockDiscord').addEventListener('change',enableStyle);enableStyle();
 const clockFace=group('Tarcza',sample,byOption('clockFont'),sizeRow,byOption('clockColor'),byOption('clockSide'));
 const clockScene=group('Wyświetlanie',timePrefs,byOption('showFeels'));
 const stripOptions=group('Górny pasek',...['stripVisible','callIsland','stripStyle','stripColor','stripSide','stripSize','stripWeather'].map(byOption));
 stripOptions.querySelector('[data-option=callIsland]').closest('label').after(make('small','W rozmowie Discord zajmuje miejsce obok godziny i zwalnia swój kafelek. Dotknij nazwy kanału, aby rozwinąć sterowanie. W trybie Auto przyciski chowają się po 8 s.'));
 clockOptions.textContent='';
 const left=make('div'),right=make('div');
 left.append(clockFace,extras);right.append(clockScene,stripOptions);clockOptions.append(left,right);
 // Keep the HTML controls and their existing local keys when regrouping preferences.
 const listTitle=dailyOptions.querySelector(':scope > h3');
 if(listTitle)listTitle.remove();
 const shortcuts=group('Twoje przyciski',editor,add,feedback);
 const first=make('div'),second=make('div');
 first.append(layoutPrefs,stripPrefs,meterPrefs);
 second.append(otherPrefs);
 if($('#pickPet'))second.append($('#pickPet').closest('.groupBox'));
 second.append(shortcuts);block.textContent='';block.append(first,second);
 const templates=make('div');templates.className='boardSamples';
 const restore=make('button','Cofnij układ');restore.hidden=true;
 const board=$('#daily');
 let previous=null;
 const presets=[
  ['Pasek',[['music'],['stats','quota','messenger'],['lyrics','voice','apps'],[]]],
  ['Muzyka z lewej',[[],['music','voice','apps'],['lyrics','stats','quota','messenger'],[]]],
  ['Muzyka z prawej',[[],['lyrics','stats','quota','messenger'],['music','voice','apps'],[]]]
 ];
 for(const [name,lanes] of presets){
  lanes[3].push('network');
  const button=make('button',name);
  button.insertAdjacentHTML('afterbegin','<span aria-hidden="true"><i></i><i></i><i></i></span>');
  button.onclick=()=>{
   previous=board.getLayout();
   const next=lanes.map(lane=>lane.filter(id=>dailyTiles[id]));
   if(board.applyLayout(next)){restore.hidden=false;save.textContent='Zapisano układ';}
   else save.textContent='Nie udało się zapisać układu';
  };
  templates.append(button);
 }
 restore.onclick=()=>{
  if(previous&&board.applyLayout(previous)){restore.hidden=true;save.textContent='Przywrócono układ';}
 };
 layoutPrefs.firstChild.after(templates,restore);
 // Style controls are independent of the Spotify colour source.
 const accent=group('Kolor przewodni',byOption('themeMode'),paletteBox),surface=group('Kafelki');
 themeOptions.append(accent,surface);
 preview.textContent='';
 const tileExample=make('div');
 tileExample.className='themeExample';
 tileExample.append(make('b','Na co dzień'),make('span','21:48'));
 glyph(tileExample,'daily');preview.append(tileExample);
 setting(surface,'Tło','surface',[['album','Delikatny kolor'],['ink','Czerń OLED'],['aura','Poświata']],'album',v=>attr('surface',v));
 setting(surface,'Narożniki','radius',[['8','Proste'],['18','Zaokrąglone'],['26','Miękkie']],'18',v=>css('--p4-radius',v+'px'));
 setting(surface,'Odstępy','tileSpacing',[['4','Małe'],['7','Standardowe'],['12','Duże']],'7',v=>css('--p4-gap',v+'px'));
 setting(surface,'Animacje interfejsu','uiMotion',[['default','Systemowe'],['quiet','Ograniczone']],'default',v=>attr('uiMotion',v));
 setting(surface,'Etykiety skrótów','appText',[['on','Nazwa i ikona'],['off','Tylko ikona']],'on',v=>attr('appText',v));
 // Find a control without moving it or altering any option.
 const find=make('label'),query=make('input'),hits=make('div');
 find.className='prefSearch';query.type='search';query.placeholder='Szukaj opcji';query.setAttribute('aria-label','Szukaj opcji');
 find.append(query);glyph(find,'search');top.querySelector('.close').before(find);
 hits.id='prefHits';hits.hidden=true;dlg.append(hits);
 function clearSearch(){hits.hidden=true;hits.textContent='';query.value='';}
 const normalize=value=>value.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 query.oninput=()=>{
  const text=normalize(query.value.trim());hits.textContent='';hits.hidden=!text;
  if(!text)return;
  for(const [id,page] of Object.entries(pages)){
   const category=$('#tabs [data-page="'+id+'"]').textContent;
   for(const node of page.querySelectorAll('label.setting,label.pref,.shortcut-row label,#editLayout')){
    const name=Array.from(node.childNodes).filter(child=>child.nodeType===3).map(child=>child.nodeValue.trim()).join(' ');
    const section=node.closest('.groupBox');
    const title=section?section.querySelector('h3').textContent:category;
    if(!name||!normalize(name+' '+title+' '+node.textContent).includes(text))continue;
    const match=addButton(hits,name,()=>{
     clearSearch();tab(id);
     if(id==='garage'&&window.showGarageControl)window.showGarageControl(node);
     const target=node.closest('[hidden]')&&section?section:node;
     target.scrollIntoView({block:'center'});
     target.classList.add('foundPref');
     setTimeout(()=>target.classList.remove('foundPref'),1600);
    });
    match.append(make('small',category+' · '+title));
   }
  }
  if(!hits.childElementCount)hits.append(make('p','Nie znaleziono takiej opcji.'));
 };
 dlg.addEventListener('close',clearSearch);
 $('#tabs').addEventListener('click',clearSearch);
 dlg.addEventListener('cancel',e=>{if(!hits.hidden){e.preventDefault();clearSearch();}});
 let hideFeedback;
 new MutationObserver(()=>{
  if(save.textContent){
   clearTimeout(hideFeedback);hideFeedback=setTimeout(()=>{save.textContent='';},2100);
  }
 }).observe(save,{childList:true});
})();
