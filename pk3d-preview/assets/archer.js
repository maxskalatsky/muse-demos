/* Archer Duel first person: drawing, camera, touch and sound.
   Own small projection on a 2D canvas, like Penalty Kick, so there is no 3D engine to download.
   The rules live in archer-core.js. index.html passes in the player, saving and the sound switch. */
(function(){
"use strict";
var C=window.ArcherCore,$=function(id){return document.getElementById(id);};
var clamp=C.clamp,lerp=C.lerp,ease=C.ease,RAD=C.RAD,TAU=Math.PI*2;
var host=null,el=$("archer"),cv=$("aCanvas"),g=cv.getContext("2d",{alpha:false});
var QA=/[?&]qa=1/.test(location.search),reduce=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);

/* ---------- Taste calls. Every guess is a slider in the tuning panel. ---------- */
var KNOBS=[
  ["camH","Camera height (m)",.8,3,.05,1.6],
  ["bow","Bow size",.6,1.5,.01,1],
  ["pull","Draw sensitivity",.5,2.5,.05,1],
  ["aim","Aim speed",.3,2.5,.05,.85],
  ["follow","Arrow follow speed",2,24,.1,14],
  ["followDist","Distance behind the arrow (m)",.8,5,.05,1.5],
  ["wind","Wind strength",0,2,.05,1],
  ["steady","Steady time before shaking (s)",.5,8,.1,C.HAND.steady],
  ["shake","Shake size",0,2.5,.05,1],
  ["zoom","Zoom at full draw",1,2,.01,1.4],
  ["close","Target size at the end",.2,.6,.01,.4],
  ["ride","Flight speed (1 is real)",.3,1,.01,.6],
  ["slow","Slow motion near target",.15,1,.01,.38],
  ["hold","Pause after each arrow (s)",.8,4,.05,1.9]];
var T={};KNOBS.forEach(function(k){T[k[0]]=k[5];});

/* ---------- Art: the committed Gemini hills, only scaled and framed. Its painted flag stays out of frame,
   because it always blows right and would lie about the wind. ---------- */
var hills=new Image();hills.src="assets/bg-hills.webp";
var SRC={x:492,y:0,w:1108,h:1000,horizon:.625};
function ok(i){return i.complete&&i.naturalWidth>0;}

/* ---------- Screen and camera ---------- */
var W=390,H=844,dpr=1,maxDpr=2,f0=780,f=780,sY=337,zoom=1,cam={x:0,y:0,z:0},look={x:0,y:0},sh=0,jx=0,jy=0;
function resize(){var r=el.getBoundingClientRect();if(!r.width)return;W=r.width;H=r.height;dpr=Math.min(maxDpr,window.devicePixelRatio||1);
  cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);f0=Math.min(W*2,H*1.3);sY=H*(H<520?.46:.42);}
function P(x,y,z){var s=f/Math.max(.05,z-cam.z);return{x:W/2+(x-cam.x)*s-look.x*f+jx,y:sY-(y-cam.y)*s+look.y*f+jy,s:s};}
/* Bow space: stuck to your eyes, so it never pans or zooms */
var bowDrop=0;
function Q(x,y,z){var s=f0/Math.max(.05,z);return{x:W/2+x*s+jx*1.6,y:sY-y*s+jy*1.6+bowDrop,s:s};}

/* ---------- Game state ---------- */
var game=null,phase="off",ph=0,now=0,qaSpeed=1,out=null,shotT=0,arrow=null,stuck=null,draw=0,wantDraw=0,fullAt=-1,held=0,aim={x:0,y:0},hand={x:0,y:0,shake:0,size:0},
    bits=[],trail=[],birds=[],leaves=[],streaks=[],thud=0,flash=0,fade=0,snap=9,marks=[],landed=false,cheer=0,seedNext=null,clicked=false,creakD=0;
function setPhase(p){phase=p;ph=0;el.setAttribute("data-phase",p);}
function start(){game=C.createRound(QA&&seedNext!==null?seedNext:undefined,{windScale:function(){return T.wind;}});seedNext=null;marks=[];$("aEnd").classList.remove("show");
  bits=[];birds=[];newArrow(true);}
function newArrow(first){var s;game.advance();s=game.spec;out=null;arrow=null;stuck=null;landed=false;trail=[];if(!first)bits=[];birds=[];thud=0;snap=9;bowDrop=reduce?0:120;
  draw=wantDraw=0;fullAt=-1;held=0;clicked=false;drag=null;cam.x=cam.y=cam.z=0;zoom=1;f=f0;hand={x:0,y:0,shake:0,size:0};
  /* The sight never starts on the target, so there is always something to aim */
  aim.x=s.x/s.D+s.startX;aim.y=s.y/s.D+s.startY;look.x=aim.x;look.y=aim.y+(reduce?0:.05);
  buildWorld(s);el.classList.toggle("gold",s.gold);$("aCall").classList.remove("show");
  say(s.gold?"Golden arrow!":"Arrow "+s.n,s.gold?"Double points.":s.n===1?"Hit the gold middle.":"Farther and higher.",1500);
  hint(s.n===1?"Hold and drag down":s.wind===0?"No wind. Aim right at it.":"Wind blows "+(s.wind>0?"right":"left")+". Aim a little "+(s.wind>0?"left.":"right."));
  windBadge(s.wind);setPhase("aim");hud();amb(s.wind);if(s.gold)chime();}
function hud(){$("aPoints").textContent=game.score;var h="";for(var i=0;i<5;i++){var m=marks[i];
    h+='<i class="'+(m===undefined?(i===marks.length&&!game.done?"now":""):m>0?"hit":"miss")+(i===4?" gold":"")+'">'+(m===undefined?(i===4?"x2":i+1):m)+"</i>";}
  $("aDots").innerHTML=h;$("aDots").setAttribute("aria-label","Arrow "+game.arrow+" of 5, "+game.score+" points");}
function windBadge(w){var n=Math.abs(w),a="",i;for(i=0;i<Math.max(1,Math.ceil(n/2));i++)a+=w>0?"\u25B6":"\u25C0";
  var b=$("aWindBadge");b.className="a-wind w"+(n===0?0:n<3?1:n<5?2:3);b.innerHTML=n===0?"NO WIND":(w<0?"<span>"+a+"</span> ":"")+"WIND "+n+(w>0?" <span>"+a+"</span>":"");
  b.setAttribute("aria-label",n===0?"No wind":"Wind "+n+" blowing "+(w>0?"right":"left"));}
function hint(t){var h=$("aHint");if(t&&h.textContent!==t)h.textContent=t;h.classList.toggle("show",!!t);}
var sayTimer=null;
function say(big,line,ms){var c=$("aCall");c.innerHTML="<b></b><span></span>";c.firstChild.textContent=big;c.lastChild.textContent=line||"";
  c.classList.remove("show");void c.offsetWidth;c.classList.add("show");clearTimeout(sayTimer);if(ms)sayTimer=setTimeout(function(){c.classList.remove("show");},ms/qaSpeed);}

/* ---------- Touch: drag down to pull, then move to aim, let go to shoot ---------- */
var drag=null;
/* Start low on the screen and there is no room to pull down, so there a drag in any direction pulls the bow. */
function pullLen(y0){var room=H-y0-18;return(room<80?110:Math.min(150,room))/T.pull;}
cv.addEventListener("pointerdown",function(e){if(phase!=="aim"||drag||e.button>0)return;e.preventDefault();wake();
  var r=cv.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,any:H-(e.clientY-r.top)-18<80,len:pullLen(e.clientY-r.top)};try{cv.setPointerCapture(e.pointerId);}catch(err){}});
cv.addEventListener("pointermove",function(e){if(!drag||e.pointerId!==drag.id||phase!=="aim")return;
  var dx=e.clientX-drag.x,dy=e.clientY-drag.y,k=T.aim/(f0*zoom);drag.x=e.clientX;drag.y=e.clientY;
  /* Once the bow is fully drawn it stays drawn, and the finger steers the sight the way it moves */
  if(wantDraw>=1)moveAim(dx*k,-dy*k);
  else{var far=drag.any?Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0):e.clientY-drag.y0;wantDraw=clamp(far/drag.len,0,1);if(!drag.any)moveAim(dx*k,0);}});
