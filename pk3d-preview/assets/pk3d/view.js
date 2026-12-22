/* Penalty Kick 3D: the stage. Sets up the screen, the camera and the parts. No rules, no saving, no sound.
   Today's 2D drawing keeps running underneath and on top. A part takes over a layer by naming it in "owns",
   so every build can be seen inside the real game with today's art filling the gaps.

   A part file does this and nothing else:
     PK3D.part("keeper",{
       owns:["keeper"],                    layers this part replaces, see LAYERS
       build:function(stage){},            once. stage.scene, stage.style, stage.engine, stage.toWorld, stage.C (rules), stage.reduce, stage.tune
       update:function(s,dt){},            every frame. s is the game state below, read only. dt is game time, slowed in slow motion
       camera:function(s,lens){},          optional, director only. Fill lens.pos, lens.look, lens.fov and return true to take the camera.
                                           Set lens.flipSun true for shots from behind the goal, or the goalie is all in shade
       replay:function(s){},               optional, director only. Return true to start a replay after a kick
       replayOver:function(s){},           optional, director only. Return true when the replay is finished
       show:function(s){},                 optional, director only. During a replay return {s:a recorded state,dt:seconds} and every part
                                           draws that moment instead of the live one. Record with PK3D.copyState(s)
       skip:function(){},                  optional. The player tapped during a replay
       reset:function(){},                 optional. A new shootout started
       dispose:function(){}});             optional. The game closed

   State s: phase ("aim","runup","flight","after","replay","cut","end"), ph (seconds in phase), now, kick (1 to 5), last (kick 5),
     shotT (seconds since the strike), out (what the rules decided, or null), plan (goalie dive for FPCore.keeperPose, or null),
     lean (-1 to 1, smoothed), ball {x,y,z,spin,ax,live}, held, aim {x,y}, aimed, power, net {x,y,a,t} or null,
     cheer, groan, clang, flash, shake, boardText, reduce, W, H, dpr, cam {x,y,z,f,ox,oy,hy},
     events: what happened since the last frame: "strike","result","net","post","glove","bounce","newkick","end"
     real: the true phase, also while a recorded moment is showing. jump: true on the first frame after live and recorded swap,
     so springs and trails start fresh. The same object is reused every frame: copy it if you need to keep it. */
