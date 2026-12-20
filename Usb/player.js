// Only built-in shortcuts opt in. Keep their shape even in legacy WebKit.
function albumShortcut(button, image) {
    var style=image.style;
    if (!('webkitMaskImage' in style || 'maskImage' in style)) return;
    var mask='url("'+image.src+'")';
    style.webkitMaskImage=mask;
    style.maskImage=mask;
    image.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    button.classList.add('albumShortcut');
}

// Quantize by hue so both shaded and bright pixels contribute to the same accent.
function coverAccent(image) {
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = 36;
    var context = canvas.getContext('2d');
    var pixels;
    try {
        context.drawImage(image, 0, 0, 36, 36);
        pixels = context.getImageData(0, 0, 36, 36).data;
    } catch (ignore) { return ''; }
    var buckets = [], best = null;
    for (var i = 0; i < pixels.length; i += 4) {
        var r = pixels[i], g = pixels[i+1], b = pixels[i+2];
        var hi = Math.max(r,g,b), lo = Math.min(r,g,b), spread = hi-lo;
        if (pixels[i+3] < 128 || hi < 27 || spread < 16) continue;
        var hue = hi===r ? (g-b)/spread : hi===g ? 2+(b-r)/spread : 4+(r-g)/spread;
        var index = (Math.round(hue*4)+24)%24;
        var bucket = buckets[index] || (buckets[index] = [0,0,0,0]);
        var weight = Math.sqrt(spread) * spread / hi;
        bucket[0] += r * weight;
        bucket[1] += g * weight;
        bucket[2] += b * weight;
        bucket[3] += weight;
        if (!best || bucket[3] > best[3]) best = bucket;
    }
    if (!best || best[3] < 65) return 'rgb(225,231,236)';
    var rgb = best.slice(0,3);
    var peak = Math.max.apply(null,rgb);
    rgb = rgb.map(function(v){return 244*v/peak;});
    // Raise the brightness of deep blues and reds on black without shifting hue.
    var light = .2126*rgb[0] + .7152*rgb[1] + .0722*rgb[2];
    var lift = Math.max(.09,(155-light)/(255-light));
    return 'rgb('+rgb.map(function(v){return Math.round(v+(255-v)*lift);}).join(',')+')';
}

function clockDigits(strip, stamp) {
    var time = strip.querySelector('time');
    if (time.getAttribute('datetime')===stamp && time.getAttribute('data-face')===strip.getAttribute('data-style')) return;
    time.setAttribute('datetime',stamp);
    time.setAttribute('aria-label',stamp);
    time.setAttribute('data-face',strip.getAttribute('data-style'));
    time.textContent = stamp;
    if (strip.getAttribute('data-style')!=='led') return;
    var segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
    time.textContent='';
    for (var i=0;i<stamp.length;i++){
        var c=stamp.charAt(i),digit=document.createElement('span');
        if (c===':')digit.textContent=c;
        else {
            digit.className='ledDigit';
            var lit=segments[Number(c)] || '';
            for (var j=0;j<lit.length;j++){
                var bar=document.createElement('i');
                bar.className=lit.charAt(j);
                digit.appendChild(bar);
            }
        }
        time.appendChild(digit);
    }
}

function styleClock(strip, style) {
    strip.setAttribute('data-style',style);
    var time=strip.querySelector('time');
    clockDigits(strip,time.getAttribute('datetime')||time.textContent);
    if (strip.querySelector('.pulse')) return;
    for (var side=0;side<2;side++) {
        var pulse=document.createElement('span');
        pulse.className='pulse';
        pulse.setAttribute('aria-hidden','true');
        for (var i=0;i<7;i++)pulse.appendChild(document.createElement('i'));
        strip.insertBefore(pulse,side===0?strip.firstChild:null);
    }
}

// A quiet decorative wave. It follows playback, without recording audio.
function addWave(parent) {
    var ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('class','orbitWave');
    svg.setAttribute('viewBox','0 0 800 100');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    for(var i=0;i<9;i++){
        var path=document.createElementNS(ns,'path');
        path.setAttribute('d','M-10 '+(60+i*3)+' C170 '+(-60+i*13)+' 240 '+(155-i*6)+' 430 '+(52+i*3)+' S650 '+(10+i*12)+' 820 '+(60-i*5));
        path.setAttribute('opacity',String(.32-i*.029));
        svg.appendChild(path);
    }
    parent.appendChild(svg);
}
function playbackMotion(playing){
    document.body.setAttribute('data-playing',playing?'yes':'no');
}

