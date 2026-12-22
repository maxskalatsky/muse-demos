/* Penalty Kick First Person: drawing, camera, touch and sound.
   Own small projection on a 2D canvas. A 3D picture can sit on top of it, see "3D picture" below and assets/pk3d/view.js.
   The rules live in fp-core.js. index.html passes in the player, saving and the sound switch. */
(function(){
"use strict";
var C=window.FPCore,$=function(id){return document.getElementById(id);};
var clamp=C.clamp,lerp=C.lerp,GZ=C.GZ,HW=C.HW,GH=C.GH,R=C.R,TAU=Math.PI*2;
var host=null,el=$("fpen"),cv=$("fpCanvas"),g0=cv.getContext("2d",{alpha:false}),g=g0;
var QA=/[?&]qa=1/.test(location.search),reduce=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);

/* ---------- Taste calls. Every guess is a slider in the tuning panel. ---------- */
var KNOBS=[
  ["zoom","Goal size on screen",.7,1.5,.01,.97],
  ["camH","Eye height (m)",.6,2,.01,1.25],
  ["camBack","Steps behind the ball (m)",1.6,5,.05,2.7],
  ["horizon","Horizon (0 top, 1 bottom)",.25,.55,.01,.4],
  ["runup","Run up time (s)",.2,1,.01,.46],
  ["follow","Follow speed",1,12,.1,5.5],
  ["followDist","Follow distance (m)",1,5,.05,2.3],
  ["netStop","Stop before goal line (m)",-.3,4,.05,.55],
  ["saveStop","Stop before a save (m)",1,5,.05,2.7],
  ["slow","Slow motion near goal (1 is off)",.2,1,.01,.45],
  ["shake","Screen shake",0,2,.05,1],
  ["drag","Aim drag speed",.6,3,.05,1.45],
  ["look","Look toward aim",0,1,.01,.1],
  ["needle","Power needle time (s)",.9,3,.05,1.7],
  ["hold","Pause after each kick (s)",.6,3,.05,1.5]];
var T={};KNOBS.forEach(function(k){T[k[0]]=k[5];});

/* ---------- Art: committed Gemini files, used as they are ---------- */
function img(src){var i=new Image();i.src=src;return i;}
var ART={bg:img("assets/bg-stadium.webp"),ready:img("assets/goalie-ready.webp"),l:img("assets/goalie-dive-left.webp"),r:img("assets/goalie-dive-right.webp")};
function ok(i){return i.complete&&i.naturalWidth>0;}
/* Goalie copies at screen size: smooth edges and cheap to draw. Same pixels, only scaled. */
var small={};
function sprite(k,px){var i=ART[k];if(!ok(i))return null;var want=px<=300?300:px<=560?560:800;
  if(want===800)return i;var key=k+want;
  if(!small[key]){var c=document.createElement("canvas");c.width=c.height=want;var x=c.getContext("2d");x.imageSmoothingQuality="high";x.drawImage(i,0,0,want,want);small[key]=c;}
  return small[key];}

/* ---------- Screen and camera ---------- */
var W=390,H=844,dpr=1,maxDpr=2,f=800,f0=800,hy=330,back=2.7,eye=1.25,cam={x:0,y:1.25,z:-2.7},look={x:0,y:0},shake=0,zoomK=1,sx0=0,sy0=0;
function controlsTop(){var r=$("fpControls").getBoundingClientRect();if(!r.height)return H-150;
  var o=el.getBoundingClientRect();return r.left-o.left>W/2+40?H+12:o.height-$("fpControls").offsetHeight;} /* buttons at the side leave the whole height free. Height, not position: they may still be sliding in */
function resize(){var r=el.getBoundingClientRect();if(!r.width)return;W=r.width;H=r.height;
  sharp();layout();bgLayer=null;}
/* Pixel sizes only. Never moves the camera, so the 3D picture arriving or dropping pixels cannot nudge the goal. */
function sharp(){dpr=Math.min(maxDpr,window.devicePixelRatio||1);cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);if(over){over.width=cv.width;over.height=cv.height;}}
/* Fit the shot to any screen: goal across the width, ball clear of the buttons. */
function layout(){hy=T.horizon*H;var ballY=controlsTop()-64;back=T.camBack;
  for(var n=0;n<60;n++){f0=Math.min(W,H*.82)*T.zoom*(GZ+back)/C.GW;eye=R+(ballY-hy)/f0*back;
    if(eye>=Math.min(T.camH,.95)||back>=5)break;back+=.1;}
  eye=clamp(Math.min(eye,T.camH),.45,2);}
function P(x,y,z){var s=f/Math.max(.05,z-cam.z);return{x:W/2+(x-cam.x)*s-look.x+sx0,y:hy-(y-cam.y)*s-look.y+sy0,s:s};}
function vis(z){return z-cam.z>.3;}
function quad(a,b,c,d,col){g.fillStyle=col;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineTo(c.x,c.y);g.lineTo(d.x,d.y);g.closePath();g.fill();}
function ground(x0,x1,z0,z1,col){z0=Math.max(z0,cam.z+.35);if(z1<=z0)return;quad(P(x0,0,z0),P(x1,0,z0),P(x1,0,z1),P(x0,0,z1),col);}

/* ---------- Game state ---------- */
var game=null,phase="off",ph=0,now=0,scale=1,qaSpeed=1,aim=null,aimed=false,power=0,needleT=0,out=null,plan=null,shotT=0,
    ball={x:0,y:R,z:0,vx:0,vy:0,vz:0,spin:0,ax:1,live:false},bulge=null,after=0,hitstop=0,
    trail=[],bits=[],puffs=[],flash=0,cheer=0,groan=0,leanNow=0,saved=false,dots=[],fade=0,boardText="PLAY GAMES",blink=0,kpHold=false,clang=0;
function setPhase(p){phase=p;ph=0;el.setAttribute("data-phase",p);}

function start(){if(view3)view3.reset();game=C.createShootout(QA&&seedNext!==null?seedNext:undefined);seedNext=null;dots=[];$("fpEnd").classList.remove("show");
  boardText="PLAY GAMES";cheer=groan=0;trail=[];bits=[];puffs=[];hud();newKick(true);}
var seedNext=null;
function newKick(first){if(tooSlow)drop3D("slow");use3D();emit("newkick");out=null;bits=[];cheer=0;groan=0;plan=null;saved=false;kpHold=false;bulge=null;trail=[];aim={x:0,y:GH*.5};aimed=false;needleT=0;power=0;shotT=0;after=0;clang=0;
  ball={x:0,y:R,z:0,vx:0,vy:0,vz:0,spin:0,ax:1,live:false};zoomK=1;look.x=look.y=0;layout();
  cam.x=0;cam.y=eye+(reduce?0:.12);cam.z=-back-(reduce?0:first?2.2:1.1);
  var last=game.kick===5;el.classList.toggle("last",last);
  $("fpShoot").disabled=true;$("fpShoot").textContent="DRAG TO AIM";$("fpNeedle").style.left="0";
  say(last?"Last kick!":"Kick "+game.kick,last?"Make it count.":game.kick===1?"Watch him lean. Drag to aim.":game.kick===3?"Careful. Now he fakes.":"Which way will he dive?",1500);
  boardText=last?"LAST KICK":"PLAY GAMES";whistle();amb(last?.5:.75);
  setPhase("aim");hud();}
function hud(){if(!game)return;$("fpPoints").textContent=game.points;
  var h="";for(var i=0;i<5;i++)h+='<i class="'+(dots[i]||(i===dots.length&&!game.done?"now":""))+'">'+(dots[i]==="hit"?"\u2713":dots[i]==="miss"?"\u2715":i+1)+"</i>";
  $("fpDots").innerHTML=h;$("fpDots").setAttribute("aria-label","Kick "+Math.min(game.kick,5)+" of 5, "+game.goals+" goals");}
var sayTimer=null;
function say(big,line,ms){var c=$("fpCall");c.innerHTML="<b></b><span></span>";c.firstChild.textContent=big;c.lastChild.textContent=line||"";
  c.classList.remove("show");void c.offsetWidth;c.classList.add("show");clearTimeout(sayTimer);if(ms)sayTimer=setTimeout(function(){c.classList.remove("show");},ms/qaSpeed);}

/* ---------- Aim ---------- */
function setAim(x,y){if(phase!=="aim")return;aim.x=clamp(x,-C.AIM.x,C.AIM.x);aim.y=clamp(y,C.AIM.y0,C.AIM.y1);
  if(!aimed){aimed=true;needleT=0;$("fpShoot").disabled=false;$("fpShoot").textContent="SHOOT";$("fpCall").classList.remove("show");}}