cv.addEventListener("pointerup",function(e){if(!drag||e.pointerId!==drag.id)return;drag=null;letGo();});
["pointercancel","lostpointercapture"].forEach(function(t){cv.addEventListener(t,function(e){if(!drag||e.pointerId!==drag.id)return;drag=null;easeOff();});});
cv.addEventListener("contextmenu",function(e){e.preventDefault();});
function moveAim(x,y){if(phase!=="aim")return;var s=game.spec;aim.x=clamp(aim.x+x,s.x/s.D-.24,s.x/s.D+.24);aim.y=clamp(aim.y+y,s.y/s.D-.17,s.y/s.D+.17);}
function easeOff(){wantDraw=0;fullAt=-1;held=0;clicked=false;}
function letGo(){if(phase!=="aim")return;if(draw<.5){easeOff();hint("Drag farther to pull the bow");return;}shoot();}
var keys={};
document.addEventListener("keydown",function(e){if(!el.classList.contains("active")||/INPUT|TEXTAREA/.test(e.target.tagName))return;
  if(/^Arrow/.test(e.key)){keys[e.key]=true;e.preventDefault();}
  else if(e.key===" "&&e.target.tagName!=="BUTTON"){e.preventDefault();if(!e.repeat&&phase==="aim"){wake();keys.space=true;}}});
document.addEventListener("keyup",function(e){if(e.key===" "&&keys.space){keys.space=false;if(el.classList.contains("active")&&phase==="aim")letGo();}delete keys[e.key];});

function shoot(){var s=game.spec;wake();
  out=game.shoot({x:aim.x+hand.x,y:aim.y+hand.y},draw,hand);
  /* Save the moment the fifth arrow leaves, so closing the page cannot lose it. */
  if(game.done)host.save(game.score);
  arrow={x:0,y:-.3,z:.9,roll:0};shotT=0;snap=0;sh=reduce?0:.35;twang(draw);whoosh(reduce?out.T:out.T*(.6/T.ride+.4/T.slow));hint("");setPhase("flight");
  if(navigator.vibrate)navigator.vibrate(30);if(s.gold)sparkle(0,-.2,1.2,14);}

/* ---------- World ---------- */
var tufts=[],bushes=[],flowers=[];
function buildWorld(s){var r=C.rngFrom(s.n*97+5),i;tufts=[];bushes=[];flowers=[];
  for(i=0;i<190;i++){var z=2.2+Math.pow(r(),1.25)*(s.D+1.5);tufts.push({x:s.x*z/s.D+(r()-.5)*(5+z*.75),z:z,h:.12+r()*.16,p:r()*6,l:r()<.35});}
  tufts.sort(function(a,b){return b.z-a.z;});
  for(i=0;i<46;i++){var z2=3+r()*(s.D-1);flowers.push({x:s.x*z2/s.D+(r()-.5)*(4+z2*.7),z:z2,c:r()<.5?"#fff6d8":r()<.5?"#ffd93d":"#ff9fb2",p:r()*6});}
  [-1,1].forEach(function(q){for(i=0;i<5;i++){var z3=5+i*(s.D-3)/5+r()*1.5;bushes.push({x:s.x*z3/s.D+q*(3.2+z3*.2+r()*1.6),z:z3,r:.5+r()*.55,p:r()*6});}});
  bushes.sort(function(a,b){return b.z-a.z;});
  leaves=[];for(i=0;i<26;i++)leaves.push({x:(Math.random()-.5)*8,y:-1+Math.random()*3.4,z:2.5+Math.random()*(s.D-2),r:Math.random()*6,s:.7+Math.random()*.7,c:i%3?"#7fc241":"#f0a63a"});
  streaks=[];for(i=0;i<9;i++)streaks.push({x:(Math.random()-.5)*8,y:-.6+Math.random()*2.6,z:4+Math.random()*(s.D-4),l:.8+Math.random()});}
/* The hill: rises to the target's feet, rounds over behind it */
function legs(){return 1.72;}
function hillY(x,z){var s=game.spec,top=s.y-legs(),k=ease((z-2)/(s.D-2)),side=.3+.7*Math.exp(-(x-s.x)*(x-s.x)/60),y=lerp(-T.camH,top,k*(top>-T.camH?side:1)),b=z-s.D-1.6;
  return b>0?y-b*b*.09:y;}

/* ---------- Simulation ---------- */
function sim(dt){ph+=dt;now+=dt;var s=game.spec,k,w=s?s.wind*T.wind:0;
  if(sh>0)sh=Math.max(0,sh-dt*2.4);if(flash>0)flash=Math.max(0,flash-dt*2.5);thud+=dt;snap+=dt;cheer=Math.max(0,cheer-dt*.5);
  bowDrop+=((phase==="aim"?0:H*.75)-bowDrop)*(1-Math.exp(-dt*(phase==="aim"?9:7)));
  if(phase==="aim"){fade=Math.max(0,fade-dt*5);
    var sp=dt*.075/zoom;if(keys.ArrowLeft)moveAim(-sp,0);if(keys.ArrowRight)moveAim(sp,0);if(keys.ArrowUp)moveAim(0,sp);if(keys.ArrowDown)moveAim(0,-sp);
    if(keys.space)wantDraw=Math.min(1,wantDraw+dt*1.7);
    var d0=draw;draw+=(wantDraw-draw)*(1-Math.exp(-dt*16));if(wantDraw>=1&&draw>.985)draw=1;
    creakD+=Math.abs(draw-d0);if(creakD>.055){creakD=0;creak(draw);}
    if(draw>=1){if(fullAt<0){fullAt=now;}held=now-fullAt;if(!clicked){clicked=true;click();if(navigator.vibrate)navigator.vibrate(12);hint(s.n===1?"Move to aim. Let go to shoot!":"Let go to shoot!");}
      hand=C.handAt(held,s.phase,T.steady);var m=T.shake;if(hand.shake>0){hand.x*=lerp(1,m,hand.shake);hand.y*=lerp(1,m,hand.shake);}
      if(hand.shake>.25){tremble(dt,hand.shake);hint("Arm is shaking! Let go!");}}
    else{held=0;fullAt=-1;hand=C.handAt(0,s.phase+now*.4,T.steady);hand.x*=draw;hand.y*=draw;hand.shake=0;
      if(wantDraw>.05&&drag&&s.n===1)hint("Keep pulling down");}
    if(reduce){hand.x*=.6;hand.y*=.6;}
    zoom=lerp(1,T.zoom,ease(draw));f=f0*zoom;
    k=1-Math.exp(-dt*(ph<.7&&!drag?5:26));look.x+=(aim.x+hand.x-look.x)*k;look.y+=(aim.y+hand.y+(reduce?0:Math.sin(now*1.5)*.0012)-look.y)*k;}
  else if(phase==="flight"||phase==="after"){shotT+=dt;fly(dt);chase(dt);if(phase==="after"&&ph>T.hold+(s.gold?.5:0))setPhase("cut");}
  else if(phase==="cut"){chase(dt);fade=Math.min(1,ph/.16);if(ph>.18){if(game.done)finish();else newArrow(false);}}
  else if(phase==="end")fade=Math.max(0,fade-dt*5);
  if(s){var span=9;
    leaves.forEach(function(l){var v=reduce?.25:1;l.x+=w*.75*l.s*dt*v;l.y+=(Math.sin(now*2+l.r*3)*.25-.08)*dt*v;l.r+=dt*(.6+Math.abs(w)*.8)*v;var c=cam.x+look.x*(l.z-cam.z);
      if(l.x>c+span*.5)l.x-=span;if(l.x<c-span*.5)l.x+=span;if(l.y<-1.4)l.y=2.6;});
    streaks.forEach(function(q){q.x+=w*1.9*dt;var c=cam.x+look.x*(q.z-cam.z);if(q.x>c+5)q.x-=10;if(q.x<c-5)q.x+=10;});}
  bits.forEach(function(b){b.t+=dt;b.vy-=(b.g||5)*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;});bits=bits.filter(function(b){return b.t<b.life;});
  trail.forEach(function(q){q.t+=dt;});trail=trail.filter(function(q){return q.t<.4;});
  birds.forEach(function(b){b.t+=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;});}

var FROM={x:.03,y:-.3,z:.9};
function fly(dt){if(landed)return;var s=game.spec,o=out,t=Math.min(shotT,o.T),p=C.arrowAt(o,t),u=1-clamp(p.z/5,0,1);
  /* Leaves the bow below your eye and joins the sight line within a few metres */
  arrow.x=p.x+FROM.x*u;arrow.y=p.y+FROM.y*u;arrow.z=Math.max(FROM.z,p.z);arrow.roll+=dt*9;
  if(!reduce)trail.push({x:arrow.x,y:arrow.y,z:arrow.z,t:0});if(s.gold&&!reduce)sparkle(arrow.x,arrow.y,arrow.z-.7,2);
  var gy=hillY(arrow.x,arrow.z);
  if(shotT<o.T&&arrow.y<gy&&arrow.z>3){hitGrass(gy);return;}
  if(shotT>=o.T){
    if(o.hit){landed=true;thud=0;stuck={x:arrow.x,y:arrow.y,z:s.D,dx:dirAt(o).x*.3,dy:dirAt(o).y*.3,roll:arrow.roll};thunk(o.base);sh=reduce?0:.55;
      if(!reduce)for(var i=0;i<16;i++)bits.push({x:arrow.x,y:arrow.y,z:s.D-.1,vx:(Math.random()-.5)*2.6,vy:Math.random()*2.4,vz:-Math.random()*2,t:0,life:.8,c:i%2?"#e8c46a":"#c99a3f",w:.05});result();}
    else if(phase==="flight"){o.past=true;result();}
    if(!o.hit){ /* flies on over the hill or into the grass behind */
      p=C.arrowAt(o,shotT);arrow.x=p.x;arrow.y=p.y;arrow.z=p.z;gy=hillY(arrow.x,arrow.z);if(arrow.y<gy||arrow.z>s.D+9){if(arrow.z<=s.D+9)hitGrass(gy);else{landed=true;arrow=null;}}}}}
