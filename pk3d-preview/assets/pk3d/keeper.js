/* Penalty Kick 3D: the keeper. Same kid, same kit as the three game sprites.
   He is sculpted here as solid shapes, turned into one skin, and hung on bones. No model file to download.
   Model space: metres, x to the viewer's right, y up, z toward the kicker. He is built standing with arms straight out.
   Sizes come from goalie-ready.webp at 1.8 m for 631 px. */
(function(root){
"use strict";
var PK=root.PK3D,E=root.PK3D_ENGINE,C=root.FPCore;
var min=Math.min,max=Math.max,abs=Math.abs,sqrt=Math.sqrt,hyp=function(x,y,z){return sqrt(x*x+y*y+z*z);};
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function step(a,b,v){v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v);}
function mix(a,b,t){return a+(b-a)*t;}

/* ---------- Solid shapes: distance to the surface, below zero is inside ---------- */
function egg(x,y,z,cx,cy,cz,rx,ry,rz){x=(x-cx);y=(y-cy);z=(z-cz);var k=hyp(x/rx,y/ry,z/rz),g=hyp(x/(rx*rx),y/(ry*ry),z/(rz*rz));return g<1e-6?-min(rx,ry,rz):k*(k-1)/g;}
function cone(x,y,z,a,b){ /* a and b: [x,y,z,radius] */
  var dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],t=clamp(((x-a[0])*dx+(y-a[1])*dy+(z-a[2])*dz)/(dx*dx+dy*dy+dz*dz),0,1);
  return hyp(x-a[0]-dx*t,y-a[1]-dy*t,z-a[2]-dz*t)-mix(a[3],b[3],t);}
function melt(a,b,k){var h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k*.25;}

/* ---------- Skeleton: name, parent, where the joint sits ---------- */
var BONES=[["hips",null,0,.72,0],["spine","hips",0,.86,0],["chest","spine",0,1.0,0],["neck","chest",0,1.2,0],["head","neck",0,1.28,0]];
[["L",-1],["R",1]].forEach(function(s){var n=s[0],d=s[1];BONES.push(["arm"+n,"chest",d*.135,1.12,0],["fore"+n,"arm"+n,d*.42,1.13,0],["hand"+n,"fore"+n,d*.65,1.13,0],["fing"+n,"hand"+n,d*.83,1.13,0],["thumb"+n,"hand"+n,d*.75,1.2,.01],
  ["thigh"+n,"hips",d*.125,.67,0],["shin"+n,"thigh"+n,d*.13,.37,0],["foot"+n,"shin"+n,d*.13,.1,0]);});
var BI={};BONES.forEach(function(b,i){BI[b[0]]=i;});
var LEN={arm:.285,fore:.23,thigh:.3,shin:.27};

/* Joint weights, written out for arms along x and legs along y */
function armW(x,y,o){var s=x<0?"L":"R",a=abs(x),u=step(.02,.24,a),f=step(.35,.49,a),h=0*step(.62,.67,a);
  o["chest"]=(1-u);o["arm"+s]=u*(1-f);o["fore"+s]=u*f*(1-h);o["hand"+s]=u*f*h;return o;}
function bodyW(y,o,k){var s=step(.76,.9,y),c=step(.93,1.06,y);o.hips=(o.hips||0)+k*(1-s);o.spine=(o.spine||0)+k*s*(1-c);o.chest=(o.chest||0)+k*s*c;return o;}
function legW(x,y,o){var r=step(-.05,.05,x),t=1-step(.44,.76,y),n=1-step(.35,.45,y),f=1-step(.07,.13,y);
  o.hips=1-t;[["L",1-r],["R",r]].forEach(function(q){o["thigh"+q[0]]=t*q[1]*(1-n);o["shin"+q[0]]=t*q[1]*n*(1-f);o["foot"+q[0]]=t*q[1]*n*f;});return o;}
function both(f){return function(x,y,z){return f(abs(x),y,z);};}