// Shared by the Android WebView and Safari 9.
function spotifyPlayer(container, artwork, times, send) {
    'use strict';
    var slider = document.getElementById('seek');
    var glow = document.createElement('span');
    glow.className = 'albumGlow';
    container.insertBefore(glow, container.firstChild);
    addWave(container);
    var track = '', duration = 0, dragging = false, holdUntil = 0;
    var accent = '#b69afa';

    function paint() {
        var end = slider.value / 100 + '%';
        slider.style.backgroundImage = 'linear-gradient(to right,' + accent + ' ' + end + ',#47505b ' + end + ')';
    }
    function setAccent(color) {
        accent = window.fixedAccent || color || '#b69afa';
        container.style.setProperty('--album',accent);
        var strip = document.getElementById('clockStrip');
        if(document.body.getAttribute('data-view')==='music'||container.id==='music') {
            strip.style.setProperty('--art-color',accent);
            document.body.style.setProperty('--orbit',accent);
        }
        if (container.id==='music') {
            strip.style.color = accent;
            var elements=document.querySelectorAll('#panel nav .active,#quick .spotifyBars,#quick .trackLabel,#quick .trackProgress,#quick .trackClock,#quick .trackSleeve,#panel .orbitWave,#quickPlay,#metrics strong,#panel .level');
            for(var i=0;i<elements.length;i++)elements[i].style.color=accent;
            // Safari 9 cannot resolve the --orbit custom property.
            var tiles=document.querySelectorAll('#quick,#apps button,#metrics div,#apps .albumShortcut img');
            for(var j=0;j<tiles.length;j++)tiles[j].style.backgroundColor=accent;
            var labels=document.querySelectorAll('#apps .albumShortcut');
            for(var k=0;k<labels.length;k++)labels[k].style.color=accent;
            var prefs=document.getElementById('prefs');
            prefs.style.color=accent;
            document.getElementById('donePrefs').style.backgroundColor=accent;
            document.getElementById('play').style.color = accent;
        }
    }
    function palette() {
        if (artwork.hidden || artwork.getAttribute('src')==='/icons/spotify.svg') return;
        var canvas = document.createElement('canvas');
        canvas.width = canvas.height = 12;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(artwork, 0, 0, 12, 12);
        var data = ctx.getImageData(0, 0, 12, 12).data;
        var colors = [[], []];
        for (var i = 0; i < data.length; i += 4) {
            var r = data[i], g = data[i+1], b = data[i+2];
            if (data[i+3] < 128) continue;
            var weight = 20 + Math.max(r,g,b) - Math.min(r,g,b);
            var side = colors[i < data.length / 2 ? 0 : 1];
            side[0] = (side[0] || 0) + r * weight;
            side[1] = (side[1] || 0) + g * weight;
            side[2] = (side[2] || 0) + b * weight;
            side[3] = (side[3] || 0) + weight;
        }
        function tint(side) {
            var rgb = side[3] ? side.slice(0,3).map(function(v){return v / side[3];}) : [70,150,90];
            var scale = 210 / Math.max(70,rgb[0],rgb[1],rgb[2]);
            return rgb.map(function(v){return Math.round(v * scale + 30);}).join(',');
        }
        var a = tint(colors[0]), b = tint(colors[1]);
        setAccent(coverAccent(artwork));
        glow.style.backgroundImage = 'radial-gradient(ellipse at 30% 35%,rgba('+a+',.46),transparent 52%),radial-gradient(ellipse at 76% 75%,rgba('+b+',.38),transparent 48%)';
        paint();
    }
    container.refreshTheme=function(){
        if(!artwork.hidden&&artwork.naturalWidth)palette();
        else {setAccent('');paint();}
    };
    artwork.addEventListener('load', palette);
    artwork.addEventListener('error',function(){setAccent('');glow.hidden=true;});
    function clock(seconds) {
        var n = Math.floor(seconds);
        return Math.floor(n/60) + ':' + ('0' + n%60).slice(-2);
    }
    slider.oninput = function(){
        dragging = true;
        paint();
        times.textContent = clock(duration * slider.value / 10000) + ' / ' + clock(duration);
    };
    slider.onchange = function(){
        dragging = false;
        holdUntil = Date.now() + 1200;
        send('seek', track + '.' + slider.value);
    };
    slider.ontouchcancel = slider.onpointercancel = slider.onblur = function(){dragging=false;};
    return function(state, hasCover) {
        playbackMotion(state.playing);
        if (!hasCover) setAccent('');
        glow.hidden = !hasCover;
        glow.style.animationPlayState = state.playing ? 'running' : 'paused';
        if (state.trackId !== track) {
            dragging = false;
            holdUntil = 0;
            track = state.trackId;
        }
        slider.parentNode.hidden = state.progress == null;
        slider.disabled = !state.canSeek;
        if (dragging || Date.now() < holdUntil) return;
        duration = state.trackSeconds || 0;
        slider.value = Math.round(state.progress * 100);
        times.textContent = state.times || '';
        paint();
    };
}