function dirAt(o){var a=C.arrowAt(o,o.T-.03),b=C.arrowAt(o,o.T),l=b.z-a.z;return{x:(b.x-a.x)/l,y:(b.y-a.y)/l};}
function hitGrass(gy){landed=true;stuck={x:arrow.x,y:gy+.02,z:arrow.z,dx:0,dy:-.45,roll:arrow.roll,grass:true};thump();
  if(!reduce)for(var i=0;i<12;i++)bits.push({x:arrow.x,y:gy,z:arrow.z,vx:(Math.random()-.5)*2,vy:1+Math.random()*2,vz:-Math.random(),t:0,life:.7,c:"#4d9a2c",w:.05});if(phase==="flight")result();}
function result(){var o=out,s=game.spec;setPhase("after");marks.push(o.pts);hud();say(o.call,o.msg,0);
  if(o.base===100){bell(s.gold);yay(1);cheer=1;flash=1;if(navigator.vibrate)navigator.vibrate([60,40,90]);if(!reduce)confetti(s.gold?110:60);}
  else if(o.base>=60){yay(.55);ding(784);}else if(o.pts)ding(560);else{aww();if(!reduce)for(var i=0;i<6;i++)birds.push({x:s.x+(Math.random()-.5)*3,y:s.y-1+Math.random()*.6,z:s.D+2.5,vx:(Math.random()-.5)*2.4,vy:1.1+Math.random()*1.2,t:Math.random()});flap();}}
function confetti(n){var s=game.spec,col=["#ffd93d","#00C99C","#6ecbff","#ff5964","#fff"];for(var i=0;i<n;i++)bits.push({x:s.x+(Math.random()-.5)*4.4,y:s.y-1+Math.random()*2.6,z:s.D-1.6+Math.random()*2.4,vx:(Math.random()-.5)*2.4,vy:1.5+Math.random()*3,vz:-Math.random()*.6,t:0,life:2.4,g:3.4,c:s.gold&&i%2?"#ffd93d":col[i%5],w:.075,f:Math.random()*6});}
function sparkle(x,y,z,n){while(n--)bits.push({x:x+(Math.random()-.5)*.2,y:y+(Math.random()-.5)*.2,z:z,vx:(Math.random()-.5)*.6,vy:Math.random()*.6,vz:0,t:0,life:.55,g:1,c:"#ffe98a",w:.035,star:true});}

/* Camera rides the arrow and pulls up in front of the target */
function chase(dt){var s=game.spec,o=out,d=f0*RAD/(T.close*Math.min(W,H*.64)),stop=s.D-d,a=arrow||{x:s.x,y:s.y+1.2,z:s.D};
  /* A short shot stops near the arrow, not at the target it never reached */
  if(landed&&stuck&&stuck.grass&&stuck.z<s.D)stop=Math.min(stop,stuck.z-3.4);
  zoom+=((reduce?1:phase==="flight"?.9:1)-zoom)*(1-Math.exp(-dt*7));f=f0*zoom;
  var goal={x:s.x+(o.hit?0:o.dx*.25),y:s.y+.22,z:s.D};if(landed&&stuck&&stuck.grass&&stuck.z<s.D)goal={x:stuck.x,y:stuck.y+.7,z:stuck.z};
  if(reduce){ /* No ride. One calm cut to the target when the arrow lands. */
    if(phase!=="flight"){cam.z=stop;cam.x=goal.x*stop/s.D;cam.y=Math.max(goal.y*stop/s.D,hillY(cam.x,stop)+.6);look.x=(goal.x-cam.x)/(goal.z-stop);look.y=(goal.y-cam.y)/(goal.z-stop);}return;}
  var k=1-Math.exp(-dt*T.follow),tz=clamp(a.z-T.followDist,0,Math.max(0,stop)),near=clamp((tz-stop+3)/3,0,1);
  if(phase!=="flight"&&(landed||o.past))tz=Math.max(0,stop);
  cam.z+=(tz-cam.z)*k;
  var tx=lerp(a.x+.3,goal.x,phase==="flight"?near*.4:1),ty=lerp(a.y+.42,goal.y+.1,phase==="flight"?near*.4:1);
  cam.x+=(tx-cam.x)*k*.85;cam.y+=(ty-cam.y)*k*.85;cam.y=Math.max(cam.y,hillY(cam.x,cam.z)+.45);
  /* Look between the arrow and the target, so both stay in view */
  var mix=phase==="flight"?.62:1,q={x:lerp(a.x,goal.x,mix),y:lerp(a.y,goal.y,mix),z:lerp(Math.max(a.z,cam.z+1),goal.z,mix)},dz=Math.max(1,q.z-cam.z),lx=(q.x-cam.x)/dz,ly=(q.y-cam.y)/dz;
  if(phase==="flight"&&arrow){var ad=Math.max(.6,a.z-cam.z),ox=(a.x-cam.x)/ad,oy=(a.y-cam.y)/ad,mx=W*.34/f,my=H*.3/f;lx=clamp(lx,ox-mx,ox+mx);ly=clamp(ly,oy-my*.6,oy+my);}
  look.x+=(lx-look.x)*k;look.y+=(ly-look.y)*k;}

/* ---------- Drawing: sky and hill ---------- */
function mixc(a,b,t){return"rgb("+[0,1,2].map(function(i){return Math.round(lerp(a[i],b[i],t));}).join(",")+")";}
function drawSky(){var hz=sY+look.y*f*.72+cam.y*3,w=Math.max(W*1.2+f0*.36,(sY+210)/SRC.horizon*SRC.w/SRC.h)*(1+(zoom-1)*.45+cam.z*.006),h=w*SRC.h/SRC.w,x=clamp(W/2-w/2-look.x*f*.6-cam.x*4,W-w,0),y=Math.min(0,hz-h*SRC.horizon);
  if(!ok(hills)){var gr=g.createLinearGradient(0,0,0,hz);gr.addColorStop(0,"#2b8fe0");gr.addColorStop(1,"#b9e6ff");g.fillStyle=gr;g.fillRect(0,0,W,H);return;}
  g.fillStyle="#7dbb3c";g.fillRect(0,0,W,H);g.drawImage(hills,SRC.x,SRC.y,SRC.w,SRC.h,x,y,w,h);
  if(game.spec.gold||phase==="end"){g.fillStyle="rgba(255,186,60,.17)";g.fillRect(0,0,W,H);}}
function drawHill(){var s=game.spec,z,i,n=12,zs=[],far=s.D+7;for(z=far;z>cam.z+.5;z-=z>s.D?1:Math.max(.55,(z-cam.z)*.13))zs.push(z);zs.push(cam.z+.42);
  var crest=null;
  for(i=0;i<zs.length-1;i++){var a=zs[i],b=zs[i+1],half=(W/2/f+.06)*1,pts=[],j,X,p;
    for(j=0;j<=n;j++){X=cam.x+(look.x+(j/n*2-1)*half)*(a-cam.z);p=P(X,hillY(X,a),a);pts.push(p);}
    var u=clamp((a-cam.z)/16,0,1),v=(Math.floor(a*.9)&1)?.05:0;
    g.fillStyle=mixc([92,170,48],[150,205,70],clamp(u+v,0,1));g.beginPath();g.moveTo(pts[0].x-2,H+4);for(j=0;j<=n;j++)g.lineTo(pts[j].x,pts[j].y);g.lineTo(pts[n].x+2,H+4);g.closePath();g.fill();
    if(a<=s.D+1.6&&!crest){crest=pts;g.strokeStyle="rgba(58,120,38,.75)";g.lineWidth=3;g.beginPath();for(j=0;j<=n;j++)g[j?"lineTo":"moveTo"](pts[j].x,pts[j].y);g.stroke();}}
  var gr=g.createLinearGradient(0,H*.55,0,H);gr.addColorStop(0,"rgba(16,70,40,0)");gr.addColorStop(1,"rgba(10,52,38,.5)");g.fillStyle=gr;g.fillRect(0,H*.55,W,H*.45);}
