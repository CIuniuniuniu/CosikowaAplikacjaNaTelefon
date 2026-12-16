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
        accent = color || '#b69afa';
        container.style.setProperty('--album',accent);
        var strip = document.getElementById('clockStrip');
        if(document.body.getAttribute('data-view')==='music'||container.id==='music') {
            strip.style.setProperty('--art-color',accent);
            document.body.style.setProperty('--orbit',accent);
        }
        if (container.id==='music') {
            strip.style.color = accent;
            var elements=document.querySelectorAll('#panel nav .active,#quick .spotifyBars,#panel .orbitWave,#quickPlay,#metrics strong,#panel .level');
            for(var i=0;i<elements.length;i++)elements[i].style.color=accent;
            // Safari 9 cannot resolve the --orbit custom property.
            var tiles=document.querySelectorAll('#quick,#apps button,#metrics div');
            for(var j=0;j<tiles.length;j++)tiles[j].style.backgroundColor=accent;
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

// Both WebView and legacy Safari use the same timeline of Spotify session peaks.
function spotifyBars(row, info, controls, checkbox, token) {
    var bars=document.createElement('span'), running=false, pending=null, timer=0, count=0;
    bars.className='spotifyBars';
    bars.setAttribute('aria-hidden','true');
    bars.hidden=true;
    row.appendChild(bars);
    try { checkbox.checked=localStorage.getItem('p4.spotifyBars')==='on'; } catch(ignore){}
    function layout(){
        if (!row.offsetWidth) return false;
        var rect=row.getBoundingClientRect(), end=controls.getBoundingClientRect();
        if (end.top<info.getBoundingClientRect().bottom && end.left>info.getBoundingClientRect().left) {
            var right=info.getBoundingClientRect().left, range=document.createRange();
            for(var i=0;i<info.children.length;i++){
                var text=info.children[i];
                range.selectNodeContents(text);
                right=Math.max(right,Math.min(text.getBoundingClientRect().right,range.getBoundingClientRect().right));
            }
            var width=Math.floor(end.left-right-36);
            if(width<62)return false;
            bars.style.width=width+'px';
            bars.style.left=Math.ceil(right-rect.left+18)+'px';
            bars.style.top=Math.round(end.top+end.height/2-rect.top-1)+'px';
            var n=Math.min(48,Math.floor(width/5));
            if(n!==count){
                count=n;
                bars.textContent='';
                for(var j=0;j<count;j++)bars.appendChild(document.createElement('i'));
            }
            return true;
        }
        return false;
    }
    function draw(values){
        var max=0;
        for(var i=0;i<count;i++){
            var level=values[values.length-count+i]||0;
            max=Math.max(max,level);
            var style=bars.children[i].style;
            style.webkitTransform=style.transform='scaleY('+Math.max(.07,level/100)+')';
        }
        bars.hidden=max===0;
    }
    function tick(){
        if(!running||pending)return;
        var xhr=pending=new XMLHttpRequest();
        xhr.open('GET','/api/spotify-levels',true);
        xhr.setRequestHeader('Authorization','Bearer '+token());
        xhr.timeout=1500;
        xhr.onloadend=function(){
            if(pending!==xhr)return;
            pending=null;
            var data=null;
            if(xhr.status===200)try{data=JSON.parse(xhr.responseText);}catch(ignore){}
            if(Array.isArray(data))draw(data);else bars.hidden=true;
            timer=setTimeout(tick,data?95:1700);
        };
        xhr.send();
    }
    function sync(){
        var show=checkbox.checked && !document.hidden && document.body.getAttribute('data-playing')==='yes' && layout();
        if(row.id==='quick')bars.style.color=document.getElementById('play').style.color;
        if(show===running)return;
        running=show;
        if(show)tick();
        else{
            clearTimeout(timer);
            var old=pending;pending=null;
            if(old)old.abort();
            bars.hidden=true;
        }
    }
    checkbox.onchange=function(){
        try{localStorage.setItem('p4.spotifyBars',checkbox.checked?'on':'off');}catch(ignore){}
        sync();
    };
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('resize',sync);
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-playing']});
    new MutationObserver(sync).observe(info,{childList:true,subtree:true,characterData:true});
    new MutationObserver(sync).observe(row,{attributes:true,attributeFilter:['hidden']});
    sync();
}