// Keep one artwork element, so changing layout never reloads the cover.
function trackRibbon(row,info){
    function part(parent,name,text){
        var el=document.createElement('span');
        el.className=name;
        if(text)el.textContent=text;
        parent.appendChild(el);
        return el;
    }
    function field(name,label){
        var cell=part(ribbon,'trackCell '+name);
        part(cell,'trackLabel',label);
        return part(cell,'trackValue');
    }
    var art=row.querySelector('img'), note=row.querySelector('.mini-note');
    var ribbon=part(info,'trackRibbon'), song=part(ribbon,'trackCell trackSong');
    var sleeve=part(song,'trackSleeve'),copy=part(song,'trackCopy');
    var label=part(copy,'trackLabel','Utwór'),title=part(copy,'trackValue');
    var artist=field('trackArtist','Wykonawca'),album=field('trackAlbum','Album');
    var time=part(ribbon,'trackClock'), elapsed=part(time,'trackElapsed'),total=part(time,'trackTotal');
    var progress=part(row,'trackProgress'),fill=part(progress,'trackFill');
    var signature='';
    function fit(){
        if(!ribbon.offsetWidth)return;
        [title,artist,album].forEach(function(value){
            var text=value.firstChild;
            if(!text)return;
            var overflow=text.scrollWidth-value.clientWidth;
            if(overflow>2){
                text.style.setProperty('--shift',-overflow+'px');
                text.style.animationDuration=Math.max(7,overflow/24+4)+'s';
            }
            text.classList.toggle('glide',overflow>2);
        });
    }
    function set(value,text){
        value.parentNode.hidden=!text;
        value.textContent='';
        if(text)part(value,'trackText',text);
    }
    row.updateRibbon=function(s){
        var previous=signature,next=JSON.stringify([s.title,s.artist,s.album]);
        if(next!==signature){
            signature=next;
            set(title,s.title||'Spotify');set(artist,s.artist);set(album,s.album);
            ribbon.classList.remove('trackChanged');
            if(ribbon.offsetWidth)ribbon.classList.add('trackChanged');
            fit();
        }
        var times=(s.times||'').split(' / ');
        time.hidden=progress.hidden=s.progress==null||times.length!==2;
        if(!time.hidden){
            elapsed.textContent=times[0];total.textContent=times[1];
            fill.style.transitionDuration=next!==previous?'0s':'1.8s';
            fill.style.width=Math.max(0,Math.min(100,s.progress))+'%';
        }
        label.textContent=s.playing?'Teraz gra':'Utwór';
        row.classList.toggle('trackRunning',!!s.playing);
    };
    if(row.pendingTrack){row.updateRibbon(row.pendingTrack);delete row.pendingTrack;}
    if(window.ResizeObserver)new ResizeObserver(fit).observe(ribbon);
    window.addEventListener('resize',fit);
    return function(wide){
        if(wide&&art.parentNode!==sleeve){
            sleeve.appendChild(art);
            if(note)sleeve.appendChild(note);
        }else if(!wide&&art.parentNode===sleeve){
            row.insertBefore(art,info);
            if(note)row.insertBefore(note,info);
        }
        fit();
    };
}