var drag=null;
cv.addEventListener("pointerdown",function(e){if(phase==="replay"){e.preventDefault();skipReplay();return;}if(phase!=="aim"||drag||e.button>0)return;e.preventDefault();wake();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false};try{cv.setPointerCapture(e.pointerId);}catch(err){}});
cv.addEventListener("pointermove",function(e){if(!drag||e.pointerId!==drag.id)return;
  if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<7)return;
  drag.moved=true;var m=(GZ-cam.z)/f*T.drag;setAim(aim.x+(e.clientX-drag.x)*m,aim.y-(e.clientY-drag.y)*m);drag.x=e.clientX;drag.y=e.clientY;});
function endDrag(e){if(!drag||e.pointerId!==drag.id)return;
  /* A quick tap on the goal aims right there. */
  if(!drag.moved&&e.type==="pointerup"&&phase==="aim"){var r=cv.getBoundingClientRect(),s=f/(GZ-cam.z),x=(e.clientX-r.left-W/2+look.x)/s+cam.x,y=(hy-look.y-(e.clientY-r.top))/s+cam.y;
    if(Math.abs(x)<HW+.5&&y>-.5&&y<GH+.6){setAim(x,y);tone(660,.06,"triangle",.08);}}
  drag=null;}
["pointerup","pointercancel","lostpointercapture"].forEach(function(t){cv.addEventListener(t,endDrag);});
cv.addEventListener("contextmenu",function(e){e.preventDefault();});
var keys={};
document.addEventListener("keydown",function(e){if(!el.classList.contains("active")||/INPUT|TEXTAREA/.test(e.target.tagName))return;
  if(/^Arrow/.test(e.key)){keys[e.key]=true;e.preventDefault();if(phase==="aim")setAim(aim.x,aim.y);}
  else if((e.key===" "||e.key==="Enter")&&phase==="replay"&&e.target.tagName!=="BUTTON"){e.preventDefault();skipReplay();}
  else if(e.key===" "&&phase==="aim"&&e.target.tagName!=="BUTTON"){e.preventDefault();shoot();}});
document.addEventListener("keyup",function(e){delete keys[e.key];});
$("fpShoot").addEventListener("click",function(){shoot();});

function shoot(){if(phase!=="aim"||!aimed||game.done)return;drag=null;wake();
  out=game.strike(aim,power);$("fpShoot").disabled=true;$("fpCall").classList.remove("show");
  setPhase("runup");amb(out.kick===5?.15:.4);
  /* Save the moment the fifth kick is decided, so closing the page cannot lose it. */
  if(game.done)host.save(game.points);}

/* ---------- Simulation ---------- */
var stepN=0;
function sim(dt){ph+=dt;now+=dt;
  var k;
  if(flash>0)flash=Math.max(0,flash-dt*3);if(shake>0)shake=Math.max(0,shake-dt*2.6);cheer=Math.max(0,cheer-dt*.28);groan=Math.max(0,groan-dt*.6);blink+=dt;
  if(phase==="aim"){
    if(game.tick(dt))tone(170,.05,"sine",.05);
    var sp=dt*1.9;if(keys.ArrowLeft)setAim(aim.x-sp,aim.y);if(keys.ArrowRight)setAim(aim.x+sp,aim.y);if(keys.ArrowUp)setAim(aim.x,aim.y+sp);if(keys.ArrowDown)setAim(aim.x,aim.y-sp);
    if(aimed){needleT+=dt;var per=T.needle-(game.kick-1)*.09,t=(needleT%per)/per;if(!frozen){power=t<.5?t*200:(1-t)*200;}
      $("fpNeedle").style.transform="translateX("+(power/100*barW)+"px)";}
    if(game.kick===5){beat-=dt;if(beat<=0){beat=.95;heart();}}
    k=1-Math.exp(-dt*5.5);var br=reduce?0:Math.sin(now*1.7)*.012;
    cam.z+=(-back-cam.z)*k;cam.y+=(eye+br-cam.y)*k;cam.x+=((reduce?0:Math.sin(now*.9)*.012)-cam.x)*k;
    look.x+=(aim.x*f/(GZ-cam.z)*T.look*(reduce?0:1)-look.x)*(1-Math.exp(-dt*7));}
  else if(phase==="runup"){
    var u=clamp(ph/T.runup,0,1),n=Math.floor(u*3);if(n!==stepN&&u<1){stepN=n;if(n)step();}
    if(!reduce){cam.z=lerp(-back,-back*.66,u*u*(3-2*u));cam.y=eye*lerp(1,.93,u)+Math.abs(Math.sin(u*Math.PI*3))*.05;cam.x=Math.sin(u*Math.PI*3)*.03;look.x*=1-dt*2;look.y=Math.max(0,P(0,R,0).y+look.y-sy0-H*.77)*u*u;}
    if(ph>=T.runup)strikeNow();}
  else if(phase==="flight"||phase==="after"){shotT+=dt;moveBall(dt);chase(dt);
    if(phase==="after"&&ph>T.hold+(out.kick===5?.5:0)){
      if(view3&&!reduce&&replayWorthy(out)&&view3.wantsReplay(state3())){$("fpCall").classList.remove("show");setPhase("replay");}else setPhase("cut");}}
  else if(phase==="replay"){if(!view3||ph>12||view3.replayOver(state3()))setPhase("cut");}
  else if(phase==="cut"){chase(dt);fade=Math.min(1,ph/.16);if(ph>=.18){if(game.done)finish();else newKick(false);}}
  if(phase==="aim"||phase==="runup"||phase==="end")fade=Math.max(0,fade-dt*5);
  var want=(phase==="aim"||phase==="runup")&&game?(game.done||phase==="runup"?(out?out.lean:game.lean):game.lean)==="l"?-1:1:0;
  leanNow+=(want-leanNow)*(1-Math.exp(-dt*9));
  bits.forEach(function(b){b.t+=dt;b.vy-=3.2*dt;b.vx*=1-dt;b.vz*=1-dt;if(b.vy<-1.3)b.vy=-1.3;b.x+=b.vx*dt+Math.sin(b.t*5+b.p)*.4*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;});
  bits=bits.filter(function(b){return b.y>0&&b.t<5;});
  puffs.forEach(function(p){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=6*dt;});puffs=puffs.filter(function(p){return p.t<.7&&p.y>-.05;});
  trail.forEach(function(q){q.t+=dt;});trail=trail.filter(function(q){return q.t<.34;});}
var frozen=false,beat=0,barW=300,met=false;

function strikeNow(){setPhase("flight");emit("strike");shotT=0;stepN=0;met=false;ball.live=false;hitstop=reduce?0:.05;
  var rk=out.zone==="rocket";shake=reduce?0:(rk?1:out.zone==="weak"?.25:.65)*T.shake;flash=rk?1:.4;plan=out.keeper;
  boot(rk?1:out.zone==="weak"?.45:.8);if(navigator.vibrate)navigator.vibrate(rk?45:25);
  ball.ax=out.zone==="weak"?1:-1;
  if(!reduce)for(var i=0;i<14;i++)puffs.push({x:(Math.random()-.5)*.3,y:.03,z:-.05,vx:(Math.random()-.5)*2,vy:1+Math.random()*1.6,vz:Math.random()*1.5-.4,t:0});}

function netDepth(y){return lerp(1.7,.95,clamp(y/GH,0,1));}
function hitNet(x,y,power){emit("net");bulge={x:x,y:y,t:0,a:clamp(power,.12,.6)};netSound(power);}
function result(){var r=out.result;setPhase("after");emit("result");dots.push(r==="goal"?"hit":"miss");hud();say(out.call,out.msg,0);
  if(navigator.vibrate)navigator.vibrate(r==="goal"?[60,40,90]:30);
  if(r==="goal"){cheer=out.kick===5||out.worth===3?1.3:1;boardText="GOAL!";roar(cheer);amb(1);if(!reduce)burst(out.worth===3||out.kick===5?130:70);}
  else{groan=1.3;cheer=0;boardText=r==="saved"?"SAVED!":"SO CLOSE!";ooh(r==="post"?1.2:.9);amb(.7);}}
