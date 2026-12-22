/* Archer Duel first person: rules only. No drawing, no sound, no storage.
   The game screen and scripts/archer-autopilot.js both load this file, so tests play the real rules.
   Metres and seconds. x is right, y is up from the archer's eye, z runs downrange.
   Aim is a direction: ax = x/z and ay = y/z. The sight is honest: full draw and no wind hits what it covers. */
(function(root,make){if(typeof module==="object"&&module.exports)module.exports=make();else root.ArcherCore=make();})(this,function(){
"use strict";
var RAD=1.1,SPEED=21,G=9.8,PUSH=.4;
/* Outer edge of each ring as a share of the target, and what it pays */
var RINGS=[[.22,100],[.42,60],[.62,30],[.82,10],[1,5]];
var STARS=[300,130];
/* Each target stands farther away and higher up the hill. Wind starts as a breath and grows. */
var STEPS=[{D:13,y:0,wind:[0,1]},{D:15,y:.6,wind:[1,2]},{D:17,y:1.25,wind:[1,3]},{D:19,y:1.9,wind:[2,4]},{D:21,y:2.6,wind:[2,5]}];
var HAND={settle:.45,steady:2.6,grow:2.6,calm:.0034,shaky:.034};

function rngFrom(seed){var a=seed>>>0;return function(){a=(a+0x6D2B79F5)|0;var t=Math.imul(a^(a>>>15),1|a);
  t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function lerp(a,b,t){return a+(b-a)*t;}
function ease(t){t=clamp(t,0,1);return t*t*(3-2*t);}

/* How unsteady the arm is after holding full draw for t seconds: settles, stays calm, then starts to shake. */
function wobble(t,steadyFor){var s=steadyFor===undefined?HAND.steady:steadyFor;
  if(t<HAND.settle)return lerp(HAND.calm*4,HAND.calm,ease(t/HAND.settle));
  return lerp(HAND.calm,HAND.shaky,ease((t-s)/HAND.grow));}
/* Where the hand drifts right now. phase makes every arrow different. */
function handAt(t,phase,steadyFor){var w=wobble(t,steadyFor),k=ease((t-(steadyFor===undefined?HAND.steady:steadyFor))/(HAND.grow*.7));
  var slowX=Math.sin(t*1.9+phase)*.75+Math.sin(t*3.1+phase*2.3)*.25,slowY=Math.sin(t*1.6+phase*1.7)*.75+Math.cos(t*2.7+phase)*.25;
  var fastX=Math.sin(t*17+phase*3)*.6+Math.sin(t*29+phase)*.4,fastY=Math.cos(t*19+phase*2)*.6+Math.sin(t*31+phase*4)*.4;
  return{x:w*lerp(slowX,slowX*.6+fastX*.4,k),y:w*lerp(slowY,slowY*.6+fastY*.4,k),size:w,shake:k};}

/* Arrow position t seconds after release */
function arrowAt(o,t){var s=clamp(t/o.T,0,1.6),d=o.v*t;
  return{x:o.ax*d+.5*o.wx*t*t,y:o.ay*d+.5*G*(o.T0*t*o.v/SPEED-t*t),z:d,s:s};}
/* Sideways push at the target for a full draw, used for hints and by the test players */
function driftFor(spec,scale){var t=spec.D/SPEED;return .5*spec.wind*PUSH*(scale===undefined?1:scale)*t*t;}

function decide(spec,aim,draw,held,rnd,windScale){
  var ws=windScale===undefined?1:windScale,o={spec:spec,draw:draw,T0:spec.D/SPEED};
  o.v=SPEED*(.5+.5*clamp(draw,0,1));o.T=spec.D/o.v;
  /* No two arrows fly quite the same: a small release wobble and a wind that breathes */
  var a=rnd()*Math.PI*2,r=Math.min(2.6,Math.sqrt(-2*Math.log(1-rnd())))*.0075;
  o.ax=aim.x+Math.cos(a)*r;o.ay=aim.y+Math.sin(a)*r;
  o.wx=spec.wind*PUSH*ws*(.82+rnd()*.36);
  var p=arrowAt(o,o.T);o.dx=p.x-spec.x;o.dy=p.y-spec.y;o.dist=Math.hypot(o.dx,o.dy);
  o.hit=o.dist<=RAD;o.base=0;
  for(var i=0;i<RINGS.length;i++)if(o.dist<=RINGS[i][0]*RAD){o.base=RINGS[i][1];o.ring=i;break;}
  o.gold=spec.gold;o.pts=o.base*(spec.gold?2:1);
  o.pushed=.5*o.wx*o.T*o.T;o.shake=held?held.shake:0;
  words(o);return o;}

/* What to tell the kid: the result, then the one thing that would help most */
function words(o){var c,m,left=o.dx<0,w=o.pushed;
  c=o.base===100?(o.gold?"GOLDEN BULLSEYE!":"BULLSEYE!"):o.base===60?"So close!":o.base===30?"Nice hit!":o.base?"On the edge!":o.dist<RAD*1.45?"Just missed!":"Missed!";
  var blownOff=Math.abs(w)>RAD*.2&&(w>0)===(o.dx>0)&&Math.abs(o.dx)>Math.abs(o.dy)*.8;
  if(o.base===100)m=o.pts+" points.";
  else{
    if(o.draw<.9&&o.dy<-RAD*.25)m="Pull all the way back.";
    else if(blownOff)m="Wind! Aim more "+(w>0?"left.":"right.");
    else if(o.shake>.35)m="Shaky arm. Let go sooner.";
    else if(Math.abs(o.dx)>Math.abs(o.dy))m=left?"A bit left.":"A bit right.";
    else m=o.dy<0?"A bit low.":"A bit high.";
    if(o.pts)m="+"+o.pts+". "+m;}
  o.call=c;o.msg=m;}

/* ---------- Five arrows ---------- */
function createRound(seed,opts){opts=opts||{};
  var rnd=rngFrom(seed===undefined?(Math.random()*4294967296)>>>0:seed);
  var s={arrow:1,score:0,bulls:0,best:0,log:[],done:false,spec:null};
  function place(){var n=s.arrow-1,p=STEPS[n],mag=opts.wind===undefined?Math.round(lerp(p.wind[0],p.wind[1],rnd())):opts.wind;
    s.spec={n:s.arrow,D:p.D,x:(rnd()*2-1)*1.3,y:p.y,wind:mag*(rnd()<.5?-1:1),gold:n===4,phase:rnd()*6.28,startX:.045+rnd()*.045,startY:(rnd()<.5?-1:1)*(.03+rnd()*.03)};
    if(s.spec.wind===0)s.spec.wind=0;}
  s.shoot=function(aim,draw,held){if(s.done)return null;
    var o=decide(s.spec,aim,draw,held,rnd,typeof opts.windScale==="function"?opts.windScale():opts.windScale);
    s.score+=o.pts;s.best=Math.max(s.best,o.pts);if(o.base===100)s.bulls++;s.log.push(o);
    if(s.arrow===5)s.done=true;else{s.arrow++;s.next=place;}
    return o;};
  /* The next target appears only when the screen is ready for it */
  s.advance=function(){if(s.next){s.next();s.next=null;}};
  s.stars=function(){return starsFor(s.score);};
  place();return s;}
function starsFor(p){return p>=STARS[0]?3:p>=STARS[1]?2:1;}

return{RAD:RAD,SPEED:SPEED,G:G,RINGS:RINGS,STARS:STARS,STEPS:STEPS,HAND:HAND,rngFrom:rngFrom,clamp:clamp,lerp:lerp,ease:ease,wobble:wobble,handAt:handAt,
  arrowAt:arrowAt,driftFor:driftFor,decide:decide,createRound:createRound,starsFor:starsFor};
});
