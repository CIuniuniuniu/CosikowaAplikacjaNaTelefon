// The same offline renderer runs inside Android's isolated WebView and the settings preview.
(function(){
'use strict';
const canvas=document.querySelector('canvas'),g=canvas.getContext('2d',{alpha:false});
const cars=['avensis','e90','is500','panda','mx5','porsche','golf'];
const scenes=['city','desert','alps','coast','tokyo','orbit','forest'];
const colors=[null,'#ffffff','#18233b','#fc384f','#ffb632','#257dfc','#4ad9a5'];
const {cos,sin,PI,floor,round,min,max,abs}=Math;
const maxValues=[6,6,4,5,3,2,7,2,2,3,2,2];
const query=new URLSearchParams(location.search);
const clamp=v=>min(1,max(0,v)), ease=v=>(v=clamp(v),v*v*(3-2*v));
const mix=(a,b,t)=>a.map((v,i)=>round(v+(b[i]-v)*t));
const rgb=c=>'rgb('+c.join(',')+')';
const rand=i=>{const x=Math.sin(138.17*i+31.7)*43758;return x-floor(x);};
const black=[6,7,16],white=[255,251,255],atlas=new Image();
let config=[],running=false,job=0,previous=null,elapsed=0,sim=0,ready=false;
let tone=[177,138,255],target=tone;
function accent(value){
 const v=Number(value)>>>0;
 target=[v>>16&255,v>>8&255,v&255];
 // Keep the landscape readable with a near-black custom theme.
 if(max(...target)<65)target=mix(target,[150,150,180],.42);
 if(!ready)tone=target;
}
function shade(f){return rgb(f<1?mix(black,tone,clamp(f)):mix(tone,white,clamp(f-1)));}
function rect(col,x,y,w,h){g.fillStyle=col;g.fillRect(round(x),round(y),Math.ceil(w),Math.ceil(h));}
function poly(col,p){
 g.fillStyle=col;g.beginPath();
 for(let i=0;i<p.length;i+=2)g.lineTo(round(p[i]),round(p[i+1]));
 g.closePath();g.fill();
}
function oval(col,x,y,w,h){g.fillStyle=col;g.beginPath();g.ellipse(x,y,w,h,0,0,2*PI);g.fill();}
function resize(){
 if(!innerWidth||!innerHeight)return;
 const aspect=innerWidth/innerHeight;
 const h=round(max(112,min(config[10]===1?162:config[10]===2?320:232,max(160,innerHeight),1080/aspect)));
 const w=round(h*aspect);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;g.imageSmoothingEnabled=false;}
}
function configure(values){
 config=maxValues.map((limit,i)=>Array.isArray(values)&&Number.isInteger(values[i])&&values[i]>=0&&values[i]<=limit?values[i]:0);
 if(!config[0]||config[9]===1||config[9]===3){
  if(!atlas.src)atlas.src='avensis.png';
 }
 resize();
 if(!running&&ready)draw(sim);
}
// Continuous position and angle at both ends of a cycle, including tyre slip.
function motion(t,run){
 const phase=t*PI/6;
 if(run===1)return {x:.15*sin(phase),a:4*cos(phase),slip:0};
 if(run===2)return {x:.72*sin(2*phase),a:23*cos(2*phase),slip:.18*Math.pow(cos(2*phase),4)};
 if(run===3)return {x:.74*cos(phase),a:-66*sin(phase),slip:.8*abs(sin(phase))};
 if(run===4)return {x:.1*sin(phase),a:56*sin(phase),slip:0};
 const u=(t%12+12)%12;
 const arc=v=>ease((v-1.25)/1.08)*(1-ease((v-3.1)/1.35));
 const left=arc(u),right=arc(u-5);
 return {x:.44*ease(u/1.94)-1.12*ease((u-1.94)/2.65)+1.36*ease((u-5.8)/3)-.68*ease((u-8.8)/2.6),
  a:7*sin(PI*Math.min(u/1.5,1))+(right-left)*(62+4*sin(2*PI*u/1.5)),slip:left+right};
}
function landscape(w,h,road,t,m,scene,weather){
 window.drawGarageSky(g,scene,w,h,road,t,m.x,shade);
 const mid=w*.5, horizon=mid-m.x*.065*w;
 const depth=h-road;
 // Dark asphalt, shoulder reflectors and perspective lane stripes.
 for(let y=road;y<h;y+=3){
  const z=(y-road)/depth;
  rect(shade(.045+.22*(1-z)**2),0,y,w,3);
 }
 const wet=weather===1||weather===4;
 if(wet)for(let i=0;i<60;i++){
  const p=(rand(i)+t*.91)%1,q=p*p;
  g.globalAlpha=(1-p)*.26;
  rect(shade(.92),horizon+w*(rand(i+77)-.5)*q*2,road+depth*q,q*w*.08,1);
 }
 g.globalAlpha=1;
 for(const side of [-1,1]){
  const outer=mid+side*w;
  poly(shade(.026),[horizon,road,outer,road+h*.13,outer,road+h*.27,horizon,road+1]);
  poly(shade(.85),[horizon,road,outer,road+h*.145,outer,road+h*.16,horizon,road]);
  for(let j=0;j<8;j++){
   const f=((t*3+j)%8/8)**3,u=horizon+side*w*.73*f,v=road+h*.19*f;
   if(scene==='city'){
    const top=v-h*.69*f;
    rect(shade(.025),u,top,1+f*3,v-top);
    poly(shade(.04),[u,top,u-side*h*.17*f,top-h*.042*f,u-side*h*.17*f,top-h*.024*f,u,top+3*f]);
    rect(shade(1.85),u-side*h*.125*f-h*.047*f,top-h*.026*f,h*.094*f,1+3*f);
   }else if(f>.006){
    rect(shade(.04),u,v-h*.12*f,1+f*4,h*.12*f);
    rect(shade(1.55),u,v-h*.115*f,1+f*4,1+f*2);
   }
  }
  for(let lane=1;lane<=3;lane++)for(let j=0;j<5;j++){
   const f=(t*4+j)%5/5, pts=[];
   for(const [dz,dx] of [[0,-1],[0,1],[.078,1],[.078,-1]]){
    const z=(f+dz)**2;
    pts.push(horizon+(mid-horizon+side*lane*w*.24+dx*h*.018)*z,road+depth*1.25*z);
   }
   poly(shade(.52),pts);
  }
 }
}
function atmosphere(w,h,road,t,kind){
 if(!kind)return;
 const n=[0,68,56,35,108,18][kind];
 for(let i=0;i<n;i++){
  const k=rand(i+21),z=.3+.7*k;
  let x=rand(i+12)*w;
  g.globalAlpha=.32+.5*z;
  if(kind===1||kind===4){
   const y=((rand(i)+t*(.94+k*.8))%1)*h;
   x=(x+w-.21*y)%w;
   rect(shade(1.46),x,y,1,h*.028*z);rect(shade(1.33),x-1,y+h*.028*z,1,h*.02*z);
   if(y>h*.87)rect(shade(.98),x-2,y,4*z,1);
  }else if(kind===2){
   rect(shade(1.86),x+sin(t+i)*h*.06,h*((rand(i)+t*z*.26)%1),2*z,2*z);
  }else if(kind===3){
   const y=h*((rand(i)+t*z*.25)%1);
   x=(x+w*(.07*t+1)+sin(t*3+i)*8)%w;
   rect(shade(1.4),x,y,3*z,1);rect(shade(.92),x+1,y+1,2*z,1);
  }else{
   const f=(t*.39+rand(i))%1;
   g.globalAlpha*=sin(f*PI);
   rect(shade(1.75),x-w*.44*f,road*(rand(i+47)*.65+f*.42),3*z,1);
   for(let j=1;j<6;j++){
    g.globalAlpha*=.78;rect(shade(1.22),x-w*.44*f+j*3,road*(rand(i+47)*.65+f*.42)-j,3,1);
   }
  }
 }
 g.globalAlpha=1;
 if(kind===4){
  const flash=Math.pow(max(0,cos(t*1.43)),42);
  g.globalAlpha=flash*.12;rect(shade(1.62),0,0,w,h);g.globalAlpha=1;
 }
}
function draw(t){
 const w=canvas.width,h=canvas.height,road=round(h*.54),mid=w/2;
 const [carId,sceneId,run,weather,,zoom,paint,glow,smoke,cycle,,trace]=config;
 const half=floor(elapsed/20);
 const car=cars[(carId+(cycle===1||cycle===3?half:0))%cars.length];
 const scene=scenes[(sceneId+(cycle>=2?half:0))%scenes.length];
 const m=motion(t,run),ang=m.a*PI/180,slip=m.slip;
 const scale=Math.min(h/160*[1,.81,1.22][zoom],w/243);
 const span=Math.min(w*.33,(w-212*scale)*.61);
 const x=mid+span*m.x, y=h*(zoom===2?.82:.779)+scale*sin(4*PI*t);
 const speed=run===4?t*.22:t;
 landscape(w,h,road,speed,m,scene,weather);
 const breadth=scale*(58+43*abs(sin(ang)));
 if(trace!==1){
  for(const side of [-1,1]){
   const track=[];
   for(let j=0;j<20;j++){
    const prev=motion(t-j/18,run),q=prev.a*PI/180;
    if(prev.slip<.24&&trace!==2)continue;
    const f=1-j/22;
    track.push([mid+(span*prev.x+scale*(side*41*cos(q)-52*sin(q)))*f,road+(y-road-6*scale)*f]);
   }
   if(track.length>1){
    const points=[];
    for(const [u,v] of track)points.push(u,v);
    for(const [u,v] of track.reverse())points.push(u+3*scale,v);
    poly(shade(trace===2?1.27:.003),points);
   }
  }
 }
 oval('rgba(0,0,8,.7)',x,y+3*scale,breadth,scale*14);
 if(glow!==1){
  g.globalAlpha=glow===2?.65:.3;
  oval(shade(1.05),x,y+4*scale,breadth*.88,scale*8);g.globalAlpha=1;
  if(glow===2)rect(shade(1.64),x-breadth*.53,y+4*scale,breadth*1.06,2*scale);
 }
 if(slip>.02&&smoke!==1)for(let j=0;j<32;j++){
  const f=(t*1.5+j/32)%1;
  const u=x+scale*((rand(j)*40-20)-sin(ang)*(52+f*97)),v=y-scale*(7+f*(24+rand(45+j)*32));
  g.globalAlpha=.5*(1-f)*slip;
  const size=scale*(6+f*19)*slip;
  if(smoke===2)rect(shade(1.8-f),u,v+14*scale,size*.45,2);
  else oval(shade(1.18),u,v,size,size*.84);
 }
 g.globalAlpha=1;
 g.save();g.translate(round(x),round(y));g.scale(scale,scale);
 if(car==='avensis'){
  if(atlas.naturalWidth){
   const idx=round(abs(m.a)/2)+36*(floor(speed*16)%2)+(m.a<0?72:0);
   g.drawImage(atlas,424*(idx%9),208*floor(idx/9),424,208,-106,-77,212,104);
   for(const side of [-1,1]){
    const u=side*28*cos(ang)+90*sin(ang),v=.126*(90*cos(ang)-side*28*sin(ang))-31;
    g.globalAlpha=.12;oval('#c9efff',u,v,16,5);
    g.globalAlpha=.68;rect('#ffffff',u-6,v,12,1);
   }
  }
 }else{
  const body=paint===7?'#'+tone.map(v=>v.toString(16).padStart(2,'0')).join(''):colors[paint];
  window.drawGarageCar(g,car,m.a,speed,slip,body);
 }
 g.restore();
 atmosphere(w,h,road,t,weather);
 if(cycle&&elapsed>19.65){
  g.globalAlpha=clamp(1-abs(elapsed-20*round(elapsed/20))/.35);
  rect('#090815',0,0,w,h);g.globalAlpha=1;
 }
 window.sceneReady=car!=='avensis'||!!atlas.naturalWidth;
 if(canvas.dataset.car!==car){canvas.dataset.car=car;canvas.dataset.position=cars.indexOf(car);}
 if(canvas.dataset.scene!==scene){canvas.dataset.scene=scene;canvas.dataset.route=scenes.indexOf(scene);}
}
function loop(ms){
 if(!running)return;
 if(previous===null||ms-previous>=[31,58,22][config[10]]){
  const dt=previous===null?0:min(.15,(ms-previous)/1000);
  previous=ms;elapsed+=dt;sim+=dt*[1,.62,1.38,1.8][config[4]];
  tone=mix(tone,target,.12);
  for(let i=0;i<3;i++)if(abs(tone[i]-target[i])<5)tone[i]=target[i];
  draw(sim);
 }
 job=requestAnimationFrame(loop);
}
function play(go){
 if(running===go)return;
 running=go;previous=null;
 if(go)job=requestAnimationFrame(loop);else cancelAnimationFrame(job);
}
Object.assign(window,{configure,accent,draw,play});
window.addEventListener('resize',()=>{resize();if(!running)draw(sim);});
document.addEventListener('visibilitychange',()=>play(!document.hidden&&!query.has('manual')));
if(location.hash)accent(location.hash.slice(1));
let initial=[];
try{initial=JSON.parse(query.get('setup'));}catch(ignore){}
atlas.onload=()=>draw(sim);
configure(initial);ready=true;
draw(sim);play(!query.has('manual')&&!document.hidden);
})();