function moveBall(dt){
  if(!ball.live){var t=Math.min(shotT,out.T),q=C.ballAt(out,t);
    ball.x=q.x;ball.y=q.y;ball.z=q.z;ball.spin+=dt*(out.zone==="rocket"?20:12);dropTrail();
    if(out.result==="saved"&&shotT>=out.tK){release();met=true;gloves();emit("glove");
      if(!out.close&&out.zone!=="strong"){kpHold=true;}else{ball.vz=-.4-Math.random()*.4;ball.vx=(ball.x<0?-1:1)*(1.3+Math.random()*.8);ball.vy=1.5+Math.random();}
      result();}
    else if(shotT>=out.T){release();met=true;
      if(out.frame&&out.result!=="over"){post();clang=1;emit("post");shake=Math.max(shake,reduce?0:.5*T.shake);
        if(out.result==="post"){if(out.frame==="bar"){ball.vy=out.ty>GH?3.4:-2.5;ball.vz*=out.ty>GH?.35:-.07;}else{ball.vx=(out.tx<0?1:-1)*(Math.abs(out.tx)>HW+C.POST?-3:2.6);ball.vz*=Math.abs(out.tx)>HW+C.POST?.5:-.07;}}
        else{if(out.frame==="bar")ball.vy=-2.5;else ball.vx=(out.tx<0?1:-1)*2.2;ball.vz*=.8;}}
      result();}
    return;}
  if(kpHold){var c=holdPoint();ball.x+=(c.x-ball.x)*Math.min(1,dt*14);ball.y+=(c.y-ball.y)*Math.min(1,dt*14);ball.z=C.KZ-.2;return;}
  /* After the result: simple bounce so the ball ends up somewhere believable */
  var n=3,h=dt/n;while(n--){ball.vy-=9.8*h;ball.x+=ball.vx*h;ball.y+=ball.vy*h;ball.z+=ball.vz*h;ball.spin+=h*Math.min(16,Math.hypot(ball.vx,ball.vz)*3);
    if(ball.y<R){ball.y=R;if(ball.vy<-1)emit("bounce");if(ball.vy<-1)thud(Math.min(1,-ball.vy/6));ball.vy=ball.vy<-.6?-ball.vy*.5:0;ball.vx*=.86;ball.vz*=.86;}
    if(out.result==="goal"&&ball.z>GZ){var d=netDepth(ball.y)+.12;
      if(ball.z-GZ>d){if(!bulge)hitNet(ball.x,ball.y,Math.abs(ball.vz)*.035);ball.z=GZ+d;if(ball.vz>1){ball.vx*=.25;ball.vy*=.4;}ball.vz=.1;}
      if(Math.abs(ball.x)>HW-R){ball.x=(ball.x<0?-1:1)*(HW-R);ball.vx*=-.3;}
      if(ball.y>GH-R){ball.y=GH-R;ball.vy=-Math.abs(ball.vy)*.2;}}
    else if(out.result!=="goal"){
      if(ball.z>GZ+4.7&&ball.y<1){ball.z=GZ+4.7;ball.vz*=-.14;thud(1);}
      if(ball.z>GZ+7.5){ball.z=GZ+7.5;ball.vz=0;ball.vx*=.5;}}}
  if(shotT-out.T<.35)dropTrail();}
/* Hand over from the planned path to free flight with the same speed */
function release(){var a=C.ballAt(out,out.T-.02),b=C.ballAt(out,out.T);ball.live=true;ball.vx=(b.x-a.x)/.02;ball.vy=(b.y-a.y)/.02;ball.vz=GZ/out.T;
  if(out.result==="over")ball.vy=Math.max(ball.vy,2.2);}
function dropTrail(){if(!reduce)trail.push({x:ball.x,y:ball.y,z:ball.z,t:0});}
function holdPoint(){var p=C.keeperPose(plan,shotT);if(p.img==="ready")return{x:p.x,y:p.y+.95};return{x:p.x+(p.img==="l"?-.06:.06),y:p.y};}

/* Camera chases the ball: into the net on a goal, past the post on a miss, up close on a save. */
function chase(dt){var g0=out.result==="goal",sv=out.result==="saved";
  /* Wide screens are zoomed in more, so the camera stands further back there. */
  var m=clamp(f0/H/1.02,.85,2.3),stop=GZ-(sv?T.saveStop*m:g0?T.netStop:out.result==="post"?3.1*m:out.result==="over"?2.7*m:1.1*m);
  if(reduce){ /* No swoop. One calm cut to a closer view when the ball arrives. */
    if(met&&!saved){saved=true;cam.z=GZ-(sv||out.result==="post"?4.2:3.2)*m;cam.y=1.15;cam.x=ball.x*.5;look.x=look.y=0;}return;}
  var tz=Math.min(stop,ball.live?stop:Math.max(ball.z-T.followDist*Math.sqrt(m),-back*.66)),k=1-Math.exp(-dt*T.follow);
  cam.z+=(tz-cam.z)*k;
  var tx=ball.x*(g0?.82:.7);if(out.result==="wide"||out.result==="over")tx=ball.x*.95;
  cam.x+=(clamp(tx,-6,6)-cam.x)*k*.8;
  cam.y+=(clamp(.72+ball.y*.42,.75,out.result==="over"?2.7:1.6)-cam.y)*k*.7;
  var s=f/Math.max(.8,ball.z-cam.z),ox=(ball.x-cam.x)*s,oy=hy-(ball.y-cam.y)*s-H*.47,wx=ox*(phase==="after"?.75:.5),wy=clamp(oy,-H*.3,H*.3)*.8;
  /* Never lose the ball: turn as far as it takes to keep it inside the middle of the screen. */
  wx=clamp(wx,ox-W*.3,ox+W*.3);wy=clamp(wy,oy-H*.27,oy+H*.27);
  var kl=1-Math.exp(-dt*T.follow*(phase==="after"?2:1));look.x+=(wx-look.x)*kl;look.y+=(wy-look.y)*kl*.85;
  zoomK+=((phase==="flight"?.93:1)-zoomK)*k;}

function burst(n){var col=["#ffd93d","#00C99C","#6ecbff","#ff5964","#ffffff"];
  for(var i=0;i<n;i++)bits.push({x:(Math.random()-.5)*6,y:.9+Math.random()*3.2,z:GZ-1.4+Math.random()*3.6,vx:(Math.random()-.5)*3,vy:1+Math.random()*2.6,vz:-Math.random()*.8,t:0,p:Math.random()*6,c:col[i%5]});}

/* ---------- Drawing ---------- */
var bgLayer=null;
function drawBackdrop(){var hz=P(0,0,400).y; /* horizon on screen */
  g.fillStyle="#061a3c";g.fillRect(0,0,W,Math.max(0,hz+2));
  if(!ok(ART.bg))return;
  var far=48,k=(far+back)/(far-cam.z)*zoomK,w=Math.max(W*1.75,(hy*.98)/.63*1.6)*k,h=w/1.6,x=W/2-w/2-look.x*.55-cam.x*w*.012+sx0,y=hz+6-h*.635;
  /* Extend the painted night sky upward when the picture ends below the top of a tall phone */
  if(y>0){var s=g.createLinearGradient(0,0,0,y+2);s.addColorStop(0,"#04122e");s.addColorStop(1,"#081a42");g.fillStyle=s;g.fillRect(0,0,W,y+2);}
  x=clamp(x,W-w,0);
  g.drawImage(ART.bg,0,0,1600,650,x,y,w,h*.65);
  /* Camera flashes in the stands */
  if(!reduce){var n=2+Math.round(cheer*16);for(var i=0;i<n;i++){var q=Math.floor(now*7+i*3.7),r1=frac(Math.sin(q*12.9+i*78.2)*43758.5),r2=frac(Math.sin(q*39.3+i*11.1)*24634.6);
    var fx=r1*W,fy=y+h*(.36+r2*.24),z=2+r2*3+cheer*2;g.fillStyle="rgba(255,255,255,.85)";g.beginPath();g.moveTo(fx-z*2,fy);g.lineTo(fx,fy-z*.5);g.lineTo(fx+z*2,fy);g.lineTo(fx,fy+z*.5);g.fill();
    g.beginPath();g.moveTo(fx,fy-z*2);g.lineTo(fx+z*.5,fy);g.lineTo(fx,fy+z*2);g.lineTo(fx-z*.5,fy);g.fill();}}}
function frac(v){return v-Math.floor(v);}