/* Everything soft leans the way the wind blows */
function lean(p,x){var w=game.spec.wind*T.wind,q=reduce?0:Math.sin(now*(2.1+Math.abs(w)*.55)-x*.9+p);return w*.115+q*(.05+Math.abs(w)*.035);}
function drawGrass(z0,z1){var dark=[],lite=[];tufts.forEach(function(t){var d=t.z-cam.z;if(d<.9||t.z<z0||t.z>=z1)return;var p=P(t.x,hillY(t.x,t.z),t.z);if(p.x<-30||p.x>W+30||p.y>H+40)return;(t.l?lite:dark).push([t,p]);});
  [[dark,"#3f8a2b"],[lite,"#d3ee8a"]].forEach(function(q){g.strokeStyle=q[1];g.lineCap="round";g.lineWidth=2.4;g.beginPath();q[0].forEach(function(e){var t=e[0],p=e[1],h=Math.min(t.h*p.s,70),l=lean(t.p,t.x)*h*1.5;
    for(var b=-1;b<=1;b++){var k=1-Math.abs(b)*.28;g.moveTo(p.x+b*h*.16,p.y+1);g.quadraticCurveTo(p.x+b*h*.24+l*.25,p.y-h*k*.6,p.x+b*h*.42+l*k,p.y-h*k);}});g.stroke();});
  flowers.forEach(function(t){var d=t.z-cam.z;if(d<1.2||t.z<z0||t.z>=z1)return;var p=P(t.x,hillY(t.x,t.z),t.z);if(p.x<-20||p.x>W+20||p.y>H+20)return;var h=.2*p.s,l=lean(t.p,t.x)*h*1.4,r=clamp(.045*p.s,1.6,7);
    g.strokeStyle="#3f8a2b";g.lineWidth=1.6;g.beginPath();g.moveTo(p.x,p.y);g.quadraticCurveTo(p.x+l*.2,p.y-h*.6,p.x+l,p.y-h);g.stroke();g.fillStyle=t.c;g.beginPath();g.arc(p.x+l,p.y-h,r,0,TAU);g.fill();g.fillStyle="#e08a1e";g.beginPath();g.arc(p.x+l,p.y-h,r*.42,0,TAU);g.fill();});}
function drawBush(b){if(b.z-cam.z<1.4)return;var p=P(b.x,hillY(b.x,b.z),b.z),r=b.r*p.s;if(p.x<-r*2||p.x>W+r*2)return;var l=lean(b.p,b.x)*r*.22;
  var c=[[-.8,.35,.62],[.8,.38,.6],[0,.72,.82],[-.42,.95,.5],[.45,.98,.48]];
  g.fillStyle="#1f5a34";c.forEach(function(q){g.beginPath();g.arc(p.x+q[0]*r+l*q[1],p.y-q[1]*r,q[2]*r+2.5,0,TAU);g.fill();});
  g.fillStyle="#3f9140";c.forEach(function(q){g.beginPath();g.arc(p.x+q[0]*r+l*q[1],p.y-q[1]*r,q[2]*r,0,TAU);g.fill();});
  g.fillStyle="#6fbb4a";c.slice(2).forEach(function(q){g.beginPath();g.arc(p.x+q[0]*r+l*q[1]-r*.1,p.y-q[1]*r-r*.14,q[2]*r*.62,0,TAU);g.fill();});}

/* ---------- Drawing: target and flag ---------- */
function drawTarget(){var s=game.spec,z=s.D;if(z-cam.z<.6)return;var k=thud<.6&&stuck&&!stuck.grass&&!reduce?Math.sin(thud*46)*Math.exp(-thud*7)*.05:0,cx=s.x+k,cy=s.y,p=P(cx,cy,z),R=RAD*p.s,ink="#17365d";
  var gy=hillY(s.x,z),b=P(s.x,gy,z);
  g.fillStyle="rgba(12,60,30,.35)";g.beginPath();g.ellipse(b.x+R*.1,b.y+2,R*1.15,Math.max(3,R*.13),0,0,TAU);g.fill();
  g.lineCap="round";function leg(x0,y0,x1,dz){var a=P(cx+x0,cy+y0,z+dz*.3),c=P(s.x+x1,hillY(s.x+x1,z+dz),z+dz);[[ink,.2],["#a5652c",.135],["#c98543",.05]].forEach(function(q,i){g.strokeStyle=q[0];g.lineWidth=q[1]*p.s;g.beginPath();g.moveTo(a.x-(i===2?.03*p.s:0),a.y);g.lineTo(c.x-(i===2?.03*p.s:0),c.y);g.stroke();});}
  leg(0,.2,.05,.7);leg(-.45,-.5,-.85,-.1);leg(.45,-.5,.85,-.1);
  drawFlag(cx,cy+RAD,z);
  if(s.gold){var gl=reduce?.55:.5+Math.sin(now*5)*.14,q=g.createRadialGradient(p.x,p.y,R*.9,p.x,p.y,R*1.55);q.addColorStop(0,"rgba(255,225,90,"+gl+")");q.addColorStop(1,"rgba(255,217,61,0)");g.fillStyle=q;g.beginPath();g.arc(p.x,p.y,R*1.55,0,TAU);g.fill();}
  /* straw side, then the painted face */
  g.fillStyle=ink;g.beginPath();g.arc(p.x+R*.07,p.y+R*.02,R*1.06,0,TAU);g.fill();g.fillStyle=s.gold?"#e0a514":"#b87a3a";g.beginPath();g.arc(p.x+R*.06,p.y+R*.02,R*1.03,0,TAU);g.fill();
  [["#f7f1e1",1],["#26324a",.82],["#2f8fd6",.62],["#ef4a4f",.42],["#ffd93d",.22]].forEach(function(c){var r=R*c[1];g.fillStyle=c[0];g.beginPath();g.arc(p.x,p.y,r,0,TAU);g.fill();g.strokeStyle=c[1]===1?ink:"rgba(15,34,66,.6)";g.lineWidth=c[1]===1?Math.max(1.6,R*.035):Math.max(1,R*.018);g.stroke();});
  g.fillStyle="rgba(255,255,255,.17)";g.beginPath();g.arc(p.x,p.y,R*.97,Math.PI*.95,Math.PI*1.62);g.arc(p.x+R*.12,p.y+R*.12,R*.93,Math.PI*1.58,Math.PI*.98,true);g.fill();
  if(flash>0){g.strokeStyle="rgba(255,240,150,"+flash+")";g.lineWidth=R*.12*flash;g.beginPath();g.arc(p.x,p.y,R*(.25+(1-flash)*1.4),0,TAU);g.stroke();}}
/* The flag sits on top of the target, so the wind is always right where you are looking */
function drawFlag(x,y,z){var s=game.spec,w=s.wind*T.wind,n=Math.min(1,Math.abs(w)/3.2),dir=w<0?-1:1,ph0=1.25,a=P(x,y-.1,z),b=P(x,y+ph0,z),u=b.s,i,N=9,top=[],bot=[];
  [["#17365d",.12],["#8a5426",.07]].forEach(function(q){g.strokeStyle=q[0];g.lineCap="round";g.lineWidth=q[1]*u;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();});
  var ang=lerp(1.42,.04,Math.pow(n,.7)),px=b.x,py=b.y+.06*u,len=1.35*u/N;
  for(i=0;i<=N;i++){var q=i/N,wv=reduce?0:Math.sin(now*(3+Math.abs(w)*2.2)-i*.85)*(.05+.22*q)*(.35+n),an=ang+wv,ww=lerp(.62,.16,q)*u;
    top.push([px,py]);bot.push([px+Math.sin(an)*-dir*ww*.12,py+ww*(.55+.45*Math.cos(an))]);px+=Math.cos(an)*dir*len;py+=Math.sin(an)*len;}
  g.beginPath();top.forEach(function(q,i){g[i?"lineTo":"moveTo"](q[0],q[1]);});bot.slice().reverse().forEach(function(q){g.lineTo(q[0],q[1]);});g.closePath();g.fillStyle=n===0?"#19a99a":Math.abs(w)<3?"#19a99a":Math.abs(w)<5?"#ff9f1c":"#ff5964";g.fill();
  g.strokeStyle="#17365d";g.lineJoin="round";g.lineWidth=Math.max(1.8,.045*u);g.stroke();
  g.beginPath();[3,4,5].forEach(function(i,k){g[k?"lineTo":"moveTo"](top[i][0],top[i][1]);});[5,4,3].forEach(function(i){g.lineTo(bot[i][0],bot[i][1]);});g.closePath();g.fillStyle="#ffd93d";g.fill();
  g.fillStyle="#ffd93d";g.strokeStyle="#17365d";g.lineWidth=Math.max(1.5,.03*u);g.beginPath();g.arc(b.x,b.y-.03*u,.085*u,0,TAU);g.fill();g.stroke();}

