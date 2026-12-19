// Run with node packaging/tests/spotify-bars.mjs. No browser, Spotify or wall clock needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

let now=0,id=0,request,playing='yes',sync;
const timers=new Map();
function schedule(fn,ms){timers.set(++id,{at:now+ms,fn});return id;}
function advance(ms){
    const end=now+ms;
    while(timers.size){
        const [key,event]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
        if(event.at>end)break;
        now=event.at;timers.delete(key);event.fn();
    }
    now=end;
}
class XHR {
    open(method,path){assert.equal(method,'GET');assert.equal(path,'/api/spotify-levels');}
    setRequestHeader(name,value){assert.equal(name,'Authorization');assert.equal(value,'Bearer fixture');}
    send(){assert(!request,'overlapping polls');request=this;}
    respond(levels){this.status=200;this.responseText=JSON.stringify(levels);request=null;this.onloadend();}
    abort(){request=null;this.onloadend();}
}
const noop=()=>{},nodes={},prefs=new Map([['p4.spotifyBars','on'],['p4.waveMode','wide']]);
function node(){
    const ctx={clearRect(){this.y=[];},lineTo(x,y){assert(Number.isFinite(y));this.y.push(y);},
        setTransform:noop,beginPath:noop,moveTo:noop,stroke:noop};
    return {style:{},classList:{toggle:noop},setAttribute:noop,insertBefore:noop,add:noop,
        getContext:()=>ctx,getBoundingClientRect:()=>({}),offsetWidth:420,clientWidth:420,
        appendChild(el){el.parentNode=this;this.child=el;if(el.id)nodes[el.id]=el;}};
}
const row=node(),check={},body={getAttribute:()=>playing};
nodes.daily=node();nodes.dailyTransport=node();nodes.dailyTransport.parentNode={parentNode:node()};
const sandbox={
    Date:{now:()=>now},setTimeout:schedule,clearTimeout:i=>timers.delete(i),XMLHttpRequest:XHR,
    document:{body,getElementById:id=>nodes[id],createElement:node,createTextNode:node,addEventListener:noop},
    getComputedStyle:()=>({height:'38px',color:'#fce'}),window:{addEventListener:noop},
    Option:function(){},MutationObserver:class{constructor(fn){this.fn=fn;}observe(el){if(el===body)sync=this.fn;}},
    localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)}
};
runInNewContext(readFileSync(new URL('../../Usb/player.js',import.meta.url),'utf8'),sandbox);
sandbox.trackRibbon=()=>noop;
sandbox.spotifyBars(row,node(),node(),check,()=> 'fixture');
const bars=row.child,lines=()=>bars.child.getContext().y;
const peaks=Array.from({length:48},(_,i)=>15+i);
request.respond(peaks);
assert.equal(bars.hidden,false);
const first=lines();
advance(72);request.respond([...peaks.slice(2),65,75]);
advance(32);const middle=lines();
advance(32);
assert.notDeepEqual(first,middle);
assert.notDeepEqual(middle,lines());
nodes.waveGain.value='.7';nodes.waveGain.onchange();
assert.equal(prefs.get('p4.waveGain'),'.7');
advance(400);assert(bars.hidden,'stale levels must not stay on screen');
request.respond(peaks);assert(bars.hidden,'late response must be ignored');
advance(150);request.respond(peaks);assert(!bars.hidden);
advance(80);request.respond([101]);assert(bars.hidden,'invalid peak');
advance(660);request.respond(peaks);advance(80);
playing='no';sync();assert(!request&&bars.hidden&&!timers.size,'pause must abort the outstanding poll');
playing='yes';sync();request.respond(peaks);assert(!bars.hidden);
advance(80);request.respond(Array(48).fill(0));assert(bars.hidden);
check.checked=false;check.onchange();assert(!timers.size);
console.log('PASS Spotify visualizer · interpolation, sensitivity, stale data, recovery, pause and silence');