/* ---------- Pieces: d (shape), box, cell size, colors, border, ink line, weights ---------- */
function rows(t,y){for(var i=1;i<t.length;i++)if(y<=t[i][0]||i===t.length-1){var k=clamp((y-t[i-1][0])/(t[i][0]-t[i-1][0]),0,1);k=k*k*(3-2*k)*.5+k*.5;return[mix(t[i-1][1],t[i][1],k),mix(t[i-1][2],t[i][2],k)];}}
var TORSO=[[.66,.298,.235],[.78,.282,.23],[.92,.256,.212],[1.04,.235,.19],[1.12,.19,.165],[1.19,.14,.13],[1.25,.1,.1]];
function torso(x,y,z){var r=rows(TORSO,y),k=sqrt(x*x/(r[0]*r[0])+z*z/(r[1]*r[1]));return max((k-1)*min(r[0],r[1])*.95,max(.672-y,y-1.2));}
function sleeve(a,y,z){return max(cone(a,y,z,[.115,1.08,0,.108],[.42,1.13,0,.1]),-9)<cone(a,y,z,[.42,1.13,0,.1],[.63,1.13,0,.068])?cone(a,y,z,[.115,1.08,0,.108],[.42,1.13,0,.1]):cone(a,y,z,[.42,1.13,0,.1],[.63,1.13,0,.068]);}
function collar(x,y,z){var q=sqrt(x*x+z*z*1.1)-.128;return sqrt(q*q+(y-1.203+z*.2)*(y-1.203+z*.2))-.028;}
var HAND=[.79,1.13,0],FING=[[34,.155,.029],[12,.18,.031],[-10,.175,.031],[-32,.145,.028]].map(function(f){var a=f[0]*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return[[HAND[0]+c*.05,HAND[1]+s*.075,0,f[2]+.002],[HAND[0]+c*(.05+f[1])+.01,HAND[1]+s*(.075+f[1]),.012,f[2]]];});
var THUMB=[[.765,1.17,.012,.042],[.805,1.315,.035,.034]];
/* Hair: long locks that sweep forward from the crown and lift at the front, a side swept fringe, two tufts at the back.
   Each lock: start, bend, tip, start radius. */
var LOCKS=[
  [[-.07,1.72,-.1],[-.17,1.89,.08],[-.2,1.85,.3],.118],[[.0,1.74,-.12],[-.01,1.94,.08],[.05,1.9,.36],.122],[[.08,1.72,-.1],[.22,1.87,.05],[.275,1.81,.225],.115],
  [[-.1,1.74,.0],[-.17,1.79,.2],[-.165,1.63,.3],.1],[[-.02,1.77,.05],[-.05,1.8,.3],[.035,1.625,.335],.1],[[.08,1.76,.04],[.12,1.79,.25],[.19,1.622,.27],.098],
  [[-.15,1.69,-.02],[-.275,1.71,.1],[-.215,1.565,.2],.09],
  [[-.05,1.74,-.12],[-.1,1.88,-.14],[-.18,1.905,-.19],.075],[[.05,1.74,-.14],[.04,1.88,-.19],[-.02,1.925,-.27],.075],
  [[-.19,1.64,-.03],[-.255,1.58,.03],[-.243,1.485,.075],.07],[[.19,1.64,-.02],[.26,1.58,.05],[.243,1.485,.08],.072],
  [[-.12,1.5,-.15],[-.17,1.38,-.22],[-.13,1.27,-.2],.085],[[0,1.5,-.17],[-.01,1.36,-.25],[.03,1.245,-.215],.09],[[.12,1.5,-.15],[.18,1.38,-.21],[.17,1.27,-.19],.085]].map(function(l){
    var o=[],n=5;for(var i=0;i<=n;i++){var t=i/n,u=1-t,q=[0,1,2].map(function(k){return u*u*l[0][k]+2*u*t*l[1][k]+t*t*l[2][k];});q.push(mix(l[3],.011,Math.pow(t,1.35)));o.push(q);}return o;});
var HEAD=.95,DROP=.03;                              /* the whole head, scaled about the neck and set down into the collar */
var pair=[0,0];
function lockD(x,y,z,l){var d=9;for(var i=1;i<l.length;i++)d=min(d,cone(x,y,z,l[i-1],l[i]));return d;}
function hairD(x,y,z){ /* leaves the two nearest locks in pair, for the strand lines between them */
  var cap=egg(x,y,z,0,1.56,-.02,.275,.272,.275),line=z>0?mix(1.52,1.665,step(.05,.16,z)):mix(1.52,1.33,step(0,.16,-z));cap=max(cap,(line-y)*.8);
  var a=9,b=9;for(var i=0;i<LOCKS.length;i++){var d=lockD(x,y,z,LOCKS[i]);if(d<a){b=a;a=d;}else if(d<b)b=d;}
  pair[0]=a;pair[1]=b;return melt(a,cap,.035);}
