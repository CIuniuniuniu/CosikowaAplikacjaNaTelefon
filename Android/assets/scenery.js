/* Hand-drawn pixel landscapes. Cache the painted layers, then move them
   independently and draw just the small animated details on each frame. */
(function(){
 'use strict';
 const H=104,margin=32,{sin,cos,round,floor,ceil,abs,min,max,sqrt}=Math;
 const sky=surface(),far=surface(),near=surface(),frame=surface();
 let W=0,scene='',accent='',ctx,colors=[];
 function surface(){return document.createElement('canvas');}
 function use(canvas,bleed){
  const n=bleed?margin:0;
  if(canvas.width!==W+2*n||canvas.height!==H){
   canvas.width=W+2*n;canvas.height=H;
  }
  ctx=canvas.getContext('2d');
  ctx.setTransform(1,0,0,1,n,0);
  ctx.clearRect(-n,0,W+2*n,H);
  ctx.imageSmoothingEnabled=false;
 }
 // Stateless noise keeps stars and lit windows fixed when the palette changes.
 function noise(i){
  let n=Math.imul(i^0x4ab2751,0x27d4eb2d);
  n=Math.imul(n^(n>>>16),0x7feb352d);
  return ((n^(n>>>15))>>>0)/4294967296;
 }
 function ink(value){return typeof value==='string'?value:colors[max(0,min(200,round(value*100)))];}
 function box(value,x,y,w=1,h=1){
  ctx.fillStyle=ink(value);
  ctx.fillRect(round(x),round(y),round(w),round(h));
 }
 function line(value,x,y,x2,y2,weight=1){
  const n=ceil(max(abs(x2-x),abs(y2)))||1;
  for(let i=0;i<=n;i++)box(value,x+(x2-x)*i/n,y+(y2-y)*i/n,weight,weight);
 }
 // Nearest-pixel scanlines instead of antialiased path edges.
 function tri(value,x,y,u,v,a,b){
  if(v<y)return tri(value,u,v,x,y,a,b);
  if(b<v)return tri(value,x,y,a,b,u,v);
  const end=min(H-1,floor(b));
  for(let j=max(0,ceil(y));j<=end;j++){
   const l=round(x+(a-x)*(j-y)/(b-y||1));
   const r=round(j<v?x+(u-x)*(j-y)/(v-y||1):u+(a-u)*(j-v)/(b-v||1));
   box(value,min(l,r),j,abs(l-r)+1);
  }
 }
 function disc(value,x,y,r,s=r){
  for(let j=-floor(s);j<=s;j++){
   const span=round(r*sqrt(max(0,1-j*j/(s*s))));
   box(value,x-span,y+j,2*span+1);
  }
 }
 function glow(value,x,y,r,alpha=.27){
  const grad=ctx.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,ink(value));grad.addColorStop(1,'transparent');
  ctx.fillStyle=grad;ctx.globalAlpha=alpha;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.globalAlpha=1;
 }
 function sunset(x,y,r,striped){
  glow(1.46,x,y,r*2.35,.49);
  for(let j=-r;j<=r;j++){
   if(striped&&j>-r*.15&&(j+r)%6<=floor((j+r*.15)/10))continue;
   const span=round(sqrt(r*r-j*j));
   box(1.43-.44*j/r,x-span,y+j,span*2+1);
  }
 }
 function clouds(t,speed,c,offset=0){
  for(let i=0;i<12;i++){
   const a=(noise(i+33)*(W+110)+t*speed*(.45+noise(i+36)))%(W+110)-60;
   const y=offset+15+noise(i+99)*40,w=9+noise(i+586)*40;
   box(c,a,y,w,1);box(c,a+w*.48,y-2,w*.4,2);
   box(c,a+w*.25,y+3,w*.38);box(c,a+w*.93,y+3,4);
  }
 }
 function birds(t){
  for(let i=0;i<5;i++){
   const x=(t*8+W*.28)%(W+90)-32-abs(i-2)*12;
   const y=28+sin(t*.72)*5+(i-2)*4;
   const flap=round(sin(t*5-i)*2)-1;
   line(.09,x-3,y+flap,x,y);line(.09,x,y,x+3,y+flap);
  }
 }
 function spark(x,y,c,arms){
  box(c,x,y);
  if(arms){box(c*.72,x-1,y,3);box(c*.72,x,y-1,1,3);box(c,x,y);}
 }
 function stars(t){
  for(let i=0;i<W/10;i++){
   const light=.9+.65*sin(1.7*t+i*i);
   spark(noise(5*i+378)*W,noise(11*i+283)*67,light,light>1.3&&i%7===0);
  }
  const p=t%11;
  if(p<1.6){
   const x=W*(.48+.38*noise(floor(t/11)+2))-98*p,y=1+32*p;
   for(let j=0;j<20;j++)box(1.86-j*.082,x+j,y-j*.32);
  }
 }
 function moon(x,y,r){
  glow(1.35,x,y,r*3.4,.62);
  disc(1.83,x,y,r);
  disc(1.58,x-r*.4,y-r*.25,r*.27);
  disc(1.64,x+r*.23,y+r*.49,r*.18);
 }
 function pine(x,y,h,c){
  const w=h*.23;
  box(c,x-1,y-h,2,h);
  for(let j=0;j<4;j++){
   const k=w*(.46+j*.19),b=y-h*(.57-j*.153);
   tri(c,x-k,b,x,b-h*.39,x+k,b);
  }
 }
 function cabin(x,y){
  box(.095,x-11,y-9,23,10);tri(.09,x-14,y-8,x-3,y-17,x+13,y-8);
  line(1.15,x-12,y-9,x-3,y-17);
  line(.82,x-3,y-17,x+13,y-9);
  box(.065,x+5,y-17,3,7);
  for(let i=-1;i<=1;i++)box(1.62,x+6*i-1,y-7,3,4);
  glow('#ffd68a',x,y-6,16,.47);
 }
 function smoke(x,y,t){
  for(let i=0;i<7;i++){
   const s=(t*.21+i/7)%1;
   ctx.globalAlpha=.27*(1-s);
   disc(1.61,x+12*s+sin(11*s+t),y-23*s,1.3+3*s,1.3+2*s);
  }
  ctx.globalAlpha=1;
 }
 function skyline(){
  for(let layer=0;layer<2;layer++){
   const step=layer?17:10;
   for(let j=-4;j<=W/step+3;j++){
    const seed=340+j+127*layer,x=j*step;
    const w=round(step*(.91+.58*noise(seed))),z=x/W;
    const y=round((layer?68:47)+noise(seed+67)*23-16*abs(sin(z*6.28+.5)));
    const wall=.35-layer*.18+.055*noise(seed+1);
    box(wall,x,y,w,H-y);
    box(wall+.08,x,y,ceil(w*.3),H-y);
    if(j%3===0){
     box(wall,x+2,y-5,w-7,5);box(wall,x+4,y-15,1,12);
     box(1.7,x+4,y-15);
    }
    for(let b=0;b<w-3;b+=4){
     for(let k=4;k<H-y-2;k+=5){
      const f=noise(seed*511+b*17+k);
      if(f>.57)box(.33+f*f*1.07,x+2+b,y+k,2,2);
     }
    }
   }
  }
  // Observatory spire and neighbouring high-rise.
  const sp=W*.224;
  box(.14,sp-9,38,19,66);box(.19,sp-6,30,13,9);
  box(.23,sp-3,23,6,8);box(.38,sp-1,9,2,20);box(1.89,sp-1,9,2,2);
  box(1.23,sp-7,32,14);box(1.12,sp-8,38,17);
  for(let i=0;i<4;i++)box(.74-i*.12,sp-7+i*4,42,2,47);
  for(let i=0;i<12;i++)box(.18,sp-9,45+i*4,19);
  const b=W*.86;
  box(.13,b,32,19,70);box(.23,b+12,32,7,70);
  tri(.15,b,31,b+18,20,b+18,31);
  line(1.16,b,31,b+18,20);box(1.27,b+18,20,1,70);
  for(let j=0;j<16;j++)box(j%5?.7:1.55,b+2,35+j*4,8);
 }
 function viaduct(){
  for(let x=-margin;x<W+margin;x+=27){
   const y=round(69+noise(x)*24);
   box(.055,x,y,27,H-y);
   box(.5,x+2,y,20);box(.055,x+5,y-3,9,3);
   for(let k=0;k<4;k++)box(k===2?.79:.3,x+3+k*5,y+5,3,4);
  }
  box(.05,-margin,94,W+margin*2,10);box(.72,-margin,94,W+margin*2);
  for(let j=-margin;j<W+margin;j+=20)box(.48,j,98,12);
 }
 function bulletTrain(t){
  const x=(t*47)%(W+375)-215;
  for(let j=0;j<4;j++){
   const n=x+j*46;
   box(.23,n,86,45,8);box(1.32,n,85,45);box(.88,n,92,45);
   for(let i=0;i<8;i++)box(1.54,n+2+i*5,87,3,3);
  }
  tri(1.33,x+184,85,x+195,92,x+184,92);
  box(.17,x+184,87,4,2);box(1.9,x+194,91,3);
 }
 function mesa(x,y,w,seed){
  const l=H-y;
  for(let j=0;j<=l;j+=2){
   const d=j/l,r=w*(.51+.23*d+max(0,d-.47)*2.1)+noise(j+seed)*2;
   const f=.28+noise(j+seed)*.085;
   box(f,x-r,y+j,r*2,2);
   box(f+.23,x-r+.5,y+j,.39*r+.12*w*noise(seed+j),2);
   if(j<l*.55)box(f-.09,x+r*.15,y+j,r*.5,2);
   if(j%8===0)box(f+.13,x-r,y+j,r,1);
  }
  box(.65,x-w*.47,y-2,w*.79,2);
  box(.55,x-w*.43,y-4,w*.34,2);
 }
 function cactus(x,y,h){
  const d=max(2,round(h*.14));
  box(.045,x,y-h,d,h);
  box(.045,x+1,y-h-1,d-2);
  box(.53,x,y-h+1,1,h-4);
  for(const s of [-1,1]){
   const b=y-h*(s===1?.48:.35),u=x+s*h*.24;
   box(.045,min(x,u),b,abs(x-u)+d,d);
   box(.045,u,b-h*.3,d,h*.31);
   box(.38,u,b-h*.3,1,h*.24);
  }
 }
 function dunes(){
  for(let i=-margin;i<W+margin;i+=2){
   const y=81+6*sin(i*.029)+3*sin(i*.067);
   box(.38,i,y,2,24);box(.68,i,y,2,1);
   const v=90+5*sin(i*.035+2);
   box(.24,i,v,2,22);box(.57,i,v,2,1);
   box(.10,i,95+4*sin(i*.04),2,18);
   if(noise(i)>.81)box(.07,i,96+noise(i+15)*8,5,3);
  }
  for(const [a,b] of [[.06,22],[.17,38],[.22,17],[.8,16],[.88,33],[.95,19]])cactus(a*W,100,b);
  box(.035,-margin,101,W+margin*2,3);
 }
 function crag(x,y,w,h,light){
  const b=y+h;
  tri(light,x-w,b,x,y,x+w,b);
  tri(light-.15,x-.18*w,b,x,y,x+w,b);
  tri(light-.06,x+.27*w,y+h*.27,x+w*.42,b,x+w*.85,b);
  tri(light+.15,x-.68*w,b,x,y,x-.27*w,y+.49*h);
  tri(1.52,x-w*.42,y+h*.42,x,y,x+w*.30,y+h*.30);
  tri(.9,x-.08*w,y+.37*h,x,y,x+w*.34,y+h*.34);
  tri(1.58,x-w*.26,y+.27*h,x-.08*w,y+.27*h,x-.22*w,y+.47*h);
  tri(1.18,x-.04*w,y+h*.28,x+.11*w,y+.26*h,x+.09*w,y+.46*h);
 }
 function aurora(t){
  for(let x=0;x<W;x+=3){
   const v=.046*x,y=28+8*sin(v*.43+t*.32)+4*sin(v*1.75+t*.64);
   const strength=.56+.25*cos(v+t*.88)+.18*sin(v*4+t*.6);
   ctx.globalAlpha=strength*.53;
   box(1.14,x,y*.26,3,y*.74);
   box(1.62,x,y*.75,3,y*.25+1);
   box('#94ffe5',x,y-2,3,2);
  }
  ctx.globalAlpha=1;
 }
 function bay(){
  disc(.35,W*.13,68,W*.19,17);disc(.23,W*.014,67,W*.2,13);
  disc(.28,W*.93,68,W*.16,15);
  for(let i=65;i<H;i++){
   box(.19+.49*((H-i)/39)**2,-margin,i,W+2*margin);
  }
  for(let i=0;i<W*.49;i++)box(.37+.39*noise(i),noise(i+57)*(W+margin*2)-margin,65+38*noise(i+837),3+8*noise(i+73));
 }
 function sails(x,y,s){
  line(.07,x,y,x,y-28*s);box(.05,x-8*s,y,19*s,2);
  box(.07,x-6*s,y+2,15*s,2);
  tri(1.72,x-2,y-24*s,x-10*s,y-1,x-2,y-1);
  tri(1.1,x+1,y-21*s,x+1,y-3,x+9*s,y-3);
 }
 function palm(x,y,h,s){
  const left=x-h*.13*s,b=y-h;
  for(let i=0;i<h;i++){
   const n=x-s*(i/h)**2*h*.13;
   box(.054,n,y-i,max(2,6-4*i/h),2);
   if(i%6===1)box(.28,n,y-i,2);
  }
  for(const a of [-1,1])for(let i=0;i<4;i++){
   const w=h*(.25+(i===2?.45:i*.06));
   for(let j=0;j<w;j+=1.3){
    const u=j/w,v=b+h*(.12+i*.045)*u*u*1.9-h*(.69-i*.14)*u;
    box(.045,left+j*a-1,v,2,2+h*.065*sin(Math.PI*u));
    if(floor(j)%4===0)line(.05,left+j*a,v,left+j*a+3*a,v+2+h*.14*sin(Math.PI*u));
   }
  }
 }
 function sea(t,offset){
  for(let i=0;i<55;i++){
   const y=66+noise(i+272)*32,x=W*.63+offset+sin(i*1.713+t)*(.39*(y-62)+7);
   box(1.21+.53*sin(t*3+i),x-5,y,6+sin(t*3+i)*4);
  }
  const drift=sin(t*.13)*9;
  sails(W*.38+offset+drift,79+sin(t*2),.95);
  sails(W*.73+offset-drift,82+sin(t*3),.64);
 }
 function pagoda(x){
  box(.08,x-1,4,2,36);
  for(let i=0;i<5;i++)box(.14,x-2,10+3*i,5);
  for(let i=0;i<5;i++){
   const y=28+i*15,w=13+i*3;
   box(.09,x-w,y,w*2,16);
   box(.43,x-w,y,w*2,2);
   for(let j=0;j<7;j++){
    box(1.47,x+(j-3.25)*w*.26,y+4,w*.16,6);
    box(.08,x+(j-3.25)*w*.26,y+6,w*.16);
   }
   for(const a of [-1,1]){
    tri(.05,x,y-11,x,y+1,x+a*(w+8),y+1);
    tri(.05,x+a*(w-6),y+1,x+a*(w+11),y-4,x+a*(w+8),y+1);
    line(.44,x+a*4,y-8,x+a*(w-4),y-2);
    box(.82,x+a*(w+4),y+2,1,3);
    box(1.61,x+a*(w+4)-1,y+4,3,3);
   }
  }
 }
 function gate(x){
  for(const s of [-1,1]){
   line(.09,x+18*s,59,x+21*s,H,5);
   line(1.1,x+18*s,59,x+21*s,H);
   box(.11,x+s*21-2,95,9,10);
   line(.06,x+28*s,56,x+34*s,54,4);
  }
  box(.058,x-29,56,62,7);box(1.12,x-26,62,56,2);
  box(.134,x-26,69,55,4);box(.78,x-26,69,55);
  box(.055,x-3,60,8,11);box(1.6,x,64,2,4);
 }
 function lanterns(t){
  for(let i=0;i<16;i++){
   const x=W*noise(i+57)+sin(i+t*.48)*7;
   const y=105-((t*(3+noise(i)*5)+i*13)%115);
   const s=i%3+1;
   glow(1.31,x,y,s*3.4,.32);
   box(1.19,x-s,y-s,2*s,2*s+1);
   box(1.87,x-s+1,y-s+1,max(1,s*2-2),s+1);
   box(.46,x-s,y+s+2,2*s);
  }
 }
 function planet(x,y,r){
  glow(.89,x,y,r*1.72,.38);
  // A tilted ring goes behind the planet on one side, across it on the other.
  function ring(s){
   for(let i=-r*2;i<=r*2;i++){
    const width=sqrt(max(0,1-(i/(2*r))**2));
    const a=round(y-.29*i+s*r*.47*width);
    box(s>0?1.62:.77,x+i,a,1,ceil(width*4)+1);
    box(1.01,x+i,a+2);
    box(1.22,x+i,a-4);
   }
  }
  ring(-1);
  for(let j=-r;j<=r;j++){
   const span=round(sqrt(r*r-j*j)),light=.74+.25*sin(j*.36)+noise(j)*.14;
   box(light,x-span,y+j,2*span+1);
   box(light*.52,x+span*.07,y+j,span*.94);
   box(1.54,x-span,y+j,max(1,span*.1));
  }
  ring(1);
 }
 function lunarRidge(){
  for(let j=-margin;j<W+margin;j+=30){
   const b=71+noise(j)*19;
   tri(.5,j,93,j+16,b,j+60,97);tri(.23,j+12,93,j+16,b,j+60,97);
  }
  box(.22,-margin,92,W+margin*2,12);
  for(let i=0;i<=W/20;i++){
   const x=noise(i+60)*W,y=93+noise(i)*11,r=4+noise(i+15)*8;
   disc(.7,x,y,r,2);disc(.08,x,y-1,r-1,2);
  }
 }
 function woods(layer){
  const n=layer?17:9;
  for(let i=-3;i<W/n+3;i++){
   const x=i*n,edge=abs(x/W-.5);
   const h=layer?15+edge*90+noise(i+44)*25:48+edge*47+noise(i+42)*37;
   pine(x,105,h,.12+noise(i+51)*.17+(layer?0:.19));
  }
 }
 function fireflies(t){
  for(let i=0;i<24;i++){
   const x=W*noise(i+22)+10*sin(t*.4+i*21),y=58+39*noise(i+177)+sin(t*.69+i)*8;
   const light=.5+.5*sin(t*(1+noise(i+757))+i*3);
   if(light>.37){
    box(1.12+light*.85,x,y,2,2);
    ctx.globalAlpha=light*.18;
    disc('#ffe48c',x+1,y+1,4);
    ctx.globalAlpha=1;
   }
  }
 }
 function paint(){
  use(sky);
  const ceiling={city:.12,desert:.34,coast:.25,tokyo:.28,alps:.064,orbit:.01,forest:.17}[scene]||.12;
  for(let y=0;y<H;y+=2)box(ceiling+(scene==='orbit'?.41:1.04)*(y/H)**1.43,0,y,W,2);
  if(['city','alps','orbit','forest'].includes(scene)){
   for(let i=0;i<W*.41;i++)box(.47+noise(i)*.45,W*noise(i+752),noise(i+312)*H*.71);
  }
  switch(scene){
   case 'desert':sunset(.346*W,49,27,false);break;
   case 'coast':sunset(.63*W,52,29,true);break;
   case 'tokyo':sunset(.62*W,43,26,false);break;
   case 'alps':moon(.18*W,26,10);break;
   case 'forest':moon(.55*W,32,14);break;
   case 'orbit':glow(.59,.62*W,76,88,.43);break;
   default:sunset(.72*W,40,29,true);
  }
  use(far,true);
  switch(scene){
   case 'desert':
    for(let i=-32;i<W+32;i+=32)tri(.56,i,88,i+23,61+noise(i)*17,i+63,92);
    mesa(W*.12,44,24,1);mesa(W*.68,32,14,2);mesa(W*.75,47,9,3);mesa(W*.89,20,22,4);
    break;
   case 'alps':
    for(let i=-50;i<W+32;i+=65)crag(i,30+noise(i)*26,86,67,.53);
    crag(W*.63,14,83,75,.39);
    crag(W*.22,46,74,61,.28);crag(W*.92,27,83,86,.27);
    break;
   case 'coast':bay();break;
   case 'tokyo':
    crag(W*.54,33,W*.36,60,.58);box(.27,-margin,89,W+2*margin,15);
    box(.73,W*.54-7,33,15,4);
    for(let i=-margin;i<W+margin;i+=15){
     const y=75+noise(i+762)*11;
     box(.21,i,y,15,20);tri(.17,i-1,y+1,i+8,y-7,i+17,y+1);
     box(1.24,i+4,y+3,4,4);
    }
    break;
   case 'orbit':planet(W*.295,43,min(31,round(W*.135)));moon(W*.74,53,8);break;
   case 'forest':woods(0);break;
   default:skyline();
  }
  use(near,true);
  switch(scene){
   case 'desert':dunes();break;
   case 'alps':
    for(let i=-margin;i<W+margin;i+=10)pine(i,99,15+noise(i+421)*23,.19);
    for(let i=-margin;i<W+margin;i+=14)pine(i,105,14+noise(i+57)*15,.05);
    box(.064,-margin,98,W+2*margin,6);cabin(W*.295,98);break;
   case 'coast':
    disc(.08,0,105,W*.36,17);disc(.06,W,104,W*.32,15);
    palm(W*.13,95,73,-1);palm(W*.21,96,44,-1);palm(W*.91,96,70,1);
    break;
   case 'tokyo':
    pagoda(W*.21);gate(W*.77);
    for(let i=-margin;i<W+margin;i+=8){
     disc(.04,i,H,10,5+noise(i+33)*7);
     if(i<W*.1||i>W*.94)pine(i,H,25+noise(i)*18,.05);
    }
    break;
   case 'orbit':
    lunarRidge();break;
   case 'forest':
    woods(1);
    for(const f of [.07,.24,.84,.97])pine(W*f,108,124+35*noise(round(f*100)),.046);
    for(let i=-margin;i<W+margin;i+=9)disc(.055,i,103,10,3+noise(i)*12);
    cabin(W*.61,94);break;
   default:viaduct();
  }
 }
 window.drawGarageSky=function(g,id,w,h,road,t,x,shade){
  if(w<=0||road<=0)return;
  const width=max(144,min(1250,round(w*H/road))),color=shade(1);
  if(scene!==id||W!==width||color!==accent){
   W=width;accent=color;scene=id;
   for(let i=0;i<=200;i++)colors[i]=shade(i/100);
   paint();
  }
  const distant=round(-x*min(8,W*.025)),close=round(-x*min(26,W*.062));
  use(frame);
  ctx.drawImage(sky,0,0);
  switch(id){
   case 'coast':clouds(t,2,1.08);birds(t);break;
   case 'tokyo':clouds(t,1.35,1.12);break;
   case 'desert':clouds(t,2,.87);birds(t);break;
   case 'alps':aurora(t);stars(t);break;
   default:stars(t);
  }
  ctx.drawImage(far,distant-margin,0);
  switch(id){
   case 'coast':sea(t,distant);break;
   case 'tokyo':lanterns(t);break;
   case 'city':bulletTrain(t+3);break;
   case 'desert':
    for(let i=0;i<25;i++)box(.81,((t*29+noise(i)*W)%(W+24))-19,73+noise(i+335)*20,4+noise(i+648)*11);
    break;
   case 'orbit':
    disc(1.52,W*.72+22*sin(t*.3),27+4*cos(t*.3),4);
    for(let i=0;i<14;i++){
     const x=W*.65+16*noise(i+17)+18*sin(t*.4+i),y=13+64*noise(i+71);
     box(.88,x,y,i%3+1,i%3+1);
    }
    break;
   case 'forest':
    for(let i=0;i<5;i++){
     const x=W*.47+i*12+sin(t*.36+i)*5;
     ctx.globalAlpha=.13;
     tri(1.68,x,23,x-73,H,x-47,H);
    }
    ctx.globalAlpha=.19;clouds(t,3,1.37,30);ctx.globalAlpha=1;
  }
  ctx.drawImage(near,close-margin,0);
  if(id==='forest'){smoke(W*.61+6+close,77,t);fireflies(t);}
  if(id==='alps')smoke(W*.295+6+close,81,t);
  g.save();
  g.imageSmoothingEnabled=false;
  g.drawImage(frame,0,0,w,road);
  g.restore();
 };
})();