/* Fans behind the goal: small generic figures so the crowd can jump */
var FANS=[];
(function(){var shirts=["#c98a45","#1f8f86","#3c6fb0","#b5523f","#7c8fb5","#d8b04a"],skin=["#e8b98f","#c98d62","#8a5a3b","#f0c9a4"],hair=["#2c1c14","#5a3420","#14141c","#b07a3c"];
  for(var i=0;i<12;i++)for(var up=0;up<3;up++){var c=document.createElement("canvas");c.width=72;c.height=96;var x=c.getContext("2d");
    x.lineWidth=4;x.strokeStyle="#0b1c38";x.lineCap="round";
    var sh=shirts[i%6],sk=skin[(i*3+1)%4];
    [[-1],[1]].forEach(function(s){s=s[0];x.lineWidth=15;x.strokeStyle="#0b1c38";x.beginPath();x.moveTo(36+s*15,60);if(up===1)x.lineTo(36+s*25,22);else if(up===2){x.lineTo(36+s*29,42);x.lineTo(36+s*14,28);}else x.lineTo(36+s*20,86);x.stroke();
      x.lineWidth=10;x.strokeStyle=sh;x.stroke();if(up===1){x.fillStyle=sk;x.beginPath();x.arc(36+s*25,18,6,0,TAU);x.fill();}});
    x.lineWidth=4;x.strokeStyle="#0b1c38";x.fillStyle=sh;x.beginPath();x.moveTo(16,100);x.lineTo(18,62);x.quadraticCurveTo(36,48,54,62);x.lineTo(56,100);x.closePath();x.fill();x.stroke();
    x.fillStyle=sk;x.beginPath();x.arc(36,38,15,0,TAU);x.fill();x.stroke();
    x.fillStyle=hair[(i*5+2)%4];x.beginPath();x.arc(36,35,15,Math.PI*1.02,Math.PI*1.98);x.quadraticCurveTo(36,26,21,35);x.fill();
    x.fillStyle="#0b1c38";x.beginPath();x.arc(31,39,1.8,0,TAU);x.arc(41,39,1.8,0,TAU);x.fill();
    if(up){x.beginPath();x.ellipse(36,46,4,4.5,0,0,TAU);x.fill();}
    x.globalCompositeOperation="source-atop";x.fillStyle="rgba(8,26,66,.38)";x.fillRect(0,0,72,96);
    FANS.push(c);}})();
function drawFans(){for(var row=2;row>=0;row--){var z=GZ+6+row*.9,base=.35+row*.55,s=P(0,0,z),w=.72*s.s,h=.96*s.s;
  /* stand behind each row */
  var a=P(-20,base+.12,z+.3),b=P(20,base-.6,z+.3);g.fillStyle=row===2?"#0a2348":row===1?"#0b284f":"#0c2d58";g.fillRect(0,a.y,W,b.y-a.y+2);
  for(var i=-26;i<=26;i++){var id=(i+40)*7+row*13,x=i*.6+(row%2)*.3+Math.sin(id)*.08,p=P(x,0,z);if(p.x<-w||p.x>W+w)continue;
    var e=reduce?0:cheer,j=e>0?Math.abs(Math.sin(now*(7+id%3)+id))*.28*Math.min(1,e):(game&&game.kick===5&&phase==="aim"&&!reduce?Math.abs(Math.sin(now*3.3))*.07:0),up=cheer>.05?1:groan>.1&&id%5<3?2:0;
    g.drawImage(FANS[(id%12)*3+up],p.x-w/2,P(0,base+j,z).y-h*.82,w,h);}}}
