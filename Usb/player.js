// Shared by the Android WebView and Safari 9.
function spotifyPlayer(container, artwork, times, send) {
    'use strict';
    var slider = document.getElementById('seek');
    var glow = document.createElement('span');
    glow.className = 'albumGlow';
    container.insertBefore(glow, container.firstChild);
    var track = '', duration = 0, dragging = false, holdUntil = 0;
    var accent = '#8ce9a8';

    function paint() {
        var end = slider.value / 100 + '%';
        slider.style.backgroundImage = 'linear-gradient(to right,' + accent + ' ' + end + ',#47505b ' + end + ')';
    }
    function palette() {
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
        accent = 'rgb(' + a + ')';
        glow.style.backgroundImage = 'radial-gradient(ellipse at 30% 35%,rgba('+a+',.46),transparent 52%),radial-gradient(ellipse at 76% 75%,rgba('+b+',.38),transparent 48%)';
        paint();
    }
    artwork.addEventListener('load', palette);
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