/* ---------- Drawing: one arrow, used on the bow, in flight and in the target ---------- */
function drawShaft(pr,t,h,roll,gold,inTarget,big,flen){big=big||1;flen=flen||.26;var a=pr(t.x,t.y,t.z),b=pr(h.x,h.y,h.z),dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l,ink="#17263f",wood=gold?"#ffd93d":"#b06c30",hi=gold?"#fff3b0":"#d99a58";
  function strip(w,c,o){var wa=w*a.s,wb=w*b.s;g.fillStyle=c;g.beginPath();g.moveTo(a.x+nx*(wa+o),a.y+ny*(wa+o));g.lineTo(b.x+nx*(wb+o),b.y+ny*(wb+o));g.lineTo(b.x-nx*(wb+o),b.y-ny*(wb+o));g.lineTo(a.x-nx*(wa+o),a.y-ny*(wa+o));g.closePath();g.fill();}
  strip(.013*Math.sqrt(big),ink,1.6);strip(.013*Math.sqrt(big),wood,0);strip(.004*big,hi,0);
  if(!inTarget){var ux=dx/l,uy=dy/l,hw=.034*b.s,hl=Math.max(.05*b.s,Math.min(l*.14,.13*b.s));g.fillStyle=gold?"#fff0a0":"#d5dde8";g.strokeStyle=ink;g.lineWidth=2;g.lineJoin="round";g.beginPath();g.moveTo(b.x+ux*hl,b.y+uy*hl);g.lineTo(b.x+nx*hw,b.y+ny*hw);g.lineTo(b.x-nx*hw,b.y-ny*hw);g.closePath();g.fill();g.stroke();}
  /* three feathers around the tail */
  var L=[.03,flen],v=[h.x-t.x,h.y-t.y,h.z-t.z];
  [0,1,2].map(function(i){var an=roll+i*TAU/3;return{c:Math.cos(an),s:Math.sin(an),i:i};}).sort(function(p,q){return p.s-q.s;}).forEach(function(q){
    function at(m,r){return pr(t.x+v[0]*m+q.c*r,t.y+v[1]*m+q.s*r,t.z+v[2]*m);}
    var p0=at(L[0],.01),p1=at(L[0]-.02,.06*big),pm=at(lerp(L[0],L[1],.45),.066*big),p2=at(lerp(L[0],L[1],.75),.045*big),p3=at(L[1],.008);g.fillStyle=gold?"#fff6cf":q.i===0?"#ff7a1a":"#f3ead6";g.strokeStyle=ink;g.lineWidth=Math.max(1.2,.007*a.s);g.lineJoin="round";
    g.beginPath();g.moveTo(p0.x,p0.y);g.lineTo(p1.x,p1.y);g.quadraticCurveTo(pm.x,pm.y,p2.x,p2.y);g.lineTo(p3.x,p3.y);g.closePath();g.fill();g.stroke();});
  g.fillStyle=ink;g.beginPath();g.arc(a.x,a.y,Math.max(2,.018*big*a.s),0,TAU);g.fill();g.fillStyle=gold?"#fff3b0":"#ff7a1a";g.beginPath();g.arc(a.x,a.y,Math.max(1.2,.011*big*a.s),0,TAU);g.fill();}
/* Seen from straight behind, real feathers are thin lines. These are fuller so the landing spot reads at a glance. */
function tailFeathers(p,roll,gold){var r=clamp(.17*p.s,13,34);g.lineJoin="round";for(var i=0;i<3;i++){g.save();g.translate(p.x,p.y);g.rotate(roll+i*TAU/3);g.fillStyle=gold?"#fff3b0":i?"#fbf5e6":"#ff7a1a";g.strokeStyle="#17263f";g.lineWidth=Math.max(2,r*.12);
    g.beginPath();g.moveTo(-r*.13,-r*.1);g.quadraticCurveTo(-r*.42,-r*.75,-r*.16,-r*1.12);g.lineTo(r*.16,-r*1.12);g.quadraticCurveTo(r*.42,-r*.75,r*.13,-r*.1);g.closePath();g.fill();g.stroke();g.restore();}
  g.fillStyle=gold?"#ffd93d":"#ff7a1a";g.strokeStyle="#17263f";g.beginPath();g.arc(p.x,p.y,r*.26,0,TAU);g.fill();g.stroke();}
var ALEN=1;
function drawFlying(){var s=game.spec,gold=s.gold;
  if(trail.length>2&&phase==="flight"){var n=trail.length;g.lineCap="butt";for(var i=1;i<n;i++){var a=trail[i-1],b=trail[i];if(a.z-cam.z<.7)continue;var p=P(a.x,a.y,a.z-.5),q=P(b.x,b.y,b.z-.5),al=(1-a.t/.4)*(gold?.75:.4);g.strokeStyle=gold?"rgba(255,225,90,"+al+")":"rgba(255,255,255,"+al+")";g.lineWidth=Math.min(26,.05*p.s*(1-a.t/.4)+1);g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);g.stroke();}}
  if(stuck){var wob=thud<.7&&!reduce?Math.sin(thud*60)*Math.exp(-thud*6)*.07:0,len=stuck.grass?.8:.5;
    if(!stuck.grass){var hp=P(stuck.x,stuck.y,stuck.z),pr=clamp(1-thud/.9,0,1);g.fillStyle="#17263f";g.beginPath();g.arc(hp.x,hp.y,Math.max(3,.035*hp.s),0,TAU);g.fill();if(pr>0&&!reduce){g.strokeStyle="rgba(255,255,255,"+pr+")";g.lineWidth=4;g.beginPath();g.arc(hp.x,hp.y,.06*hp.s+(1-pr)*.5*hp.s,0,TAU);g.stroke();}}
    var tl={x:stuck.x-stuck.dx*len+wob,y:stuck.y-stuck.dy*len+wob*.6,z:stuck.z-len};
    if(stuck.grass){if(tl.z-cam.z>.35)drawShaft(P,tl,{x:stuck.x,y:stuck.y,z:stuck.z-.02},stuck.roll,gold,true,1.3);}
    /* On the target the feathers sit exactly on the hole, so where it looks like it landed is what it scored */
    else if(hp.s<f/.5){var q={x:hp.x+wob*hp.s,y:hp.y+wob*.6*hp.s,s:hp.s},sd=clamp(.1*hp.s,5,16);g.strokeStyle="rgba(10,24,48,.35)";g.lineCap="round";g.lineWidth=sd*.6;g.beginPath();g.moveTo(hp.x,hp.y);g.lineTo(hp.x+sd*1.7,hp.y+sd*1.5);g.stroke();tailFeathers(q,stuck.roll,gold);}return;}
  if(arrow&&arrow.z-cam.z>.6){var d=out?{x:out.ax+out.wx*shotT/out.v,y:out.ay+C.G*(out.T0*out.v/C.SPEED*.5-shotT)/out.v}:{x:0,y:0};
    drawShaft(P,{x:arrow.x-d.x*ALEN,y:arrow.y-d.y*ALEN,z:Math.max(cam.z+.3,arrow.z-ALEN)},arrow,arrow.roll,gold,false,1.45);}}