(function(root){
"use strict";
var PK=root.PK3D,E=root.PK3D_ENGINE,LAYERS=["stadium","pitch","goal","ball","keeper","boot","bits"];
var parts=[],byName={};
PK.part=function(name,def){if(byName[name])throw new Error("pk3d: two parts called "+name);def.name=name;
  (def.owns||[]).forEach(function(l){if(LAYERS.indexOf(l)<0)throw new Error("pk3d: no layer called "+l);
    parts.forEach(function(p){if((p.owns||[]).indexOf(l)>=0)throw new Error("pk3d: "+name+" and "+p.name+" both own "+l);});});
  byName[name]=def;parts.push(def);};
PK.layers=LAYERS;
PK.copyState=function(s){var o={};Object.keys(s).forEach(function(k){var v=s[k];o[k]=Array.isArray(v)?v.slice():v&&typeof v==="object"&&!Object.isFrozen(v)?Object.assign({},v):v;});return o;};

/* Same picture as P() in fp.js: x = W/2 + (x-cam.x)*f/depth + ox, y = hy - (y-cam.y)*f/depth + oy.
   Written straight into the projection so aim, taps and the drawn goal can never drift apart. */
var NEAR=.12,FAR=160;
function flatLens(cam3,s){var c=s.cam,W=s.W,H=s.H,m=cam3.projectionMatrix;
  m.set(2*c.f/W,0,-2*c.ox/W,0, 0,2*c.f/H,-(1-2*(c.hy+c.oy)/H),0, 0,0,-(FAR+NEAR)/(FAR-NEAR),-2*FAR*NEAR/(FAR-NEAR), 0,0,-1,0);
  cam3.projectionMatrixInverse.copy(m).invert();PK.toWorld(c.x,c.y,c.z,cam3.position);cam3.quaternion.set(0,0,0,1);cam3.updateMatrixWorld();PK.style.view.value=c.f;}

/* opts: canvas, reduce, tune, onLost, bare (no 2D picture underneath, for the bench). Throws if the device cannot do it; fp.js then keeps the 2D picture. */
PK.create=function(opts){
  var r=new E.WebGLRenderer({canvas:opts.canvas,antialias:true,alpha:true,powerPreference:"high-performance"});
  r.outputColorSpace=E.LinearSRGBColorSpace;r.toneMapping=E.NoToneMapping;r.setClearColor(0,0);r.shadowMap.enabled=true;r.shadowMap.type=E.PCFShadowMap;r.info.autoReset=true;
  var scene=new E.Scene(),cam=new E.PerspectiveCamera(50,1,NEAR,FAR);cam.matrixAutoUpdate=true;scene.fog=PK.style.haze();
  var sun=PK.style.light();scene.add(sun,sun.target);
  var W=0,H=0,dpr=0,free=false,dead=false,wasTape=false,lens={pos:new E.Vector3(),look:new E.Vector3(),fov:40,flipSun:false},sunZ=sun.position.z,midZ=sun.target.position.z;
  /* Catches shadows on the 2D grass until the pitch is 3D */
  var grass=new E.Mesh(new E.PlaneGeometry(40,24),PK.style.grassShadow());grass.rotation.x=-Math.PI/2;PK.toWorld(0,.004,6,grass.position);grass.receiveShadow=true;scene.add(grass);
  /* Plain ground, only for a free camera while the pitch is still 2D: the painted one is drawn for the aim camera */
  var plain=new E.Mesh(new E.PlaneGeometry(160,160),PK.style.mat("grassB"));plain.rotation.x=-Math.PI/2;plain.visible=false;scene.add(plain);
  var stage={scene:scene,style:PK.style,engine:E,toWorld:PK.toWorld,C:root.FPCore,reduce:!!opts.reduce,tune:opts.tune||{},renderer:r,camera:cam};
  var mine=opts.only?parts.filter(function(p){return opts.only.indexOf(p.name)>=0;}):parts.slice(),owned={};
  mine.forEach(function(p){(p.owns||[]).forEach(function(l){owned[l]=true;});if(p.build)p.build(stage);});
  if(owned.pitch)grass.visible=false;
  function lost(e){e.preventDefault();if(!dead&&opts.onLost)opts.onLost();}
  opts.canvas.addEventListener("webglcontextlost",lost);
  function ask(fn,s){for(var i=0;i<mine.length;i++)if(mine[i][fn]&&mine[i][fn](s))return true;return false;}
  return{
    owns:function(l){return !!owned[l];},
    freeCamera:function(){return free;},
    frame:function(live,dt){if(dead)return;var s=live,tape=null,i;
      for(i=0;i<mine.length&&!tape;i++)if(mine[i].show)tape=mine[i].show(live)||null;
      if(tape){s=tape.s;dt=tape.dt;s.W=live.W;s.H=live.H;s.dpr=live.dpr;}s.real=live.phase;s.jump=!!tape!==wasTape;wasTape=!!tape;
      if(s.W!==W||s.H!==H||s.dpr!==dpr){W=s.W;H=s.H;dpr=s.dpr;r.setPixelRatio(dpr);r.setSize(W,H,false);}
      for(i=0;i<mine.length;i++)if(mine[i].update)mine[i].update(s,dt);
      free=false;lens.flipSun=false;for(i=0;i<mine.length&&!free;i++)if(mine[i].camera&&mine[i].camera(s,lens))free=true;
      if(free){cam.fov=lens.fov;cam.aspect=W/H;cam.near=NEAR;cam.far=FAR;cam.updateProjectionMatrix();PK.toWorld(lens.pos.x,lens.pos.y,lens.pos.z,cam.position);cam.lookAt(PK.toWorld(lens.look.x,lens.look.y,lens.look.z));cam.updateMatrixWorld();
        PK.style.view.value=H/2/Math.tan(lens.fov*Math.PI/360);}
      else flatLens(cam,s);
      sun.position.z=free&&lens.flipSun?2*midZ-sunZ:sunZ;plain.visible=(free||!!opts.bare)&&!owned.pitch;r.render(scene,cam);},
    wantsReplay:function(s){return ask("replay",s);},
    replayOver:function(s){return ask("replayOver",s);},
    skip:function(){mine.forEach(function(p){if(p.skip)p.skip();});},
    reset:function(){mine.forEach(function(p){if(p.reset)p.reset();});},
    /* Where a point lands on the screen, in CSS pixels, through the real 3D camera. Used by the line up test. */
    project:function(x,y,z){var v=PK.toWorld(x,y,z).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);return{x:(v.x+1)/2*W,y:(1-v.y)/2*H};},
    stats:function(){return{triangles:r.info.render.triangles,calls:r.info.render.calls,geometries:r.info.memory.geometries,textures:r.info.memory.textures,parts:mine.map(function(p){return p.name;}),owns:Object.keys(owned)};},
    dispose:function(){if(dead)return;dead=true;opts.canvas.removeEventListener("webglcontextlost",lost);mine.forEach(function(p){if(p.dispose)p.dispose();});
      scene.traverse(function(o){if(o.geometry)o.geometry.dispose();});r.dispose();}};};

/* ---------- Gray box: plain stand ins in the locked style. Proves the camera, light and outlines. Builds 1 and 3 replace it. ---------- */
PK.grayBox=function(){
  var S=PK.style,ball,man,C=root.FPCore;
  function solid(g,color,line,parent,x,y,z){var m=S.outline(new E.Mesh(g,S.mat(color)),line);m.castShadow=true;m.position.set(x,y,z);parent.add(m);return m;}
  PK.part("graybox",{owns:["goal","ball","keeper"],
    build:function(st){var p=C.POST,x=C.HW+p,y=C.GH+p,goal=new E.Group();PK.toWorld(0,0,C.GZ,goal.position);st.scene.add(goal);
      solid(new E.CylinderGeometry(p,p,y,20),"post","goal",goal,-x,y/2,0);solid(new E.CylinderGeometry(p,p,y,20),"post","goal",goal,x,y/2,0);
      var bar=solid(new E.CylinderGeometry(p,p,x*2+p*2,20),"post","goal",goal,0,y,0);bar.rotation.z=Math.PI/2;
      ball=solid(new E.SphereGeometry(C.R,32,20),"ball","ball",st.scene,0,C.R,0);
      man=new E.Group();st.scene.add(man);
      solid(new E.CapsuleGeometry(.24,.3,6,20),"shirt","keeper",man,0,.82,0);solid(new E.SphereGeometry(.27,28,20),"skin","keeper",man,0,1.42,0);
      solid(new E.SphereGeometry(.285,28,14,0,Math.PI*2,0,Math.PI*.42),"hair","keeper",man,0,1.45,-.02);
      solid(new E.CapsuleGeometry(.22,.1,6,20),"shorts","keeper",man,0,.55,0);
      [-1,1].forEach(function(d){solid(new E.CapsuleGeometry(.075,.22,6,14),"sock","keeper",man,d*.16,.24,0);solid(new E.SphereGeometry(.11,18,12),"boot","keeper",man,d*.17,.08,.05);solid(new E.SphereGeometry(.115,18,12),"glove","keeper",man,d*.56,.86,.12);
        var a=solid(new E.CapsuleGeometry(.08,.3,6,14),"shirt","keeper",man,d*.36,.95,.05);a.rotation.z=d*1.05;});},
    update:function(s){PK.toWorld(s.ball.x,s.ball.y,s.ball.z,ball.position);
      var q=s.plan?C.keeperPose(s.plan,s.shotT):{img:"ready",x:s.lean*.34,y:0,rot:s.lean*.21};
      if(q.img==="ready"){PK.toWorld(q.x,q.y,C.KZ,man.position);man.rotation.z=-q.rot;}
      else{var c=C.poseCircles(q),hand=c[0],foot=c[6],a=Math.atan2(-(hand.x-foot.x),hand.y-foot.y); /* lie along the same line as the sprite, boot to glove */
        man.rotation.z=a;PK.toWorld(foot.x,foot.y,C.KZ,man.position);}}});};
})(window);