/* Lighter streaks along the tops of the big locks */
function shine(x,y,z){var d=9;for(var i=0;i<6;i++){var l=LOCKS[i];for(var k=1;k<4;k++){var a=l[k],b=l[k+1],up=function(q){return[q[0]-.012,q[1]+q[3]*.93,q[2]+q[3]*.3,.015];};d=min(d,cone(x,y,z,up(a),up(b)));}}return d;}
var PARTS=[
 {A:"skin",B:"skinLow",box:[-.34,1.16,-.3,.34,1.8,.34],h:.031,d:function(x,y,z){var a=abs(x);
    var s=melt(egg(x,y,z,0,1.55,0,.245,.255,.245),egg(x,y,z,0,1.4,.035,.218,.165,.2),.12);
    s=melt(s,egg(x,y,z,0,1.428,.248,.032,.028,.034),.03);
    var ear=max(egg(a,y,z,.262,1.462,-.02,.055,.078,.046),-egg(a,y,z,.305,1.462,.012,.03,.05,.03));
    return min(min(s,ear),cone(x,y,z,[0,1.14,-.01,.082],[0,1.3,-.01,.082]));},
  border:function(x,y,z){var a=abs(x),neck=max(y-1.262+max(0,z)*.12,sqrt(x*x+z*z)-.115);return min(neck,max(hyp(0,(y-1.465)*.72,z+.014)-.03,.268-a));},
  w:function(x,y,z,o){var h=step(1.2,1.27,y);o.head=h;o.neck=1-h;},face:true},
 {A:"hair",B:"hairHi",box:[-.34,1.2,-.33,.34,1.99,.41],h:.0245,d:hairD,line:function(x,y,z){hairD(x,y,z);return(pair[1]-pair[0])*.75+.0022+max(0,pair[0]-.006)*1.5;},border:shine,w:function(x,y,z,o){o.head=1;}},
 {A:"shirt",B:"stripe",box:[-.67,.62,-.28,.67,1.3,.29],h:.036,d:function(x,y,z){var a=abs(x);return min(melt(torso(x,y,z),max(sleeve(a,y,z),a-.645),.075),collar(x,y,z));},
  border:function(x,y,z){var a=abs(x),top=max((abs(Math.atan2(z,y-1.09)-.12)-.42)*.115,a-.4,.12-a),side=max(abs(z+.02)-.036,max(y-1.0,.12-a));return min(collar(x,y,z)-.005,top,side);},
  w:function(x,y,z,o){var a=abs(x),k=step(.02,.24,a)*step(.9,1.05,y);armW(x,y,o);Object.keys(o).forEach(function(n){o[n]*=k;});bodyW(y,o,1-k);}},
 {A:"glove",B:"cuff",mirror:true,box:[.6,.98,-.12,1.06,1.38,.12],h:.0192,d:function(x,y,z){var s=egg(x,y,z,HAND[0]-.005,HAND[1],HAND[2],.1,.098,.05);
    FING.forEach(function(f){s=melt(s,cone(x,y,z,f[0],f[1]),.022);});s=melt(s,cone(x,y,z,THUMB[0],THUMB[1]),.03);
    return melt(s,max(sqrt((y-1.13)*(y-1.13)+z*z)-.099,abs(x-.672)-.05)-.006,.01);},
  border:function(x){return x-.737;},
  w:function(x,y,z,o){var s=x<0?"L":"R",a=abs(x),t=step(1.2,1.26,y)*(1-step(.83,.87,a)),f=step(.84,.89,a)*(1-t),h=1;o["thumb"+s]=t;o["fing"+s]=f;o["hand"+s]=(1-t-f)*h;o["fore"+s]=(1-t-f)*(1-h);}},
 {A:"shorts",B:"sockBand",box:[-.34,.38,-.24,.34,.83,.24],h:.034,d:function(x,y,z){var a=abs(x),p=max((sqrt(x*x/(.25*.25)+z*z/(.195*.195))-1)*.18,max(.6-y,y-.8)),l=max(cone(a,y,z,[.115,.64,0,.125],[.15,.42,.005,.124]),.448-y);return max(melt(p,l,.035),.44-y);},
  border:function(x,y,z){return max(abs(z+.012)-.02,.1-abs(x));},w:function(x,y,z,o){legW(x,y,o);}},
 {A:"skin",mirror:true,box:[.02,.27,-.12,.25,.52,.13],h:.03,d:function(x,y,z){return max(melt(cone(x,y,z,[.13,.56,0,.086],[.13,.24,0,.066]),egg(x,y,z,.13,.395,.028,.068,.055,.06),.03),.312-y);},w:function(x,y,z,o){legW(x,y,o);}},
 {A:"sock",B:"sockBand",mirror:true,box:[.02,.04,-.13,.25,.37,.12],h:.0265,d:function(x,y,z){return max(melt(cone(x,y,z,[.13,.33,-.004,.1],[.13,.08,-.004,.064]),egg(x,y,z,.13,.25,-.035,.072,.09,.065),.03),max(y-.335,.05-y));},
  border:function(x,y){return abs(y-.27)-.023;},w:function(x,y,z,o){legW(x,y,o);}},
 {A:"boot",B:"bootSole",mirror:true,box:[-.01,-.04,-.16,.28,.23,.29],h:.0235,d:function(x,y,z){var b=shoe(x,y,z);
    [[.085,.19],[.18,.19],[.075,.1],[.19,.1],[.09,-.075],[.175,-.075]].forEach(function(q){b=min(b,cone(x,y,z,[q[0],.02,q[1],.021],[q[0],-.012,q[1],.016]));});return b;},
  border:function(x,y){return y-.032;},w:function(x,y,z,o){o["foot"+(x<0?"L":"R")]=1;}},
 {A:"lace",mirror:true,box:[.05,.06,.02,.21,.2,.19],h:.0125,d:function(x,y,z){var e=shoe(x,y,z)-.011,s=9;[.062,.095,.128].forEach(function(q){s=min(s,max(abs(z-q-(x-.13)*.15)-.0095,abs(x-.13)-.05));});return max(max(e,s),.07-y);},w:function(x,y,z,o){o["foot"+(x<0?"L":"R")]=1;}}];