// Both WebView and legacy Safari use the same timeline of Spotify session peaks.
function spotifyBars(row, info, controls, checkbox, token) {
    var formatRibbon=trackRibbon(row,info);
    var bars=document.createElement('span'), running=false, pending=null, timer=0;
    bars.className='spotifyBars';
    bars.setAttribute('aria-hidden','true');
    bars.hidden=true;
    row.appendChild(bars);
    try { checkbox.checked=localStorage.getItem('p4.spotifyBars')==='on'; } catch(ignore){}
    var keys=document.getElementById('dailyTransport');
    keys.checked=true;
    try{keys.checked=localStorage.getItem('p4.dailyTransport')!=='off';}catch(ignore){}
    var options=document.createElement('div'), last=[], wide=false;
    options.className='waveOptions';
    var anchor=keys.parentNode;
    anchor.parentNode.insertBefore(options,anchor.nextSibling);
    function choice(id,title,list){
        var label=document.createElement('label'),select=document.createElement('select');
        label.className='setting';
        label.appendChild(document.createTextNode(title));
        select.id=id;
        list.forEach(function(pair){select.add(new Option(pair[1],pair[0]));});
        try{select.value=localStorage.getItem('p4.'+id)||list[0][0];}catch(ignore){}
        if(select.selectedIndex<0)select.selectedIndex=0;
        select.onchange=function(){
            try{localStorage.setItem('p4.'+id,select.value);}catch(ignore){}
            applyKeys();
        };
        label.appendChild(select);options.appendChild(label);
        return select;
    }
    var mode=choice('waveMode','Układ',[['inline','Obok tytułu'],['wide','Pełna szerokość']]);
    var align=choice('waveAlign','Okładka i opis',[['center','Na środku'],['left','Po lewej'],['right','Po prawej']]);
    var size=choice('waveSize','Wysokość',[['normal','Średnia'],['small','Niska'],['large','Wysoka']]);
    var style=choice('waveStyle','Styl',[['bars','Słupki'],['silk','Wstęgi'],['mirror','Lustro'],['dots','Matryca'],['peaks','Szczyty']]);
    var gain=choice('waveGain','Czułość',[['auto','Automatyczna'],['.7','Niska'],['1','Normalna'],['1.6','Wysoka']]);
    var sample=document.createElement('canvas'),canvas=document.createElement('canvas');
    sample.width=600;sample.height=82;sample.setAttribute('aria-hidden','true');
    options.appendChild(sample);bars.appendChild(canvas);
    var example=[];
    for(var j=0;j<48;j++)example.push(12+76*Math.abs(Math.sin(j*.29)*Math.cos(j*.46)));
    row.previewBars=function(){paint(sample,example);};
    function needsFullRow(){
        // A narrow Android column can't fit artwork, title, transport AND an inline meter.
        return checkbox.checked && (mode.value==='wide' ||
            (row.id!=='quick' && row.offsetWidth>0 && row.offsetWidth<540 && keys.checked));
    }
    function applyKeys(){
        wide=needsFullRow();
        options.hidden=!checkbox.checked;
        align.parentNode.hidden=mode.value!=='wide';size.parentNode.hidden=!wide;
        row.classList.toggle('noTransport',!keys.checked);
        row.classList.toggle('inlineBars',checkbox.checked&&!wide);
        row.classList.toggle('wideWave',wide);
        document.getElementById('daily').classList.toggle('withWave',wide&&!row.hidden);
        row.setAttribute('data-align',align.value);
        row.setAttribute('data-size',size.value);
        formatRibbon(wide);
        paint(sample,example);
        sync();
    }
    keys.onchange=function(){
        try{localStorage.setItem('p4.dailyTransport',keys.checked?'on':'off');}catch(ignore){}
        applyKeys();
    };
    function layout(){
        if (!row.offsetWidth) return false;
        var rect=row.getBoundingClientRect(), end=controls.getBoundingClientRect(), width;
        if(wide){
            width=row.clientWidth-16;
            bars.style.left='8px';bars.style.top='auto';
        }else{
            var label=info.getBoundingClientRect();
            if(keys.checked && (end.top>=label.bottom || end.left<=label.left))return false;
            var right=label.left, range=document.createRange();
            for(var i=0;i<info.children.length;i++){
                var text=info.children[i];
                range.selectNodeContents(text);
                right=Math.max(right,Math.min(text.getBoundingClientRect().right,range.getBoundingClientRect().right));
            }
            width=Math.floor((keys.checked?end.left:rect.right)-right-36);
            bars.style.left=Math.ceil(right-rect.left+18)+'px';
            bars.style.top=Math.round(!keys.checked?row.clientHeight/2:end.top+end.height/2-rect.top-1)+'px';
        }
        if(width<42)return false;
        bars.style.width=width+'px';
        var h=Math.round(parseFloat(getComputedStyle(bars).height)||38);
        if(canvas.width!==width*2)canvas.width=width*2;
        if(canvas.height!==h*2)canvas.height=h*2;
        return true;
    }
    function paint(target,values){
        var ctx=target.getContext('2d'), w=target.width/2,h=target.height/2, mid=h/2;
        var kind=style.value, color=getComputedStyle(bars).color;
        ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,w,h);
        ctx.strokeStyle=ctx.fillStyle=color;ctx.lineCap='round';
        // The host encodes sqrt(peak) for headroom. Recover linear dynamics
        // and cap automatic gain so quiet passages stay distinct from silence.
        var maxPeak=Math.max.apply(Math,values)/100;
        var scale=gain.value==='auto' ? .94/Math.max(.09,maxPeak*maxPeak):Number(gain.value);
        function at(t){
            var x=Math.max(0,Math.min(1,t))*(values.length-1),k=Math.floor(x);
            var peak=((values[k]||0)*(1-x+k)+(values[k+1]||0)*(x-k))/100;
            return Math.min(1,Math.max(.025,scale*peak*peak));
        }
        var x,y,i,t,step,n,level;
        if(kind==='silk'){
            for(i=3;i>=0;i--){
                ctx.globalAlpha=i===0?1:.21;
                ctx.lineWidth=i===0?1.8:1;
                ctx.beginPath();
                for(x=0;x<=w;x++){
                    t=x/w;
                    var phase=t*12*Math.PI+i*.44;
                    level=(at(t-.012)+2*at(t)+at(t+.012))*.25;
                    y=mid+Math.sin(phase)*level*(mid-1)*(1-i*.11);
                    ctx.lineTo(x,y);
                }
                ctx.stroke();
            }
        }else if(kind==='mirror'){
            var glow=ctx.createLinearGradient(0,0,0,h);
            glow.addColorStop(0,color);glow.addColorStop(.51,color);
            glow.addColorStop(1,'transparent');
            ctx.fillStyle=glow;
            for(i=0;i<2;i++){
                ctx.globalAlpha=i ? .32 : .94;
                ctx.beginPath();ctx.moveTo(0,mid);
                for(x=0;x<=w;x++)ctx.lineTo(x,mid+(i?1:-1)*at(x/w)*(mid-1));
                ctx.lineTo(w,mid);ctx.closePath();ctx.fill();
            }
        }else{
            n=Math.max(2,Math.floor(w/(kind==='peaks'?8:5)));step=w/n;
            ctx.lineWidth=kind==='peaks'?5:3;
            for(i=0;i<n;i++){
                t=i/(n-1);x=(i+.5)*step;level=at(t);
                ctx.globalAlpha=.4+.6*Math.min(1,Math.min(t,1-t)*28);
                if(kind==='dots'){
                    for(y=0;y<level*(mid-1.4);y+=5){
                        ctx.beginPath();ctx.arc(x,mid+y,1.55,0,Math.PI*2);ctx.fill();
                        if(y){ctx.beginPath();ctx.arc(x,mid-y,1.55,0,Math.PI*2);ctx.fill();}
                    }
                }else if(kind==='peaks'){
                    y=h-3-level*(h-7);
                    ctx.fillRect(x-2.5,y,5,h-y);ctx.fillRect(x-2.5,y-4,5,2);
                }else{
                    y=level*(mid-2);
                    ctx.beginPath();ctx.moveTo(x,mid-y);ctx.lineTo(x,mid+y);ctx.stroke();
                }
            }
        }
        ctx.globalAlpha=1;
    }
    // Snapshot values represent 48 real Spotify session peaks. Preserve their time
    // order between polls by sliding along matching points in consecutive samples.
    var frame=0,stale=0,previous=[],started=0,shift=0,lastPaint=0;
    var requestFrame=window.requestAnimationFrame || function(callback){return setTimeout(callback,32);};
    function clear(){
        clearTimeout(stale);
        if(frame){
            if(window.cancelAnimationFrame)window.cancelAnimationFrame(frame);
            else clearTimeout(frame);
        }
        frame=0;last=[];previous=[];bars.hidden=true;
    }
    function animate(){
        frame=0;
        if(!running||bars.hidden)return;
        var now=Date.now(),fraction=Math.min(1,Math.max(0,(now-started)/64));
        if(fraction<1)frame=requestFrame(animate);
        if(fraction<1&&now-lastPaint<24)return;
        lastPaint=now;
        if(fraction===1){paint(canvas,last);return;}
        var values=[],offset=shift*fraction,before=Math.floor(offset),mix=offset-before;
        function peak(i){return i<previous.length?previous[i]:last[i-shift];}
        for(var i=0;i<last.length;i++){
            values.push(shift ? peak(i+before)*(1-mix)+peak(i+before+1)*mix :
                previous[i]*(1-fraction)+last[i]*fraction);
        }
        paint(canvas,values);
    }
    function draw(values){
        if(!values.length||!values.some(function(v){return v>0;})){clear();return;}
        clearTimeout(stale);stale=setTimeout(clear,360);
        previous=last;last=values;
        bars.hidden=false;
        if(previous.length!==last.length){
            paint(canvas,last);return;
        }
        shift=0;
        // A big jump or a reset is blended directly, not padded with made-up levels.
        for(var delta=0;delta<=Math.min(10,last.length/2);delta++){
            var i=0;
            while(i<last.length-delta&&previous[i+delta]===last[i])i++;
            if(i===last.length-delta){
                if(delta===0)return;
                shift=delta;break;
            }
        }
        started=Date.now();
        if(!frame)frame=requestFrame(animate);
    }
    function tick(){
        if(!running||pending)return;
        var xhr=pending=new XMLHttpRequest(),sent=Date.now();
        xhr.open('GET','/api/spotify-levels',true);
        xhr.setRequestHeader('Authorization','Bearer '+token());
        xhr.timeout=1100;
        xhr.onloadend=function(){
            if(pending!==xhr)return;
            pending=null;
            var data=null;
            if(xhr.status===200)try{data=JSON.parse(xhr.responseText);}catch(ignore){}
            var ok=Array.isArray(data)&&data.length<=128&&data.every(function(x){
                return typeof x==='number'&&x>=0&&x<=100;
            });
            if(ok&&Date.now()-sent<360)draw(data);else clear();
            // Count network time towards the polling period. Never overlap requests.
            timer=setTimeout(tick,ok?Math.max(16,(last.length?72:120)-(Date.now()-sent)):650);
        };
        xhr.send();
    }
    function sync(){
        if(needsFullRow()!==wide){applyKeys();return;}
        var show=checkbox.checked && !document.hidden && document.body.getAttribute('data-playing')==='yes' && layout();
        if(row.id==='quick')bars.style.color=document.getElementById('play').style.color;
        if(show===running){
            if(show&&last.length)paint(canvas,last);
            return;
        }
        running=show;
        if(show)tick();
        else{
            clear();clearTimeout(timer);
            var old=pending;pending=null;
            if(old)old.abort();
        }
    }
    checkbox.onchange=function(){
        try{localStorage.setItem('p4.spotifyBars',checkbox.checked?'on':'off');}catch(ignore){}
        applyKeys();
    };
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('resize',sync);
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-playing']});
    new MutationObserver(sync).observe(info,{childList:true,subtree:true,characterData:true});
    new MutationObserver(function(){
        document.getElementById('daily').classList.toggle('withWave',wide&&!row.hidden);
        sync();
    }).observe(row,{attributes:true,attributeFilter:['hidden']});
    if(window.ResizeObserver)new ResizeObserver(sync).observe(row);
    applyKeys();
}

