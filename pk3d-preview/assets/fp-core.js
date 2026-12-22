/* Penalty Kick First Person: rules only. No drawing, no sound, no storage.
   The game screen and scripts/autopilot.js both load this file, so tests play the real rules.
   Units are metres and seconds. x is right, y is up, z runs from the ball (0) to the goal line (GZ).
   A save happens only when the ball touches the goalie you can see: the same pose drives the picture and the rule. */
(function(root,make){if(typeof module==="object"&&module.exports)module.exports=make();else root.FPCore=make();})(this,function(){
"use strict";
var GW=4.9,HW=GW/2,GH=2.3,GZ=8.5,R=.13,POST=.06,KZ=GZ-.25;
var PX=1.8/631;                 /* sprite pixels to metres: the ready goalie stands 1.8 m tall */
var AIM={x:HW+.22,y0:R,y1:GH+.18};
var STARS=[10,6];               /* same cuts as Classic */
var ZONES={
  weak:  {T:1.25,arc:.30,scatter:.04,reach:1},
  good:  {T:.80, arc:.30,scatter:.06,reach:.92},
  rocket:{T:.52, arc:.10,scatter:.045,reach:.74},
  strong:{T:.58, arc:.14,scatter:.15,reach:.85},
  over:  {T:.66, arc:.20,scatter:.12,reach:.85}};
var HONEST=[.9,.8,.65,.5,.4],READS=[.08,.16,.24,.32,.4],STAYS=[.06,.08,.1,.12,.14];

/* Small seeded random (mulberry32) so any shootout can be replayed. */
function rngFrom(seed){var a=seed>>>0;return function(){a=(a+0x6D2B79F5)|0;var t=Math.imul(a^(a>>>15),1|a);
  t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function lerp(a,b,t){return a+(b-a)*t;}
function powerZone(p){return p<30?"weak":p<60?"good":p<78?"rocket":p<90?"strong":"over";}
/* Corner boxes use the Classic cuts: outer 18 percent wide, top or bottom 32 percent high. */
function cornerOf(x,y){var side=Math.abs(x)>HW*.64;return side&&y>GH*.68?"top":side&&y<GH*.32?"low":null;}

/* ---------- Goalie shapes, measured on the committed sprites (800 px square) ---------- */
var SHAPES={
  ready:{anchor:[400,736],circles:[[143,435,58],[660,440,58],[451,215,92],[425,400,112],[395,540,85],[262,650,45],[505,625,45]]},
  l:{anchor:[127,342],feet:[655,545],circles:[[127,342,66],[585,332,50],[300,290,85],[395,400,95],[500,470,70],[600,520,45],[665,560,45]]},
  r:{anchor:[667,302],feet:[185,585],circles:[[667,302,66],[492,170,60],[500,300,85],[410,410,95],[310,470,70],[215,545,45],[190,610,45]]}};
["l","r"].forEach(function(k){var s=SHAPES[k],dx=s.feet[0]-s.anchor[0],dy=s.feet[1]-s.anchor[1];
  s.len=Math.hypot(dx,dy)*PX;s.slope=Math.atan2(dy,Math.abs(dx));});

/* Where the goalie is at time t after the kick. Returns the sprite, its anchor in the world and a clockwise turn. */
function keeperPose(plan,t){
  if(!plan)return{img:"ready",x:0,y:0,rot:0,sq:1};
  var u=clamp((t-plan.start)/plan.dur,0,1),d=plan.dir;
  if(d===0){var st=Math.sin(u*Math.PI/2),down=clamp((t-plan.start-plan.dur-.2)/.25,0,1);
    return{img:"ready",x:plan.hx*st,y:Math.max(0,plan.hy-1.35)*Math.sin(u*Math.PI*.6)*(1-down*down),rot:0,sq:plan.hy<.7?1-.22*st:1};}
  if(u<.2){var c=u/.2;return{img:"ready",x:d*.3*c,y:0,rot:d*lerp(.18,.42,c),sq:1-.1*c};}
  var side=d<0?"l":"r",s=SHAPES[side],e=Math.sin((u-.2)/.8*Math.PI/2);
  var hx=lerp(d*.8,plan.hx,e),hy=lerp(1.15,plan.hy,e);
  var foot=Math.max(.24,plan.hy*.42),tilt=Math.asin(clamp((plan.hy-foot)/s.len,-.4,.95));
  tilt=lerp(tilt+.45,tilt,e);
  var land=clamp((t-plan.start-plan.dur-.05)/.34,0,1);land*=land;
  hy=lerp(hy,Math.min(hy,.32),land);tilt=lerp(tilt,.05,land);
  return{img:side,x:hx,y:hy,rot:-d*(tilt-s.slope),sq:1};}
function poseCircles(pose){var s=SHAPES[pose.img],c=Math.cos(pose.rot),n=Math.sin(pose.rot);
  return s.circles.map(function(q,i){var dx=(q[0]-s.anchor[0])*PX,dy=(q[1]-s.anchor[1])*PX*pose.sq;
    return{x:pose.x+dx*c-dy*n,y:pose.y-(dx*n+dy*c),r:q[2]*PX,glove:i<2};});}

/* Ball path to the goal line. t can run a little past T. */
function ballAt(o,t){var s=t/o.T;return{x:o.tx*s+o.curve*Math.sin(Math.PI*Math.min(1,s)),
  y:Math.max(R,R+(o.ty-R)*s+o.arc*4*s*(1-s)),z:GZ*s};}

/* ---------- One kick ---------- */
function decide(aim,power,kick,lean,rnd){
  var zone=powerZone(power),Z=ZONES[zone],k=kick-1;
  var o={zone:zone,T:Z.T,arc:Z.arc,lean:lean,kick:kick,aim:{x:aim.x,y:aim.y}};
  o.tx=aim.x+(rnd()*2-1)*Z.scatter;o.ty=Math.max(R,aim.y+(rnd()*2-1)*Z.scatter);
  if(zone==="over")o.ty+=.75+rnd()*2.2;
  else if(zone==="strong"&&aim.y>GH*.6)o.ty+=rnd()*.28;
  o.curve=(rnd()*2-1)*(zone==="good"?.22:.07);
  o.tK=o.T*KZ/GZ;
  var at=ballAt(o,o.tK),side=at.x<-.55?-1:at.x>.55?1:0;
  /* What the goalie does */
  var reads=rnd()<READS[k],honest=rnd()<HONEST[k],stays=rnd()<STAYS[k],a=rnd(),b=rnd(),p={dur:.56};
  if(zone==="weak"){p.dir=side;p.hx=at.x;p.hy=at.y;p.start=o.tK-p.dur;p.mode="easy";}
  else if(reads){p.dir=side;p.hx=at.x+(a-.5)*.5;p.hy=clamp(at.y+(b-.5)*.5,.25,2.15);p.start=.07;p.mode="read";}
  else if(stays){p.dir=0;p.hx=(a-.5)*.4;p.hy=1;p.start=.05;p.mode="stay";}
  else{p.dir=(honest?lean:(lean==="l"?"r":"l"))==="l"?-1:1;p.hx=p.dir*(1.4+a*.75);p.hy=.3+b*1.55;
    p.start=Math.max(.04,o.tK-p.dur-.1);p.mode=honest?"lean":"fake";}
  p.hx=clamp(p.hx,-HW-.05,HW+.05);
  o.keeper=p;
  /* Touch test at the moment the ball reaches him */
  var gap=9,glove=false;
  poseCircles(keeperPose(p,o.tK)).forEach(function(c){var g=Math.hypot(c.x-at.x,c.y-at.y)-c.r*Z.reach-R*.75;if(g<gap){gap=g;glove=c.glove;}});
  o.gap=gap;o.glove=glove;
  var inX=HW-Math.abs(o.tx),inY=GH-o.ty,hit=R+POST;
  var postX=Math.abs(inX+POST)<hit&&o.ty<GH+hit,postY=Math.abs(inY+POST)<hit&&Math.abs(o.tx)<HW+hit;
  o.frame=postX?"post":postY?"bar":null;
  if(zone==="weak"&&inX>0&&inY>0){gap=o.gap=-.1;}
  if(gap<0&&inX>-.1&&inY>-.1)o.result="saved";
  else if(o.frame){o.inOff=Math.min(inX,inY)>.085;o.result=o.inOff?"goal":"post";}
  else if(inY<0)o.result="over";
  else if(inX<0)o.result="wide";
  else o.result="goal";
  o.corner=cornerOf(o.tx,o.ty);
  o.worth=o.result!=="goal"?0:o.corner==="top"?3:o.corner==="low"?2:1;
  o.close=o.result==="saved"?(glove&&gap>-.12&&zone!=="weak"):(o.result==="goal"&&gap<.16);
  words(o);return o;}

function words(o){var c,m,z=o.zone,md=o.keeper.mode;
  if(o.result==="over"){c="Over the bar!";m=z==="over"?"Too much power.":"Aim a little lower.";}
  else if(o.result==="wide"){c="Just wide!";m="Aim a little inside the post.";}
  else if(o.result==="post"){c=o.frame==="bar"?"Off the bar!":"Off the post!";m="So close! Aim a little inside.";}
  else if(o.result==="saved"){
    if(z==="weak"){c="Saved!";m="Too soft. Push the needle higher.";}
    else if(o.close){c="So close!";m="Fingertip save.";}
    else if(md==="fake"){c="He faked you!";m="He leaned one way and dived the other.";}
    else if(md==="read"){c="Saved!";m="He read that one. Try the other side.";}
    else if(md==="stay"){c="Saved!";m="He stayed in the middle. Go for a corner.";}
    else{c="Saved!";m="Watch his lean before you shoot.";}}
  else{
    if(o.corner==="top"){c="Top bins!";m="3 points.";}
    else if(o.corner==="low"){c="Low corner!";m="2 points.";}
    else{c="GOAL!";m="1 point.";}
    if(o.inOff)m="In off the "+o.frame+"! "+m;
    else if(z==="rocket")m="Rocket! "+m;
    else if(o.close)m="Just past his glove! "+m;}
  o.call=c;o.msg=m;}

/* ---------- Five kicks ---------- */
function createShootout(seed){
  var rnd=rngFrom(seed===undefined?(Math.random()*4294967296)>>>0:seed);
  var s={seed:seed,kick:1,points:0,goals:0,streak:0,bestStreak:0,log:[],done:false,lean:"l",switchIn:0,leans:0};
  function tell(){s.lean=rnd()<.5?"l":"r";s.leans=1;s.switchIn=.9+rnd()*1.3;}
  /* Goalie tells: one honest looking lean on kicks 1 and 2, then he shuffles side to side to fool you. */
  s.tick=function(dt){if(s.done||s.kick<3)return false;s.switchIn-=dt;
    if(s.switchIn>0)return false;s.lean=s.lean==="l"?"r":"l";s.leans++;s.switchIn=(.9+rnd()*1.3)*(s.kick===5?.8:1);return true;};
  s.strike=function(aim,power){if(s.done)return null;
    var o=decide({x:clamp(aim.x,-AIM.x,AIM.x),y:clamp(aim.y,AIM.y0,AIM.y1)},power,s.kick,s.lean,rnd);
    if(o.result==="goal"){s.goals++;s.streak++;s.points+=o.worth;s.bestStreak=Math.max(s.bestStreak,s.streak);}else s.streak=0;
    s.log.push(o);s.kick++;if(s.kick>5)s.done=true;else tell();
    return o;};
  s.stars=function(){return starsFor(s.points);};
  tell();return s;}
function starsFor(points){return points>=STARS[0]?3:points>=STARS[1]?2:1;}
/* Save rule: keep the best of old and new, never lower anything. */
function mergeProgress(old,points){old=old||{};var st=starsFor(points);
  return{best:typeof old.best==="number"?Math.max(old.best,points):points,stars:Math.max(old.stars||0,st)};}

return{GW:GW,HW:HW,GH:GH,GZ:GZ,KZ:KZ,R:R,POST:POST,PX:PX,AIM:AIM,SHAPES:SHAPES,ZONES:ZONES,rngFrom:rngFrom,clamp:clamp,lerp:lerp,powerZone:powerZone,
  cornerOf:cornerOf,keeperPose:keeperPose,poseCircles:poseCircles,ballAt:ballAt,decide:decide,createShootout:createShootout,starsFor:starsFor,mergeProgress:mergeProgress};
});