function shoe(x,y,z){var b=melt(egg(x,y,z,.13,.07,-.035,.09,.095,.1),egg(x,y,z,.134,.055,.125,.098,.078,.13),.08);b=melt(b,cone(x,y,z,[.13,.1,-.01,.088],[.13,.14,-.012,.09]),.04);return max(b,max(.008-y,y-.162));}

/* ---------- Turn a solid shape into a skin of small squares (surface nets), snapped to the true surface ---------- */
function net(d,box,h){var nx=Math.ceil((box[3]-box[0])/h)+1,ny=Math.ceil((box[4]-box[1])/h)+1,nz=Math.ceil((box[5]-box[2])/h)+1,v=new Float32Array(nx*ny*nz),i,j,k,q=0;
  for(k=0;k<nz;k++)for(j=0;j<ny;j++)for(i=0;i<nx;i++)v[q++]=d(box[0]+i*h,box[1]+j*h,box[2]+k*h);
  var at=function(a,b,c){return a+nx*(b+ny*c);},id=new Int32Array(nx*ny*nz).fill(-1),pos=[],idx=[],e=h*.25;
  for(k=0;k<nz-1;k++)for(j=0;j<ny-1;j++)for(i=0;i<nx-1;i++){var n=0,sx=0,sy=0,sz=0,m=0,c=[];for(q=0;q<8;q++){c[q]=v[at(i+(q&1),j+(q>>1&1),k+(q>>2))];if(c[q]<0)m|=1<<q;}
    if(m===0||m===255)continue;
    for(q=0;q<8;q++)for(var b=0;b<3;b++){var w=q|1<<b;if(w===q||(m>>q&1)===(m>>w&1))continue;var t=c[q]/(c[q]-c[w]);sx+=(q&1)+(b===0?t:0);sy+=(q>>1&1)+(b===1?t:0);sz+=(q>>2)+(b===2?t:0);n++;}
    id[at(i,j,k)]=pos.length/3;pos.push(box[0]+(i+sx/n)*h,box[1]+(j+sy/n)*h,box[2]+(k+sz/n)*h);}
  function quad(a,b,c2,d2,flip){if(a<0||b<0||c2<0||d2<0)return;if(flip)idx.push(a,c2,b,a,d2,c2);else idx.push(a,b,c2,a,c2,d2);}
  for(k=1;k<nz-1;k++)for(j=1;j<ny-1;j++)for(i=1;i<nx-1;i++){var o=v[at(i,j,k)]<0;
    if(o!==v[at(i+1,j,k)]<0)quad(id[at(i,j-1,k-1)],id[at(i,j,k-1)],id[at(i,j,k)],id[at(i,j-1,k)],!o);
    if(o!==v[at(i,j+1,k)]<0)quad(id[at(i-1,j,k-1)],id[at(i-1,j,k)],id[at(i,j,k)],id[at(i,j,k-1)],!o);
    if(o!==v[at(i,j,k+1)]<0)quad(id[at(i-1,j-1,k)],id[at(i,j-1,k)],id[at(i,j,k)],id[at(i-1,j,k)],!o);}
  var nor=[];for(i=0;i<pos.length;i+=3){for(var it=0;it<2;it++){var x=pos[i],y=pos[i+1],z=pos[i+2],gx=d(x+e,y,z)-d(x-e,y,z),gy=d(x,y+e,z)-d(x,y-e,z),gz=d(x,y,z+e)-d(x,y,z-e),l=hyp(gx,gy,gz)||1;gx/=l;gy/=l;gz/=l;
      if(it===0){var s=clamp(d(x,y,z),-h*.4,h*.4);pos[i]-=gx*s;pos[i+1]-=gy*s;pos[i+2]-=gz*s;}}nor.push(gx,gy,gz);}
  return{pos:pos,nor:nor,idx:idx};}