/* ---------- Drawing: your bow and hands ---------- */
function tube(pts,cols){cols.forEach(function(c){g.strokeStyle=c[0];for(var i=1;i<pts.length;i++){var a=pts[i-1],b=pts[i];g.lineWidth=Math.max(1,(a.w+b.w)/2*c[1]+c[2]);g.beginPath();g.moveTo(a.x+(c[3]||0)*a.w,a.y);g.lineTo(b.x+(c[3]||0)*b.w,b.y);g.stroke();}});}
function drawBow(){if(bowDrop>H*.7||phase==="end")return;var S=T.bow,d=ease(draw)*(snap<.05?1-snap/.05:snap<5?0:1),i,ink="#1c1a2e",gold=game.spec.gold&&phase==="aim",tr=hand.shake*(reduce?.3:1),qx=Math.sin(now*61)*.006*tr,qy=Math.cos(now*53)*.006*tr;
  var rec=snap<.5?Math.sin(snap*40)*Math.exp(-snap*9)*.02:0,gx=.105+qx,gy=-.33+qy+rec,gz=1.02+d*.04,cant=.2,sn=Math.sin(cant),cs=Math.cos(cant);
  function limb(sign){var o=[];for(i=0;i<=11;i++){var u=i/11,len=(.1+u*.5*(1-.07*d))*S,cur=(.03-.36*u*u*(.5+.62*d)+(u>.82?(u-.82)*.5:0))*S,up=sign*len;
      var p=Q(gx+sn*up,gy+cs*up,gz+cur*.62);p.x+=(-cur*.34*S)*p.s*.55;p.w=lerp(.05,.021,Math.pow(u,.8))*S*p.s;o.push(p);}return o;}
  var up=limb(1),dn=limb(-1),tu=up[11],td=dn[11];
  var nk={x:lerp(.075,.04,d)+qx,y:lerp(-.37,-.172,d)+qy,z:lerp(.8,.36,d)},N=Q(nk.x,nk.y,nk.z),hasArrow=phase==="aim";
  g.lineCap="round";g.lineJoin="round";
  /* bow arm first, it is farthest under everything: sleeve, bracer, fist */
  var gp=Q(gx,gy,gz),e0={x:gp.x-W*.02-f0*.36*S,y:gp.y+f0*.42*S};
  function arm(p0,p1,w0,w1){var dx=p1.x-p0.x,dy=p1.y-p0.y,l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l;function poly(m0,m1,c,o){var a={x:lerp(p0.x,p1.x,m0),y:lerp(p0.y,p1.y,m0)},b={x:lerp(p0.x,p1.x,m1),y:lerp(p0.y,p1.y,m1)},wa=lerp(w0,w1,m0)+o,wb=lerp(w0,w1,m1)+o;g.fillStyle=c;g.beginPath();g.moveTo(a.x+nx*wa,a.y+ny*wa);g.lineTo(b.x+nx*wb,b.y+ny*wb);g.lineTo(b.x-nx*wb,b.y-ny*wb);g.lineTo(a.x-nx*wa,a.y-ny*wa);g.closePath();g.fill();}
    poly(0,.93,ink,4);poly(0,.5,"#12998f",0);poly(0,.5,"rgba(255,255,255,.12)",-w0*.5);poly(.44,.52,"#e3b341",2);poly(.52,.86,"#6d4022",1);poly(.6,.64,"#4b2a15",1);poly(.72,.76,"#4b2a15",1);poly(.85,.92,"#e3b341",2);}
  arm(e0,gp,.115*f0*S,.05*f0*S);
  /* string, behind the bow while at rest and in front near your cheek when drawn */
  function string(){var vib=snap<.5?Math.sin(snap*150)*Math.exp(-snap*8)*9:0,m=hasArrow?N:{x:(tu.x+td.x)/2+vib,y:(tu.y+td.y)/2,s:gp.s};
    [[ink,4.2],[gold?"#fff1a8":"#f4ecd8",2]].forEach(function(c){g.strokeStyle=c[0];g.lineWidth=c[1];g.beginPath();g.moveTo(tu.x,tu.y);g.lineTo(m.x,m.y);g.lineTo(td.x,td.y);g.stroke();});}
  string();
  var wood=gold?["#a86b10","#ffc928","#fff0a0"]:["#6b3a18","#a9622c","#d99a5b"];
  [up,dn].forEach(function(l){tube(l,[[ink,1,7],[wood[0],1,0],[wood[1],.68,0,-.08],[wood[2],.2,0,-.2]]);});
  /* gold bands and tips */
  [[up,3],[up,9],[dn,3],[dn,9]].forEach(function(q){var p=q[0][q[1]],o=q[0][q[1]+1],l=Math.hypot(o.x-p.x,o.y-p.y)||1,nx=-(o.y-p.y)/l,ny=(o.x-p.x)/l;[[ink,p.w*.42+4],["#ffd35a",p.w*.42]].forEach(function(c){g.strokeStyle=c[0];g.lineCap="butt";g.lineWidth=c[1];g.beginPath();g.moveTo(p.x+nx*p.w*.62,p.y+ny*p.w*.62);g.lineTo(p.x-nx*p.w*.62,p.y-ny*p.w*.62);g.stroke();});});g.lineCap="round";
  /* a ribbon on the top limb: one more place to read the wind */
  ribbon(up[9]);
  /* grip and fist */
  var a1=up[0],b1=dn[0],gw=.062*S*gp.s;g.strokeStyle=ink;g.lineWidth=gw+8;g.beginPath();g.moveTo(a1.x,a1.y);g.lineTo(b1.x,b1.y);g.stroke();g.strokeStyle="#4b2a15";g.lineWidth=gw;g.stroke();
  fist(gp.x-.012*gp.s,gp.y+.012*gp.s,.092*S*gp.s,cant,false);
  if(hasArrow){var tip={x:nk.x*.45+.018,y:lerp(-.284,-.2,d),z:nk.z+.92};drawShaft(Q,nk,tip,.5,game.spec.gold,false,lerp(.75,.45,d),.17);
    /* draw hand: grows and slides down toward you as the string comes back */
    var hs=.075*S*N.s*lerp(1,.6,d),e1={x:N.x+hs*2.6,y:N.y+hs*4.6};arm(e1,{x:N.x+hs*.7,y:N.y+hs*.95},hs*1.05,hs*.62);fist(N.x+hs*.28,N.y+hs*.3,hs,-.5,true);}
  function ribbon(p){var w=game.spec.wind*T.wind,n=Math.min(1,Math.abs(w)/3.2),dir=w<0?-1:1,x=p.x,y=p.y,ln=clamp(f0*.022,12,24);[[ink,9],["#ff5964",5]].forEach(function(c){g.strokeStyle=c[0];g.lineWidth=c[1];g.beginPath();var X=x,Y=y;g.moveTo(X,Y);for(var i=0;i<6;i++){var an=lerp(1.45,.1,Math.pow(n,.7))+(reduce?0:Math.sin(now*(3+Math.abs(w)*2)-i*.9)*(.1+.35*n));X+=Math.cos(an)*dir*ln;Y+=Math.sin(an)*ln;g.lineTo(X,Y);}g.stroke();});}}
/* Simple cartoon fist: palm, four fingers, thumb. r is the hand size in pixels */
function fist(x,y,r,rot,draws){g.save();g.translate(x,y);g.rotate(rot);var ink="#1c1a2e",skin="#f0b98d",sh="#d9946a",lw=Math.max(2,r*.075);g.lineWidth=lw;g.strokeStyle=ink;g.lineJoin="round";g.lineCap="round";
  g.fillStyle=skin;g.beginPath();g.ellipse(draws?r*.35:-r*.25,r*.2,r*.78,r*.92,0,0,TAU);g.fill();g.stroke();
  var n=draws?3:4;for(var i=0;i<n;i++){var fy=lerp(-r*.62,r*.72,i/(n-1)),w=r*(draws?1.05:1.12);g.fillStyle=i%2?skin:"#f5c49b";g.beginPath();
    var x0=draws?-r*.62:-r*.42,h=r*(draws?.5:.42);if(g.roundRect)g.roundRect(x0,fy-h/2,w,h,h/2);else g.rect(x0,fy-h/2,w,h);g.fill();g.stroke();}
  g.strokeStyle=sh;g.lineWidth=lw*.7;for(i=0;i<n;i++){fy=lerp(-r*.62,r*.72,i/(n-1));g.beginPath();g.moveTo(r*(draws?.05:.3),fy-r*.1);g.lineTo(r*(draws?.05:.3),fy+r*.1);g.stroke();}
  if(!draws){g.strokeStyle=ink;g.lineWidth=lw;g.fillStyle="#f5c49b";g.beginPath();g.ellipse(-r*.28,-r*.72,r*.5,r*.24,-.35,0,TAU);g.fill();g.stroke();}
  g.restore();}

/* The sight ring doubles as the pull meter and the shake warning */
function drawSight(){if(phase!=="aim")return;var x=W/2+jx,y=sY+jy,full=draw>=1,hot=hand.shake,spread=clamp(hand.size*f*1.15,0,60),r=full?15+spread:lerp(34,24,draw),col=!full?"#ffffff":hot>.55?"#ff5964":hot>.12?"#ff9f1c":"#00e0ae";
  if(draw<.02&&!drag)col="rgba(255,255,255,.85)";
  g.lineCap="round";[["#17365d",8],[col,4]].forEach(function(c){g.strokeStyle=c[0];g.lineWidth=c[1];g.beginPath();if(full||draw<.02)g.arc(x,y,r,0,TAU);else g.arc(x,y,r,-Math.PI/2,-Math.PI/2+TAU*draw);g.stroke();
    g.beginPath();[[1,0],[-1,0],[0,1],[0,-1]].forEach(function(d){g.moveTo(x+d[0]*(r+3),y+d[1]*(r+3));g.lineTo(x+d[0]*(r+10),y+d[1]*(r+10));});g.stroke();});
  g.fillStyle="#17365d";g.beginPath();g.arc(x,y,5,0,TAU);g.fill();g.fillStyle="#fff";g.beginPath();g.arc(x,y,3,0,TAU);g.fill();
  /* First pull: a finger that shows the move */
  if(!drag&&wantDraw===0&&!keys.space&&ph>.5){var u=reduce?.6:ease(((now*.7)%1)*1.35),hx=W*.5-W*.24,h0=H*.6,h1=H*.6+120,yy=lerp(h0,h1,u);g.globalAlpha=.95;g.strokeStyle="rgba(255,255,255,.75)";g.lineWidth=6;g.setLineDash([3,13]);g.beginPath();g.moveTo(hx,h0);g.lineTo(hx,h1);g.stroke();g.setLineDash([]);
    g.fillStyle="#fff";g.strokeStyle="#17365d";g.lineWidth=4;g.beginPath();g.moveTo(hx,h1+38);g.lineTo(hx-17,h1+18);g.lineTo(hx+17,h1+18);g.closePath();g.fill();g.stroke();g.beginPath();g.arc(hx,yy,20,0,TAU);g.fill();g.stroke();g.globalAlpha=1;}}