function drawBoards(){var z=GZ+5,cols=["#1d5b9c","#1f9e8c","#1d5b9c","#c2843f"],i,a,b;
  for(i=-7;i<=7;i++){a=P(i*2.6-1.3,.62,z);b=P(i*2.6+1.3,0,z);if(b.x<0||a.x>W)continue;var hot=boardText==="GOAL!"&&!reduce&&Math.floor(blink*6)%2===(i&1);
    g.fillStyle=hot?"#ffd93d":cols[(i+8)%4];g.fillRect(a.x,a.y,b.x-a.x+1,b.y-a.y);g.fillStyle="rgba(255,255,255,.25)";g.fillRect(a.x,a.y,b.x-a.x+1,Math.max(1,(b.y-a.y)*.07));
    if(i%2===0){g.fillStyle=hot?"#17365d":"rgba(255,255,255,.92)";g.font="900 "+(b.y-a.y)*.58+"px ui-rounded,system-ui,sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText(boardText,(a.x+b.x)/2,(a.y+b.y)/2+1,(b.x-a.x)*.86);}}}
var TUFTS=[];(function(){var r=C.rngFrom(11);for(var i=0;i<170;i++)TUFTS.push([(r()-.5)*7,-4.5+r()*16,.03+r()*.045,(r()-.5)*.05]);})();
function drawPitch(){var top=P(0,0,GZ+30).y;g.fillStyle="#3f8f3c";g.fillRect(0,top-3,W,H-top+3);
  var i,z;for(i=-5;i<16;i++){z=i*1.7;ground(-40,40,z,z+1.7,i&1?"#4c9f42":"#3d8c39");}
  var gr=g.createLinearGradient(0,top,0,H);gr.addColorStop(0,"rgba(7,40,60,.42)");gr.addColorStop(.25,"rgba(7,40,60,.05)");gr.addColorStop(.7,"rgba(0,0,0,0)");gr.addColorStop(1,"rgba(3,24,30,.4)");g.fillStyle=gr;g.fillRect(0,top-3,W,H-top+3);
  var L="rgba(240,250,245,.88)",A=3.9,D=3.1;
  ground(-14,14,GZ-.05,GZ+.05,L);ground(-A,A,GZ-D-.05,GZ-D+.05,L);ground(-A-.05,-A+.05,GZ-D,GZ,L);ground(A-.05,A+.05,GZ-D,GZ,L);
  if(vis(0)){var c=P(0,0,0);g.fillStyle=L;g.beginPath();g.ellipse(c.x,c.y,.15*c.s,.15*c.s*Math.min(.5,cam.y/Math.max(.3,-cam.z)),0,0,TAU);g.fill();}
  g.strokeStyle="rgba(24,84,38,.5)";g.beginPath();TUFTS.forEach(function(t){if(t[1]-cam.z<.6)return;var a=P(t[0],0,t[1]);if(a.x<0||a.x>W||a.y>H+20)return;var b=P(t[0]+t[3],t[2],t[1]),m=t[2]*a.s*.35;
    g.moveTo(a.x-m,a.y);g.lineTo(b.x-m*1.6,b.y);g.moveTo(a.x,a.y);g.lineTo(b.x,b.y-1);g.moveTo(a.x+m,a.y);g.lineTo(b.x+m*1.6,b.y);});g.lineWidth=1.6;g.stroke();}

/* Net: a grid that bulges where the ball lands */
function push(x,y){if(!bulge)return 0;var t=bulge.t,d=((x-bulge.x)*(x-bulge.x)+(y-bulge.y)*(y-bulge.y))/.55;
  return bulge.a*Math.exp(-d)*Math.min(1,t/.05)*(.35+.65*Math.exp(-3.2*t)*Math.cos(11*t));}
function drawNet(){var nx=20,ny=10,i,j,p,x,y,sw=reduce?0:Math.sin(now*1.3)*.012;
  g.strokeStyle="rgba(225,240,255,.5)";g.lineWidth=clamp(.011*f/Math.max(1,GZ+1.4-cam.z),.8,3.5);g.beginPath();
  var pt=[];for(j=0;j<=ny;j++){pt[j]=[];for(i=0;i<=nx;i++){x=-HW+i*C.GW/nx;y=j*GH/ny;pt[j][i]=P(x,y,GZ+netDepth(y)+push(x,y)+sw*Math.sin(i));}}
  for(j=0;j<=ny;j++){g.moveTo(pt[j][0].x,pt[j][0].y);for(i=1;i<=nx;i++)g.lineTo(pt[j][i].x,pt[j][i].y);}
  for(i=0;i<=nx;i++){g.moveTo(pt[0][i].x,pt[0][i].y);for(j=1;j<=ny;j++)g.lineTo(pt[j][i].x,pt[j][i].y);}
  var zn=Math.max(GZ,cam.z+.4);if(zn<GZ+.9){
    [-HW,HW].forEach(function(X){for(var j=0;j<=ny;j++){var y=j*GH/ny,a=P(X,y,zn),b=pt[j][X<0?0:nx];g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);}
      for(var q=1;q<5;q++){var a2=P(X,0,Math.max(zn,GZ+1.7*q/5)),b2=P(X,GH,Math.max(zn,GZ+.95*q/5));g.moveTo(a2.x,a2.y);g.lineTo(b2.x,b2.y);}});
    for(i=0;i<=nx;i++){p=P(-HW+i*C.GW/nx,GH,zn);g.moveTo(p.x,p.y);g.lineTo(pt[ny][i].x,pt[ny][i].y);}}
  g.stroke();}
function bar(a,b,w){g.lineCap="round";g.strokeStyle="#17365d";g.lineWidth=w+Math.max(2,w*.28);g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();}
function drawFrame(){if(!vis(GZ))return;var t=clang>0&&!reduce?Math.sin(now*70)*.02*clang:0,x=HW+C.POST,y=GH+C.POST,a=P(-x+t,0,GZ),b=P(-x+t,y,GZ),c=P(x+t,y,GZ),d=P(x+t,0,GZ),w=C.POST*2*a.s;
  bar(a,b,w);bar(b,c,w);bar(c,d,w);
  function path(){g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineTo(c.x,c.y);g.lineTo(d.x,d.y);}
  g.lineJoin="round";path();g.strokeStyle="#ffffff";g.lineWidth=w;g.stroke();
  g.strokeStyle="rgba(120,150,185,.55)";g.lineWidth=w*.28;g.beginPath();g.moveTo(a.x+w*.3,a.y);g.lineTo(b.x+w*.3,b.y+w*.3);g.lineTo(c.x+w*.3,c.y+w*.3);g.lineTo(d.x+w*.3,d.y);g.stroke();}
function drawZones(){if(phase!=="aim")return;var cw=HW*.36,ch=GH*.32,al=aimed?.55:.95;
  [[-1,1],[1,1],[-1,0],[1,0]].forEach(function(q){var top=q[1],x0=q[0]<0?-HW:HW-cw,y1=top?GH:ch,a=P(x0+.04,y1-.04,GZ),b=P(x0+cw-.04,y1-ch+.04,GZ),on=aimed&&C.cornerOf(aim.x,aim.y)===(top?"top":"low")&&(aim.x<0)===(q[0]<0)&&Math.abs(aim.x)<HW&&aim.y<GH;
    var col=top?"255,217,61":"0,221,172";g.globalAlpha=on?1:al;g.fillStyle="rgba("+col+","+(on?.42:.14)+")";g.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    g.strokeStyle="rgb("+col+")";g.lineWidth=on?4:2.5;g.setLineDash(on?[]:[7,5]);g.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);g.setLineDash([]);
    g.font="900 "+Math.max(18,(b.y-a.y)*.5)+"px ui-rounded,system-ui,sans-serif";g.textAlign="center";g.textBaseline="middle";g.lineWidth=5;g.strokeStyle="rgba(7,27,58,.8)";g.lineJoin="round";
    if(!on)g.strokeText(top?"3":"2",(a.x+b.x)/2,(a.y+b.y)/2+1);g.fillStyle="#fff";if(!on)g.fillText(top?"3":"2",(a.x+b.x)/2,(a.y+b.y)/2+1);g.globalAlpha=1;});}
function drawAim(){if(phase!=="aim"&&phase!=="runup")return;var p=P(aim.x,aim.y,GZ),r=clamp(.17*p.s,18,34),pul=reduce?0:Math.sin(now*6)*2;
  g.lineCap="round";[["#17365d",8],["#ffd93d",4]].forEach(function(s){g.strokeStyle=s[0];g.lineWidth=s[1];g.beginPath();g.arc(p.x,p.y,r+pul,0,TAU);
    [[1,0],[-1,0],[0,1],[0,-1]].forEach(function(d){g.moveTo(p.x+d[0]*(r-7),p.y+d[1]*(r-7));g.lineTo(p.x+d[0]*(r+9),p.y+d[1]*(r+9));});g.stroke();});
  g.fillStyle="#fff";g.beginPath();g.arc(p.x,p.y,3.5,0,TAU);g.fill();
  if(!aimed&&!reduce){var h=P(0,.02,0),d=Math.sin(now*2.4)*46;g.fillStyle="rgba(255,255,255,.95)";g.strokeStyle="#17365d";g.lineWidth=3;
    var hx=h.x+d,hyy=(h.y+P(0,0,GZ).y)/2;[-1,1].forEach(function(s){g.beginPath();g.moveTo(h.x+s*88,hyy);g.lineTo(h.x+s*70,hyy-11);g.lineTo(h.x+s*70,hyy+11);g.closePath();g.fill();g.stroke();});
    g.beginPath();g.arc(hx,hyy,15,0,TAU);g.fill();g.stroke();}}

function drawKeeper(){var z=C.KZ;if(z-cam.z<.45)return;var pose,t=shotT;
  if(!plan){var am=Math.abs(leanNow),bob=reduce?0:Math.abs(Math.sin(now*5.7))*.05,wob=reduce?0:Math.sin(now*2.85*2)*.03;
    pose={img:"ready",x:leanNow*.34+wob,y:bob*(am>.5?1:.6),rot:leanNow*.21,sq:1-(reduce?0:Math.sin(now*11.4)*.012)};}
  else pose=C.keeperPose(plan,t);
  if(plan&&phase!=="flight"&&pose.img==="ready"&&!reduce){if(out.result==="goal")pose.sq*=.93;else if(kpHold)pose.y+=Math.abs(Math.sin(now*9))*.1;}
  var p=P(pose.x,pose.y,z),k=C.PX*p.s,sh=C.SHAPES[pose.img],a=sh.anchor;
  /* shadow */
  var mid=pose.img==="ready"?pose.x:pose.x+(pose.img==="l"?.75:-.75),q=P(mid,0,z),wd=pose.img==="ready"?.55:.85;
  g.fillStyle="rgba(4,30,20,.38)";g.beginPath();g.ellipse(q.x,q.y+2,wd*q.s,Math.max(3,.09*q.s),0,0,TAU);g.fill();
  var al=out&&out.result==="goal"&&phase!=="aim"?clamp((z-cam.z-1.25)/.6,0,1):clamp((z-cam.z-.45)/.5,0,1),im=sprite(pose.img,800*k*dpr);if(!im)return fallbackKeeper(p,pose);
  g.globalAlpha=al;g.save();g.translate(p.x,p.y);g.rotate(pose.rot);g.scale(k,k*pose.sq);g.drawImage(im,-a[0],-a[1],800,800);g.restore();g.globalAlpha=1;}
function fallbackKeeper(p){g.fillStyle="#ffc51f";g.beginPath();g.ellipse(p.x,p.y-.8*p.s,.35*p.s,.8*p.s,0,0,TAU);g.fill();}

/* Ball: real black patches turned in 3D, so spin reads at any size */
var PENT=[],EDGE=[];(function(){var q=(1+Math.sqrt(5))/2,v=[],s=[-1,1],i,j;s.forEach(function(a){s.forEach(function(b){v.push([0,a,b*q],[a,b*q,0],[b*q,0,a]);});});
  v=v.map(function(p){var l=Math.hypot(p[0],p[1],p[2]);return[p[0]/l,p[1]/l,p[2]/l];});
  function near(p){return v.filter(function(o){var d=p[0]*o[0]+p[1]*o[1]+p[2]*o[2];return d>.4&&d<.5;});}
  function norm(a){var l=Math.hypot(a[0],a[1],a[2]);return[a[0]/l,a[1]/l,a[2]/l];}
  v.forEach(function(p){var n=near(p),u=norm([n[0][0]-p[0]*.447,n[0][1]-p[1]*.447,n[0][2]-p[2]*.447]),w=[p[1]*u[2]-p[2]*u[1],p[2]*u[0]-p[0]*u[2],p[0]*u[1]-p[1]*u[0]];
    n=n.map(function(o){return{o:o,a:Math.atan2(o[0]*w[0]+o[1]*w[1]+o[2]*w[2],o[0]*u[0]+o[1]*u[1]+o[2]*u[2])};}).sort(function(a,b){return a.a-b.a;});
    PENT.push(n.map(function(o){return norm([lerp(p[0],o.o[0],.33),lerp(p[1],o.o[1],.33),lerp(p[2],o.o[2],.33)]);}));});
  for(i=0;i<12;i++)for(j=i+1;j<12;j++){var d=v[i][0]*v[j][0]+v[i][1]*v[j][1]+v[i][2]*v[j][2];if(d>.4&&d<.5)EDGE.push([norm([lerp(v[i][0],v[j][0],.33),lerp(v[i][1],v[j][1],.33),lerp(v[i][2],v[j][2],.33)]),norm([lerp(v[j][0],v[i][0],.33),lerp(v[j][1],v[i][1],.33),lerp(v[j][2],v[i][2],.33)])]);}})();
function drawBall(){if(ball.z-cam.z<.35)return;var gs=P(ball.x,0,ball.z);
  if(ball.z<GZ+4.8){var sq=clamp(1-ball.y*.18,.35,1);g.fillStyle="rgba(4,30,20,"+.42*sq+")";g.beginPath();g.ellipse(gs.x+R*.25*gs.s,gs.y,R*1.15*gs.s,Math.max(2,R*.34*gs.s),0,0,TAU);g.fill();}
  var tp=[];if(phase==="flight")trail.forEach(function(q){if(q.z-cam.z<.5)return;var p=P(q.x,q.y,q.z);tp.push([p.x,p.y,R*p.s*.75*(1-q.t/.34)]);});
  if(tp.length>2){var n=tp.length,L=[],Q=[];for(var i=0;i<n;i++){var a0=tp[Math.max(0,i-1)],a1=tp[Math.min(n-1,i+1)],dx=a1[0]-a0[0],dy=a1[1]-a0[1],l=Math.hypot(dx,dy)||1;L.push([tp[i][0]-dy/l*tp[i][2],tp[i][1]+dx/l*tp[i][2]]);Q.push([tp[i][0]+dy/l*tp[i][2],tp[i][1]-dx/l*tp[i][2]]);}
    var rk=out&&out.zone==="rocket",c1=rk?"0,235,185":"255,255,255",gt=g.createLinearGradient(tp[0][0],tp[0][1],tp[n-1][0],tp[n-1][1]+.1);gt.addColorStop(0,"rgba("+c1+",0)");gt.addColorStop(1,"rgba("+c1+","+(rk?.6:.36)+")");
    g.fillStyle=gt;g.beginPath();L.forEach(function(q,i){g[i?"lineTo":"moveTo"](q[0],q[1]);});Q.reverse().forEach(function(q){g.lineTo(q[0],q[1]);});g.closePath();g.fill();}
  var p=P(ball.x,ball.y,ball.z),r=R*p.s,c=Math.cos(ball.spin*ball.ax+.5),s=Math.sin(ball.spin*ball.ax+.5);
  if(r<2)r=2;
  function rot(v){var y=v[1]*c-v[2]*s,z=v[1]*s+v[2]*c,x=v[0]*.955+z*.296;z=-v[0]*.296+z*.955;return[x,y,z];}
  g.save();g.beginPath();g.arc(p.x,p.y,r,0,TAU);g.fillStyle="#fbfdff";g.fill();g.clip();
  g.strokeStyle="#5b6b80";g.lineWidth=Math.max(.8,r*.045);g.beginPath();EDGE.forEach(function(e){var a=rot(e[0]),b=rot(e[1]);if(a[2]>.05||b[2]>.05)return;g.moveTo(p.x+a[0]*r,p.y-a[1]*r);g.lineTo(p.x+b[0]*r,p.y-b[1]*r);});g.stroke();
  g.fillStyle="#1b2433";PENT.forEach(function(q){var v=q.map(rot),z=0;v.forEach(function(o){z+=o[2];});if(z>.6)return;g.beginPath();v.forEach(function(o,i){var l=o[2]>0?1/Math.max(.001,Math.hypot(o[0],o[1])):1;g[i?"lineTo":"moveTo"](p.x+o[0]*l*r,p.y-o[1]*l*r);});g.closePath();g.fill();});
  if(r>9){var gd=g.createRadialGradient(p.x-r*.35,p.y-r*.45,r*.2,p.x,p.y,r*1.05);gd.addColorStop(0,"rgba(255,255,255,.35)");gd.addColorStop(.55,"rgba(255,255,255,0)");gd.addColorStop(1,"rgba(20,50,95,.5)");g.fillStyle=gd;g.fillRect(p.x-r,p.y-r,r*2,r*2);}
  g.restore();g.strokeStyle="#17273f";g.lineWidth=Math.max(1.2,r*.075);g.beginPath();g.arc(p.x,p.y,r,0,TAU);g.stroke();
  if(flash>0&&phase==="flight"&&!reduce){g.strokeStyle=out.zone==="rocket"?"rgba(0,235,185,"+flash+")":"rgba(255,255,255,"+flash*.8+")";g.lineWidth=6*flash;g.beginPath();g.arc(p.x,p.y,r*(1.3+(1-flash)*2.2),0,TAU);g.stroke();}}

/* Your boot, swinging through the ball */
function drawBoot(){var t=phase==="runup"?ph-T.runup:phase==="flight"?shotT+.0001:9;if(t<-.2||t>.26||reduce)return;
  var u=t<0?(t+.2)/.2:1+t/.26,a={x:.62,y:.42,z:-.75},b={x:.1,y:.1,z:-.3},c={x:-.28,y:.75,z:.35},k,q;
  if(u<1){k=u*u;q={x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,Math.sin(u*Math.PI/2)),z:lerp(a.z,b.z,k)};}else{k=u-1;q={x:lerp(b.x,c.x,k),y:lerp(b.y,c.y,k*k),z:lerp(b.z,c.z,k)};}
  if(q.z-cam.z<.3)return;var p=P(q.x,q.y,q.z),s=p.s*.0029,turn=lerp(.28,-.5,clamp(u/2,0,1)),knee={x:p.x+Math.min(W*.45,300)*(u<1?1:lerp(1,.5,u-1)),y:H+110};
  g.lineCap="round";g.lineJoin="round";
  /* leg: sock and hoops, from the knee off screen to the ankle */
  var dx=knee.x-p.x,dy=knee.y-p.y,l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l,w0=21*s,w1=46*s;
  g.beginPath();g.moveTo(p.x+nx*w0,p.y+ny*w0);g.lineTo(knee.x+nx*w1,knee.y+ny*w1);g.lineTo(knee.x-nx*w1,knee.y-ny*w1);g.lineTo(p.x-nx*w0,p.y-ny*w0);g.closePath();
  g.fillStyle="#0c7f8f";g.fill();g.strokeStyle="#10233f";g.lineWidth=5*s;g.stroke();
  [.16,.26].forEach(function(m){var X=p.x+dx*m,Y=p.y+dy*m,w=lerp(w0,w1,m)-2*s;g.strokeStyle="#fff";g.lineCap="butt";g.lineWidth=13*s;g.beginPath();g.moveTo(X+nx*w,Y+ny*w);g.lineTo(X-nx*w,Y-ny*w);g.stroke();});
  g.save();g.translate(p.x,p.y);g.rotate(turn);g.scale(s,s);g.lineJoin="round";g.strokeStyle="#10233f";g.lineWidth=5;
  /* sole edge, upper, toe cap, stripe, heel tab */
  g.fillStyle="#eef4fb";g.beginPath();g.moveTo(-30,14);g.bezierCurveTo(-38,-30,-34,-74,-6,-86);g.bezierCurveTo(24,-84,38,-34,32,14);g.quadraticCurveTo(0,32,-30,14);g.fill();g.stroke();
  g.fillStyle="#ff7a1a";g.beginPath();g.moveTo(-25,8);g.bezierCurveTo(-32,-30,-28,-66,-5,-76);g.bezierCurveTo(19,-74,31,-32,27,8);g.quadraticCurveTo(0,24,-25,8);g.fill();
  g.fillStyle="#ffb066";g.beginPath();g.ellipse(-6,-58,13,12,-.2,0,TAU);g.fill();
  g.strokeStyle="#fff";g.lineWidth=5;g.lineCap="round";g.beginPath();g.moveTo(-14,-34);g.lineTo(14,-38);g.moveTo(-15,-20);g.lineTo(16,-24);g.stroke();
  g.fillStyle="#17365d";g.beginPath();g.ellipse(1,4,22,14,0,0,TAU);g.fill();g.strokeStyle="#10233f";g.lineWidth=4;g.stroke();g.restore();}