var FACE={x:.27,y0:1.2,h:.54};                      /* the drawn face covers x -.27 to .27, y 1.2 to 1.74 on the front of the head */
/* What sits on top of what: skin is under hair and shirt, shorts under shirt, legs under shorts and socks, socks under boots */
[[0,[1,2]],[1,[0]],[2,[3]],[4,[2]],[5,[4,6]],[6,[7]]].forEach(function(q){PARTS[q[0]].under=q[1];});
function sculpt(){var P=[],N=[],I=[],A=[],B=[],D=[],L=[],U=[],SI=[],SW=[],names=PK.style.paintNames;
  PARTS.forEach(function(p){var m=net(p.d,p.box,p.h),hd=p.face||p.A==="hair";(p.mirror?[1,-1]:[1]).forEach(function(s){var base=P.length/3,i,n=m.pos.length/3;
    for(i=0;i<n;i++){var x=m.pos[i*3],y=m.pos[i*3+1],z=m.pos[i*3+2],o={},hs=hd?mix(1,HEAD,step(1.18,1.26,y)):1;P.push(x*s*hs,1.26+(y-1.26)*hs-(hd?DROP*step(1.2,1.3,y):0),z*hs);N.push(m.nor[i*3]*s,m.nor[i*3+1],m.nor[i*3+2]);A.push(names.indexOf(p.A));B.push(names.indexOf(p.B||p.A));D.push(p.border?p.border(x,y,z):9);L.push(p.line?p.line(x,y,z):9);
      if(p.face)U.push(x*s/FACE.x*.5+.5,(y-FACE.y0)/FACE.h,step(-.05,.15,z)*step(1.2,1.24,y));else U.push(0,0,0);
      p.w(x*s,y,z,o);var k=Object.keys(o).filter(function(b){return o[b]>.004;}).sort(function(a,b){return o[b]-o[a];}).slice(0,4),t=0;k.forEach(function(b){t+=o[b];});for(var q=0;q<4;q++){SI.push(q<k.length?BI[k[q]]:0);SW.push(q<k.length?o[k[q]]/t:0);}}
    /* Drop what no one can ever see: skin well inside another piece */
    var hid=[];for(i=0;i<n;i++){var hx=m.pos[i*3],hy=m.pos[i*3+1],hz=m.pos[i*3+2];hid.push((p.under||[]).some(function(u){return PARTS[u].d(hx,hy,hz)<-.022;}));}
    for(i=0;i<m.idx.length;i+=3)if(hid[m.idx[i]]&&hid[m.idx[i+1]]&&hid[m.idx[i+2]])continue;else if(s>0)I.push(base+m.idx[i],base+m.idx[i+1],base+m.idx[i+2]);else I.push(base+m.idx[i],base+m.idx[i+2],base+m.idx[i+1]);});});
  var g=new E.BufferGeometry(),f=function(n,a,k){g.setAttribute(n,new E.Float32BufferAttribute(a,k));};
  f("position",P,3);f("normal",N,3);f("pkA",A,1);f("pkB",B,1);f("pkD",D,1);f("pkL",L,1);f("pkUv",U,3);g.setAttribute("skinIndex",new E.Uint16BufferAttribute(SI,4));f("skinWeight",SW,4);g.setIndex(I);return g;}