function drawAir(){var w=game.spec.wind*T.wind;
  if(Math.abs(w)>=1.5&&!reduce){g.lineCap="round";streaks.slice(0,Math.round(Math.abs(w)*1.8)).forEach(function(q){if(q.z-cam.z<2)return;var a=P(q.x,q.y,q.z),L=q.l*a.s*(.3+Math.abs(w)*.12)*(w<0?1:-1),al=clamp(Math.abs(w)*.13,0,.6);g.strokeStyle="rgba(255,255,255,"+al+")";g.lineWidth=clamp(.03*a.s,1.5,4);g.beginPath();g.moveTo(a.x,a.y);g.bezierCurveTo(a.x+L*.35,a.y-7,a.x+L*.65,a.y+7,a.x+L,a.y);g.stroke();});}
  leaves.forEach(function(l){if(l.z-cam.z<1.3)return;var p=P(l.x,l.y,l.z);if(p.x<-20||p.x>W+20)return;var r=clamp(.075*l.s*p.s,3,15);g.save();g.translate(p.x,p.y);g.rotate(l.r);g.fillStyle=l.c;g.strokeStyle="rgba(23,54,40,.7)";g.lineWidth=1.3;g.beginPath();g.moveTo(-r,0);g.quadraticCurveTo(0,-r*.8*Math.abs(Math.cos(l.r*1.7)),r,0);g.quadraticCurveTo(0,r*.8,-r,0);g.fill();g.stroke();g.restore();});}
function drawBits(){bits.forEach(function(b){if(b.z-cam.z<.9)return;var p=P(b.x,b.y,b.z),w=Math.min(20,b.w*p.s);g.fillStyle=b.c;g.globalAlpha=clamp((b.life-b.t)*3,0,1);
    if(b.star){g.beginPath();g.moveTo(p.x-w*1.5,p.y);g.lineTo(p.x,p.y-w*.35);g.lineTo(p.x+w*1.5,p.y);g.lineTo(p.x,p.y+w*.35);g.fill();g.beginPath();g.moveTo(p.x,p.y-w*1.5);g.lineTo(p.x+w*.35,p.y);g.lineTo(p.x,p.y+w*1.5);g.lineTo(p.x-w*.35,p.y);g.fill();}
    else{var h=b.f===undefined?w:w*1.5*Math.abs(Math.cos(b.t*7+b.f));g.fillRect(p.x-w/2,p.y-h/2,w,Math.max(1,h));}});g.globalAlpha=1;}
function drawBirds(){birds.forEach(function(b){var p=P(b.x,b.y,b.z),r=.2*p.s,fl=Math.sin(b.t*22)*r*.7;g.strokeStyle="#22304a";g.lineWidth=Math.max(2,r*.24);g.lineCap="round";g.beginPath();g.moveTo(p.x-r,p.y-fl);g.quadraticCurveTo(p.x-r*.4,p.y-r*.3,p.x,p.y);g.quadraticCurveTo(p.x+r*.4,p.y-r*.3,p.x+r,p.y-fl);g.stroke();});}
function render(){g.setTransform(dpr,0,0,dpr,0,0);jx=sh>0?Math.sin(now*83)*9*sh:0;jy=sh>0?Math.cos(now*97)*7*sh:0;if(phase==="off"||!game)return;var s=game.spec;
  drawSky();drawBirds();drawHill();
  bushes.forEach(function(b){if(b.z>=s.D)drawBush(b);});drawGrass(s.D,99);drawTarget();if(!(arrow&&!landed)||arrow.z>s.D-1)drawFlying();
  bushes.forEach(function(b){if(b.z<s.D)drawBush(b);});drawGrass(0,s.D);if(arrow&&!landed&&arrow.z<=s.D-1)drawFlying();
  drawAir();drawBits();drawBow();drawSight();
  if(fade>0){g.fillStyle="rgba(7,27,58,"+fade+")";g.fillRect(0,0,W,H);}}

/* ---------- Loop ---------- */
var raf=null,last=0,slowN=0,frames=0,fpsT=0,fps=0;
function loop(t){raf=requestAnimationFrame(loop);var real=(t-last)/1000;last=t;if(real<=0)return;frames++;fpsT+=real;
  if(fpsT>=1){fps=frames/fpsT;frames=0;fpsT=0;/* Slow device: draw fewer pixels before anything else gives */
    if(fps<48){if(++slowN>=2&&maxDpr>1){maxDpr=maxDpr>1.5?1.5:1;slowN=0;resize();}}else slowN=0;}
  var dt=Math.min(.05,real)*qaSpeed;
  if(phase==="flight"&&!reduce)dt*=shotT<out.T*.6?T.ride:Math.min(T.ride,T.slow);else if(phase==="after"&&ph<.25&&!reduce)dt*=lerp(T.slow,1,ph/.25);
  while(dt>0){var d=Math.min(dt,.02);sim(d);dt-=d;}render();}
function finish(){setPhase("end");fade=1;arrow=null;stuck=null;cam.x=cam.y=cam.z=0;zoom=1;f=f0;var s=game.spec;look.x=s.x/s.D;look.y=s.y/s.D;hint("");
  var b=game.bulls;$("aStars").innerHTML=host.starRow(game.stars());$("aEndLine").textContent=b>=3?"Master archer!":b?"You hit "+b+" bullseye"+(b>1?"s":"")+"!":game.score>=130?"Great shooting!":"Good try. Watch the flag and go again!";
  $("aEndTotal").textContent=game.score;$("aEndBulls").textContent=b;$("aEndBest").textContent=host.best();
  $("aCall").classList.remove("show");$("aEnd").classList.add("show");$("aAgain").focus({preventScroll:true});if(game.stars()>1){if(!reduce)confetti(90);yay(.9);}fanfare(game.stars());}
$("aAgain").addEventListener("click",function(){start();});

/* ---------- Sound: all made in code ---------- */
var ac=null,master=null,nb=null,ambG=null,ambF=null,birdT=null;
function live(){return host&&host.soundOn();}
function wake(){if(!live())return false;try{ac=host.audio();if(!ac)return false;if(ac.state!=="running")ac.resume();if(!master||master.context!==ac)build();return true;}catch(e){return false;}}
function build(){master=ac.createDynamicsCompressor();master.threshold.value=-18;master.ratio.value=14;master.attack.value=.002;var o=ac.createGain();o.gain.value=.6;master.connect(o);o.connect(ac.destination);
  nb=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);var d=nb.getChannelData(0),b=0;for(var i=0;i<d.length;i++){var w=Math.random()*2-1;b=.97*b+.03*w;d[i]=w*.35+b*3;}ambG=null;}
function env(n,t,a,p,d){n.gain.setValueAtTime(.0001,t);n.gain.linearRampToValueAtTime(p,t+a);n.gain.exponentialRampToValueAtTime(.0001,t+a+d);}
function noise(type,fr,q,p,a,d,when,to){if(!live()||!master)return;var t=ac.currentTime+(when||0),s=ac.createBufferSource(),fl=ac.createBiquadFilter(),n=ac.createGain();s.buffer=nb;s.loop=true;fl.type=type;fl.frequency.setValueAtTime(fr,t);if(to)fl.frequency.exponentialRampToValueAtTime(to,t+a+d);fl.Q.value=q;env(n,t,a,p,d);s.connect(fl);fl.connect(n);n.connect(master);s.start(t,Math.random());s.stop(t+a+d+.05);}
function tone(fr,d,type,p,when,to,a){if(!wake())return;var t=ac.currentTime+(when||0),o=ac.createOscillator(),n=ac.createGain();o.type=type;o.frequency.setValueAtTime(fr,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);env(n,t,a||.004,p,d);o.connect(n);n.connect(master);o.start(t);o.stop(t+d+.08);}
/* Wind you can hear: louder and higher as it blows harder. Birds in between. */
function amb(w){if(!wake())return;var t=ac.currentTime,n=Math.abs(w)*T.wind;if(!ambG){ambG=ac.createGain();ambG.gain.value=.0001;ambG.connect(master);ambF=ac.createBiquadFilter();ambF.type="bandpass";ambF.Q.value=.7;ambF.connect(ambG);var s=ac.createBufferSource(),o=ac.createOscillator(),og=ac.createGain();s.buffer=nb;s.loop=true;s.connect(ambF);s.start();o.frequency.value=.23;og.gain.value=130;o.connect(og);og.connect(ambF.frequency);o.start();}
  ambG.gain.cancelScheduledValues(t);ambG.gain.setTargetAtTime(.05+n*.055,t,.4);ambF.frequency.setTargetAtTime(330+n*85,t,.4);clearTimeout(birdT);birdT=setTimeout(chirp,900);}