// Ignore sliders, the sound drawer and native buttons. The left edge is reserved
// for revealing settings when the user has hidden the gear.
function musicGestures(surface, send) {
    var start=null, moved=false;
    function control(node){
        for(;node&&node!==surface;node=node.parentNode){
            if(node.tagName==='BUTTON'){
                if(node.hasAttribute('data-skip')||node.getAttribute('data-action')==='media'||
                   (node.parentNode.classList.contains('buttons')&&node.parentNode.parentNode.classList.contains('music')))return 'transport';
                return 'skip';
            }
            if(/^(INPUT|SELECT|ASIDE)$/.test(node.tagName)||node.getAttribute('role')==='slider')return 'skip';
        }
        return 'surface';
    }
    function cancel(){start=null;}
    surface.addEventListener('touchstart',function(e){
        cancel();
        var role=control(e.target);
        if(e.touches.length!==1||role==='skip')return;
        var t=e.touches[0];
        if(t.clientX<=50 && document.body.classList.contains('clean-hud'))return;
        start={x:t.clientX,y:t.clientY,at:Date.now(),tap:role==='surface'};
        moved=false;
    },false);
    surface.addEventListener('touchmove',function(e){
        if(!start)return;
        if(e.touches.length!==1){cancel();return;}
        var x=Math.abs(e.touches[0].clientX-start.x),y=Math.abs(e.touches[0].clientY-start.y);
        if(y>14&&y>x){cancel();return;}
        if(x>10||y>10)moved=true;
        if(x>14&&x>y&&e.cancelable)e.preventDefault();
    },false);
    surface.addEventListener('touchcancel',cancel,false);
    surface.addEventListener('touchend',function(e){
        if(!start)return;
        var t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y,elapsed=Date.now()-start.at,startTap=start.tap;
        cancel();
        var action=Math.abs(dx)>=48 && Math.abs(dx)>Math.abs(dy)*1.5 ? (dx<0?'next':'prev') :
            (startTap&&!moved&&Math.abs(dx)<11&&Math.abs(dy)<11&&elapsed<450?'play':'');
        if(action){
            if(e.cancelable)e.preventDefault();
            send(action);
        }
    },false);
}