/* ---------- Face: drawn like the sprites, thick angry brows, big eyes. Two looks: set (mouth shut) and shout ---------- */
function drawFace(cv,look){var g=cv.getContext("2d"),S=cv.width,c=PK.style.css,ink=c("brow");g.clearRect(0,0,S,S);
  var X=function(m){return(m/FACE.x*.5+.5)*S;},Y=function(m){return S-(m-FACE.y0)/FACE.h*S;},k=S/(FACE.x*2);g.lineCap="round";g.lineJoin="round";
  [-1,1].forEach(function(d){var ex=d*.098,ey=1.484;
    g.fillStyle=c("eye");g.strokeStyle=ink;g.lineWidth=.007*k;g.beginPath();g.ellipse(X(ex),Y(ey),.037*k,.046*k,0,0,7);g.fill();g.stroke();
    g.fillStyle=c("pupil");g.beginPath();g.ellipse(X(ex+look.x*.018-d*.006),Y(ey+look.y*.014+.003),.024*k,.036*k,0,0,7);g.fill();
    g.fillStyle=c("eye");g.beginPath();g.ellipse(X(ex+look.x*.018-d*.006-.007),Y(ey+look.y*.014+.016),.0065*k,.009*k,0,0,7);g.fill();
    /* brow: thick at the nose end, pushed down over the eye */
    g.fillStyle=ink;g.beginPath();g.moveTo(X(d*.034),Y(1.497));g.quadraticCurveTo(X(d*.075),Y(1.518),X(d*.158),Y(1.549));g.quadraticCurveTo(X(d*.172),Y(1.568),X(d*.148),Y(1.579));g.quadraticCurveTo(X(d*.085),Y(1.568),X(d*.034),Y(1.539));g.quadraticCurveTo(X(d*.02),Y(1.522),X(d*.034),Y(1.497));g.fill();});
  /* cheeks, nose shadow line */
  g.globalAlpha=.1;g.fillStyle=c("sockBand",1);[-1,1].forEach(function(d){g.beginPath();g.ellipse(X(d*.135),Y(1.4),.036*k,.02*k,0,0,7);g.fill();});g.globalAlpha=1;
  g.strokeStyle=c("skin",1);g.lineWidth=.008*k;g.beginPath();g.arc(X(.0),Y(1.428),.03*k,.5,2.64);g.stroke();
  if(look.mouth==="shout"){var my=1.312;g.fillStyle=c("mouth");g.strokeStyle=ink;g.lineWidth=.009*k;g.beginPath();g.moveTo(X(-.07),Y(my+.036));g.bezierCurveTo(X(-.03),Y(my+.05),X(.03),Y(my+.05),X(.07),Y(my+.036));g.bezierCurveTo(X(.088),Y(my+.02),X(.055),Y(my-.056),X(0),Y(my-.058));g.bezierCurveTo(X(-.055),Y(my-.056),X(-.088),Y(my+.02),X(-.07),Y(my+.036));g.closePath();g.fill();
    g.save();g.clip();g.fillStyle=c("tongue");g.beginPath();g.ellipse(X(0),Y(my-.055),.045*k,.032*k,0,0,7);g.fill();g.fillStyle=c("teeth");g.beginPath();g.moveTo(X(-.08),Y(my+.06));g.lineTo(X(.08),Y(my+.06));g.lineTo(X(.066),Y(my+.017));g.quadraticCurveTo(X(0),Y(my+.03),X(-.066),Y(my+.017));g.closePath();g.fill();g.restore();g.stroke();}
  else{g.strokeStyle=ink;g.lineWidth=.0095*k;g.beginPath();g.moveTo(X(-.052),Y(1.326));g.quadraticCurveTo(X(0),Y(1.352),X(.052),Y(1.326));g.stroke();g.strokeStyle=c("skin",1);g.lineWidth=.007*k;g.beginPath();g.moveTo(X(-.018),Y(1.302));g.quadraticCurveTo(X(0),Y(1.297),X(.018),Y(1.302));g.stroke();}}

/* ---------- Posing: say where hips, chest, head, hands and feet are; arms and legs work themselves out ---------- */
var V=function(x,y,z){return new E.Vector3(x,y,z);},Q=function(){return new E.Quaternion();};
function turn(x,y,z){return Q().setFromEuler(new E.Euler(x,y,z,"YXZ"));}   /* nod, turn, tilt */
var m1=new E.Matrix4(),m2=new E.Matrix4();
/* Turn that takes the built direction a (with side hint b) to direction c (with side hint d) */
function frame(m,a,b){var x=a.clone().normalize(),z=x.clone().cross(b).normalize(),y=z.clone().cross(x);return m.makeBasis(x,y,z);}
function aim(a,b,c,d){return Q().setFromRotationMatrix(frame(m2,c,d).multiply(frame(m1,a,b).invert()));}
function swing(q,rest,to){return Q().setFromUnitVectors(rest.clone().applyQuaternion(q),to.clone().normalize()).multiply(q);}
function Rig(){var self=this;this.bones=BONES.map(function(b){var o=new E.Bone();o.name=b[0];return o;});this.rest=BONES.map(function(b){return V(b[2],b[3],b[4]);});
  BONES.forEach(function(b,i){if(b[1]!==null){var p=BI[b[1]];self.bones[p].add(self.bones[i]);self.bones[i].position.copy(self.rest[i]).sub(self.rest[p]);}else self.bones[i].position.copy(self.rest[i]);});
  this.wq=BONES.map(Q);this.wp=BONES.map(function(){return V();});}