function drawBits(){bits.forEach(function(b){if(b.z-cam.z<1.1)return;var p=P(b.x,b.y,b.z),w=.075*p.s,h=w*1.5*Math.abs(Math.cos(b.t*7+b.p));if(p.x<-w||p.x>W+w)return;g.fillStyle=b.c;g.fillRect(p.x-w/2,p.y-h/2,w,Math.max(1,h));});
  g.fillStyle="#2f7a34";puffs.forEach(function(q){if(q.z-cam.z<.3)return;var p=P(q.x,q.y,q.z),w=.03*p.s;g.fillRect(p.x-w/2,p.y-w/2,w,w*1.4);});}
function own(l){return !!view3&&view3.owns(l);}
function render(){f=f0*zoomK;
  sx0=shake>0?Math.sin(now*83)*9*shake:0;sy0=shake>0?Math.cos(now*97)*7*shake:0;
  if(phase==="off"||!game)return;
  var free=false;if(view3){try{view3.frame(state3(),drawDt);}catch(e){broke3D(e);}drawDt=0;events.length=0;if(view3)free=view3.freeCamera();}
  /* Behind the 3D picture */
  g=g0;g.setTransform(dpr,0,0,dpr,0,0);
  if(free){if(!own("stadium")){g.fillStyle="#0d2350";g.fillRect(0,0,W,H);}}
  else{if(!own("pitch"))drawPitch();if(!own("stadium")){drawBackdrop();drawFans();drawBoards();}}
  /* In front of it. Without 3D this is the same canvas, so the drawing order is the same as always. */
  if(view3){g=over.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);}
  if(!free){
    var inNet=ball.z>GZ+.05,behindKeeper=ball.z>C.KZ+.02,b2=!own("ball"),g2=!own("goal");
    if(b2&&inNet&&out&&out.result!=="goal")drawBall();
    if(g2)drawNet();if(b2&&inNet&&out&&out.result==="goal")drawBall();
    if(b2&&!inNet&&behindKeeper)drawBall();
    if(g2&&cam.z<GZ-.3)drawFrame();drawZones();if(!own("keeper"))drawKeeper();if(b2&&!behindKeeper)drawBall();
    drawAim();if(!own("bits"))drawBits();if(!own("boot"))drawBoot();}
  if(fade>0){g.fillStyle="rgba(5,20,46,"+fade+")";g.fillRect(0,0,W,H);}}

