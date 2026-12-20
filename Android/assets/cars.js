/* A miniature orthographic car renderer. Positive yaw points the nose to the right.
   All dimensions are in scene pixels, measured from the road at the wheelbase centre. */
(function () {
 'use strict';
 const {sin,cos,PI,round}=Math;
 const cars={
  // paint, half width, overhangs, axles, tyre, rim, spokes, shoulders, roof,
  // rear window base, rear header, windscreen header, cowl, nose, corner radius.
  e90:    ['#2367d1',42,91,90,54,55,15,11,7,40,64,-68,-35, 7,35,34, 8],
  is500:  ['#d5e0eb',43,96,92,55,56,16,12,9,42,63,-74,-33, 6,36,35,10],
  panda:  ['#73b746',36,70,69,47,45,13, 8,5,39,69,-68,-61,17,31,37, 3],
  mx5:    ['#eb3440',40,78,83,47,49,14,10,5,35,54,-44,-27, 4,25,26, 9],
  porsche:['#ffa62b',44,87,86,50,48,15,11,5,37,61,-78,-28, 4,27,23,11],
  golf:   ['#24afa8',40,77,77,49,49,14,10,8,39,65,-74,-57,10,32,35, 4]
 };
 const ink='#090e1e',rubber='#111827',black='#040811',chrome='#b9ccdf',ice='#f3fbff';
 const glass='#162539',blue='#405c78',light='#8ab2cf',red='#ff3249',amber='#ff9e21';
 const marks={
  E:'74747',9:'75717',0:'75557',I:'72227',S:'74717',5:'74717',
  P:'75744',A:'25755',N:'57775',D:'65556',
  G:'74657',T:'72222'
 };
 // One fixed pixel grid shared by all previews, even when drawn on a high-DPI canvas.
 let layer;
 function tint(c,to,f){
  return 'rgb('+[16,8,0].map(n=>round(((c>>n)&255)*(1-f)+((to>>n)&255)*f)).join(',')+')';
 }
 function render(g,id,angle,t,slip,paint){
  const [base,W,R,F,rear,front,r,hub,spokes,B,H,tail,back,top,cowl,nose,rounding]=cars[id];
  const body=/^#[0-9a-f]{6}$/i.test(paint)?paint:base;
  const color=parseInt(body.slice(1),16);
  const mid=tint(color,0x071325,.28),dark=tint(color,0x071225,.58);
  const shine=tint(color,0xebfbff,.37),glint=tint(color,0xe9f9ff,.74);
  const a=angle*PI/180, ca=cos(a),sa=sin(a),side=sa<0?1:-1;
  const lean=-.036*slip*sa, compression=.46*sin(8*t)*slip;
  const classic=id==='panda'||id==='golf', sport=id==='mx5'||id==='porsche';
  const taper=id==='porsche'?8:classic?6:9;
  // u = across the car, v = towards the nose, z = up
  function path(c,p,w=0){
   g.beginPath();
   for(const [u,v,z] of p){
    const x=round(ca*u+sa*v),y=round(.126*(v*ca-u*sa)-z+u*lean+compression);
    g.lineTo(x,y);
   }
   if(!w){g.closePath();g.fillStyle=c;g.fill();}
   g.lineWidth=w||.54;g.strokeStyle=c;g.stroke();
  }
  const face=(c,...p)=>path(c,p);
  const line=(c,...p)=>path(c,p,1);
  function wheel(s,v){
   // Countersteer on the front axle. The tread stays planted through chassis roll.
   const beta=v>0?a*(.055-.48*slip):0;
   const outward=s*(W-1), lift=outward*lean+compression;
   function pt(offset,d,q){
    const f=d*cos(q);
    return [outward+s*offset+f*sin(beta),v+f*cos(beta),r+d*sin(q)+lift];
   }
   function disc(c,offset,d){
    const points=[];
    for(let i=0;i<20;i++)points.push(pt(offset,d,i*PI/10));
    path(c,points);
   }
   disc(black,-9,r);
   for(let i=-5;i<5;i++){
    const q=i*PI/10,j=q+PI/10;
    face(i<0?black:rubber,pt(-9,r,q),pt(1,r,q),pt(1,r,j),pt(-9,r,j));
   }
   disc(rubber,1,r);
   if(s!==side)return;
   disc(black,1,r-1);
   disc(chrome,1,hub);
   disc('#26364e',1,hub-1.6);
   for(let i=0;i<spokes;i++){
    const q=i*2*PI/spokes-16*t;
    const c=id==='porsche'?ink:id==='is500'?'#8a9ba8':ice;
    path(c,[pt(1,1,q),pt(1,hub-1,q+.1)],id==='porsche'?3:1.55);
   }
   disc(id==='panda'?chrome:light,1,2.4);
  }
  // Bodywork, sill and dark wheel wells.
  function flank(c,...p){path(c,p.map(([v,z])=>[side*W,v,z]));}
  function crease(c,...p){path(c,p.map(([v,z])=>[side*W,v,z]),1);}
  for(const s of [-1,1])for(const v of [-rear,front])wheel(s,v);
  const lip=r+2;
  const arch=v=>[[v+lip,r-1],[v+r*.83,r*1.72],[v+r*.48,r*2+1],[v-r*.42,r*2+1],[v-r*.86,r*1.65],[v-lip,r-1]];
  const blunt=F-rounding,skirt=classic?11:7;
  const flankShape=[[-R,skirt],[-R,B-7],[-R+3,B-1],[tail,B],[cowl,B],[blunt,nose],
   [blunt,skirt],[front+lip,skirt],...arch(front),[front-lip,skirt],[-rear+lip,skirt],...arch(-rear),[-rear-lip,skirt]];
  flank(mid,...flankShape);
  flank(body,[-R,B-6],[-R+3,B],[tail,B+1],[cowl,B+1],[blunt,nose],[blunt,nose-3],
        [front,B-5],[-rear,B-4]);
  const l=-rear+lip,u=front-lip;
  flank(dark,[l,skirt],[l,18],[u,16],[u,skirt]);
  flank(shine,[l,skirt+2],[l,skirt+6],[u,skirt+2],[u,skirt+1]);
  crease(ink,[l,skirt],[u,skirt]);
  crease(glint,[-R+5,B-2],[-rear,B-1],[cowl,B-2],[blunt,nose]);
  for(const v of [-rear,front]){
   const edge=arch(v);
   if(classic)path(rubber,edge.map(([y,z])=>[side*W,y,z]),3);
   else crease(dark,...edge);
   crease(shine,...edge.slice(1,5).map(([y,z])=>[y,z+1]));
  }
  if(classic){
   flank(rubber,[l,14],[l,23],[u,22],[u,14]);
   crease(id==='golf'?red:'#485971',[l,21],[u,20]);
   flank(rubber,[-R,skirt],[-R,23],[-rear-lip,23],[-rear-lip,skirt]);
   flank(rubber,[front+lip,skirt],[front+lip,23],[blunt,23],[blunt,skirt]);
  }
  const door=cowl-2, divider=classic?-15:sport?-24:-10;
  for(const v of (classic||sport?[divider,door]:[l,divider,door])){
   crease(dark,[v,B],[v-1,skirt+6],[v+2,skirt+3]);
  }
  for(const v of (classic||sport?[divider+4]:[l+4,divider+4])){
   crease(ink,[v,B-8],[v+7,B-8]);crease(glint,[v,B-7],[v+6,B-7]);
  }
  const tailWidth=classic?4:11;
  flank('#9d173f',[-R,B-5],[-R+tailWidth,B-4],[-R+tailWidth-1,B-11],[-R,B-14]);
  flank(red,[-R,B-6],[-R+tailWidth,B-5],[-R+tailWidth-2,B-8],[-R,B-9]);
  crease(ice,[-R,B-10],[-R+tailWidth-2,B-9]);
  crease(amber,[front+lip,27],[front+lip+4,27]);
  // Trunk, roof contour and glasshouse.
  face(body,[-W,-R+3,B],[W,-R+3,B],[W,cowl,B],[-W,cowl,B]);
  line(glint,[-W,-R+3,B],[W,-R+3,B]);
  if(id==='porsche'){
   for(const s of [-1,1]){
    face(mid,[s*32,-R,B],[s*32,-R+23,B+3],[s*32,-R+14,B+9],[s*32,-R-2,B+9]);
    line(shine,[s*32,-R-2,B+8],[s*32,-R+11,B+8]);
   }
   face(body,[-32,-R,B],[-32,-R-2,B+9],[32,-R-2,B+9],[32,-R,B]);
   face(ink,[-W,-R-5,B+10],[W,-R-5,B+10],[W,-R+12,B+7],[-W,-R+12,B+7]);
   line(shine,[-W,-R+12,B+6],[W,-R+12,B+6]);
   line('#344059',[-W,-R-5,B+10],[W,-R-5,B+10]);
  }
  const roadster=id==='mx5';
  const cabin=roadster?rubber:body, width=W-taper;
  const dim=z=>W-1-(z-B)*(taper-1)/(H-B);
  function windowPanel(c,...p){path(c,p.map(([v,z])=>[side*dim(z),v,z]));}
  const roof=classic?[[tail,B],[back-2,H-2],[back,H],[top,H],[cowl,B]]:
   [[tail,B],[back-9,H-5],[back,H-1],[back+8,H],[top-4,H],[top,H-2],[cowl,B]];
  for(let i=1;i<roof.length;i++){
   const [v,z]=roof[i-1],[d,h]=roof[i];
   face(i===1&&!roadster?blue:cabin,[-dim(z),v,z],[dim(z),v,z],[dim(h),d,h],[-dim(h),d,h]);
  }
  windowPanel(roadster?ink:mid,...roof);
  if(!roadster)line(glint,[-width,top-4,H],[width,top-4,H]);
  const q=classic?tail+4:tail+12;
  const border=[[q,B+1],[classic?back+1:back-2,H-5],[back+7,H-3],[top-1,H-3],[cowl-3,B+1]];
  windowPanel(ink,...border);
  windowPanel('#344a63',[q+4,B+3],[back+2,H-6],[back+7,H-5],[top-2,H-5],[cowl-8,B+3]);
  windowPanel('#577899',[q+4,B+3],[back+2,H-6],[back+10,H-5],[q+15,B+3]);
  windowPanel(glass,[divider,B+3],[divider,H-5],[top-2,H-5],[cowl-8,B+3]);
  windowPanel(blue,[divider+1,H-5],[top-2,H-5],[top+5,H-11],[divider+1,H-11]);
  windowPanel(ink,[divider-2,B+1],[divider-2,H-3],[divider+2,H-3],[divider+2,B+1]);
  crease(classic?ink:glint,[q,B],[cowl-2,B]);
  const edge=W-2;
  face(ink,[-edge,cowl,B],[-width,top,H-2],[width,top,H-2],[edge,cowl,B]);
  face(glass,[-edge+3,cowl-2,B+2],[-width+2,top+1,H-4],[width-2,top+1,H-4],[edge-3,cowl-2,B+2]);
  face(blue,[-width,top+5,H-10],[-width+2,top+1,H-4],[width-2,top+1,H-4],[width,top+5,H-10]);
  face('#6083a4',[-width+3,top+1,H-4],[-width+13,top+1,H-4],[-width+5,cowl-2,B+2],[-edge+4,cowl-2,B+2]);
  face('#354f6a',[-width+17,top+1,H-4],[-width+21,top+1,H-4],[-width+12,cowl-2,B+2],[-width+8,cowl-2,B+2]);
  line(ink,[-5,top+3,H-6],[5,top+3,H-6]);
  line(ink,[0,top,H-2],[0,top+3,H-6]);
  line(ink,[-edge+6,cowl,B+2],[3,cowl,B+1],[edge-8,cowl,B+2]);
  for(const s of [-1,1]){
   if(s!==side&&Math.abs(angle)>25)continue;
   path(ink,[[s*(W-3),cowl-4,B+2],[s*(W+4),cowl-5,B+5]],2.6);
   face(ink,[s*(W-1),cowl-4,B+5],[s*(W+2),cowl-4,B+10],[s*(W+10),cowl-5,B+9],[s*(W+10),cowl-5,B+4],[s*(W+2),cowl-5,B+3]);
   if(!classic)face(shine,[s*W,cowl-4,B+6],[s*(W+3),cowl-4,B+9],[s*(W+9),cowl-5,B+8],[s*(W+8),cowl-5,B+6]);
  }
  // Bonnet and bumper around the curved nose. Draw the far half first.
  const wrap=x=>F-rounding*Math.pow(Math.abs(x)/W,4);
  const point=(x,z)=>[x,wrap(x),z];
  function fascia(c,...p){path(c,p.map(([x,z])=>point(x,z)));}
  function trim(c,...p){path(c,p.map(([x,z])=>point(x,z)),1);}
  function bar(c,x,y,u,v){fascia(c,[x,y],[x,v],[u,v],[u,y]);}
  function circle(c,x,y,d,ratio=1){
   const pts=[];
   for(let i=0;i<18;i++)pts.push(point(x+d*cos(i*PI/9)*ratio,y+d*sin(i*PI/9)));
   path(c,pts);
  }
  for(const s of [-side,side]){
   const out=W*s,bend=(W-9)*s;
   face(body,[0,cowl,B],[out,cowl,B],point(out,nose),point(bend,nose),point(0,nose));
   face(shine,[0,cowl,B],[(W-4)*s,cowl,B],point(19*s,nose),point(0,nose));
   line(glint,[(W-5)*s,cowl,B+1],point(20*s,nose));
   if(s===side){
    line(shine,[s*W,-R,skirt+3],[s*W,-rear-lip,skirt+3]);
    if(id==='e90'||id==='is500')crease(dark,[-R,18],[-rear-lip,19]);
   }
   fascia(dark,[0,skirt-1],[bend,skirt-1],[out,skirt],[out,nose],[bend,nose],[0,nose]);
   fascia(body,[0,skirt+2],[bend,skirt+2],[out,skirt+3],[out,nose],[bend,nose],[0,nose]);
   trim(shine,[0,22],[bend,22],[out,23]);
   trim(ink,[0,skirt-1],[bend,skirt-1],[out,skirt]);
   const panel=(c,...p)=>fascia(c,...p.map(([x,z])=>[x*s,z]));
   const stripe=(c,...p)=>trim(c,...p.map(([x,z])=>[x*s,z]));
   const badge=(c,x,y,w,h)=>bar(c,x*s,y,w*s,h);
   const dot=(c,x,y,d,ratio)=>circle(c,x*s,y,d,ratio);
   if(id==='e90'){
    // Twin kidneys, angel eyes and the three lower inlets of the E90.
    panel(chrome,[1,34],[15,34],[16,31],[13,24],[3,24],[1,27]);
    panel(ink,[2,33],[14,33],[13,27],[11,25],[3,25]);
    for(let i=4;i<14;i+=3)stripe('#56677a',[i,32],[i-1,26]);
    panel(ink,[17,32],[30,33],[42,36],[41,27],[36,25],[20,25]);
    panel('#364561',[18,31],[31,32],[41,35],[39,28],[35,26],[20,26]);
    for(const x of [23,33]){
     dot('#ddfcff',x,x===23?29:30,4);dot(blue,x,x===23?29:30,2.4);
     dot(ice,x,x===23?29:30,1);
    }
    stripe(ice,[18,33],[29,34],[41,36]);
    stripe(amber,[39,29],[40,32]);
    panel(ink,[0,17],[16,17],[19,10],[0,10]);
    panel(ink,[22,18],[37,19],[38,14],[25,11]);
    dot(chrome,32,16,2.6);dot(ice,32,16,1.3);
   }else if(id==='is500'){
    // Raised power bulge, spindle mesh and acute L-shaped running lights.
    face(shine,[0,cowl+1,B+3],[s*13,cowl+1,B+2],point(s*8,nose),point(0,nose));
    line(glint,[s*13,cowl+1,B+2],[s*8,F-14,nose+3]);
    panel(ink,[0,35],[18,33],[15,27],[26,9],[0,9]);
    stripe(chrome,[18,33],[15,27],[26,9]);
    for(let z=11;z<33;z+=3){
     for(let i=1;i<13+Math.abs(z-27)*.56;i+=4){
      stripe('#364052',[i,z],[i-1,z+1]);
     }
    }
    panel(ink,[17,30],[25,34],[43,39],[39,27],[24,27]);
    panel(blue,[19,30],[26,33],[42,37],[33,29]);
    for(let j=0;j<3;j++)dot(ice,26+5*j,31+j,1.8);
    stripe(ice,[18,30],[24,27],[35,30],[42,37]);
    stripe(ice,[24,26],[35,29]);
    panel(ink,[23,24],[41,25],[41,12],[29,10],[32,17]);
    for(let j=0;j<3;j++)stripe('#46516a',[29+j*3,22],[38,17-j*2]);
    stripe(glint,[22,23],[30,17],[27,10],[42,12]);
   }else if(id==='panda'){
    // High square lamps and two-tone plastic cladding.
    badge(rubber,0,23,35,36);badge(ink,0,24,17,35);
    for(let y=25;y<35;y+=3)stripe('#4d565e',[0,y],[17,y]);
    badge(chrome,18,24,31,34);badge('#fffad8',19,25,30,33);
    badge(ice,20,27,29,32);
    stripe('#b0c9cf',[24,25],[24,33]);
    badge(amber,32,25,35,34);badge('#ffe394',32,31,35,33);
    panel(rubber,[0,23],[28,23],[36,22],[36,11],[0,11]);
    stripe('#627583',[0,22],[28,22],[36,21]);
    badge(black,0,12,16,15);
    badge(black,23,13,31,18);badge('#ffd96a',24,14,30,17);
    stripe(glint,[0,37],[26,37],[35,37]);
    line(dark,[s*29,cowl,B],[s*29,blunt,nose]);
   }else if(id==='mx5'){
    // The light pods rotate up in sequence around a transverse hinge.
    const lift=Math.max(0,Math.min(1,1.65+2.6*cos(t*PI/4)));
    const height=11*lift,depth=F-10,baseZ=30;
    function pod(x,y,z){return [s*x,y,z];}
    face(dark,pod(20,depth-13,33),pod(36,depth-13,33),pod(36,depth,baseZ-1),pod(20,depth,baseZ-1));
    face(mid,pod(20,depth,baseZ),pod(20,depth-13,33),pod(20,depth,baseZ+height));
    face(mid,pod(36,depth,baseZ),pod(36,depth-13,33),pod(36,depth,baseZ+height));
    face(body,pod(21,depth-13,33),pod(35,depth-13,33),pod(36,depth,baseZ+height),pod(20,depth,baseZ+height));
    line(shine,pod(20,depth,baseZ+height),pod(36,depth,baseZ+height));
    if(lift>.06){
     face(ink,pod(20,depth,baseZ),pod(20,depth,baseZ+height),pod(36,depth,baseZ+height),pod(36,depth,baseZ));
     const lamp=[];
     for(let i=0;i<16;i++)lamp.push(pod(28+5*cos(i*PI/8),depth,baseZ+height*(.5+.43*sin(i*PI/8))));
     path('#fffee1',lamp);
    }
    panel(dark,[20,24],[37,27],[38,23],[23,20]);
    badge(ice,23,22,31,24);badge(amber,32,23,36,25);
    panel(ink,[0,17],[17,17],[23,19],[20,12],[15,10],[0,10]);
    stripe(dark,[22,11],[18,9],[0,9]);
    dot('#ffe085',31,13,2);
   }else if(id==='porsche'){
    // Wide turbo arches, upright circular headlamps and black bellows.
    face(body,[s*28,cowl,B],[out,cowl,B],point(s*43,30),point(s*33,42),point(s*25,33));
    face(shine,[s*28,cowl,B],point(s*33,42),point(s*25,33));
    dot(dark,33,34,10);dot(ink,33,34,8.8);dot(chrome,33,34,7.6);
    dot('#fffbdf',33,34,6.6);dot(ice,33,35,5.1);
    stripe('#ffe8a6',[28,33],[37,33]);
    panel(rubber,[0,23],[34,23],[44,23],[44,16],[34,16],[0,16]);
    stripe('#4f626f',[0,22],[32,22],[43,22]);
    badge(amber,24,18,36,21);
    for(let j=37;j<=43;j+=2)stripe(black,[j,17],[j,21]);
    badge(ink,0,9,16,14);badge(chrome,20,10,31,14);badge(ice,21,11,30,13);
    stripe(black,[0,7],[37,7],[44,10]);
   }else{
    // Mk2 GTI red grille surround, dual round lights and deep black chin.
    panel(rubber,[0,35],[32,35],[40,34],[40,21],[0,21]);
    for(let z=23;z<35;z+=3)stripe('#445067',[0,z],[34,z]);
    stripe(red,[0,35],[35,35],[37,22],[0,22]);
    for(const x of [16,30]){
     const d=x===16?5:7;
     dot(black,x,28.5,d+1);dot(chrome,x,28.5,d);dot(x===16?'#ffdc69':ice,x,28.5,d-1);
     stripe(x===16?'#fff5b9':'#c6e7f2',[x-d+2,27],[x+d-2,27]);
    }
    panel(rubber,[0,21],[32,21],[40,21],[40,8],[0,8]);
    stripe('#536172',[0,20],[33,20],[40,19]);
    badge(amber,25,15,36,18);badge(ice,20,11,29,13);
    badge(black,0,9,16,12);
   }
  }
  if(sport)trim(body,[0,nose],[0,23]);
  if(id==='e90'){
   face(ice,[-3,F-3,36],[0,F-2,38],[3,F-3,36],[0,F,34]);
   circle('#296ac5',0,36,1.6);
  }else if(id==='is500'){
   circle(chrome,0,28,4.7,1.3);circle(ink,0,28,3.8,1.3);trim(ice,[1,31],[-2,27],[4,27]);
  }else if(id==='panda'){
   for(let i=-5;i<5;i+=2)trim(chrome,[i,26],[i+3,33]);
  }else if(id==='golf'){
   circle(ice,0,28,6);circle(ink,0,28,5);
   trim(ice,[-3,32],[0,27],[3,32]);trim(ice,[-4,29],[-2,24],[0,27],[2,24],[4,29]);
  }else if(id==='porsche'){
   fascia('#bf5e22',[-2,28],[2,28],[0,24]);
  }else circle(chrome,0,24,1.5,1.5);
  if(!sport){
   const code={e90:'E90',is500:'IS500',golf:'GTI',panda:'PANDA'}[id], z=classic?13:id==='e90'?16:14;
   bar(ink,-14,z-1,14,z+8);bar(ice,-13,z,13,z+7);bar('#3059ad',-13,z,-10,z+7);
   for(let j=0;j<code.length;j++){
    const bit=marks[code[j]];
    for(let i=0;i<5;i++)for(let k=0;k<3;k++){
     const x=2-code.length*2+j*4+k;
     if((+bit[i])&(4>>k))bar(ink,x,z+5-i,x+1,z+6-i);
    }
   }
  }
 }
 window.drawGarageCar=function(g,id,angle,t,slip,paint){
  if(!Object.prototype.hasOwnProperty.call(cars,id))return;
  if(!layer){
   layer=document.createElement('canvas');
   layer.width=212;layer.height=104;
  }
  const ctx=layer.getContext('2d');
  ctx.setTransform(1,0,0,1,106,77);
  ctx.lineJoin='round';
  ctx.clearRect(-106,-77,212,104);
  render(ctx,id,angle,t,slip,paint);
  g.save();g.imageSmoothingEnabled=false;g.drawImage(layer,-106,-77);g.restore();
 };
})();