Rig.prototype.set=function(n,q){this.wq[BI[n]].copy(q);};
Rig.prototype.place=function(n){var i=BI[n],p=BI[BONES[i][1]];return this.wp[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.wq[p]).add(this.wp[p]);};
/* Two bone reach. Returns how far short it fell. */
Rig.prototype.reach=function(a,b,end,l1,l2,to,pole,restDir,restPole){var s=this.wp[BI[a]],d=to.clone().sub(s),L=d.length(),r=clamp(L,abs(l1-l2)+.01,l1+l2-.002),n=d.clone().normalize();
  var side=pole.clone().addScaledVector(n,-pole.dot(n)).normalize(),c=(l1*l1+r*r-l2*l2)/(2*l1*r),h=l1*sqrt(max(0,1-c*c)),k=s.clone().addScaledVector(n,l1*c).addScaledVector(side,h),e=s.clone().addScaledVector(n,r);
  if(restPole){this.set(a,aim(restDir,restPole,k.clone().sub(s),side));this.place(b);this.set(b,aim(restDir,restPole,e.clone().sub(k),side));}
  else{ /* arms: swing without twisting, so the shoulder stripe stays on top of the shoulder */
    this.set(a,swing(this.wq[BI[BONES[BI[a]][1]]],restDir,k.clone().sub(s)));this.place(b);this.set(b,swing(this.wq[BI[a]],restDir,e.clone().sub(k)));}
  this.place(end);return L-r;};
Rig.prototype.pose=function(p){var self=this,o=function(a){return V(a[0],a[1],a[2]);};this.wp[0].copy(o(p.hips));this.set("hips",p.hipsQ);var mid=p.hipsQ.clone().slerp(p.chestQ,.5);
  this.place("spine");this.set("spine",mid);this.place("chest");this.set("chest",p.chestQ);this.place("neck");this.set("neck",p.chestQ.clone().slerp(p.headQ,.5));this.place("head");this.set("head",p.headQ);
  [["L",-1],["R",1]].forEach(function(s){var n=s[0],d=s[1],h=p["hand"+n],f=p["foot"+n];self.place("arm"+n);self.reach("arm"+n,"fore"+n,"hand"+n,LEN.arm,LEN.fore,o(h.at),o(h.pole),V(d,0,0),null);
    self.set("hand"+n,aim(V(d,0,0),V(0,0,1),o(h.dir),o(h.palm)));self.place("fing"+n);self.set("fing"+n,self.wq[BI["hand"+n]].clone().multiply(turn(0,-d*(h.curl||0),0)));self.place("thumb"+n);self.set("thumb"+n,self.wq[BI["hand"+n]].clone().multiply(turn(0,0,d*(h.thumb||0))));
    self.place("thigh"+n);self.reach("thigh"+n,"shin"+n,"foot"+n,LEN.thigh,LEN.shin,o(f.at),o(f.pole),V(0,-1,0),V(0,0,1));self.set("foot"+n,aim(V(0,0,1),V(0,1,0),o(f.toe),o(f.up)));});
  this.write();};
Rig.prototype.write=function(){for(var i=0;i<BONES.length;i++){var b=this.bones[i];if(BONES[i][1]===null){b.position.copy(this.wp[i]);b.quaternion.copy(this.wq[i]);}else b.quaternion.copy(this.wq[BI[BONES[i][1]]]).invert().multiply(this.wq[i]);}};