/* ---------- 3D picture ----------
   Only with ?view=3d in the address while it is being built. The rules, aim, words, saving and sound do not change.
   ?parts=keeper,ball picks the part files to load from assets/pk3d. No parts means the gray box.
   graybox can be mixed in too: ?parts=graybox,director
   If the engine cannot load, cannot start, stops or is too slow, the 2D picture carries on and the shootout is safe. */
var view3=null,over=null,gl3=null,ready3=false,tooSlow=false,slow3=0,why2D="off",events=[],drawDt=0,box3={};
var WANT3=/[?&]view=3d(&|$)/.test(location.search),PARTS3=((/[?&]parts=([a-z0-9,-]+)/.exec(location.search)||[])[1]||"").split(",").filter(function(p){return /^[a-z0-9-]+$/.test(p);});
function emit(n){if(view3&&events.length<40)events.push(n);}
/* Replays: goals, close saves and the last kick */
function replayWorthy(o){return o.result==="goal"||(o.result==="saved"&&o.close)||o.kick===5;}
function skipReplay(){if(view3)view3.skip();setPhase("cut");}
function load3D(){var gray=!PARTS3.length||PARTS3.indexOf("graybox")>=0,list=["engine","style","view"].concat(PARTS3.filter(function(p){return p!=="graybox";})),i=0;why2D="loading";
  (function next(){if(i>=list.length){try{if(gray)window.PK3D.grayBox();ready3=true;if(phase==="aim")use3D();}catch(e){broke3D(e);}return;}
    var s=document.createElement("script");s.src="assets/pk3d/"+list[i++]+".js";s.onload=next;s.onerror=function(){why2D="could not load "+s.getAttribute("src");};document.head.appendChild(s);})();}
function layer(){var c=document.createElement("canvas");c.setAttribute("aria-hidden","true");c.style.cssText="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;border:0;border-radius:0;background:none;box-shadow:none";return c;}
function use3D(){if(view3||!ready3||!W)return;
  try{gl3=layer();over=layer();cv.after(gl3,over);view3=window.PK3D.create({canvas:gl3,reduce:reduce,tune:T,onLost:function(){drop3D("lost");}});why2D="";sharp();}
  catch(e){broke3D(e);}}
/* A bug or a missing feature in the 3D picture never stops the kick. It is logged so the checks can see it. */
function broke3D(e){console.error("3D picture stopped: "+(e&&e.message));drop3D("stopped");}
function drop3D(why){var v=view3;view3=null;ready3=false;tooSlow=false;why2D=why;if(v)try{v.dispose();}catch(e){}if(gl3)gl3.remove();if(over)over.remove();gl3=over=null;g=g0;events.length=0;}
/* What a part may read. A fresh copy of the moving bits each frame, so no part can change the game. */
function state3(){var s=box3,c=s.cam=s.cam||{},b=s.ball=s.ball||{},a=s.aim=s.aim||{};
  s.phase=phase;s.ph=ph;s.now=now;s.kick=out?out.kick:game.kick;s.last=s.kick===5;s.shotT=shotT;s.out=out&&Object.freeze(out);s.plan=plan&&Object.freeze(plan);s.lean=leanNow;
  b.x=ball.x;b.y=ball.y;b.z=ball.z;b.spin=ball.spin;b.ax=ball.ax;b.live=ball.live;s.held=kpHold;a.x=aim.x;a.y=aim.y;s.aimed=aimed;s.power=power;
  s.net=bulge?{x:bulge.x,y:bulge.y,a:bulge.a,t:bulge.t}:null;s.cheer=cheer;s.groan=groan;s.clang=clang;s.flash=flash;s.shake=shake;s.boardText=boardText;s.reduce=reduce;s.events=events;
  s.W=W;s.H=H;s.dpr=dpr;c.x=cam.x;c.y=cam.y;c.z=cam.z;c.f=f;c.ox=sx0-look.x;c.oy=sy0-look.y;c.hy=hy;return s;}
if(WANT3)load3D();

/* ---------- Loop ---------- */
var raf=null,last=0,slowFrames=0,frames=0,fpsT=0,fps=0,worst=0;
function loop(t){raf=requestAnimationFrame(loop);var real=(t-last)/1000;last=t;if(real<=0)return;
  frames++;fpsT+=real;if(real>worst&&frames>2)worst=real;if(fpsT>=1){fps=frames/fpsT;frames=0;fpsT=0;
    /* Slow device: draw fewer pixels before anything else gives */
    if(fps<48){if(++slowFrames>=2&&maxDpr>1){maxDpr=maxDpr>1.5?1.5:1;slowFrames=0;if(view3)sharp();else resize();}}else slowFrames=0;
    /* Still under 24 for four seconds at the lowest setting: go back to 2D at the next kick */
    if(view3&&!QA){slow3=fps<24&&maxDpr===1?slow3+1:0;if(slow3>=4){tooSlow=true;slow3=0;}}}
  var dt=Math.min(.05,real)*qaSpeed;
  if(hitstop>0){hitstop-=dt;render();return;}
  scale=1;if(phase==="flight"&&!reduce&&shotT>out.T*.62)scale=T.slow;else if(phase==="after"&&ph<.22&&!reduce)scale=lerp(T.slow,1,ph/.22);
  dt*=scale;drawDt+=dt;if(bulge)bulge.t+=dt;if(clang>0)clang=Math.max(0,clang-dt*1.6);
  while(dt>0){var d=Math.min(dt,.02);sim(d);dt-=d;}
  render();}
function finish(){setPhase("end");emit("end");fade=1;ball={x:0,y:R,z:0,spin:0,ax:1,live:false};plan=null;cam.x=0;cam.y=eye;cam.z=-back;look.x=look.y=0;zoomK=1;aim={x:0,y:1};
  var won=game.goals>=3;$("fpStars").innerHTML=host.starRow(game.stars());$("fpEndLine").textContent=won?"You won the shootout!":"Good try. Read the goalie and go again!";
  $("fpEndGoals").textContent=game.goals+" / 5";$("fpEndPoints").textContent=game.points;$("fpEndBest").textContent=host.best();
  $("fpCall").classList.remove("show");$("fpEnd").classList.add("show");$("fpAgain").focus({preventScroll:true});
  if(won){cheer=1.6;if(!reduce)burst(120);roar(1.1);}fanfare(game.stars());amb(.8);}
$("fpAgain").addEventListener("click",function(){start();});

/* ---------- Sound: all made in code ---------- */
var ac=null,master=null,noiseBuf=null,ambG=null;
function live(){return host&&host.soundOn();}
function wake(){if(!live())return false;try{ac=host.audio();if(!ac)return false;if(ac.state!=="running")ac.resume();
  if(!master||master.context!==ac)build(ac);return true;}catch(e){return false;}}
function build(a){master=a.createDynamicsCompressor();master.threshold.value=-18;master.ratio.value=14;master.attack.value=.002;var gn=a.createGain();gn.gain.value=.6;master.connect(gn);gn.connect(a.destination);
  noiseBuf=a.createBuffer(1,a.sampleRate*2,a.sampleRate);var d=noiseBuf.getChannelData(0),b=0;for(var i=0;i<d.length;i++){var w=Math.random()*2-1;b=.97*b+.03*w;d[i]=w*.35+b*3;}
  ambG=null;}
function env(gain,t,a,peak,d){gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(peak,t+a);gain.gain.exponentialRampToValueAtTime(.0001,t+a+d);}
function noise(type,fr,q,peak,a,d,when,to){if(!master)return;var t=ac.currentTime+(when||0),s=ac.createBufferSource(),fl=ac.createBiquadFilter(),gn=ac.createGain();s.buffer=noiseBuf;s.loop=true;
  fl.type=type;fl.frequency.setValueAtTime(fr,t);if(to)fl.frequency.exponentialRampToValueAtTime(to,t+a+d);fl.Q.value=q;env(gn,t,a,peak,d);s.connect(fl);fl.connect(gn);gn.connect(master);s.start(t,Math.random());s.stop(t+a+d+.05);}
function tone(fr,d,type,peak,when,to){if(!wake())return;var t=ac.currentTime+(when||0),o=ac.createOscillator(),gn=ac.createGain();o.type=type;o.frequency.setValueAtTime(fr,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);
  env(gn,t,.004,peak,d);o.connect(gn);gn.connect(master);o.start(t);o.stop(t+d+.05);}