function chirp(){if(!el.classList.contains("active")||document.hidden)return;if(live()){var b=2300+Math.random()*1300,n=2+Math.floor(Math.random()*3);for(var i=0;i<n;i++)tone(b*(1+i*.06),.08,"sine",.05,i*.13,b*(1.25+Math.random()*.2),.01);}birdT=setTimeout(chirp,1800+Math.random()*2800);}
function hush(){clearTimeout(birdT);if(ambG&&ac){ambG.gain.cancelScheduledValues(ac.currentTime);ambG.gain.setTargetAtTime(.0001,ac.currentTime,.08);}}
function creak(d){if(!wake())return;var b=95+d*120+Math.random()*30;tone(b,.055,"sawtooth",.22+d*.16,0,b*1.12);noise("bandpass",700+d*900,5,.9,.003,.05);}
function click(){tone(1250,.03,"square",.12);tone(320,.06,"triangle",.3,.01);}
var trT=0;function tremble(dt,k){trT-=dt;if(trT<=0){trT=.11-.05*k;creak(.75+Math.random()*.25);if(navigator.vibrate&&k>.5)navigator.vibrate(8);}}
function twang(d){tone(205,.34,"triangle",.75*d,0,150);tone(412,.2,"sawtooth",.16*d,0,300);tone(98,.12,"sine",.6*d,0,55);if(live())noise("highpass",2600,.7,.5*d,.001,.05);}
function whoosh(t){if(!wake())return;noise("bandpass",900,1.6,1.1,.1,Math.max(.3,t*.9),.02,2700);noise("highpass",4200,.8,.14,.1,Math.max(.25,t*.8),.05);}
function thunk(b){tone(132,.16,"sine",1,0,58);tone(240,.07,"triangle",.6,0,150);if(live()){noise("lowpass",1300,.8,1.3,.001,.08);noise("bandpass",420,3,.8,.002,.16);}for(var i=0;i<5;i++)tone(330-i*8,.03,"triangle",.16/(i+1),.05+i*.045);}
function thump(){tone(92,.12,"sine",.5,0,50);if(live())noise("lowpass",700,.7,.8,.002,.12);}
function bell(gold){(gold?[1046,1318,1568,2093,2637]:[1046,1568,2093]).forEach(function(v,i){tone(v,.9,"sine",.24,i*.07);tone(v*2.01,.5,"sine",.06,i*.07);});}
function chime(){[1318,1568,1976,2637,3136].forEach(function(v,i){tone(v,.8,"sine",.17,.1+i*.09);tone(v*1.5,.5,"sine",.05,.1+i*.09);});}
function ding(v){tone(v,.3,"triangle",.28);tone(v*1.5,.25,"sine",.12,.06);}
function flap(){if(!wake())return;for(var i=0;i<9;i++)noise("bandpass",900,1.2,.5,.004,.03,.1+i*.075);}
function voices(a,b,d,p,n){if(!wake())return;var t=ac.currentTime,o1=ac.createGain();env(o1,t,.09,p,d);o1.connect(master);[[760,4],[1350,6]].forEach(function(v){var fl=ac.createBiquadFilter();fl.type="bandpass";fl.frequency.value=v[0];fl.Q.value=v[1];fl.connect(o1);for(var i=0;i<n;i++){var o=ac.createOscillator(),m=1+(Math.random()-.5)*.3,q=ac.createGain();q.gain.value=1/n;o.type="sawtooth";o.frequency.setValueAtTime(a*m,t);o.frequency.linearRampToValueAtTime(b*m,t+d*.7);o.connect(q);q.connect(fl);o.start(t+Math.random()*.08);o.stop(t+d+.3);}});}
function yay(k){if(!wake())return;voices(300,410,1.25,3.4*k,7);noise("bandpass",900,.6,3.1*k,.1,1.3,0,1300);for(var i=0;i<12;i++)noise("bandpass",1500+Math.random()*900,1.5,.6*k,.001,.035,.25+Math.random()*1.1);}
function aww(){voices(300,215,.8,.9,5);}
function fanfare(n){[523,659,784,1046].slice(0,n+1).forEach(function(v,i){tone(v,.3,"triangle",.24,i*.13);});}

/* ---------- Tuning panel: add ?tune=1 to the address, or hold the points badge for a second ---------- */
var holdT=null;function showTune(){$("aTuneBtn").hidden=false;}if(/[?&]tune=1/.test(location.search))showTune();
function panel(on){$("aTune").classList.toggle("show",on);}
$("aBadge").addEventListener("pointerdown",function(){clearTimeout(holdT);holdT=setTimeout(function(){showTune();panel(true);},1000);});
["pointerup","pointerleave","pointercancel"].forEach(function(t){$("aBadge").addEventListener(t,function(){clearTimeout(holdT);});});
$("aBadge").addEventListener("contextmenu",function(e){e.preventDefault();});
$("aTuneBtn").addEventListener("click",function(){panel(!$("aTune").classList.contains("show"));});$("aTuneClose").addEventListener("click",function(){panel(false);});
KNOBS.forEach(function(k){var l=document.createElement("label"),s=document.createElement("span"),o=document.createElement("output"),i=document.createElement("input");s.textContent=k[1];o.textContent=k[5];i.type="range";i.min=k[2];i.max=k[3];i.step=k[4];i.value=k[5];i.id="ak-"+k[0];
  i.addEventListener("input",function(){T[k[0]]=+i.value;o.textContent=i.value;if(k[0]==="wind")amb(game.spec.wind);});l.appendChild(s);l.appendChild(o);l.appendChild(i);$("aKnobs").appendChild(l);});
function choices(){return"Archer Duel choices\n"+KNOBS.map(function(k){return k[0]+": "+T[k[0]]+(T[k[0]]!==k[5]?"  (was "+k[5]+")":"");}).join("\n");}
$("aCopy").addEventListener("click",function(){var t=choices(),b=$("aCopy"),box=$("aCopyText");function done(){b.textContent="Copied";setTimeout(function(){b.textContent="Copy my choices";},1500);}
  function manual(){box.hidden=false;box.value=t;box.focus();box.select();try{if(document.execCommand("copy"))done();}catch(e){}}
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(done,manual);else manual();});
$("aTuneReset").addEventListener("click",function(){KNOBS.forEach(function(k){T[k[0]]=k[5];var i=$("ak-"+k[0]);i.value=k[5];i.previousSibling.textContent=k[5];});});

/* ---------- Open and close ---------- */
function open(){el.classList.add("active");document.documentElement.classList.add("fp-lock");wake();resize();fade=1;start();if(!raf){last=performance.now();raf=requestAnimationFrame(loop);}}
function close(){if(phase==="off")return;document.documentElement.classList.remove("fp-lock");if(raf)cancelAnimationFrame(raf);raf=null;clearTimeout(sayTimer);hush();drag=null;keys={};panel(false);setPhase("off");}
window.addEventListener("resize",function(){if(el.classList.contains("active"))resize();});
document.addEventListener("visibilitychange",function(){if(!el.classList.contains("active"))return;if(document.hidden){hush();if(phase==="aim"){drag=null;easeOff();}}else{last=performance.now();amb(game.spec.wind);}});
window.ArcherDuel={mount:function(h){host=h;},open:open,close:close};
if(QA)window.__ar={state:function(){return{phase:phase,ph:ph,arrow:game&&game.arrow,score:game&&game.score,done:!!(game&&game.done),spec:game&&game.spec,draw:draw,held:held,shake:hand.shake,aim:{x:aim.x,y:aim.y},hand:hand,out:out,pos:arrow&&{x:arrow.x,y:arrow.y,z:arrow.z},stuck:stuck,cam:{x:cam.x,y:cam.y,z:cam.z},shotT:shotT,fps:fps,dpr:dpr,f:f,zoom:zoom,W:W,H:H,sY:sY};},
  seed:function(n){seedNext=n;},speed:function(n){qaSpeed=n;},tune:T,screen:P,setAim:function(x,y){aim.x=x;aim.y=y;},setWind:function(w){game.spec.wind=w;windBadge(w);},
  force:function(fn){var o0=game.shoot;game.shoot=function(a,d,h){game.shoot=o0;var o;for(var i=0;i<6000;i++){o=C.decide(game.spec,a,d,h,Math.random,T.wind);if(fn(o))break;}
    game.score+=o.pts;game.best=Math.max(game.best,o.pts);if(o.base===100)game.bulls++;game.log.push(o);
    if(game.arrow===5)game.done=true;else{var tmp=C.createRound(Math.floor(Math.random()*1e9)),n=game.arrow;while(tmp.arrow<=n){tmp.shoot({x:0,y:0},1,null);tmp.advance();}var sp=tmp.spec;game.arrow++;game.next=function(){game.spec=sp;};}return o;};}};
})();