/* The three sprite poses. Feet or gloves are then moved to where the rules say he is. */
var POSES={
  /* goalie-ready.webp: low and wide, chest forward, palms open, looking to one side */
  ready:{hips:[-.03,.66,-.08],hipsQ:turn(.2,.2,.03),chestQ:turn(.3,.28,.07),headQ:turn(-.02,.42,.03),look:{x:.25,y:0,mouth:"set"},
    handL:{at:[-.6,.78,.3],pole:[-.5,.2,-.8],dir:[-.9,-.38,.2],palm:[.12,.0,1],thumb:.15},handR:{at:[.54,.8,.34],pole:[.5,.2,-.8],dir:[.9,-.36,.2],palm:[-.12,.0,1],thumb:.15},
    footL:{at:[-.41,.1,.1],pole:[-1,0,.9],toe:[-.18,0,1],up:[0,1,0]},footR:{at:[.37,.1,-.04],pole:[1.2,0,.9],toe:[.72,0,.7],up:[0,1,0]}},
  /* goalie-dive-right.webp: flat out to the viewer's right, top arm over the head, both palms showing */
  r:{hips:[0,0,0],hipsQ:turn(0,.16,-1.12),chestQ:turn(0,.2,-.86),headQ:turn(-.02,.34,-.24),look:{x:.25,y:0,mouth:"shout"},
    handL:{at:[.36,1.05,-.1],pole:[-1,.2,-.1],dir:[.5,.86,0],palm:[.1,0,1],thumb:-.1},handR:{at:[1.02,.6,.06],pole:[.3,-1,-.1],dir:[.72,.68,0],palm:[-.1,0,1],thumb:.1},
    footL:{at:[-.62,-.02,-.06],pole:[-.1,.6,1],toe:[-.95,-.35,.1],up:[.05,.25,1]},footR:{at:[-.5,-.4,.04],pole:[.1,.5,1],toe:[-.8,-.62,.1],up:[.05,.25,1]}},
  /* goalie-dive-left.webp: long and low to the viewer's left, lead arm reaching, back arm trailing */
  l:{hips:[0,0,0],hipsQ:turn(0,-.16,1.2),chestQ:turn(0,-.2,.98),headQ:turn(-.02,-.4,.26),look:{x:-.25,y:0,mouth:"shout"},
    handL:{at:[-1.08,.42,.08],pole:[-.2,-1,-.1],dir:[-.78,.62,0],palm:[.1,0,1],thumb:.1},handR:{at:[.2,.66,-.02],pole:[-.2,1,-.1],dir:[.97,.24,0],palm:[0,.1,-1],thumb:.1},
    footL:{at:[.5,-.36,.04],pole:[-.1,.5,1],toe:[.85,-.55,.1],up:[-.05,.25,1]},footR:{at:[.62,.02,-.06],pole:[.1,.6,1],toe:[.97,-.25,.1],up:[-.05,.25,1]}}};

var rig,mesh,holder,tex,cv,face="",mat;
function setFace(l){var k=[l.x,l.y,l.mouth].join();if(k===face)return;face=k;drawFace(cv,l);tex.needsUpdate=true;}
PK.part("keeper",{owns:["keeper"],
  build:function(st){var t=performance.now(),g=sculpt();cv=document.createElement("canvas");cv.width=cv.height=512;tex=new E.CanvasTexture(cv);tex.generateMipmaps=true;tex.minFilter=E.LinearMipmapLinearFilter;tex.anisotropy=4;
    mat=PK.style.paint({face:tex});rig=new Rig();mesh=new E.SkinnedMesh(g,mat);mesh.add(rig.bones[0]);mesh.updateMatrixWorld(true);mesh.bind(new E.Skeleton(rig.bones));mesh.castShadow=true;mesh.frustumCulled=false;
    PK.style.outline(mesh,"keeper");holder=new E.Group();holder.add(mesh);st.scene.add(holder);
    PK.keeper={ms:performance.now()-t,vertices:g.attributes.position.count,triangles:g.index.count/3,rig:rig,holder:holder,poses:POSES,force:null};},
  /* Stills gate: the three poses only. He snaps from one to the next until the motion half of Build 1 is approved. */
  update:function(s){var q=s.plan?C.keeperPose(s.plan,s.shotT):{img:"ready",x:s.lean*.34,y:0,rot:s.lean*.21},name=PK.keeper.force||q.img,p=POSES[name];rig.pose(p);setFace(p.look);
    if(PK.keeper.force&&!s.plan){PK.toWorld(0,name==="ready"?0:.95,C.KZ,holder.position);holder.rotation.z=0;}   /* bench stills */
    else if(q.img==="ready"){PK.toWorld(q.x,q.y,C.KZ,holder.position);holder.rotation.z=-q.rot;}
    else{ /* gloves where the rules have them */
      var c=C.poseCircles(q),lead=q.img==="l"?"handL":"handR",h=rig.wp[BI[lead]],e=p[lead].dir;PK.toWorld(c[0].x-h.x-e[0]*.14,c[0].y-h.y-e[1]*.14,C.KZ,holder.position);holder.rotation.z=0;}},
  dispose:function(){tex.dispose();mat.dispose();}});
})(window);