function amb(level){if(!wake())return;var t=ac.currentTime;
  if(!ambG){ambG=ac.createGain();ambG.gain.value=.0001;ambG.connect(master);
    [[340,.7,.34],[760,.9,.2],[1500,.8,.07]].forEach(function(v,i){var s=ac.createBufferSource(),fl=ac.createBiquadFilter(),gn=ac.createGain(),o=ac.createOscillator(),og=ac.createGain();s.buffer=noiseBuf;s.loop=true;fl.type="bandpass";fl.frequency.value=v[0];fl.Q.value=v[1];gn.gain.value=v[2];
      o.frequency.value=.13+.09*i;og.gain.value=v[2]*.35;o.connect(og);og.connect(gn.gain);s.connect(fl);fl.connect(gn);gn.connect(ambG);s.start(0,i*.5);o.start();});}
  ambG.gain.cancelScheduledValues(t);ambG.gain.setTargetAtTime(Math.max(.0001,level*.8),t,.35);}
function hush(){if(ambG&&ac){ambG.gain.cancelScheduledValues(ac.currentTime);ambG.gain.setTargetAtTime(.0001,ac.currentTime,.08);}}
/* A crowd voice: many detuned singers through two vowel shapes */
function voices(f0v,to,d,peak,n){if(!wake())return;var t=ac.currentTime,g1=ac.createGain(),i;env(g1,t,.12,peak,d);g1.connect(master);
  [[620,4],[1080,6]].forEach(function(v){var fl=ac.createBiquadFilter();fl.type="bandpass";fl.frequency.value=v[0];fl.Q.value=v[1];fl.connect(g1);
    for(i=0;i<n;i++){var o=ac.createOscillator(),m=1+(Math.random()-.5)*.35,s=Math.random()*.1;o.type="sawtooth";o.frequency.setValueAtTime(f0v*m,t);o.frequency.linearRampToValueAtTime(to*m,t+d*.8);var gn=ac.createGain();gn.gain.value=1/n;o.connect(gn);gn.connect(fl);o.start(t+s);o.stop(t+d+.3);}});}
function boot(k){tone(150,.16,"sine",.75*k,0,46);if(master&&live()){noise("lowpass",900,.7,1.1*k,.002,.07);noise("highpass",2500,.7,.22*k,.001,.03);}}
function netSound(k){if(!wake())return;noise("highpass",3000,.8,.3,.01,.34,0,6500);noise("bandpass",1500,1.2,.3,.005,.2,.05,700);tone(90,.12,"sine",.25,0,50);}
function post(){[523,1187,1874,2710,3560].forEach(function(v,i){tone(v,.9/(1+i*.45),i?"sine":"triangle",.42/(1+i*.7));});if(master&&live())noise("highpass",4000,.7,.35,.001,.03);}
function gloves(){tone(210,.09,"sine",.55,0,90);if(master&&live())noise("bandpass",1100,1,.75,.001,.07);}
function thud(k){tone(110,.07,"sine",.2*k,0,60);}
function step(){tone(85,.06,"sine",.3,0,50);if(master&&live())noise("bandpass",700,.8,.2,.002,.05);}
function heart(){tone(62,.13,"sine",.55,0,42);tone(56,.16,"sine",.42,.2,38);}
function whistle(){[0,.16].forEach(function(w,i){tone(2350,i?.26:.09,"sine",.09,w,2380);tone(2520,i?.26:.09,"sine",.07,w,2500);});}
function roar(k){if(!wake())return;noise("bandpass",620,.5,3.6*k,.12,2.6,0,900);noise("bandpass",1700,.6,1.6*k,.18,2.2);voices(210,290,2,2.6*k,8);for(var i=0;i<16;i++)noise("bandpass",1400+Math.random()*900,1.5,.7,.001,.035,.35+Math.random()*1.5);}
function ooh(k){if(!wake())return;voices(250,165,1.2,2.2*k,7);noise("bandpass",480,.7,1.8*k,.1,1.2,0,330);}
function fanfare(n){[523,659,784,1046].slice(0,n+1).forEach(function(v,i){tone(v,.3,"triangle",.22,i*.13);});}

/* ---------- Tuning panel: add ?tune=1 to the address, or hold the points badge for a second ---------- */
var tuneOn=/[?&]tune=1/.test(location.search),holdT=null;
function showTune(){$("fpTuneBtn").hidden=false;}
if(tuneOn)showTune();
["pointerdown"].forEach(function(t){$("fpBadge").addEventListener(t,function(){clearTimeout(holdT);holdT=setTimeout(function(){showTune();togglePanel(true);},1000);});});
["pointerup","pointerleave","pointercancel"].forEach(function(t){$("fpBadge").addEventListener(t,function(){clearTimeout(holdT);});});
$("fpBadge").addEventListener("contextmenu",function(e){e.preventDefault();});
function togglePanel(on){$("fpTune").classList.toggle("show",on);}
$("fpTuneBtn").addEventListener("click",function(){togglePanel(!$("fpTune").classList.contains("show"));});
$("fpTuneClose").addEventListener("click",function(){togglePanel(false);});
KNOBS.forEach(function(k){var l=document.createElement("label"),s=document.createElement("span"),o=document.createElement("output"),i=document.createElement("input");
  s.textContent=k[1];o.textContent=k[5];i.type="range";i.min=k[2];i.max=k[3];i.step=k[4];i.value=k[5];i.id="fpk-"+k[0];
  i.addEventListener("input",function(){T[k[0]]=+i.value;o.textContent=i.value;layout();});l.appendChild(s);l.appendChild(o);l.appendChild(i);$("fpKnobs").appendChild(l);});
function choices(){return"Penalty First Person choices\n"+KNOBS.map(function(k){return k[0]+": "+T[k[0]]+(T[k[0]]!==k[5]?"  (was "+k[5]+")":"");}).join("\n");}
$("fpCopy").addEventListener("click",function(){var t=choices(),b=$("fpCopy"),box=$("fpCopyText");
  function done(){b.textContent="Copied";setTimeout(function(){b.textContent="Copy my choices";},1500);}
  function manual(){box.hidden=false;box.value=t;box.focus();box.select();try{if(document.execCommand("copy"))done();}catch(e){}}
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(done,manual);else manual();});
$("fpTuneReset").addEventListener("click",function(){KNOBS.forEach(function(k){T[k[0]]=k[5];var i=$("fpk-"+k[0]);i.value=k[5];i.previousSibling.textContent=k[5];});layout();});

/* ---------- Open and close ---------- */
function open(){el.classList.add("active");document.documentElement.classList.add("fp-lock");wake();resize();barW=$("fpBar").clientWidth-8;start();
  if(!raf){last=performance.now();raf=requestAnimationFrame(loop);}}
function close(){if(!el.classList.contains("active"))return;el.classList.remove("active");document.documentElement.classList.remove("fp-lock");
  if(raf)cancelAnimationFrame(raf);raf=null;clearTimeout(sayTimer);hush();drag=null;keys={};togglePanel(false);setPhase("off");}
window.addEventListener("resize",function(){if(el.classList.contains("active")){resize();barW=$("fpBar").clientWidth-8;}});
document.addEventListener("visibilitychange",function(){if(!el.classList.contains("active"))return;if(document.hidden)hush();else{last=performance.now();amb(.6);}});
window.FirstPerson={mount:function(h){host=h;},open:open,close:close};
if(QA)window.__fp={state:function(){return{phase:phase,ph:ph,kick:game&&game.kick,points:game&&game.points,goals:game&&game.goals,done:!!(game&&game.done),lean:game&&game.lean,out:out,ball:{x:ball.x,y:ball.y,z:ball.z},cam:{x:cam.x,y:cam.y,z:cam.z},shotT:shotT,power:power,aim:aim,eye:eye,back:back,dpr:dpr,fps:fps,worst:worst,bulge:!!bulge,view:view3?"3d":"2d",why2D:why2D};},
  view:function(){return view3;},drop3D:drop3D,
  seed:function(n){seedNext=n;},speed:function(n){qaSpeed=n;},setPower:function(v){frozen=v!==null;if(v!==null)power=v;},setAim:setAim,tune:T,
  force:function(fn){var s=game.strike;game.strike=function(a,p){for(var i=0;i<4000;i++){var o=C.decide(a,p,game.kick,game.lean,Math.random);if(fn(o))break;}
    game.strike=s;if(o.result==="goal"){game.goals++;game.points+=o.worth;}game.log.push(o);game.kick++;if(game.kick>5)game.done=true;return o;};},
  resetFps:function(){worst=0;frames=0;fpsT=0;},screen:function(x,y,z){return P(x,y,z);}};
})();
