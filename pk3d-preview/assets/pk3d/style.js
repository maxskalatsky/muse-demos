/* Penalty Kick 3D: the style lock. Every color, shading step, outline and light lives here and nowhere else.
   Colors are sampled from the committed art or copied from assets/fp.js. A part that needs a new color adds it here
   in its own pull request with the art file it came from. No color codes in any other pk3d file.
   Keeper ruling from Max, Dec 22, 2026: the three game sprites decide kit, colors, proportions and face.
   goalie-turnaround.webp only shows what the sprites never do (back of the hair, side profile, back of the shirt),
   recolored to the sprite kit: long yellow sleeves, dark shoulder stripe, dark shorts, dark socks with a yellow band,
   dark boots, off white gloves with dark cuffs. No number, no name, no logo. */
(function(root){
"use strict";
var E=root.PK3D_ENGINE,PK=root.PK3D=root.PK3D||{};
/* Colors go in and come out as written, so a hex here is the same hex on screen. */
E.ColorManagement.enabled=false;

/* name: [lit side, shaded side] */
var COLORS={
  /* goalie-ready.webp */
  shirt:["#fac52e","#d08925"],shirtHi:["#fad136","#f2b62a"],stripe:["#30333f","#1d1e27"],shorts:["#393e4a","#252832"],
  skin:["#f8be91","#d38c6b"],hair:["#804f32","#5b3422"],hairHi:["#9b603a","#804f32"],glove:["#e8dfc6","#afa594"],cuff:["#30333f","#1d1e27"],
  sock:["#383b45","#272b35"],sockBand:["#f6bf26","#d48e18"],boot:["#49505b","#282b36"],bootSole:["#363b47","#111520"],lace:["#dfd4b9","#afa594"],
  /* face, goalie-ready.webp and goalie-dive-left.webp */
  brow:["#371c11","#371c11"],eye:["#ffffff","#d9e2ee"],pupil:["#20181b","#20181b"],mouth:["#5f1f1a","#5f1f1a"],tongue:["#d3685a","#b04f45"],teeth:["#ffffff","#e3e8ef"],
  /* bg-stadium.webp */
  sky:["#0d2350","#0d2350"],skyLow:["#164174","#164174"],steel:["#3a5974","#182e4d"],steelHi:["#567d95","#3a5974"],stand:["#203d5b","#1b3151"],standDark:["#20314e","#182e4d"],
  lamp:["#fcfffe","#e3fdff"],glow:["#80c8de","#61a7c6"],
  /* assets/fp.js, today's pitch, boards, goal, ball, boot and crowd */
  grassA:["#4c9f42","#2f7a34"],grassB:["#3d8c39","#2a6b30"],line:["#f0faf5","#b9d3c6"],
  boardBlue:["#1d5b9c","#174a80"],boardTeal:["#1f9e8c","#198272"],boardGold:["#c2843f","#a06c33"],boardHot:["#ffd93d","#d9b52c"],boardText:["#ffffff","#dbe6f2"],
  post:["#ffffff","#a9bcd3"],net:["#e1f0ff","#b5c9dd"],ball:["#fbfdff","#b9c6d8"],ballPatch:["#1b2433","#10182a"],ballSeam:["#5b6b80","#46556a"],
  bootYou:["#ff7a1a","#cf5c0c"],bootYouHi:["#ffb066","#ff7a1a"],bootYouSole:["#eef4fb","#b9c9da"],sockYou:["#0c7f8f","#095f6b"],
  fan1:["#c98a45","#8f6232"],fan2:["#1f8f86","#16665f"],fan3:["#3c6fb0","#2b4f7d"],fan4:["#b5523f","#813a2d"],fan5:["#7c8fb5","#586681"],fan6:["#d8b04a","#9a7d35"],
  fanSkin1:["#e8b98f","#a58466"],fanSkin2:["#c98d62","#8f6446"],fanSkin3:["#8a5a3b","#62402a"],fanSkin4:["#f0c9a4","#ab8f75"],
  /* house colors, CLAUDE.md and assets/fp.js */
  navy:["#0d2d6b","#0a2454"],blue:["#0069aa","#00548a"],teal:["#00c99c","#00a07d"],rocket:["#00ebb9","#00c99c"],gold:["#ffd93d","#c79a00"],red:["#ff5964","#d9434d"],white:["#ffffff","#c5d3e4"]};
/* Outline: [color, width in metres]. The sprites use about 5 px on a 631 px, 1.8 m goalie. */
var LINES={keeper:["#151c2c",.014],goal:["#17365d",.017],ball:["#17273f",.009],boot:["#10233f",.012],prop:["#0b1c38",.014]};
var SHADOW={color:"#041e14",opacity:.38};           /* the grass shadow in fp.js */
var HAZE={color:"#0d2350",near:16,far:60};           /* night air for far things: near and far in metres */
var STEP=.56;                                        /* where lit turns to shaded: half of (light angle + 1) */
var SUN=[-3.2,7.5,-4.6];                             /* from upper left, on the player's side, in game space */
var MIN_LINE=1.1;                                    /* outlines never get thinner than this many pixels */

function pair(n){var c=COLORS[n];if(!c)throw new Error("pk3d style: no color called "+n);return c;}
function color(n,shaded){return new E.Color(pair(n)[shaded?1:0]);}
function css(n,shaded){return pair(n)[shaded?1:0];}

/* One ramp texture for everything: brightness follows the light angle, then the shader cuts it into two flat tones. */
var ramp=null;
function rampTex(){if(ramp)return ramp;var d=new Uint8Array(1024);for(var i=0;i<256;i++){d[i*4]=d[i*4+1]=d[i*4+2]=i;d[i*4+3]=255;}
  ramp=new E.DataTexture(d,256,1,E.RGBAFormat);ramp.minFilter=ramp.magFilter=E.LinearFilter;ramp.needsUpdate=true;return ramp;}
var FLAT="vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;";
function patch(s,from,to){if(s.indexOf(from)<0)throw new Error("pk3d style: engine shader changed near "+from);return s.replace(from,to);}

/* Flat two tone material.
   mat("shirt")                    one color from the list above
   mat("white",{map:t})            a drawn texture, shaded by the same ratio as the named color
   mat("fan1",{vertexColors:true}) or instanced colors: colors come from the mesh, the ratio from the named color
   opts: map, transparent, opacity, side, vertexColors, haze (true for stadium parts), step */
var cache={};
function mat(name,o){o=o||{};var key=o.map||o.fresh?null:name+JSON.stringify(o);if(key&&cache[key])return cache[key];
  var lit=color(name),sh=color(name,true),own=!!(o.map||o.vertexColors||o.instanced);
  var ratio=new E.Vector3(sh.r/Math.max(.004,lit.r),sh.g/Math.max(.004,lit.g),sh.b/Math.max(.004,lit.b));
  var m=new E.MeshToonMaterial({color:own?new E.Color(1,1,1):lit,gradientMap:rampTex(),map:o.map||null,transparent:!!o.transparent,opacity:o.opacity===undefined?1:o.opacity,
    side:o.side||E.FrontSide,vertexColors:!!o.vertexColors,fog:!!o.haze});
  m.onBeforeCompile=function(s){s.uniforms.pkRatio={value:ratio};s.uniforms.pkStep={value:o.step===undefined?STEP:o.step};
    var f=s.fragmentShader;
    f=patch(f,"#include <common>","#include <common>\nuniform vec3 pkRatio;\nuniform float pkStep;");
    f=patch(f,"#include <lights_toon_fragment>","#include <lights_toon_fragment>\nmaterial.diffuseColor = vec3( 1.0 );");
    f=patch(f,FLAT,"float pkK = reflectedLight.directDiffuse.r;\nfloat pkW = fwidth( pkK ) * 0.7 + 0.002;\nvec3 outgoingLight = diffuseColor.rgb * mix( pkRatio, vec3( 1.0 ), smoothstep( pkStep - pkW, pkStep + pkW, pkK ) );");
    s.fragmentShader=f;};
  m.customProgramCacheKey=function(){return "pk3d-flat";};
  if(key)cache[key]=m;return m;}

/* Painted two tone material for a mesh made of many colored pieces drawn in one go (Build 1, the keeper).
   Mesh attributes: pkA and pkB, numbers in the names list; pkD, metres to the border between them (above 0 is A, below is B, 9 is all A);
   pkL, metres to an ink line (9 is none). opts.face: a drawn see through picture laid on by uv. */
COLORS.skinLow=["#d38c6b","#d38c6b"];               /* goalie-ready.webp, the shaded skin under the chin and inside the ear */
var PAINT=["shirt","stripe","shorts","skin","hair","hairHi","glove","cuff","sock","sockBand","boot","bootSole","lace","skinLow"];
/* Where each piece turns to shade. The sprites keep faces and gloves mostly lit. */
var PAINTSTEP={skin:.36,skinLow:.3,glove:.42,hair:.5,hairHi:.4,shirt:.47};
function paint(o){o=o||{};var lit=[],sh=[],st=[];PAINT.forEach(function(n){st.push(PAINTSTEP[n]||.5);var a=color(n),b=color(n,true);lit.push(new E.Vector3(a.r,a.g,a.b));sh.push(new E.Vector3(b.r,b.g,b.b));});
  var ink=PAINT.map(function(n){var c=n==="hair"||n==="hairHi"?color("hair",true):new E.Color(LINES.keeper[0]);return new E.Vector3(c.r,c.g,c.b);}),soft=PAINT.map(function(n){return n==="hairHi"||n==="skinLow"?0:1;}),blank=null;if(!o.face){blank=new E.DataTexture(new Uint8Array(4),1,1);blank.needsUpdate=true;}
  var u={pkLit:{value:lit},pkSh:{value:sh},pkInk:{value:ink},pkSoft:{value:soft},pkFace:{value:o.face||blank},pkStep:{value:st},pkLine:{value:o.line===undefined?.0045:o.line}};
  var m=new E.MeshToonMaterial({color:new E.Color(1,1,1),gradientMap:rampTex(),fog:false});m.userData.uniforms=u;
  m.onBeforeCompile=function(s){Object.keys(u).forEach(function(k){s.uniforms[k]=u[k];});var N=PAINT.length;
    s.vertexShader=patch(patch(s.vertexShader,"#include <common>","#include <common>\nattribute float pkA; attribute float pkB; attribute float pkD; attribute float pkL; attribute vec3 pkUv;\nvarying vec4 pkV; varying vec3 pkF;"),"#include <begin_vertex>","#include <begin_vertex>\npkV = vec4( pkA, pkB, pkD, pkL ); pkF = pkUv;");
    var f=patch(s.fragmentShader,"#include <common>","#include <common>\nuniform vec3 pkLit["+N+"]; uniform vec3 pkSh["+N+"]; uniform vec3 pkInk["+N+"]; uniform float pkSoft["+N+"]; uniform sampler2D pkFace; uniform float pkStep["+N+"]; uniform float pkLine;\nvarying vec4 pkV; varying vec3 pkF;");
    f=patch(f,"#include <lights_toon_fragment>","#include <lights_toon_fragment>\nmaterial.diffuseColor = vec3( 1.0 );");
    f=patch(f,FLAT,"float pkK = reflectedLight.directDiffuse.r; float pkW = fwidth( pkK ) * 0.7 + 0.02;\n"+
      "int pkI = int( pkV.x + 0.5 ); int pkJ = int( pkV.y + 0.5 ); float pkT = smoothstep( pkStep[ pkI ] - pkW, pkStep[ pkI ] + pkW, pkK ); float pkE = fwidth( pkV.z ) * 0.7 + 0.0001; float pkM = smoothstep( - pkE, pkE, pkV.z );\n"+
      "vec3 outgoingLight = mix( mix( pkSh[ pkJ ], pkSh[ pkI ], pkM ), mix( pkLit[ pkJ ], pkLit[ pkI ], pkM ), pkT );\n"+
      "vec4 pkG = texture2D( pkFace, pkF.xy ); outgoingLight = mix( outgoingLight, pkG.rgb * mix( 0.86, 1.0, pkT ), pkG.a * smoothstep( 0.3, 0.6, pkF.z ) );\n"+
      "float pkQ = min( abs( pkV.z ) + 9.0 * ( 1.0 - pkSoft[ pkJ ] ), abs( pkV.w ) ); float pkR = fwidth( pkQ ) * 0.8 + 0.0001; outgoingLight = mix( pkInk[ pkI ], outgoingLight, smoothstep( pkLine - pkR, pkLine + pkR, pkQ ) );");
    s.fragmentShader=f;};
  m.customProgramCacheKey=function(){return "pk3d-paint";};return m;}

/* Outline: the same mesh again, a little fatter, drawn inside out in one dark color. Bones, morphs and copies still work.
   If a mesh has hard edges, give its geometry an "outline" normal attribute with smoothed normals so corners stay closed. */
var view={value:1};                                  /* pixels per metre at 1 m, set by view.js */
var lineCache={};
function lineMat(kind,smooth){var key=kind+(smooth?1:0);if(lineCache[key])return lineCache[key];var L=LINES[kind];if(!L)throw new Error("pk3d style: no outline called "+kind);
  var m=new E.MeshToonMaterial({color:new E.Color(L[0]),side:E.BackSide,fog:false});
  m.onBeforeCompile=function(s){s.uniforms.pkWide={value:L[1]};s.uniforms.pkView=view;s.uniforms.pkMin={value:MIN_LINE};
    var v=patch(s.vertexShader,"#include <common>","#include <common>\nuniform float pkWide;\nuniform float pkView;\nuniform float pkMin;"+(smooth?"\nattribute vec3 outline;":""));
    if(smooth)v=patch(v,"#include <beginnormal_vertex>","#include <beginnormal_vertex>\nobjectNormal = outline;");
    /* Minus, because the engine flips the normal on inside out faces */
    v=patch(v,"#include <project_vertex>","#include <project_vertex>\nfloat pkGrow = max( pkWide, pkMin * max( 0.05, - mvPosition.z ) / pkView );\nmvPosition.xyz -= normalize( transformedNormal ) * pkGrow;\ngl_Position = projectionMatrix * mvPosition;");
    s.vertexShader=v;s.fragmentShader=patch(s.fragmentShader,FLAT,"vec3 outgoingLight = diffuseColor.rgb;");};
  m.customProgramCacheKey=function(){return "pk3d-line"+(smooth?1:0);};
  return lineCache[key]=m;}
/* Adds an outline to a mesh and returns the mesh. */
function outline(mesh,kind){var m=lineMat(kind,!!mesh.geometry.attributes.outline),o;
  if(mesh.isSkinnedMesh){o=new E.SkinnedMesh(mesh.geometry,m);o.bind(mesh.skeleton,mesh.bindMatrix);}
  else if(mesh.isInstancedMesh){o=new E.InstancedMesh(mesh.geometry,m,mesh.count);o.instanceMatrix=mesh.instanceMatrix;}
  else o=new E.Mesh(mesh.geometry,m);
  if(mesh.morphTargetInfluences)o.morphTargetInfluences=mesh.morphTargetInfluences;
  o.frustumCulled=mesh.frustumCulled;o.name="outline";mesh.add(o);return mesh;}

/* The one light. Shadows cover the goal mouth and the ball's path. */
function light(){var l=new E.DirectionalLight(0xffffff,Math.PI),t=PK.toWorld(0,0,6);l.position.copy(PK.toWorld(SUN[0],SUN[1],6+SUN[2]));l.target.position.copy(t);
  l.castShadow=true;var c=l.shadow.camera;c.left=-5;c.right=5;c.top=6;c.bottom=-6;c.near=.5;c.far=22;l.shadow.mapSize.set(1024,1024);l.shadow.bias=-.002;l.shadow.normalBias=.03;return l;}
function grassShadow(){return new E.ShadowMaterial({color:new E.Color(SHADOW.color),opacity:SHADOW.opacity,depthWrite:false});}
function haze(){return new E.Fog(new E.Color(HAZE.color),HAZE.near,HAZE.far);}

PK.style={color:color,css:css,mat:mat,outline:outline,light:light,grassShadow:grassShadow,haze:haze,names:Object.keys(COLORS),lines:Object.keys(LINES),view:view};
PK.style.paint=paint;PK.style.paintNames=PAINT;                    /* Build 1, the keeper */
/* Game space to 3D space. Rules file: x right, y up, z from the ball to the goal. The engine's z points the other way.
   This is the only place the flip happens. */
PK.toWorld=function(x,y,z,into){return(into||new E.Vector3()).set(x,y,-z);};
})(window);