// Layout is stored separately so hidden tiles and inactive calls keep their slot.
function dailyBoard(root, tiles, defaults, openButton, beforeOpen){
    var names={music:'Muzyka',voice:'Discord',stats:'Komputer na żywo',apps:'Aplikacje',quota:'Limity Codex'};
    if(tiles.messenger)names.messenger='Messenger';
    if(tiles.network)names.network='Monitor sieci';
    if(tiles.lyrics){
        names.lyrics='Tekst utworu';
        var glyphs={
            apps:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
            stats:'M2 12h5l3-9 4 18 3-9h5',
            quota:'M4 19H2V5h2 M20 5h2v14h-2 M6 12h3m3 0h6'
        };
        Object.keys(glyphs).forEach(function(id){
            var heading=tiles[id].querySelector('h3');
            heading.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[id]+'"/></svg>');
        });
    }
    var ids=Object.keys(names),key='pulpit4.board.v1',saved,lanes=[];
    function copy(layout){return layout.map(function(a){return a.slice();});}
    function valid(a){
        if(!Array.isArray(a)||a.length!==4||!a.every(Array.isArray))return false;
        var all=[].concat.apply([],a);
        return all.length===ids.length&&ids.every(function(id){return all.indexOf(id)!==-1;});
    }
    try{saved=JSON.parse(localStorage.getItem(key));}catch(ignore){}
    // Preserve the five existing positions on upgrade, including a moved stats tile.
    if(tiles.messenger && Array.isArray(saved) && saved.every(Array.isArray) &&
       !saved.some(function(lane){return lane.indexOf('messenger')>=0;})){
        saved.forEach(function(lane){
            var i=lane.indexOf('stats');
            if(i>=0)lane.splice(i,0,'messenger');
        });
    }
    if(tiles.lyrics && Array.isArray(saved) && saved.every(Array.isArray) &&
       !saved.some(function(lane){return lane.indexOf('lyrics')>=0;})){
        saved.forEach(function(lane){
            if(lane.indexOf('apps')>=0)lane.unshift('lyrics');
        });
    }
    if(tiles.network && Array.isArray(saved) && saved.length===4 && saved.every(Array.isArray) &&
       !saved.some(function(lane){return lane.indexOf('network')>=0;})){
        saved[3].push('network');
    }
    if(!valid(saved))saved=copy(defaults);
    var board=document.createElement('daily-board');
    var middle=document.createElement('daily-columns');
    for(var i=0;i<4;i++){
        var lane=document.createElement('daily-lane');
        lanes.push(lane);
        if(i===1)board.appendChild(middle);
        (i===1||i===2?middle:board).appendChild(lane);
    }
    function render(){
        saved.forEach(function(items,i){
            items.forEach(function(id){
                tiles[id].setAttribute('data-tile',id);
                lanes[i].appendChild(tiles[id]);
            });
        });
        var position=document.getElementById('musicLane');
        if(position)position.value=String(saved.findIndex(function(lane){return lane.indexOf('music')>=0;}));
        var resize=document.createEvent('Event');resize.initEvent('resize',false,false);window.dispatchEvent(resize);
    }
    root.getLayout=function(){return copy(saved);};
    root.applyLayout=function(layout){
        if(!valid(layout))return false;
        try{localStorage.setItem(key,JSON.stringify(layout));}catch(ignore){return false;}
        saved=copy(layout);render();return true;
    };
    var position=document.getElementById('musicLane');
    if(position)position.onchange=function(){
        saved=saved.map(function(lane){return lane.filter(function(id){return id!=='music';});});
        saved[Number(position.value)].unshift('music');
        try{localStorage.setItem(key,JSON.stringify(saved));}catch(ignore){}
        render();
    };
    render();
    while(root.firstChild)root.removeChild(root.firstChild);
    root.appendChild(board);
    root.classList.add('arranged');
    function fillLanes(){
        if(!tiles.lyrics)return;
        tiles.voice.classList.toggle('noChannel',!!tiles.voice.querySelector('.voiceActions[hidden]'));
        lanes.forEach(function(lane){
            var active=Array.from(lane.children).filter(function(tile){
                return !tile.hidden && !tile.classList.contains('noGauges') &&
                    !tile.classList.contains('noChannel');
            });
            lane.classList.toggle('collapsed',!active.length);
            lane.classList.toggle('stacked',active.length>1);
            lane.classList.toggle('dense',active.length>=3);
            lane.classList.toggle('fillShort',!active.some(function(tile){
                return ['apps','stats','lyrics','messenger'].includes(tile.dataset.tile);
            }));
        });
        middle.classList.toggle('collapsed',lanes[1].classList.contains('collapsed')&&lanes[2].classList.contains('collapsed'));
    }
    var fitObserver=new MutationObserver(fillLanes);
    fitObserver.observe(board,{subtree:true,attributes:true,attributeFilter:['hidden']});
    lanes.forEach(function(lane){fitObserver.observe(lane,{childList:true});});
    fillLanes();
    // Keep an empty hardware tile from holding an entire column open.
    if(tiles.stats.querySelector('.meters')){
        function updateEmpty(){
            tiles.stats.classList.toggle('noGauges',!tiles.stats.querySelector('.ring:not([hidden])'));fillLanes();
        }
        new MutationObserver(updateEmpty).observe(tiles.stats,{subtree:true,attributes:true,attributeFilter:['hidden']});
        updateEmpty();
    }

    function edit(){
        beforeOpen();
        var draft=copy(saved),dialog=document.createElement('div'),chosen='',drag=null,ghost=null,target=null;
        dialog.className='layoutEditor';
        dialog.setAttribute('role','dialog');
        dialog.setAttribute('aria-modal','true');
        dialog.setAttribute('aria-label','Układ kafelków');
        dialog.innerHTML='<div class="layoutTools"><b>Układ kafelków</b><button data-do="reset">Domyślny</button><button data-do="cancel">Anuluj</button><button data-do="save">Zapisz</button></div>'+
          '<div class="layoutHint">Przeciągnij kafelek lub dotknij go i wybierz miejsce.</div>'+
          '<div class="zones"><div data-zone="0"></div><div class="middleZones"><div data-zone="1"></div><div data-zone="2"></div></div><div data-zone="3"></div></div>';
        document.body.appendChild(dialog);
        function draw(){
            draft.forEach(function(items,n){
                var zone=dialog.querySelector('[data-zone="'+n+'"]');
                zone.textContent='';
                if(!items.length)zone.textContent=['Góra','Lewa kolumna','Prawa kolumna','Dół'][n];
                items.forEach(function(id){
                    var b=document.createElement('button');
                    b.setAttribute('data-id',id);b.textContent=names[id];
                    b.setAttribute('aria-pressed',String(id===chosen));
                    zone.appendChild(b);
                });
            });
        }
        function point(x,y){
            var node=document.elementFromPoint(x,y),tile=null;
            while(node&&node!==dialog){
                if(node.hasAttribute('data-id'))tile=node;
                if(node.hasAttribute('data-zone'))return {zone:node,tile:tile};
                node=node.parentNode;
            }
        }
        function place(dest,after){
            if(!dest||!chosen)return;
            var id=dest.tile&&dest.tile.getAttribute('data-id');
            if(id!==chosen){
                draft=draft.map(function(items){return items.filter(function(item){return item!==chosen;});});
                var items=draft[Number(dest.zone.getAttribute('data-zone'))];
                var index=id?items.indexOf(id)+(after?1:0):items.length;
                items.splice(index,0,chosen);
            }
            chosen='';draw();
        }
        function cleanup(){
            if(ghost)ghost.remove();
            if(target)target.classList.remove('landing');
            ghost=target=drag=null;
        }
        function begin(e){
            if(e.touches&&e.touches.length!==1){cleanup();return;}
            var id=e.target.getAttribute('data-id');
            if(!id)return;
            var t=e.touches?e.touches[0]:e;
            drag={x:t.clientX,y:t.clientY,id:id,node:e.target};
        }
        function move(e){
            if(!drag)return;
            var t=e.touches?e.touches[0]:e;
            if(!ghost){
                if(Math.abs(t.clientX-drag.x)+Math.abs(t.clientY-drag.y)<9)return;
                chosen=drag.id;
                ghost=document.createElement('div');ghost.className='tileGhost';
                ghost.textContent=names[chosen];dialog.appendChild(ghost);
            }
            if(e.cancelable)e.preventDefault();
            ghost.style.left=t.clientX+'px';ghost.style.top=t.clientY+'px';
            var dest=point(t.clientX,t.clientY);
            if(target)target.classList.remove('landing');
            target=dest&&dest.zone;
            if(target)target.classList.add('landing');
        }
        var ignoreClick=0;
        function end(e){
            if(!ghost){cleanup();return;}
            if(e.cancelable)e.preventDefault();
            ignoreClick=Date.now()+400;
            var t=e.changedTouches?e.changedTouches[0]:e,dest=point(t.clientX,t.clientY);
            if(dest){
                var r=dest.tile&&dest.tile.getBoundingClientRect();
                place(dest,r&&t.clientY>r.top+r.height/2);
            }
            cleanup();
        }
        function close(){
            cleanup();dialog.remove();
            document.removeEventListener('mousemove',move);
            document.removeEventListener('mouseup',end);
            document.removeEventListener('keydown',escape);
        }
        function escape(e){if(e.key==='Escape')close();}
        dialog.onclick=function(e){
            var cmd=e.target.getAttribute('data-do');
            if(cmd==='cancel'){close();return;}
            if(cmd==='reset'){draft=copy(defaults);chosen='';draw();return;}
            if(cmd==='save'){
                try{localStorage.setItem(key,JSON.stringify(draft));}
                catch(ignore){dialog.querySelector('.layoutHint').textContent='Brak miejsca na zapis ustawień.';return;}
                saved=draft;render();close();return;
            }
            if(Date.now()<ignoreClick)return;
            var dest=point(e.clientX,e.clientY);
            if(!dest)return;
            if(chosen)place(dest,false);
            else if(dest.tile){chosen=dest.tile.getAttribute('data-id');draw();}
        };
        dialog.addEventListener('touchstart',begin,false);
        dialog.addEventListener('touchmove',move,false);
        dialog.addEventListener('touchend',end,false);
        dialog.addEventListener('touchcancel',cleanup,false);
        dialog.addEventListener('contextmenu',function(e){e.preventDefault();});
        dialog.onmousedown=begin;
        document.addEventListener('mousemove',move);
        document.addEventListener('mouseup',end);
        document.addEventListener('keydown',escape);
        draw();
    }
    openButton.onclick=edit;
}
