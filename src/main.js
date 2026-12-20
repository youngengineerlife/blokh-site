import * as THREE from 'three';
// BLOKH.SYSTEMS environment — sample build. Everything (terrain, regions, textures) is generated in code.
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const W=3200,TAU=Math.PI*2;
const wrap=d=>d-W*Math.round(d/W);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const damp=(a,b,l,dt)=>lerp(a,b,1-Math.exp(-l*dt));
let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const touch=matchMedia('(pointer:coarse)').matches;
if(touch)$('#hint').textContent='Drag to move · Pinch to rise · Twist to turn · Tap an object';

/* ---------- content (sample) ---------- */
const INFO={
 runner:{name:'Runner 01',kind:'Footwear',type:'product',desc:'A low runner built around a single cupped rubber sole. The upper is cut from three pieces of vegetable-tanned leather and closed without visible stitching at the heel.',spec:[['Upper','Vegetable-tanned leather'],['Sole','Natural rubber, cup construction'],['Sizes','EU 38–47'],['Edition','Released']],price:'Available'},
 stool:{name:'Stool 02',kind:'Furniture',type:'product',desc:'Three splayed legs, one ring, one seat. Solid oak, oiled by hand.',spec:[['Material','Solid oak, hard oil'],['Dimensions','Ø 38 × H 46 cm'],['Production','Made to order'],['Lead time','8 weeks']],price:'Made to order'},
 vessel:{name:'Vessel 03',kind:'Object',type:'product',desc:'Thrown stoneware with a raw exterior and a narrow neck, shown with its smaller pair.',spec:[['Material','Stoneware, unglazed exterior'],['Dimensions','Ø 24 × H 42 cm'],['Edition','12 pieces']],price:'Edition of 12'},
 sanctuary:{name:'Sanctuary',kind:'Architecture',type:'arch',desc:'A partially buried concrete volume divided by a single slot of light, entered by a ramp that descends below grade.',spec:[['Status','Study'],['Area','1,380 m²'],['Structure','Cast-in-place concrete']]},
 observatory:{name:'Observatory',kind:'Architecture',type:'arch',desc:'A drum and a plaster dome for watching weather and light move across the plain.',spec:[['Status','Concept'],['Height','21 m'],['Structure','Concrete drum, lime plaster dome']]},
 longhouse:{name:'Long House',kind:'Architecture',type:'arch',desc:'A single glazed floor raised on pilotis, cantilevered past the end of its plinth.',spec:[['Status','Commission'],['Area','780 m²'],['Structure','Concrete, structural glass']]},
 suspended:{name:'Suspended Structure',kind:'Architecture',type:'arch',desc:'A room hung from a lintel between two pylons. Nothing touches the ground except the supports.',spec:[['Status','Experiment'],['Span','50 m'],['Structure','Post-tensioned concrete, steel rods']]},
 entrance:{name:'Entrance',kind:'Threshold · The Cleft',type:'arch',desc:'A single opening excavated into the mountain at the end of the Cleft. Black mineral walls, failing light, and the way down to KOBLIVRA.',spec:[['Status','Permanent'],['Height','26 m'],['Structure','Excavated rock, cast concrete']]},
 tower:{name:'Tower',kind:'Architecture',type:'arch',desc:'A survey tower. Its height sets the upper limit of the territory.',spec:[['Status','Study'],['Height','64 m']]},
 mould:{name:'Sole mould',kind:'Attempt',type:'attempt',desc:'Plaster mould for an early sole. The draft angle was too shallow and the rubber tore on release.',spec:[['Status','Failed'],['Material','Plaster, shellac']]},
 sculpt:{name:'Unfinished form',kind:'Attempt',type:'attempt',desc:'Blocked out in plaster, then left when the proportion stopped holding.',spec:[['Status','Unresolved']]},
 covered:{name:'Covered study',kind:'Attempt',type:'attempt',desc:'Kept under cloth. Not ready to be seen.',spec:[['Status','In progress']]},
 libretto:{name:'Libretto',kind:'Journal',type:'book',desc:'The ongoing handwritten journal of the practice.'}
};

/* ---------- renderer ---------- */
const canvas=$('#c');
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}
catch(e){$('#load').textContent='This environment needs WebGL, which this browser could not start.';throw e;}
const PR_MAX=Math.min(devicePixelRatio,touch?1.5:1.75);let pr=PR_MAX;renderer.setPixelRatio(pr);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
const camera=new THREE.PerspectiveCamera(50,1,.4,1500);

/* ---------- textures ---------- */
function tex(size,fn,rep){const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),im=g.createImageData(size,size),d=im.data;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const v=fn(x/size,y/size),i=(y*size+x)*4;d[i]=v[0];d[i+1]=v[1];d[i+2]=v[2];d[i+3]=255;}
 g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;if(rep)t.repeat.set(rep,rep);return t;}
// periodic value noise (tiles seamlessly)
function vnoise(size,oct){const out=new Float32Array(size*size),sm=t=>t*t*(3-2*t);let tot=0;
 for(const [g,a] of oct){tot+=a;const r=Float32Array.from({length:g*g},rnd),v=(ix,iy)=>r[((iy%g+g)%g)*g+((ix%g+g)%g)];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const fx=x/size*g,fy=y/size*g,x0=Math.floor(fx),y0=Math.floor(fy),tx=sm(fx-x0),ty=sm(fy-y0);
   out[y*size+x]+=a*lerp(lerp(v(x0,y0),v(x0+1,y0),tx),lerp(v(x0,y0+1),v(x0+1,y0+1),tx),ty);}}
 for(let i=0;i<out.length;i++)out[i]/=tot;return out;}
// cast-in-place concrete, one tile = 5 m: 2.5 × 1.25 m formwork panels, tie holes, cloudy tone, pinholes, faint run-off below ties
const concTex=(()=>{const n=512,cl=vnoise(n,[[4,1],[9,.6],[19,.35],[41,.2],[90,.12]]);
 return tex(n,(u,v)=>{const x=u*5,y=v*5,i=Math.floor(v*n)*n+Math.floor(u*n);let k=.94+(cl[i]-.5)*.16+(rnd()-.5)*.05;
  const px=x%2.5,py=y%1.25,dj=Math.min(px,2.5-px),dk=Math.min(py,1.25-py);if(dj<.012||dk<.012)k-=.055;
  for(const hx of[.31,1.25,2.19])for(const hy of[.31,.94]){const d=Math.hypot(px-hx,py-hy);if(d<.028)k-=.32*(1-d/.028);else if(d<.05)k-=.04;if(Math.abs(px-hx)<.03&&py>hy&&py-hy<.5)k-=.025*(1-(py-hy)/.5);}
  if(rnd()<.004)k-=.18;return[221*k,216*k,207*k];});})();
const dustTex=tex(256,(u,v)=>{const b=.5*Math.sin(TAU*(3*u+v))+.5*Math.sin(TAU*(u-4*v));const k=1+(rnd()-.5)*.18+b*.06;return[150*k,141*k,129*k];},18);

/* ---------- materials ---------- */
// soft relief for the ground: smooth, tileable bumps (no ripples), used as a normal map
// GLSL noise shared by the sand and concrete shaders. Lattices repeat every 1.6 km so the noise wraps with the world.
const NOISE_GLSL=`
float nh(vec2 i,float p){i=mod(i,p);vec3 q=fract(vec3(i.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 x,float p){vec2 i=floor(x),f=fract(x),u=f*f*(3.-2.*f);return mix(mix(nh(i,p),nh(i+vec2(1,0),p),u.x),mix(nh(i+vec2(0,1),p),nh(i+vec2(1,1),p),u.x),u.y);}
`;
// ground shader: each region has its own geology, blended across soft borders. All detail comes from noise on the GPU.
const lin=h=>{const c=new THREE.Color(h);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};
const PW=c=>(W/c).toFixed(1);
const TU={uBump:{value:.55},uSnow:{value:0},uWet:{value:0},uSaltWet:{value:0}};
const sandMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,vertexColors:true});
sandMat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,TU);
 sh.vertexShader='attribute vec4 aReg;attribute vec2 aCl;varying vec4 vReg;varying vec2 vCl;varying vec3 vWP;varying float vNY;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;vReg=aReg;vCl=aCl;vNY=objectNormal.y;');
 sh.fragmentShader=`varying vec4 vReg;varying vec2 vCl;varying vec3 vWP;varying float vNY;uniform float uBump,uSnow,uWet,uSaltWet;
${NOISE_GLSL}
vec2 voro(vec2 x,float p){vec2 i=floor(x),f=fract(x);float d1=8.,d2=8.;for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){vec2 g=vec2(float(k),float(y));vec2 o=vec2(nh(i+g,p),nh(i+g+vec2(17.,31.),p));float d=length(g+o-f);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return vec2(d1,d2);}
`+sh.fragmentShader
 .replace('#include <map_fragment>',`
  vec2 wp=vWP.xz;float dist=length(vViewPosition);float slope=1.-clamp(vNY,0.,1.);
  float n1=vn(wp/160.,${PW(160)}),n2=vn(wp/40.,${PW(40)}),n3=vn(wp/8.,${PW(8)}),n4=vn(wp/1.6,${PW(1.6)});
  float fine=(n4-.5)*(1.-smoothstep(15.,70.,dist));
  vec3 LIME=${lin('#B8AA9C')},CHALK=${lin('#D8D0C3')},BONE=${lin('#E8E3DB')},MARL=${lin('#A49180')},GRASS=${lin('#BEB49F')},BASALT=${lin('#373634')},GRAPH=${lin('#5B5955')},ASH=${lin('#CBC8C4')},FROST=${lin('#E2E7EC')},OBS=${lin('#232323')},RAINS=${lin('#98A1A5')},WCLAY=${lin('#6C6056')};
  // 01 Field: bone-coloured limestone, compacted earth, thin salt deposits on flat ground with broken edges
  float dep=smoothstep(.55,.66,n2*.55+n3*.3+n4*.15)*smoothstep(.1,.02,slope);
  vec3 cF=mix(LIME,CHALK,.3+.25*(n1-.5)+dep*.28);cF*=1.+(n3-.5)*.07+fine*.05;
  // 02 Steppe: bare soil between grass clumps, exposed horizontal sediment on slopes
  float strata=smoothstep(.12,.32,slope);float band=smoothstep(.45,.55,fract(vWP.y/2.4+n2*.4));
  vec3 soil=mix(LIME,MARL,.4+.25*(n3-.5));soil=mix(soil,GRASS,(.25+smoothstep(.42,.62,n2)*.45)*(1.-strata));
  vec3 cS=mix(soil,mix(MARL*.92,mix(MARL,CHALK,.35),band),strata);cS*=1.+(n1-.5)*.08+fine*.05;
  // 03 Mountains: charcoal stone, lighter scree on gentle ground, permanent snow pockets up high
  vec3 scree=mix(BASALT,GRAPH,.35+n3*.4);vec3 cM=mix(scree,BASALT*.85,smoothstep(.06,.22,slope));cM*=1.+(n2-.5)*.22+fine*.07;
  float pocket=smoothstep(95.,135.,vWP.y+n2*30.)*smoothstep(.28,.08,slope)*smoothstep(.6,.72,n3*.6+n1*.4);cM=mix(cM,FROST,pocket);
  // 04 Salt Basin: level white crust with irregular polygon cracks; shallow water after rain
  vec3 cL=mix(CHALK,BONE,.6+.3*(n2-.5));float water=0.;
  if(vReg.w>.01){vec2 vr=voro(wp/5.,${PW(5)});float crack=(1.-smoothstep(.02,.07,vr.y-vr.x))*smoothstep(.3,.55,n3);cL=mix(cL,ASH*.8,crack*.6);
   water=smoothstep(.72-uSaltWet*.55,.76-uSaltWet*.55,n1*.65+n2*.35)*(1.-smoothstep(.5,.68,n4*.4+n3*.6)*.7);cL=mix(cL,RAINS*.42,water*.9);}
  // 05 Cleft: black mineral walls, light falling away with depth
  vec3 cC=mix(OBS,BASALT,.3+n3*.4)*mix(1.,.45,vCl.y);
  vec3 col=cF*vReg.x+cS*vReg.y+cM*vReg.z+cL*vReg.w+cC*vCl.x;
  float wetK=uWet*(1.-vReg.w)*smoothstep(.42,.62,n2*.7+n3*.3);col=mix(col,WCLAY,wetK*.5);
  col=mix(col,FROST,uSnow*smoothstep(.45,.15,slope)*(.82+.18*n3));
  diffuseColor.rgb*=col;float reflK=water*vReg.w*(1.-uSnow);`)
 .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.03,reflK);')
 .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  {float hb=vn(wp/3.2,${PW(3.2)})*.55+vn(wp/1.,${PW(1)})*.3+vn(wp/.32,${PW(.32)})*.15;
   vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);float dhx=dFdx(hb),dhy=dFdy(hb);
   vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);
   float bs=uBump*(1.-smoothstep(25.,140.,dist))*(1.-vReg.w*.85)*(1.+vReg.z*.8);normal=normalize(abs(det)*normal-sign(det)*(dhx*r1+dhy*r2)*bs);}`)
 .replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\niblIrradiance*=0.;radiance*=reflK*1.3;');};
// concrete projected in world space, so formwork keeps true scale on every face (no stretching)
function triplanar(mat,S=5){mat.onBeforeCompile=sh=>{sh.fragmentShader=NOISE_GLSL+sh.fragmentShader;
 sh.vertexShader='varying vec3 vTP,vTN;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTP=(modelMatrix*vec4(transformed,1.)).xyz;vTN=normalize(mat3(modelMatrix)*objectNormal);');
 sh.fragmentShader='varying vec3 vTP,vTN;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
  vec3 bw=pow(abs(vTN),vec3(4.));bw/=dot(bw,vec3(1.));
  vec4 tx=texture2D(map,vTP.zy/${S.toFixed(1)}),ty=texture2D(map,vTP.xz/${S.toFixed(1)}+.5),tz=texture2D(map,vTP.xy/${S.toFixed(1)});
  diffuseColor*=tx*bw.x+ty*bw.y+tz*bw.z;
  float cn=vn(vTP.zy/6.4,${PW(6.4)})*bw.x+vn(vTP.xz/6.4,${PW(6.4)})*bw.y+vn(vTP.xy/6.4,${PW(6.4)})*bw.z;
  float st=mix(vn(vec2(vTP.x+vTP.z,vTP.y*.12),${PW(1)}),1.,bw.y);
  diffuseColor.rgb*=(.92+.14*cn)*(.965+.05*st);`);};}

const concMat=new THREE.MeshStandardMaterial({map:concTex,color:'#e4ded4',roughness:.95});triplanar(concMat);
const slabMat=new THREE.MeshStandardMaterial({map:concTex,color:'#bab2a9',roughness:.95});triplanar(slabMat); // weathered concrete display slabs
const plasterMat=new THREE.MeshStandardMaterial({color:'#efebe3',roughness:.85});
const voidMat=new THREE.MeshBasicMaterial({color:'#0a0908'});
const glassMat=new THREE.MeshPhysicalMaterial({color:'#252928',roughness:.06,metalness:.15,clearcoat:1});
const rodMat=new THREE.MeshStandardMaterial({color:'#B0B1AE',metalness:.8,roughness:.35}); // brushed steel
const CER=new THREE.Color('#f2efe8');
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
const UP=new THREE.Vector3(0,1,0);
function M(geo,mat,x=0,y=0,z=0,parent){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;if(parent)parent.add(m);return m;}
function P(geo,real,x,y,z,parent){const mat=new THREE.MeshPhysicalMaterial({color:CER.clone(),roughness:.3,clearcoat:.55,clearcoatRoughness:.3});const m=M(geo,mat,x,y,z,parent);m.userData.real={c:new THREE.Color(real[0]),r:real[1],cc:real[2]||0};return m;}
function reveal(g,t){g.traverse(o=>{const r=o.userData.real;if(!r)return;o.material.color.copy(CER).lerp(r.c,t);o.material.roughness=lerp(.3,r.r,t);o.material.clearcoat=lerp(.55,r.cc,t);});}
function rod(a,b,r,real,parent,mat){const d=new THREE.Vector3().subVectors(b,a),len=d.length();const geo=new THREE.CylinderGeometry(r,r*1.15,len,18);const m=real?P(geo,real,0,0,0,parent):M(geo,mat,0,0,0,parent);m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(UP,d.normalize());return m;}

/* ---------- object builders ---------- */
function shoe(){const g=new THREE.Group(),s=new THREE.Shape();
 s.moveTo(-4.5,0);s.bezierCurveTo(-4.5,1.3,-1,1.2,1,1.4);s.bezierCurveTo(3.2,1.65,4.7,1.1,4.7,0);s.bezierCurveTo(4.7,-1.2,3,-1.4,1,-1.25);s.bezierCurveTo(-1,-1.1,-4.5,-1.3,-4.5,0);
 const sg=new THREE.ExtrudeGeometry(s,{depth:.7,bevelEnabled:true,bevelThickness:.22,bevelSize:.22,bevelSegments:4,curveSegments:40});sg.rotateX(-Math.PI/2);sg.translate(0,.22,0);
 P(sg,['#1e1d1b',.85],0,0,0,g);
 const sph=new THREE.SphereGeometry(1,56,36);
 P(sph,['#6b4a31',.5,.1],-.5,1.75,0,g).scale.set(3.9,1.45,1.22);
 P(sph,['#6b4a31',.5,.1],2.3,1.2,0,g).scale.set(2.3,.95,1.25);
 P(sph,['#3c2b20',.55,.1],-3.05,1.9,0,g).scale.set(1.35,1.75,1.12);
 const col=P(new THREE.TorusGeometry(1,.2,16,56),['#2b2521',.6],-2.1,3.12,0,g);col.rotation.x=Math.PI/2;col.scale.set(1.35,.95,1);
 const lace=P(new THREE.CapsuleGeometry(.26,3,8,18),['#2b2521',.6],.35,2.95,0,g);lace.rotation.z=Math.PI/2+.32;
 return g;}
function stool(){const g=new THREE.Group(),oak=['#a97c50',.55,.05];
 P(new THREE.CylinderGeometry(2.5,2.5,.55,72),oak,0,5.45,0,g);
 for(let i=0;i<3;i++){const a=i/3*TAU+.3;rod(new THREE.Vector3(Math.cos(a)*1.4,5.2,Math.sin(a)*1.4),new THREE.Vector3(Math.cos(a)*2.2,0,Math.sin(a)*2.2),.21,oak,g);}
 const ring=P(new THREE.TorusGeometry(1.86,.11,12,72),oak,0,2.2,0,g);ring.rotation.x=Math.PI/2;
 return g;}
function vessel(){const g=new THREE.Group();
 const pts=[[0,.02],[1.7,0],[2.5,.5],[3,1.9],[2.8,3.4],[1.9,4.5],[1.25,5.1],[1.2,5.9],[1.45,6.2],[1.3,6.28],[1.05,5.9],[1.05,5.1],[1.7,4.4],[2.6,3.3],[2.8,1.9],[2.3,.6],[0,.4]].map(([x,y])=>new THREE.Vector2(x,y));
 const geo=new THREE.LatheGeometry(pts,80);
 P(geo,['#a3583a',.8],0,0,0,g).material.side=THREE.DoubleSide;
 const b=P(geo,['#8c4a31',.8],4.4,0,1.6,g);b.material.side=THREE.DoubleSide;b.scale.setScalar(.48);
 return g;}
function sanctuary(){const g=new THREE.Group();
 M(B(46,14,13),concMat,0,1,-8.5,g);M(B(46,14,13),concMat,0,1,8.5,g);M(B(46,12,4),voidMat,0,0,0,g);
 M(new THREE.CylinderGeometry(4,4,3.2,48),concMat,-12,9.6,8.5,g);
 const r=M(B(6,1,32),concMat,16,-2.2,30,g);r.rotation.x=.16;
 M(B(.7,3,30),concMat,12.6,.2,30,g);M(B(.7,3,30),concMat,19.4,.2,30,g);
 return g;}
function observatory(){const g=new THREE.Group();
 M(new THREE.CylinderGeometry(9,9,13,72),concMat,0,5.5,0,g);
 M(new THREE.SphereGeometry(9.3,72,24,0,TAU,0,Math.PI/2),plasterMat,0,12,0,g);
 M(new THREE.CylinderGeometry(9.32,9.32,.45,72),voidMat,0,12.05,0,g);
 M(B(2.6,4.6,2),voidMat,0,1.3,8.2,g);
 M(B(2,8,.6),concMat,9.5,3,3,g).rotation.y=.35;
 return g;}
function longhouse(){const g=new THREE.Group();
 M(B(64,2.4,20),concMat,-8,-.6,0,g);
 for(let i=0;i<5;i++)for(const z of[-5,5])M(new THREE.CylinderGeometry(.45,.45,4,20),concMat,-22+i*9,2.6,z,g);
 M(B(56,1,15),concMat,2,5.1,0,g);M(B(54,3.4,13.4),glassMat,2,7.3,0,g);M(B(58,1.1,16),concMat,2,9.55,0,g);
 return g;}
function suspended(){const g=new THREE.Group();
 M(B(3,36,3),concMat,-25,17,0,g);M(B(3,36,3),concMat,25,17,0,g);M(B(56,2.4,3.4),concMat,0,36,0,g);
 M(B(30,7,9),concMat,0,16,0,g);M(B(22,1.8,9.15),voidMat,0,16.2,0,g);
 for(const x of[-13,13])for(const z of[-1.4,1.4])rod(new THREE.Vector3(x,19.5,z),new THREE.Vector3(x,34.8,z),.09,null,g,rodMat);
 return g;}
function entrance(){const g=new THREE.Group();
 M(B(16,34,8),concMat,-9.5,15,0,g);M(B(16,34,8),concMat,9.5,15,0,g);M(B(3,6,8),concMat,0,29,0,g);
 M(B(3.05,26,1),voidMat,0,13,-2.6,g);for(const x of[-1.52,1.52])M(B(.06,26,7),voidMat,x,13,.3,g);
 M(B(9,.6,22),slabMat,0,-.1,10,g);
 return g;}
function tower(){const g=new THREE.Group();
 M(B(11,64,11),concMat,0,30,0,g);M(B(.9,54,11.3),voidMat,0,33,0,g);M(B(11.3,54,.9),voidMat,0,33,0,g);
 return g;}

/* ---------- territories: one flat world that wraps every W metres, divided into five regions ---------- */
// periodic gradient (Perlin-style) noise: gradient tables per lattice period, so everything wraps seamlessly
const GT={};function grads(p){if(GT[p])return GT[p];const g=new Float32Array(p*p*2);for(let i=0;i<p*p;i++){const a=rnd()*TAU;g[i*2]=Math.cos(a);g[i*2+1]=Math.sin(a);}return GT[p]=g;}
function pn(x,y,p){const g=grads(p),ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,f=t=>t*t*t*(t*(t*6-15)+10);
 const d=(i,j,dx,dy)=>{const k=((((j%p)+p)%p)*p+(((i%p)+p)%p))*2;return g[k]*dx+g[k+1]*dy;};
 const u=f(fx),v=f(fy);return lerp(lerp(d(ix,iy,fx,fy),d(ix+1,iy,fx-1,fy),u),lerp(d(ix,iy+1,fx,fy-1),d(ix+1,iy+1,fx-1,fy-1),u),v);}
const NP=(x,z,p)=>pn(x/W*p,z/W*p,p);
const REGIONS=[
 {id:'field',name:'The Field',view:[800,1010,0]},
 {id:'steppe',name:'The Steppe',view:[1900,560,0]},
 {id:'mountains',name:'The Mountains',view:[2700,1760,0]},
 {id:'salt',name:'The Salt Basin',view:[2200,2330,0]},
 {id:'cleft',name:'The Cleft',view:[2510,488,.97]}];
// region seeds on the wrapping plane: x, z, size bias (m), region, [stretch, angle]
const SEEDS=[[800,850,240,0],[1700,1650,180,0],[2550,2650,140,0],[250,2400,90,0],[1900,400,185,1],[350,1550,175,1],[2700,1500,150,2],[1100,2600,130,2],[2950,250,60,2],[2200,2150,70,3],[1500,3000,30,3],[2600,550,-110,4,4,.6]];
const CLEFT={x:2600,z:550,ang:.6},RT=55,dsT=new Float32Array(SEEDS.length);
function regionW(x,z,out){const qx=x+170*NP(x,z,4)+45*NP(x,z,16),qz=z+170*pn(x/W*4+3.1,z/W*4+7.7,4)+45*pn(x/W*16+2.3,z/W*16+5.9,16);
 let dmin=1e9;for(let i=0;i<SEEDS.length;i++){const s=SEEDS[i];let dx=wrap(qx-s[0]),dz=wrap(qz-s[1]);if(s[4]){const c=Math.cos(s[5]),n=Math.sin(s[5]),a=dx*c+dz*n,b=-dx*n+dz*c;dx=a/s[4];dz=b;}const d=Math.hypot(dx,dz)-s[2];dsT[i]=d;if(d<dmin)dmin=d;}
 out.fill(0);let tot=0;for(let i=0;i<SEEDS.length;i++){const w=Math.exp(-(dsT[i]-dmin)/RT);out[SEEDS[i][3]]+=w;tot+=w;}for(let i=0;i<5;i++)out[i]/=tot;return out;}
const ridge=(x,z,p)=>{const v=1-Math.abs(NP(x,z,p));return v*v;};
const hField=(x,z)=>2.2*NP(x,z,12)+1.1*NP(x,z,24)+.4*NP(x,z,64)+.12*NP(x,z,200);                  // compacted, almost level plain
const hSteppe=(x,z)=>5+11*NP(x,z,14)+6*NP(x,z,30)+2.4*NP(x,z,64)+.6*NP(x,z,160);                  // rolling, wind-eroded hills
const hMount=(x,z)=>{const r1=ridge(x,z,9);return 18+135*r1*r1*(.6+.5*NP(x,z,5))+55*ridge(x,z,19)*r1+24*ridge(x,z,41)*r1+9*ridge(x,z,90)*(.4+r1)+2*NP(x,z,240);}; // fractured ridges and ravines
const hSalt=(x,z)=>-4+.05*NP(x,z,300);                                                           // near-perfect level crust
function trenchK(x,z){const dx=wrap(x-CLEFT.x),dz=wrap(z-CLEFT.z),across=-dx*Math.sin(CLEFT.ang)+dz*Math.cos(CLEFT.ang);return 1-sstep(8,34,Math.abs(across+14*NP(x,z,40)));}
const SMP={r:new Float32Array(5),t:0};
function sample(x,z,o=SMP){const r=regionW(x,z,o.r);let h=0,hm=0;
 if(r[0]>.002)h+=r[0]*hField(x,z);if(r[1]>.002)h+=r[1]*hSteppe(x,z);if(r[2]>.002||r[4]>.002)hm=hMount(x,z);h+=r[2]*hm;if(r[3]>.002)h+=r[3]*hSalt(x,z);
 let tk=0;if(r[4]>.002){tk=trenchK(x,z);h+=r[4]*lerp(hm*.75+35,-48,tk);}o.t=tk*r[4];return h;}
const rawH=(x,z)=>sample(x,z);
const flats=[];
function flatten(x,z,h){for(const s of flats){const dx=wrap(x-s.x),dz=wrap(z-s.z),R=s.r+s.f;if(dx>R||dx<-R||dz>R||dz<-R)continue;const d=Math.hypot(dx,dz);if(d<R)h=lerp(h,s.base,sstep(R,s.r,d));}return h;}
function H(x,z){return flatten(x,z,sample(x,z));}
const regionAt=(x,z)=>regionW(x,z,new Float32Array(5));

/* ---------- surface scene ---------- */
const surface=new THREE.Scene();
const HORIZON=new THREE.Color('#cbc8c4');
surface.background=HORIZON;surface.fog=new THREE.Fog(HORIZON,90,520);
// sky: a soft gradient, brighter and slightly cooler overhead, so air and ground read as separate
const sky=new THREE.Mesh(new THREE.SphereGeometry(1300,48,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
 uniforms:{uTop:{value:new THREE.Color('#f4f3f0')},uMid:{value:new THREE.Color('#ebe8e2')},uHor:{value:HORIZON},uSun:{value:new THREE.Vector3(0,1,0)},uSunC:{value:new THREE.Color('#fff4e6')},uGlow:{value:0},uBand:{value:0},uBandC:{value:new THREE.Color('#e2e7ec')}},
 vertexShader:`varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform vec3 uTop,uMid,uHor,uSun,uSunC,uBandC;uniform float uGlow,uBand;varying vec3 vD;void main(){float y=vD.y;vec3 c=mix(uHor,uMid,smoothstep(0.,.08,y));c=mix(c,uTop,smoothstep(.08,.6,y));float s=max(dot(normalize(vD),uSun),0.);c+=uSunC*uGlow*(pow(s,900.)*1.4+pow(s,12.)*.22);c=mix(c,uBandC,uBand*(1.-smoothstep(0.,.05,abs(y-.02))));gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`}));
sky.renderOrder=-1;sky.frustumCulled=false;surface.add(sky);
const pmrem=new THREE.PMREMGenerator(renderer),envScene=new THREE.Scene();envScene.add(new THREE.Mesh(sky.geometry,sky.material));let envRT=null,envT=99;
function updateEnvMap(dt){envT+=dt;if(envT<2)return;envT=0;const rt=pmrem.fromScene(envScene,0,1,1500),first=!envRT;if(envRT)envRT.dispose();envRT=rt;
 sandMat.envMap=rt.texture;for(const it of Object.values(items))if(it.world==='surface')it.g.traverse(o=>{if(o.userData.real){o.material.envMap=rt.texture;o.material.envMapIntensity=.45;if(first)o.material.needsUpdate=true;}});
 if(first)sandMat.needsUpdate=true;}
const hemi=new THREE.HemisphereLight('#f6f4ef','#cdc3b1',1.45);surface.add(hemi);
const sun=new THREE.DirectionalLight('#fff4e6',2.6);
const sunDir=new THREE.Vector3(-.7,.46,-.3).normalize();
sun.castShadow=true;sun.shadow.mapSize.set(touch?1024:2048,touch?1024:2048);
Object.assign(sun.shadow.camera,{left:-150,right:150,top:150,bottom:-150,near:1,far:700});
sun.shadow.bias=-.0004;sun.shadow.normalBias=.5;
surface.add(sun,sun.target);

/* ---------- slow dusty wind: soft haze drifting low over the sand, plus fine grains ---------- */
const WIND=new THREE.Vector3(1,0,.35).normalize();
const dustVS=`attribute float aSize;attribute float aAlpha;varying float vA;uniform float uScale,uNear,uFar,uFadeIn,uMul;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;float d=-mv.z;gl_PointSize=aSize*uScale/max(d,.1);vA=aAlpha*uMul*(1.-smoothstep(uNear,uFar,d))*smoothstep(uFadeIn*.2,uFadeIn,d);}`;
const dustFS=`uniform vec3 uColor;uniform float uSoft;varying float vA;
void main(){float r=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-r),uSoft)*vA;if(a<.002)discard;gl_FragColor=vec4(uColor,a);
#include <colorspace_fragment>
}`;
const winds=[];let windMul=1;
function windLayer(n,s0,s1,a0,a1,R,y0,y1,speed,soft,bob,fadeIn,col){
 const pos=new Float32Array(n*3),sz=new Float32Array(n),al=new Float32Array(n),hy=new Float32Array(n),ph=new Float32Array(n);
 for(let i=0;i<n;i++){pos[i*3]=800+(rnd()-.5)*2*R;pos[i*3+2]=905+(rnd()-.5)*2*R;hy[i]=lerp(y0,y1,rnd());sz[i]=lerp(s0,s1,rnd());al[i]=lerp(a0,a1,rnd());ph[i]=rnd()*TAU;}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('aSize',new THREE.BufferAttribute(sz,1));g.setAttribute('aAlpha',new THREE.BufferAttribute(al,1));
 const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uColor:{value:new THREE.Color(col)},uScale:{value:600},uMul:{value:1},uNear:{value:surface.fog.near},uFar:{value:surface.fog.far*.8},uSoft:{value:soft},uFadeIn:{value:fadeIn}},vertexShader:dustVS,fragmentShader:dustFS});
 const p=new THREE.Points(g,m);p.frustumCulled=false;p.renderOrder=2;surface.add(p);
 winds.push({p,pos,hy,ph,n,R,speed,bob});}
windLayer(170,16,46,.022,.055,190,.5,5,1.3,2.2,.5,22,'#efe9df');   // low drifting haze
windLayer(1400,.025,.06,.25,.55,70,.1,3,3,1.4,.35,1.5,'#efe8dc'); // fine grains
windLayer(130,40,95,.022,.055,230,12,70,2.2,2.6,3,40,'#d9dad9');  // fog moving between elevations (Mountains, Cleft)
function stepWind(dt,t){const cx=camera.position.x,cz=camera.position.z;
 for(const w of winds){const R2=2*w.R,a=w.pos;
  for(let i=0;i<w.n;i++){let x=a[i*3]+WIND.x*w.speed*windMul*dt,z=a[i*3+2]+WIND.z*w.speed*windMul*dt;
   x=cx+((x-cx+w.R)%R2+R2)%R2-w.R;z=cz+((z-cz+w.R)%R2+R2)%R2-w.R;
   a[i*3]=x;a[i*3+2]=z;a[i*3+1]=Hfast(x,z)+w.hy[i]+Math.sin(t*.25+w.ph[i])*w.bob;}
  w.p.geometry.attributes.position.needsUpdate=true;}}

const placed=[],surfPick=[],underPick=[],items={},colliders=[];
function finishItem(it,list){it.site.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(it.g);it.center=box.getCenter(new THREE.Vector3()).sub(it.site.position);it.radius=box.getSize(new THREE.Vector3()).length()/2;it.top=box.max.y-it.site.position.y;it.revealT=0;it.revealTo=0;it.g.traverse(o=>{if(o.isMesh){o.userData.item=it;list.push(o);}});}
const aoTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(0,0,0,1)');gr.addColorStop(.45,'rgba(0,0,0,.6)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);})();
const aoMat=new THREE.MeshBasicMaterial({color:'#000',alphaMap:aoTex,transparent:true,opacity:.28,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
const aoGeo=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
function contact(parent,obj,y,pad=1.25){parent.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(obj),sz=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3()).sub(parent.position);const m=new THREE.Mesh(aoGeo,aoMat);m.scale.set(sz.x*pad+2,1,sz.z*pad+2);m.position.set(c.x,y,c.z);m.renderOrder=1;parent.add(m);}
function addSite(id,wx,wz,r,f,build,o={}){const base=rawH(wx,wz);flats.push({x:wx,z:wz,r,f,base});
 const site=new THREE.Group();site.userData.w=[wx,wz];site.position.y=base;surface.add(site);placed.push(site);
 let top=0;if(o.slab){M(B(o.slab,1.2,o.slab),slabMat,0,0,0,site);top=.6;}
 const g=build();g.position.y=top;g.rotation.y=o.rot||0;site.add(g);contact(site,o.slab?site:g,.05,o.slab?1.1:1.25);
 if(id){const it={id,...INFO[id],site,g,world:'surface',base0:top};finishItem(it,surfPick);items[id]=it;if(o.col)colliders.push({site,r:o.col,h:it.top});}
 return site;}

addSite('runner',790,832,10,12,shoe,{slab:17,rot:.55});
addSite('stool',824,848,8,10,stool,{slab:12});
addSite('vessel',760,852,8,10,vessel,{slab:13,rot:-.4});
addSite('sanctuary',756,700,30,20,sanctuary,{col:26});
addSite('observatory',905,690,12,12,observatory,{col:10.5});
addSite('longhouse',636,770,38,16,longhouse,{col:30});
addSite('suspended',870,585,28,14,suspended);
addSite('tower',700,560,9,10,tower,{col:8.5});
// the Cleft: one architectural entrance excavated into the mountain at the end of the rupture
addSite('entrance',2402,415,16,10,entrance,{rot:.97,col:10});
// landmarks distributed through the other territories
addSite(null,1900,430,9,10,tower);addSite(null,350,1560,38,16,longhouse,{rot:-.6});addSite(null,1820,620,30,20,sanctuary,{rot:1.2});
addSite(null,2700,1500,14,12,observatory);addSite(null,1100,2600,30,20,sanctuary,{rot:-.4});
addSite(null,2200,2150,28,14,suspended,{rot:.9});addSite(null,1500,3000,9,10,tower);
addSite(null,1700,1650,12,12,observatory);addSite(null,2550,2650,38,16,longhouse,{rot:.3});addSite(null,250,2400,9,10,tower);
// scattered fragments on open ground (Field, Steppe, Salt Basin)
for(let i=0;i<260;i++){const x=rnd()*W,z=rnd()*W,k=rnd(),r=regionAt(x,z);if(r[2]+r[4]>.2)continue;if(flats.some(s=>Math.hypot(wrap(x-s.x),wrap(z-s.z))<s.r+s.f+8))continue;
 const site=new THREE.Group();site.userData.w=[x,z];site.position.y=H(x,z);surface.add(site);placed.push(site);
 if(k<.38){const h=3+rnd()*11;M(B(.8+rnd(),h,2+rnd()*4),concMat,0,h/2-1.2,0,site).rotation.y=rnd()*3;}
 else if(k<.66)M(B(6+rnd()*9,.7,5+rnd()*7),slabMat,0,0,0,site).rotation.y=rnd()*3;
 else if(k<.84){const rad=1.5+rnd()*3;M(new THREE.SphereGeometry(rad,40,20),plasterMat,0,-rad*.35,0,site);}
 else M(B(10+rnd()*26,2+rnd()*3,.7),concMat,0,.6,0,site).rotation.y=rnd()*3;}

// terrain mesh follows the camera. When it steps, existing samples are shifted and only the new edge rows are computed.
const S=2000,N=250,TC=S/N,SNAP=TC*2,NV=(N+1)*(N+1);
const tGeo=new THREE.PlaneGeometry(S,S,N,N);tGeo.rotateX(-Math.PI/2);
const tPos=tGeo.attributes.position,tNor=tGeo.attributes.normal,tBase=Float32Array.from(tPos.array);
const tCol=new Float32Array(NV*3).fill(1),tReg=new Float32Array(NV*4),tCl=new Float32Array(NV*2);
tGeo.setAttribute('color',new THREE.BufferAttribute(tCol,3));tGeo.setAttribute('aReg',new THREE.BufferAttribute(tReg,4));tGeo.setAttribute('aCl',new THREE.BufferAttribute(tCl,2));
let tY=new Float32Array(NV),tY2=new Float32Array(NV),tR2=new Float32Array(NV*4),tC2=new Float32Array(NV*2);
const terrain=new THREE.Mesh(tGeo,sandMat);terrain.receiveShadow=true;terrain.frustumCulled=false;surface.add(terrain);
let tcx=NaN,tcz=NaN;
function sampleVert(i,sx,sz,Y,R,Cl){const x=sx+tBase[i*3],z=sz+tBase[i*3+2];Y[i]=flatten(x,z,sample(x,z));const r=SMP.r;R[i*4]=r[0];R[i*4+1]=r[1];R[i*4+2]=r[2];R[i*4+3]=r[3];Cl[i*2]=r[4];Cl[i*2+1]=SMP.t;}
function finishTerrain(){const R1=N+1;
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const k=j*R1+i;tPos.array[k*3+1]=tY[k];
  const hl=tY[j*R1+Math.max(0,i-1)],hr=tY[j*R1+Math.min(N,i+1)],hd=tY[Math.max(0,j-1)*R1+i],hu=tY[Math.min(N,j+1)*R1+i];
  let nx=(hl-hr)/(2*TC),nz=(hd-hu)/(2*TC);const l=Math.hypot(nx,1,nz);tNor.array[k*3]=nx/l;tNor.array[k*3+1]=1/l;tNor.array[k*3+2]=nz/l;
  const sh=clamp(1-(1-1/l)*1.4,.9,1.02);tCol[k*3]=tCol[k*3+1]=tCol[k*3+2]=sh;}
 tPos.needsUpdate=tNor.needsUpdate=true;tGeo.attributes.color.needsUpdate=tGeo.attributes.aReg.needsUpdate=tGeo.attributes.aCl.needsUpdate=true;}
function updateTerrain(cx,cz){const sx=Math.round(cx/SNAP)*SNAP,sz=Math.round(cz/SNAP)*SNAP;if(sx===tcx&&sz===tcz)return;
 const R1=N+1;
 if(isNaN(tcx)){for(let i=0;i<NV;i++)sampleVert(i,sx,sz,tY,tReg,tCl);}
 else{const di=Math.round(wrap(sx-tcx)/TC),dj=Math.round(wrap(sz-tcz)/TC);
  if(Math.abs(di)>N/2||Math.abs(dj)>N/2){for(let i=0;i<NV;i++)sampleVert(i,sx,sz,tY,tReg,tCl);}
  else if(di||dj){for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const k=j*R1+i,oi=i+di,oj=j+dj;
    if(oi>=0&&oi<=N&&oj>=0&&oj<=N){const o=oj*R1+oi;tY2[k]=tY[o];tR2[k*4]=tReg[o*4];tR2[k*4+1]=tReg[o*4+1];tR2[k*4+2]=tReg[o*4+2];tR2[k*4+3]=tReg[o*4+3];tC2[k*2]=tCl[o*2];tC2[k*2+1]=tCl[o*2+1];}
    else sampleVert(k,sx,sz,tY2,tR2,tC2);}
   [tY,tY2]=[tY2,tY];tReg.set(tR2);tCl.set(tC2);}}
 tcx=sx;tcz=sz;terrain.position.set(sx,0,sz);finishTerrain();}
// height of the rendered terrain under any point near the camera (cheap: reads the mesh grid)
function Hfast(x,z){const fx=(wrap(x-tcx)+S/2)/TC,fz=(wrap(z-tcz)+S/2)/TC;if(!(fx>=0&&fx<N&&fz>=0&&fz<N))return H(x,z);
 const i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j,R1=N+1,a=tY[j*R1+i],b=tY[j*R1+i+1],c=tY[(j+1)*R1+i],d=tY[(j+1)*R1+i+1];return lerp(lerp(a,b,u),lerp(c,d,u),v);}
/* ---------- stones and grass, placed by a fixed pattern so they wrap with the world; each region has its own ---------- */
function rockGeo(sd){const g=new THREE.IcosahedronGeometry(1,1),p=g.attributes.position,v=new THREE.Vector3();
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const k=1+(hash3(Math.round(v.x*100),Math.round(v.y*100),Math.round(v.z*100)+sd)-.5)*.55;p.setXYZ(i,v.x*k,v.y*k*(.45+sd*.08),v.z*k*(.8+sd*.1));}
 g.computeVertexNormals();return g;}
function hash3(a,b,c){let h=(a*374761393+b*668265263+c*1440662683)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
const rockMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.95,flatShading:true});
const ROCKMAX=1800;
const rocks=[0,1,2].map(k=>{const m=new THREE.InstancedMesh(rockGeo(k),rockMat,ROCKMAX);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;m.count=0;surface.add(m);return m;});
// per region: density, base size, size spread, colour
const ROCKR=[[.5,.035,.32,'#9c9184'],[.38,.05,.5,'#8d7d6e'],[.5,.08,1.6,'#3e3d3b'],[.04,.02,.05,'#c4bcb0'],[.32,.08,1.2,'#2b2b2a']].map(a=>({d:a[0],s:a[1],v:a[2],c:new THREE.Color(a[3])}));
const CELL=3.2,RR=36,PER=Math.round(W/CELL),rockC=new THREE.Color(),rm=new THREE.Matrix4(),rq=new THREE.Quaternion(),re=new THREE.Euler(),rpos=new THREE.Vector3(),rsc=new THREE.Vector3(),rr=new Float32Array(5);
let rci=NaN,rcj=NaN;
function updateRocks(cx,cz){const ci=Math.floor(cx/CELL),cj=Math.floor(cz/CELL);if(ci===rci&&cj===rcj)return;rci=ci;rcj=cj;const cnt=[0,0,0];
 for(let di=-RR;di<=RR;di++)for(let dj=-RR;dj<=RR;dj++){if(di*di+dj*dj>RR*RR)continue;const i=ci+di,j=cj+dj,im=((i%PER)+PER)%PER,jm=((j%PER)+PER)%PER;
  const roll=hash3(im,jm,1);if(roll>.5)continue;const x=(i+hash3(im,jm,2))*CELL,z=(j+hash3(im,jm,3))*CELL;
  regionW(x,z,rr);let b=0;for(let q=1;q<5;q++)if(rr[q]>rr[b])b=q;const R=ROCKR[b];if(roll>R.d)continue;
  if(flats.some(f=>Math.hypot(wrap(x-f.x),wrap(z-f.z))<f.r*.95))continue;
  const k=Math.floor(hash3(im,jm,4)*3),m=rocks[k];if(cnt[k]>=ROCKMAX)continue;
  const sz=R.s+Math.pow(hash3(im,jm,5),5)*R.v;
  re.set((hash3(im,jm,6)-.5)*.5,hash3(im,jm,7)*TAU,(hash3(im,jm,8)-.5)*.5);rq.setFromEuler(re);
  rpos.set(x,Hfast(x,z)+sz*.05,z);rsc.set(sz,sz,sz);rm.compose(rpos,rq,rsc);m.setMatrixAt(cnt[k],rm);
  m.setColorAt(cnt[k],rockC.copy(R.c).multiplyScalar(.8+hash3(im,jm,9)*.32));cnt[k]++;}
 rocks.forEach((m,k)=>{m.count=cnt[k];m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;});}
// Steppe grass: sparse dead silver clumps with bare soil between, swaying slowly in the wind
const grassGeo=(()=>{const pos=[];for(let b=0;b<9;b++){const a=b/9*TAU+hash3(b,3,7),lean=.25+hash3(b,5,1)*.35,h=.6+hash3(b,9,2)*.5,w=.06;
 const cx=Math.cos(a),cz=Math.sin(a),px=-cz*w,pz=cx*w,tx=cx*lean*h,tz=cz*lean*h;pos.push(-px,0,-pz, px,0,pz, tx,h,tz);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g;})();
const grassU={uTime:{value:0},uWind:{value:1}};
const grassMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.9,side:THREE.DoubleSide});
grassMat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,grassU);sh.vertexShader='uniform float uTime,uWind;\n'+sh.vertexShader.replace('#include <begin_vertex>',
 '#include <begin_vertex>\nfloat gh=position.y*position.y;vec3 ip=vec3(instanceMatrix[3]);transformed.x+=sin(uTime*1.2+ip.x*.31+ip.z*.17)*.16*gh*uWind;transformed.z+=cos(uTime*.9+ip.z*.27)*.07*gh*uWind;');
 sh.vertexShader=sh.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=vec3(0.,1.,0.);');};
const GMAX=5000,grass=new THREE.InstancedMesh(grassGeo,grassMat,GMAX);grass.receiveShadow=true;grass.frustumCulled=false;grass.count=0;surface.add(grass);
const GC=2.2,GR=34,GPER=Math.round(W/GC),grassBase=new THREE.Color('#BEB49F');let gci=NaN,gcj=NaN;
function updateGrass(cx,cz){const ci=Math.floor(cx/GC),cj=Math.floor(cz/GC);if(ci===gci&&cj===gcj)return;gci=ci;gcj=cj;let n=0;
 for(let di=-GR;di<=GR&&n<GMAX;di++)for(let dj=-GR;dj<=GR;dj++){if(di*di+dj*dj>GR*GR)continue;const i=ci+di,j=cj+dj,im=((i%GPER)+GPER)%GPER,jm=((j%GPER)+GPER)%GPER;
  const x=(i+hash3(im,jm,11))*GC,z=(j+hash3(im,jm,12))*GC;const clump=sstep(-.12,.22,NP(x,z,400));if(clump<.02)continue;
  regionW(x,z,rr);if(rr[1]<.3||hash3(im,jm,13)>rr[1]*clump*.85)continue;
  if(flats.some(f=>Math.hypot(wrap(x-f.x),wrap(z-f.z))<f.r))continue;
  const s=.35+hash3(im,jm,14)*.55;re.set(0,hash3(im,jm,15)*TAU,0);rq.setFromEuler(re);rpos.set(x,Hfast(x,z)-.03,z);rsc.set(s,s*(.7+hash3(im,jm,16)*.6),s);rm.compose(rpos,rq,rsc);
  grass.setMatrixAt(n,rm);grass.setColorAt(n,rockC.copy(grassBase).multiplyScalar(1.05+hash3(im,jm,17)*.3));if(++n>=GMAX)break;}
 grass.count=n;grass.instanceMatrix.needsUpdate=true;if(grass.instanceColor)grass.instanceColor.needsUpdate=true;}
function placeAll(cx,cz){for(const s of placed){const w=s.userData.w;s.position.x=cx+wrap(w[0]-cx);s.position.z=cz+wrap(w[1]-cz);}}

/* ---------- fabric coverings (idle condition) ---------- */
const ray=new THREE.Raycaster(),DOWN=new THREE.Vector3(0,-1,0),tmp=new THREE.Vector3();
function makeDrape(it){if(it.drape)return;const s=it.site;s.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(it.g),c=box.getCenter(new THREE.Vector3()),sz=box.getSize(new THREE.Vector3());
 const ext=Math.max(sz.x,sz.z)*1.3+2.5,n=44,row=n+1,base0=it.base0;
 const geo=new THREE.PlaneGeometry(ext,ext,n,n);geo.rotateX(-Math.PI/2);const pos=geo.attributes.position;
 const meshes=[];it.g.traverse(o=>o.isMesh&&meshes.push(o));
 const sY=new Float32Array(pos.count);
 for(let i=0;i<pos.count;i++){ray.set(tmp.set(c.x+pos.getX(i),box.max.y+5,c.z+pos.getZ(i)),DOWN);const h=ray.intersectObjects(meshes,false)[0];sY[i]=h?h.point.y-s.position.y+.09:base0+.04;}
 const y=Float32Array.from(sY);
 for(let k=0;k<70;k++)for(let j=1;j<n;j++)for(let i=1;i<n;i++){const id=j*row+i;y[id]=Math.max((y[id-1]+y[id+1]+y[id-row]+y[id+row])*.25,sY[id]);}
 const cx=c.x-s.position.x,cz=c.z-s.position.z;
 for(let i=0;i<pos.count;i++){const px=pos.getX(i),pz=pos.getZ(i),lift=y[i]-base0;const fold=lift>.25?Math.sin(Math.atan2(pz,px)*11+px*.3)*.07*Math.min(1,lift/2):0;pos.setXYZ(i,cx+px,y[i]+fold,cz+pz);}
 geo.computeVertexNormals();
 const m=new THREE.Mesh(geo,new THREE.MeshPhysicalMaterial({color:'#E8E3DB',roughness:.92,sheen:.7,sheenRoughness:.7,sheenColor:new THREE.Color('#ffffff'),side:THREE.DoubleSide,transparent:true,opacity:0}));
 m.castShadow=m.receiveShadow=true;m.visible=false;m.userData.item=it;s.add(m);(it.world==='surface'?surfPick:underPick).push(m);it.drape=m;}

/* ---------- KOBLIVRA interior ---------- */
const under=new THREE.Scene();const DARK=new THREE.Color('#0d0c0b');
under.background=DARK;under.fog=new THREE.Fog(DARK,16,92);
under.add(new THREE.HemisphereLight('#4c463f','#100e0c',.8));
const wallMat=new THREE.MeshStandardMaterial({map:concTex,color:'#5e5a55',roughness:1,side:THREE.BackSide});
const inConc=new THREE.MeshStandardMaterial({map:concTex,color:'#a39c91',roughness:1});triplanar(inConc);triplanar(wallMat);
const inPlaster=new THREE.MeshStandardMaterial({color:'#d8d2c7',roughness:.9});
const wood=new THREE.MeshStandardMaterial({color:'#5a4938',roughness:.8});
const paper=new THREE.MeshStandardMaterial({color:'#ddd5c6',roughness:1,side:THREE.DoubleSide});
const hall=new THREE.Mesh(B(130,30,100),wallMat);hall.position.y=15;hall.receiveShadow=true;under.add(hall);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(130,100),new THREE.MeshStandardMaterial({map:dustTex,roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=.02;floor.receiveShadow=true;under.add(floor);
for(const x of[-45,-27,-9,9,27,45])M(B(2.2,30,2.2),inConc,x,15,-24,under);
// light shafts: brightest where you look through the middle of the beam, fading to nothing at its edges and toward the floor
const shaftMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
 uniforms:{uColor:{value:new THREE.Color('#ffe9cf')},uOp:{value:.09}},
 vertexShader:`varying vec3 vN,vV;varying float vY,vD;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);vY=uv.y;vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform vec3 uColor;uniform float uOp;varying vec3 vN,vV;varying float vY,vD;void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),3.);float a=uOp*f*smoothstep(0.,.35,vY)*(1.-smoothstep(30.,90.,vD));gl_FragColor=vec4(uColor*a,a);
#include <colorspace_fragment>
}`});
const glowMat=new THREE.MeshBasicMaterial({color:'#fff3e2'});
const spots=[];function spot(x,z,tx,tz,ang,int,shadow){const s=new THREE.SpotLight('#ffecd8',int*1.35,0,ang*1.5,1,2);spots.push({s,base:int*1.35});s.position.set(x,29.6,z);s.target.position.set(tx,0,tz);under.add(s,s.target);
 if(shadow){s.castShadow=true;s.shadow.mapSize.set(1024,1024);s.shadow.bias=-.0003;s.shadow.camera.near=4;s.shadow.radius=6;s.shadow.blurSamples=16;}
 const a=new THREE.Vector3(tx,0,tz),b=new THREE.Vector3(x,29.6,z),d=new THREE.Vector3().subVectors(b,a),len=d.length();
 const cone=new THREE.Mesh(new THREE.CylinderGeometry(.8,Math.tan(ang)*len*1.15,len,48,1,true),shaftMat);cone.position.copy(a).addScaledVector(d,.5);cone.quaternion.setFromUnitVectors(UP,d.normalize());under.add(cone);
 M(B(1.6,.3,1.6),glowMat,x,29.9,z,under);}
spot(0,6,0,6,.2,5200,true);spot(-22,-6,-22,-6,.16,4600,true);spot(20,-4,20,-4,.17,4600,true);spot(12,24,12,24,.1,3600,true);spot(-42,-34,-40,-36,.2,3000,false);spot(42,30,45,34,.18,2600,false);
function addUnder(id,x,z,build){const site=new THREE.Group();site.position.set(x,0,z);under.add(site);const g=build();site.add(g);const it={id,...INFO[id],site,g,world:'under',base0:0};finishItem(it,underPick);items[id]=it;return it;}
// working table (static)
const table=new THREE.Group();table.position.set(0,0,6);under.add(table);
M(B(22,.3,3.2),wood,0,2.2,0,table);for(const x of[-9,0,9])M(B(.3,2.05,2.8),wood,x,1.03,0,table);
for(let i=0;i<5;i++){const p=M(new THREE.PlaneGeometry(1.3,1.8),paper,3+i*1.15,2.37,(rnd()-.5)*.8,table);p.rotation.set(-Math.PI/2,0,(rnd()-.5)*.5);}
for(let i=0;i<4;i++)M(new THREE.CylinderGeometry(.3+rnd()*.3,.35,.5+rnd()*.6,24),inPlaster,-8.5+i*1.1,2.6,.6,table);
addUnder('mould',-4,6,()=>{const g=new THREE.Group();M(B(3,.8,1.4),inPlaster,0,2.75,0,g);M(B(3,.8,1.4),inPlaster,.4,2.75,1.6,g).rotation.y=.12;M(new THREE.CapsuleGeometry(.4,2,8,16),new THREE.MeshStandardMaterial({color:'#efe9df',roughness:.6}),-.2,3.2,-.1,g).rotation.z=Math.PI/2;return g;});
addUnder('sculpt',-22,-6,()=>{const g=new THREE.Group();M(B(4.5,1,4.5),inConc,0,.5,0,g);M(B(2.4,3.2,2),inPlaster,0,2.6,0,g).rotation.y=.4;M(new THREE.SphereGeometry(1.3,40,24),inPlaster,.3,4.9,.2,g).scale.set(1,1.3,.8);M(B(1.2,1.2,1.2),inPlaster,1.6,1.6,1.4,g).rotation.set(.3,.5,.1);return g;});
const cov=addUnder('covered',20,-4,()=>{const g=new THREE.Group();M(B(4,5,3),inConc,0,2.5,0,g);M(new THREE.CylinderGeometry(1.2,1.6,3,32),inConc,2.6,1.5,1,g);M(new THREE.SphereGeometry(1,24,16),inConc,-.6,5.6,0,g);return g;});
addUnder('libretto',12,24,()=>{const g=new THREE.Group();M(B(1.4,1.15,.9),inConc,0,.58,0,g);const t=M(B(1.9,.1,1.3),inConc,0,1.22,0,g);t.rotation.x=-.28;const bm=new THREE.MeshStandardMaterial({color:'#e9e1cf',roughness:.9});for(const s of[-1,1]){const p=M(B(.86,.05,1.12),bm,s*.44,1.34,.02,g);p.rotation.set(-.28,0,-s*.07);}return g;});
for(let i=0;i<5;i++){const p=M(new THREE.PlaneGeometry(3,4.2),paper,-30+i*5.5,2.4,-49.3,under);p.rotation.x=-.12;}
for(let i=0;i<10;i++)M(B(.6+rnd()*1.6,.3+rnd()*.8,.6+rnd()*1.4),inConc,-63,0.6+(i%3)*2.2,-30+i*6,under);
for(let i=0;i<26;i++)M(B(.2+rnd()*.7,.12+rnd()*.3,.2+rnd()*.6),inPlaster,(rnd()-.5)*40,.15,(rnd()-.5)*30,under).rotation.y=rnd()*3;
const dustN=1800,dp=new Float32Array(dustN*3);for(let i=0;i<dustN;i++){dp[i*3]=(rnd()-.5)*110;dp[i*3+1]=rnd()*26;dp[i*3+2]=(rnd()-.5)*90;}
const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.BufferAttribute(dp,3));
const dust=new THREE.Points(dg,new THREE.PointsMaterial({color:'#e9dfce',size:.07,transparent:true,opacity:.45,depthWrite:false}));under.add(dust);
makeDrape(cov);cov.drape.visible=true;cov.drape.material.opacity=1;cov.drape.material.transparent=false;cov.drape.material.color.set('#42403D');cov.drape.material.sheenColor.set('#5b5955');cov.g.visible=false;

/* ---------- state ---------- */
let world='surface',mode='explore',cur=null,save=null,surfSave=null,orbit=null,tw=null,idle=false,idleT=0;
const LIM={surface:{min:5,max:70},under:{min:1.7,max:9}};
const ctl={x:800,z:905,alt:20,altT:20,yaw:0,pitch:-.17,vx:0,vz:0,gy:0};
const curLook=new THREE.Vector3();
ctl.gy=H(ctl.x,ctl.z);
const dirOf=(yaw,p)=>new THREE.Vector3(-Math.sin(yaw)*Math.cos(p),Math.sin(p),-Math.cos(yaw)*Math.cos(p));
camera.position.set(ctl.x,ctl.gy+ctl.alt,ctl.z);curLook.copy(camera.position).addScaledVector(dirOf(ctl.yaw,ctl.pitch),20);
const ground=(x,z)=>world==='surface'?H(x,z):0;
function syncCtl(){const p=camera.position,d=tmp.subVectors(curLook,p);ctl.x=p.x;ctl.z=p.z;ctl.yaw=Math.atan2(-d.x,-d.z);ctl.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));const g=ground(p.x,p.z);ctl.gy=g;ctl.alt=ctl.altT=clamp(p.y-g,LIM[world].min,LIM[world].max);ctl.vx=ctl.vz=0;}
function tween(toP,toL,dur,done,extra){const dist=camera.position.distanceTo(toP);tw={fp:camera.position.clone(),fl:curLook.clone(),tp:toP,tl:toL,t:0,dur,done,extra,lift:dist>60?Math.min(world==='surface'?170:40,dist*.15):0};mode='tween';}

/* ---------- inspection ---------- */
function orbitPos(){const o=orbit,v=new THREE.Vector3(Math.sin(o.theta)*Math.cos(o.phi),Math.sin(o.phi),Math.cos(o.theta)*Math.cos(o.phi)).multiplyScalar(o.dist).add(o.c);v.y=Math.max(v.y,ground(v.x,v.z)+1.5);return v;}
function enterInspect(it){if(mode==='tween')return;closeIndex();
 if(!cur)save={pos:camera.position.clone(),look:curLook.clone()};else cur.revealTo=0;
 cur=it;const c=it.site.position.clone().add(it.center),arch=it.type==='arch';
 const th=Math.atan2(camera.position.x-c.x,camera.position.z-c.z);const dist=it.radius*(arch?2.1:2.7),phi=arch?.3:.42;
 orbit={c,r:it.radius,theta:th,thetaT:th,phi,phiT:phi,dist,distT:dist};
 const to=orbitPos();tween(to,c.clone(),clamp(1.3+camera.position.distanceTo(to)/220,1.4,3.4),()=>{mode='inspect';});
 openPanel(it);hideHint();}
function leaveInspect(){if(!cur||mode==='tween')return;cur.revealTo=0;closePanel();const s=save;
 tween(s.pos.clone(),s.look.clone(),clamp(1.2+camera.position.distanceTo(s.pos)/220,1.3,3),()=>{cur=null;orbit=null;syncCtl();mode='explore';});}

/* ---------- crossing between the worlds: a slow fade, no walk-through ---------- */
const fadeEl=$('#fade');const fade=v=>fadeEl.style.opacity=v;const V=(x,y,z)=>new THREE.Vector3(x,y,z);
function cross(toWorld,place,arrive){if(mode==='tween'||world===toWorld)return;closeIndex();closeBook();tip.style.opacity=0;
 if(cur){cur.revealTo=0;closePanel();}
 const p=camera.position.clone(),l=curLook.clone(),drift=toWorld==='under'?-1.2:1.2;
 tween(p.clone().add(V(0,drift,0)),l.clone().add(V(0,drift*1.5,0)),1.8,()=>{
  tween(camera.position.clone(),curLook.clone(),.45,()=>{
   world=toWorld;setChrome();cur=null;orbit=null;
   place();if(world==='surface')placeAll(camera.position.x,camera.position.z);
   tween(arrive.pos,arrive.look,2.4,()=>{syncCtl();mode='explore';},k=>fade(1-k));
  },()=>fade(1));
 },k=>fade(k));hideHint();}
function descend(){if(world!=='surface')return;surfSave=cur?save:{pos:camera.position.clone(),look:curLook.clone()};
 cross('under',()=>{camera.position.set(0,3.6,40);curLook.set(0,2.6,4);},{pos:V(0,2.6,36),look:V(0,2.2,0)});}
function ascend(){if(world!=='under')return;const s=surfSave;
 cross('surface',()=>{camera.position.copy(s.pos).add(V(0,-1.5,0));curLook.copy(s.look).add(V(0,-2,0));},{pos:s.pos.clone(),look:s.look.clone()});}

/* ---------- environment: day/night and weather (test controls now; live location, time and weather later) ---------- */
const C=h=>new THREE.Color(h);
const NIGHT={top:'#07090e',mid:'#0d1018',hor:'#171b23',sun:'#8fa3c8',si:.35,hs:'#2a3242',hg:'#121317',hi:.45};
const KF=[[0,NIGHT],[5,NIGHT],
 [6.2,{top:'#5d6678',mid:'#a99a95',hor:'#d9b49a',sun:'#ffb27a',si:.9,hs:'#b8b2b0',hg:'#6d5e50',hi:.8}],
 [8,{top:'#d4dae1',mid:'#e1ddd6',hor:'#d3cbc1',sun:'#ffe9cf',si:2.2,hs:'#eeeeec',hg:'#b8aa9c',hi:1.3}],
 [12.5,{top:'#c4d0dc',mid:'#dedcd9',hor:'#cbc8c4',sun:'#fff4e6',si:2.6,hs:'#eef0f2',hg:'#b8aa9c',hi:1.45}],
 [16.5,{top:'#cad2da',mid:'#e0dad2',hor:'#d2c8bb',sun:'#ffe3c2',si:2.3,hs:'#f0eeea',hg:'#b8aa9c',hi:1.35}],
 [18.4,{top:'#8e95a6',mid:'#d4ab95',hor:'#e6a985',sun:'#ff9655',si:1.2,hs:'#c9b3a6',hg:'#6b5444',hi:.85}],
 [19.6,{top:'#1d2130',mid:'#3c3a48',hor:'#5a4a4c',sun:'#8fa3c8',si:.3,hs:'#3a3d4c',hg:'#17171b',hi:.5}],
 [21,NIGHT],[24,NIGHT]].map(([h,k])=>[h,{top:C(k.top),mid:C(k.mid),hor:C(k.hor),sun:C(k.sun),si:k.si,hs:C(k.hs),hg:C(k.hg),hi:k.hi}]);
const WX={
 clear:   {label:'Clear',   near:150,far:820,tint:'#ffffff',ta:0,  sun:1,  hemi:1,   wind:1,  haze:1,  grain:1,  rain:0,wet:0,stars:1,glow:1,snow:0,storm:0},
 overcast:{label:'Overcast',near:100,far:600,tint:'#b9bab9',ta:.55,sun:.22,hemi:1.25,wind:1.4,haze:.9, grain:.8, rain:0,wet:0,stars:0,glow:.1,snow:0,storm:0},
 mist:    {label:'Mist',    near:8,far:170,tint:'#dedcd9',ta:.6, sun:.45,hemi:1.15,wind:.5, haze:1.6,grain:.4, rain:0,wet:0,stars:0,glow:.3,snow:0,storm:0},
 dust:    {label:'Dust storm',near:12,far:230,tint:'#a58469',ta:.7,sun:.3,hemi:1.05,wind:6, haze:3.6,grain:2.2,rain:0,wet:0,stars:0,glow:.2,snow:0,storm:0},
 storm:   {label:'Thunderstorm',near:40,far:380,tint:'#59626c',ta:.75,sun:.08,hemi:.8,wind:3.2,haze:.5,grain:0,rain:1.5,wet:1,stars:0,glow:0,snow:0,storm:1},
 snow:    {label:'Snow',    near:50,far:420,tint:'#e2e7ec',ta:.6, sun:.25,hemi:1.25,wind:.7,haze:.4,grain:0,rain:0,wet:.2,stars:0,glow:.1,snow:1,storm:0},
 rain:    {label:'Rain',    near:60,far:470,tint:'#98a1a5',ta:.6, sun:.15,hemi:1.1, wind:1.6,haze:.6, grain:0,  rain:1,wet:1,stars:0,glow:0,snow:0,storm:0}};
const WXK=Object.keys(WX);
const env={hour:10,play:false,live:false,secPerDay:120,weather:'clear',wcycle:false,wtimer:0};
const wc={};for(const k in WX.clear)if(typeof WX.clear[k]==='number')wc[k]=WX.clear[k];const wTint=C('#ffffff');
// stars
const starN=1400,sp=new Float32Array(starN*3);for(let i=0;i<starN;i++){const u=rnd()*TAU,v=Math.acos(rnd()*.95);sp[i*3]=Math.sin(v)*Math.cos(u)*850;sp[i*3+1]=Math.cos(v)*850;sp[i*3+2]=Math.sin(v)*Math.sin(u)*850;}
const sg2=new THREE.BufferGeometry();sg2.setAttribute('position',new THREE.BufferAttribute(sp,3));
const stars=new THREE.Points(sg2,new THREE.PointsMaterial({color:'#dfe6f2',size:1.6,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false}));stars.frustumCulled=false;surface.add(stars);
// rain streaks around the camera
const rainN=2200,rp=new Float32Array(rainN*6);
const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(rp,3));
const rainL=new THREE.LineSegments(rg,new THREE.LineBasicMaterial({color:'#d3d9de',transparent:true,opacity:0,depthWrite:false}));rainL.frustumCulled=false;rainL.visible=false;surface.add(rainL);
for(let i=0;i<rainN;i++){rp[i*6]=(rnd()-.5)*100;rp[i*6+1]=rnd()*45-15;rp[i*6+2]=(rnd()-.5)*100;}
let rainInit=false;
function stepRain(dt){const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;if(!rainInit){for(let i=0;i<rainN;i++){rp[i*6]+=cx;rp[i*6+1]+=cy;rp[i*6+2]+=cz;}rainInit=true;}
 for(let i=0;i<rainN;i++){let o=i*6,x=rp[o],y=rp[o+1]-26*dt,z=rp[o+2];x+=WIND.x*4*dt;z+=WIND.z*4*dt;
  if(y<cy-15||Math.abs(x-cx)>50||Math.abs(z-cz)>50){x=cx+(rnd()-.5)*100;z=cz+(rnd()-.5)*100;y=cy+15+rnd()*15;}
  rp[o]=x;rp[o+1]=y;rp[o+2]=z;rp[o+3]=x-WIND.x*.25;rp[o+4]=y+1.3;rp[o+5]=z-WIND.z*.25;}
 rg.attributes.position.needsUpdate=true;}
// snowflakes drifting around the camera
const snowN=3200,snp=new Float32Array(snowN*3),snPh=new Float32Array(snowN);
for(let i=0;i<snowN;i++){snp[i*3]=(rnd()-.5)*90;snp[i*3+1]=rnd()*40-12;snp[i*3+2]=(rnd()-.5)*90;snPh[i]=rnd()*TAU;}
const flakeTex=(()=>{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),gr=g.createRadialGradient(16,16,0,16,16,16);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.5,'rgba(255,255,255,.6)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,32,32);return new THREE.CanvasTexture(c);})();
const sng=new THREE.BufferGeometry();sng.setAttribute('position',new THREE.BufferAttribute(snp,3));
const snowP=new THREE.Points(sng,new THREE.PointsMaterial({map:flakeTex,color:'#ffffff',size:.16,transparent:true,opacity:0,depthWrite:false}));snowP.frustumCulled=false;snowP.visible=false;surface.add(snowP);
let snowInit=false,snowCover=0;
function stepSnow(dt,t){const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;if(!snowInit){for(let i=0;i<snowN;i++){snp[i*3]+=cx;snp[i*3+1]+=cy;snp[i*3+2]+=cz;}snowInit=true;}
 for(let i=0;i<snowN;i++){const o=i*3;let x=snp[o]+(WIND.x*1.2+Math.sin(t*.6+snPh[i])*.5)*dt,y=snp[o+1]-1.3*dt,z=snp[o+2]+(WIND.z*1.2+Math.cos(t*.5+snPh[i])*.5)*dt;
  if(y<cy-12||Math.abs(x-cx)>45||Math.abs(z-cz)>45){x=cx+(rnd()-.5)*90;z=cz+(rnd()-.5)*90;y=cy+20+rnd()*10;}
  snp[o]=x;snp[o+1]=y;snp[o+2]=z;}
 sng.attributes.position.needsUpdate=true;}
// lightning: a distant bolt, a flash of the whole sky, thunder a moment later
let flash=0,flashT=4,flashSeq=[];
const boltG=new THREE.BufferGeometry(),boltP=new Float32Array(60*3);boltG.setAttribute('position',new THREE.BufferAttribute(boltP,3));
const bolt=new THREE.Line(boltG,new THREE.LineBasicMaterial({color:'#f3f6ff',transparent:true,opacity:0,fog:false,depthWrite:false}));bolt.frustumCulled=false;bolt.visible=false;surface.add(bolt);
function makeBolt(){const a=rnd()*TAU,d=260+rnd()*120,cx=camera.position.x+Math.cos(a)*d,cz=camera.position.z+Math.sin(a)*d,gy=H(cx,cz);let x=cx,z=cz;
 for(let i=0;i<60;i++){const y=gy+180-i*3.1;boltP[i*3]=x;boltP[i*3+1]=y;boltP[i*3+2]=z;x+=(rnd()-.5)*7;z+=(rnd()-.5)*7;}boltG.attributes.position.needsUpdate=true;}
let actx=null;
function thunder(delay,strength){if(!actx)return;try{const sr=actx.sampleRate,len=sr*4,buf=actx.createBuffer(1,len,sr),d=buf.getChannelData(0);let v=0;
 for(let i=0;i<len;i++){v=v*.985+(Math.random()*2-1)*.15;const t=i/sr;d[i]=v*Math.min(1,t*12)*Math.exp(-t*1.1)*(1+.6*Math.sin(t*7)*Math.exp(-t*2));}
 const src=actx.createBufferSource(),lp=actx.createBiquadFilter(),g=actx.createGain();src.buffer=buf;lp.type='lowpass';lp.frequency.value=180+strength*120;g.gain.value=.9*strength;
 src.connect(lp).connect(g).connect(actx.destination);src.start(actx.currentTime+delay);}catch(e){}}
function stepLightning(dt){if(wc.storm<.5||world!=='surface'){flash=Math.max(0,flash-dt*4);return;}
 flashT-=dt;if(flashT<=0){flashT=4+rnd()*8;makeBolt();flashSeq=[0,.09,.22].map(t=>t+performance.now()/1000);thunder(1+rnd()*2.5,.6+rnd()*.4);}
 const now=performance.now()/1000;if(flashSeq.length&&now>=flashSeq[0]){flashSeq.shift();flash=.7+rnd()*.3;}
 flash=Math.max(0,flash-dt*5);}
const T={top:C(0),mid:C(0),hor:C(0),sun:C(0),hs:C(0),hg:C(0)},tc=C(0),sunV=new THREE.Vector3(),moonV=new THREE.Vector3();
let dayK=1,nightK=0,darkUI=null;
let wetP=0,saltWet=0,camRegT=9,regionIdx=0;const camReg=new Float32Array([1,0,0,0,0]),camRegNow=new Float32Array(5),RNEAR=[1.2,1.05,.6,1.3,.45],RFAR=[1.35,1.1,.68,1.45,.62],RHAZE=[1,1.15,1.5,.6,1.2];const concSnow=new THREE.Color().setRGB(1.02,1.04,1.08),concBase=C('#e4ded4'),concWet=C('#c9c2b6');
function stepEnv(dt){
 if(env.play||env.live){env.hour=(env.hour+dt*24/(env.live?86400:env.secPerDay))%24;syncTimeUI();}
 if(env.wcycle){env.wtimer+=dt;if(env.wtimer>25){env.wtimer=0;setWeather(WXK[(WXK.indexOf(env.weather)+1)%WXK.length]);}}
 const W0=WX[env.weather],k=1-Math.exp(-dt*.7);for(const key in wc)wc[key]=lerp(wc[key],W0[key],k);wTint.lerp(tc.set(W0.tint),k);
 // time palette
 const h=env.hour;let i=0;while(i<KF.length-2&&h>=KF[i+1][0])i++;const [h0,a]=KF[i],[h1,b]=KF[i+1];const t=sstep(0,1,(h-h0)/(h1-h0));
 for(const key of['top','mid','hor','sun','hs','hg'])T[key].copy(a[key]).lerp(b[key],t);const si=lerp(a.si,b.si,t),hi=lerp(a.hi,b.hi,t);
 // sun and moon
 const e=Math.sin((h-6)/12*Math.PI),az=(h-6)/12*Math.PI;
 sunV.set(Math.cos(az),Math.max(e,.05)*1.1,-.35).normalize();moonV.set(-Math.cos(az)*.6,.75,.3).normalize();
 dayK=sstep(-.05,.35,e);nightK=1-sstep(-.25,.02,e);
 sunDir.copy(moonV).lerp(sunV,sstep(-.12,.05,e)).normalize();
 // weather tint, darkened at night
 const bright=clamp((T.hor.r+T.hor.g+T.hor.b)/2.2,.08,1);tc.copy(wTint).multiplyScalar(bright);
 T.hor.lerp(tc,wc.ta);T.mid.lerp(tc,wc.ta*.85);T.top.lerp(tc,wc.ta*.7);
 stepLightning(dt);if(flash>0){const fl=tc.set('#dfe5f2');T.hor.lerp(fl,flash*.55);T.mid.lerp(fl,flash*.7);T.top.lerp(fl,flash*.8);}
 bolt.visible=flash>.25;bolt.material.opacity=flash;
 camRegT+=dt;if(camRegT>.25&&world==='surface'){camRegT=0;regionW(camera.position.x,camera.position.z,camRegNow);let b=0;for(let q=1;q<5;q++)if(camRegNow[q]>camRegNow[b])b=q;if(b!==regionIdx){regionIdx=b;setChrome();}}
 for(let q=0;q<5;q++)camReg[q]=lerp(camReg[q],camRegNow[q],1-Math.exp(-dt*1.2));
 let nm=0,fm=0,hm=0;for(let q=0;q<5;q++){nm+=camReg[q]*RNEAR[q];fm+=camReg[q]*RFAR[q];hm+=camReg[q]*RHAZE[q];}
 surface.fog.color.copy(T.hor);surface.fog.near=wc.near*nm;surface.fog.far=Math.min(960,wc.far*fm);surface.background.copy(T.hor);
 const u=sky.material.uniforms;u.uHor.value.copy(T.hor);u.uMid.value.copy(T.mid);u.uTop.value.copy(T.top);u.uSun.value.copy(sunV);u.uSunC.value.copy(T.sun);u.uGlow.value=wc.glow*sstep(-.08,.1,e);u.uBand.value=clamp(wc.storm*.55+wc.rain*.25,0,.6)*lerp(.25,1,dayK);u.uBandC.value.copy(T.hor).lerp(tc.set('#E2E7EC'),.6);
 sun.color.copy(T.sun).lerp(tc.set('#A9B3C1'),wc.snow*.7*dayK);sun.intensity=si*lerp(1,wc.sun,dayK);hemi.color.copy(T.hs);hemi.groundColor.copy(T.hg);hemi.intensity=hi*wc.hemi+flash*3.2;
 stars.material.opacity=nightK*wc.stars*.9;stars.visible=stars.material.opacity>.01;stars.position.copy(camera.position);
 windMul=wc.wind;
 const hz=winds[0].p.material.uniforms,gr=winds[1].p.material.uniforms;hz.uMul.value=wc.haze*hm;gr.uMul.value=wc.grain*lerp(.35,1,dayK)*(1-.7*(camReg[2]+camReg[4]+camReg[3]));
 const mf=winds[2].p.material.uniforms;mf.uMul.value=(camReg[2]+camReg[4])*(.7+wc.haze*.3)*lerp(.4,1,dayK);mf.uColor.value.copy(T.hor).lerp(tc.set('#ffffff'),.08*bright);
 hz.uColor.value.copy(T.hor).lerp(tc.set('#ffffff'),.12*bright);gr.uColor.value.copy(T.hor).multiplyScalar(1.04);
 for(const w of winds){w.p.material.uniforms.uNear.value=surface.fog.near;w.p.material.uniforms.uFar.value=surface.fog.far*.8;}
 rainL.visible=wc.rain>.02;rainL.material.opacity=Math.min(.55,.32*wc.rain)*lerp(.45,1,dayK)+flash*.2;if(rainL.visible&&world==='surface')stepRain(dt);
 snowP.visible=wc.snow>.02;snowP.material.opacity=wc.snow*lerp(.5,1,dayK);if(snowP.visible&&world==='surface')stepSnow(dt,clock.elapsedTime);
 snowCover=lerp(snowCover,WX[env.weather].snow,1-Math.exp(-dt*.09));
 wetP=Math.max(wc.wet,wetP-dt*.011);saltWet=wc.wet>.5?Math.min(1,saltWet+dt*.15):Math.max(0,saltWet-dt*.012);TU.uWet.value=wetP*(1-snowCover);TU.uSaltWet.value=saltWet;TU.uSnow.value=snowCover;rockMat.color.setScalar(lerp(1,1.45,snowCover));concMat.color.copy(concBase).lerp(concWet,wc.wet*(1-snowCover)).lerp(concSnow,snowCover*.8);
 glassMat.emissive.set('#ffcf9a');glassMat.emissiveIntensity=nightK*.8;
 renderer.toneMappingExposure=lerp(.95,1.25,nightK);
 // sunlight reaching KOBLIVRA through its apertures
 const f=lerp(.12,1,dayK)*lerp(.35,1,wc.sun);for(const o of spots)o.s.intensity=o.base*f;shaftMat.uniforms.uOp.value=.09*f;
 const dk=world==='under'||(world==='surface'&&(bright<.42||camReg[4]>.55));if(dk!==darkUI){darkUI=dk;document.body.classList.toggle('dark',dk);}}
function fmt(h){const m=Math.floor(h*60)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function syncTimeUI(){$('#eHour').value=env.hour;$('#eTime').textContent=fmt(env.hour);}
function setWeather(k){env.weather=k;$('#eWxName').textContent=WX[k].label;for(const b of $('#eWx').children)b.setAttribute('aria-pressed',String(b.dataset.w===k));}
$('#eWx').innerHTML=WXK.map(k=>`<button data-w="${k}" aria-pressed="${k==='clear'}">${WX[k].label}</button>`).join('');
$('#eWx').addEventListener('click',e=>{const b=e.target.closest('button');if(!actx){try{actx=new (window.AudioContext||window.webkitAudioContext)();}catch(_){}}if(b){env.wcycle=false;$('#eWc').setAttribute('aria-pressed','false');setWeather(b.dataset.w);}});
$('#eWc').addEventListener('click',()=>{if(!actx){try{actx=new (window.AudioContext||window.webkitAudioContext)();}catch(_){}}env.wcycle=!env.wcycle;env.wtimer=0;$('#eWc').setAttribute('aria-pressed',String(env.wcycle));});
$('#eHour').addEventListener('input',e=>{env.hour=+e.target.value;env.live=false;$('#eNow').setAttribute('aria-pressed','false');$('#eTime').textContent=fmt(env.hour);});
$('#ePlay').addEventListener('click',()=>{env.play=!env.play;env.live=false;$('#ePlay').setAttribute('aria-pressed',String(env.play));$('#eNow').setAttribute('aria-pressed','false');});
$('#eNow').addEventListener('click',()=>{const d=new Date();env.hour=d.getHours()+d.getMinutes()/60+d.getSeconds()/3600;env.live=true;env.play=false;$('#eNow').setAttribute('aria-pressed','true');$('#ePlay').setAttribute('aria-pressed','false');syncTimeUI();});
$('#eSpeed').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;env.secPerDay=+b.dataset.s;for(const x of $('#eSpeed').children)x.setAttribute('aria-pressed',String(x===b));});
$('#bEnv').addEventListener('click',()=>{const el=$('#env');el.hidden=!el.hidden;$('#bEnv').setAttribute('aria-expanded',String(!el.hidden));hideHint();});

/* ---------- interface ---------- */
const panel=$('#panel');let panelOpen=false;
function openPanel(it){const dormant=idle&&it.type==='product';
 $('#pKind').textContent=dormant?'Withheld':it.kind;$('#pName').textContent=it.name;
 $('#pDesc').textContent=dormant?'This work is dormant. Its form remains here; its details are withheld until the next release. KOBLIVRA and the Libretto stay open.':it.desc;
 $('#pSpec').innerHTML=dormant?'':(it.spec||[]).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');$('#pSpec').hidden=dormant||!it.spec;
 $('#pMat').hidden=!(it.type==='product'&&!dormant);setMatButtons(it.revealTo);
 $('#pPrice').textContent=dormant?'':(it.price||'');$('#pPrice').hidden=dormant||!it.price;
 const go=$('#pGo');go.hidden=it.world==='under';go.textContent=dormant||it.id==='entrance'?'Descend to KOBLIVRA':it.type==='product'?'Acquire':'Inquire';
 $('#pBack').textContent=it.world==='under'?'Return':'Return to landscape';$('#pMsg').textContent='';
 panel.classList.add('open');panelOpen=true;}
function closePanel(){panel.classList.remove('open');panelOpen=false;}
function setMatButtons(v){for(const b of $('#pMat').children)b.setAttribute('aria-pressed',String(+b.dataset.m===v));}
$('#pMat').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!cur)return;cur.revealTo=+b.dataset.m;setMatButtons(cur.revealTo);});
$('#pBack').addEventListener('click',leaveInspect);
$('#pGo').addEventListener('click',()=>{if(!cur)return;if((idle&&cur.type==='product')||cur.id==='entrance'){descend();return;}
 $('#pMsg').textContent=cur.type==='product'?'Checkout connects to the store in a later phase of this build.':'The inquiry form opens here in a later phase of this build.';});
function setChrome(){const s=world==='surface';$('#where').textContent=s?REGIONS[regionIdx].name+(idle?' · dormant':''):'KOBLIVRA';$('#bIndex').hidden=!s;$('#bIdle').hidden=!s;$('#bCross').setAttribute('aria-label',s?'Descend to KOBLIVRA':'Return to the surface');$('#bCross span').textContent=s?'KOBLIVRA':'Surface';$('#bCross').classList.toggle('up',!s);$('#bBook').hidden=s;}
$('#bIdle').addEventListener('click',()=>{idle=!idle;$('#bIdle').setAttribute('aria-pressed',String(idle));for(const id of['runner','stool','vessel'])makeDrape(items[id]);if(cur&&cur.type==='product'){if(idle)cur.revealTo=0;openPanel(cur);}setChrome();});
$('#bCross').addEventListener('click',()=>world==='surface'?descend():ascend());
$('#bBook').addEventListener('click',openBook);
// index
const groups=[['Objects',['runner','stool','vessel']],['Architecture',['sanctuary','observatory','longhouse','suspended','tower','entrance']]];
const SHARE=['40%','20%','25%','10%','5%'];
$('#idxList').innerHTML=`<div><h3>Territories</h3><ul>${REGIONS.map((r,k)=>`<li><button data-reg="${k}"><span>${esc(r.name)}</span><small>${SHARE[k]}</small></button></li>`).join('')}</ul></div>`+groups.map(([t,ids])=>`<div><h3>${t}</h3><ul>${ids.map(id=>`<li><button data-id="${id}"><span>${esc(items[id].name)}</span><small>${esc(items[id].kind)}</small></button></li>`).join('')}</ul></div>`).join('');
$('#idxList').addEventListener('click',e=>{const r=e.target.closest('button[data-reg]');if(r){closeIndex();goRegion(+r.dataset.reg);return;}const b=e.target.closest('button[data-id]');if(!b)return;const it=items[b.dataset.id];closeIndex();enterInspect(it);});
function goRegion(k){if(mode==='tween'||world!=='surface')return;if(cur){cur.revealTo=0;closePanel();cur=null;orbit=null;}
 const [vx,vz,yaw]=REGIONS[k].view,tx=camera.position.x+wrap(vx-camera.position.x),tz=camera.position.z+wrap(vz-camera.position.z);
 const p=new THREE.Vector3(tx,H(tx,tz)+26,tz),l=p.clone().addScaledVector(dirOf(yaw,-.14),20);
 tween(p,l,clamp(2+camera.position.distanceTo(p)/450,2.4,5.5),()=>{syncCtl();mode='explore';});hideHint();}
function closeIndex(){$('#index').hidden=true;}
$('#bIndex').addEventListener('click',()=>{$('#index').hidden=false;hideHint();});$('#xIndex').addEventListener('click',closeIndex);
let hintOn=true;function hideHint(){if(!hintOn)return;hintOn=false;setTimeout(()=>$('#hint').style.opacity=0,2500);}

/* ---------- Libretto ---------- */
const sk='fill="none" stroke="#3a2f24" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"';
const PAGES=[
 `<div class="d">14 · III</div>The surface only holds what has been decided. Everything else stays below, where it can still change its mind.<br><br>Not a showroom. A territory that slowly filled up.`,
 `<div class="d">section, sanctuary</div><svg viewBox="0 0 200 160" ${sk}><path d="M5 70 Q60 64 110 70 T195 68"/><path d="M40 70 V120 H160 V70"/><path d="M40 52 H160 V70"/><path d="M96 52 V120 M104 52 V120"/><path d="M60 10 L98 60 M75 8 L101 58 M90 6 L103 56" stroke-dasharray="3 4"/><path d="M165 66 L190 96 H140" /></svg><br>light only through the slot. the ramp goes down before you understand it.`,
 `<div class="d">sole, third attempt</div><svg viewBox="0 0 200 160" ${sk}><path d="M15 110 Q30 80 80 86 Q140 92 180 78 Q192 90 180 112 Q100 122 15 110Z"/><path d="M15 110 Q100 132 180 112"/><path d="M40 40 L40 70 M40 40 L52 66" /><path d="M120 30 Q150 40 160 60"/></svg><br>3° draft was not enough. it tore at the heel again.`,
 `A sole is a small architecture: plinth, threshold, the moment of contact.<br><br>Make the mould wrong once more, on purpose, and watch where it fails.`,
 `<div class="d">2 · IV</div>Cover the objects, don't remove them. Absence should still have a shape.<br><br>White cloth, the way you close a house for the season.`,
 `<div class="d">dormant</div><svg viewBox="0 0 200 160" ${sk}><path d="M20 130 Q40 60 70 55 Q100 52 110 75 Q120 130 140 130"/><path d="M110 130 Q130 90 150 88 Q175 90 185 130"/><path d="M10 132 H195"/><path d="M60 62 Q66 95 58 128 M80 60 Q90 100 86 130 M160 95 Q158 115 165 130"/></svg>`
];
let pi=0;const per=()=>innerWidth<700?1:2;
function drawBook(anim){const n=per();pi=Math.floor(pi/n)*n;const sp=$('#spread');sp.style.setProperty('--n',n);
 sp.innerHTML=PAGES.slice(pi,pi+n).map(p=>`<div class="pg"><div class="in">${p}</div></div>`).join('');
 $('#bNum').textContent=n===1?`${pi+1} / ${PAGES.length}`:`${pi+1}–${Math.min(pi+2,PAGES.length)} / ${PAGES.length}`;
 $('#bPrev').disabled=pi===0;$('#bNext').disabled=pi+n>=PAGES.length;
 if(anim){sp.classList.remove('turn');void sp.offsetWidth;sp.classList.add('turn');}}
function turn(d){const n=per(),np=pi+d*n;if(np<0||np>=PAGES.length)return;pi=np;drawBook(true);}
function openBook(){$('#book').hidden=false;drawBook(true);hideHint();}
function closeBook(){$('#book').hidden=true;}
$('#bPrev').addEventListener('click',()=>turn(-1));$('#bNext').addEventListener('click',()=>turn(1));$('#bClose').addEventListener('click',closeBook);
$('#spread').addEventListener('click',e=>{const pg=e.target.closest('.pg');if(!pg)return;const r=pg.getBoundingClientRect(),inn=pg.firstElementChild;inn.style.transformOrigin=`${(e.clientX-r.left)/r.width*100}% ${(e.clientY-r.top)/r.height*100}%`;pg.classList.toggle('zoom');});

/* ---------- input ---------- */
const ptrs=new Map();let drag=null,pinch=null,lastMove=0;const keys={};
const ndc=new THREE.Vector2(),tip=$('#tip');
function pickAt(x,y){ndc.set(x/innerWidth*2-1,-(y/innerHeight)*2+1);ray.setFromCamera(ndc,camera);const h=ray.intersectObjects(world==='surface'?surfPick:underPick,false)[0];return h&&h.object.userData.item;}
function pinchState(){const p=[...ptrs.values()];return{d:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)||1,a:Math.atan2(p[1].y-p[0].y,p[1].x-p[0].x),mx:(p[0].x+p[1].x)/2,my:(p[0].y+p[1].y)/2};}
function pan(dx,dy,t){const k=(ctl.alt*1.25+10)/innerHeight*1.5;const fx=-Math.sin(ctl.yaw),fz=-Math.cos(ctl.yaw),rx=Math.cos(ctl.yaw),rz=-Math.sin(ctl.yaw);
 const mx=(fx*dy-rx*dx)*k,mz=(fz*dy-rz*dx)*k;ctl.x+=mx;ctl.z+=mz;const dt=Math.max(.008,(t-lastMove)/1000);lastMove=t;ctl.vx=lerp(ctl.vx,mx/dt,.5);ctl.vz=lerp(ctl.vz,mz/dt,.5);}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(ptrs.size===1){drag={x0:e.clientX,y0:e.clientY,t0:performance.now(),moved:0,rot:e.button===2||e.ctrlKey||e.shiftKey||e.altKey};ctl.vx=ctl.vz=0;lastMove=e.timeStamp;}
 if(ptrs.size===2){if(drag)drag.moved=99;pinch=pinchState();}tip.style.opacity=0;});
canvas.addEventListener('pointermove',e=>{
 if(!ptrs.has(e.pointerId)){if(mode==='explore'&&!touch){const it=pickAt(e.clientX,e.clientY);canvas.style.cursor=it?'pointer':'grab';if(it){tip.textContent=idle&&it.type==='product'?'Withheld':it.name;tip.style.transform=`translate(${e.clientX+14}px,${e.clientY+12}px)`;tip.style.opacity=1;}else tip.style.opacity=0;}return;}
 const p=ptrs.get(e.pointerId),dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
 if(ptrs.size===2){const ps=pinchState(),ratio=ps.d/pinch.d,da=ps.a-pinch.a;
  if(mode==='explore'){ctl.altT=clamp(ctl.altT/ratio,LIM[world].min,LIM[world].max);ctl.yaw+=da;pan((ps.mx-pinch.mx),(ps.my-pinch.my),e.timeStamp);}
  else if(mode==='inspect'){orbit.distT=clamp(orbit.distT/ratio,orbit.r*1.1,orbit.r*5);orbit.thetaT-=da;}
  pinch=ps;return;}
 if(!drag)return;drag.moved+=Math.abs(dx)+Math.abs(dy);
 if(mode==='explore'){if(drag.rot){ctl.yaw-=dx*.0035;ctl.pitch=clamp(ctl.pitch-dy*.003,-1.15,.08);}else pan(dx,dy,e.timeStamp);}
 else if(mode==='inspect'){orbit.thetaT-=dx*.006;orbit.phiT=clamp(orbit.phiT+dy*.004,.04,1.25);}
 hideHint();});
function endPtr(e){ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;
 if(drag&&ptrs.size===0){if(drag.moved<7&&performance.now()-drag.t0<500)onTap(e.clientX,e.clientY);if(e.timeStamp-lastMove>90){ctl.vx=ctl.vz=0;}drag=null;}}
canvas.addEventListener('pointerup',endPtr);canvas.addEventListener('pointercancel',endPtr);
function onTap(x,y){const it=pickAt(x,y);if(!it||mode!=='explore')return;tip.style.opacity=0;
 if(it.type==='book')openBook();else enterInspect(it);}
canvas.addEventListener('wheel',e=>{e.preventDefault();const s=Math.exp(e.deltaY*(e.ctrlKey?.01:.0012));
 if(mode==='explore'){ctl.altT=clamp(ctl.altT*s,LIM[world].min,LIM[world].max);if(e.deltaX&&!e.ctrlKey)pan(-e.deltaX*.6,0,e.timeStamp);}
 else if(mode==='inspect')orbit.distT=clamp(orbit.distT*s,orbit.r*1.1,orbit.r*5);hideHint();},{passive:false});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();
 if(!$('#book').hidden){if(k==='arrowright')turn(1);if(k==='arrowleft')turn(-1);if(k==='escape')closeBook();return;}
 if(k==='escape'){if(!$('#index').hidden)closeIndex();else if(cur)leaveInspect();return;}
 if(e.target.closest&&e.target.closest('button'))return;keys[k]=true;hideHint();});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});

/* ---------- loop ---------- */
let vw=0,vh=0,shiftX=0,shiftY=0;
function resize(){vw=innerWidth;vh=innerHeight;renderer.setSize(vw,vh,false);camera.aspect=vw/vh;camera.updateProjectionMatrix();const sc=vh*renderer.getPixelRatio()/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2));for(const w of winds)w.p.material.uniforms.uScale.value=sc;if(!$('#book').hidden)drawBook(false);}
addEventListener('resize',resize);resize();
const clock=new THREE.Clock();const fc=new THREE.Vector3();
function stepExplore(dt){const L=LIM[world];
 const fx=-Math.sin(ctl.yaw),fz=-Math.cos(ctl.yaw),rx=Math.cos(ctl.yaw),rz=-Math.sin(ctl.yaw);
 const mf=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0),ms=(keys.d?1:0)-(keys.a?1:0),tk=(keys.q||keys.arrowleft?1:0)-(keys.e||keys.arrowright?1:0);
 if(mf||ms){const sp=world==='surface'?ctl.alt*1.4+18:7;ctl.vx=damp(ctl.vx,(fx*mf+rx*ms)*sp,4,dt);ctl.vz=damp(ctl.vz,(fz*mf+rz*ms)*sp,4,dt);}
 ctl.yaw+=tk*dt*.9;if(keys.r)ctl.altT=clamp(ctl.altT*(1+dt*.9),L.min,L.max);if(keys.f)ctl.altT=clamp(ctl.altT*(1-dt*.9),L.min,L.max);
 const dragging=drag&&!drag.rot&&ptrs.size;
 if(!dragging){ctl.x+=ctl.vx*dt;ctl.z+=ctl.vz*dt;if(!(mf||ms)){const d=Math.exp(-dt*2.6);ctl.vx*=d;ctl.vz*=d;}}
 ctl.alt=damp(ctl.alt,ctl.altT,4,dt);
 let g;
 if(world==='surface'){
  for(const c of colliders){const dx=ctl.x-c.site.position.x,dz=ctl.z-c.site.position.z,d=Math.hypot(dx,dz);if(d<c.r&&camera.position.y<c.site.position.y+c.h+3){const k=c.r/(d||1);ctl.x=c.site.position.x+dx*k;ctl.z=c.site.position.z+dz*k;}}
  if(ctl.x<0)ctl.x+=W;else if(ctl.x>=W)ctl.x-=W;if(ctl.z<0)ctl.z+=W;else if(ctl.z>=W)ctl.z-=W;
  g=Hfast(ctl.x,ctl.z);
 }else{ctl.x=clamp(ctl.x,-58,58);ctl.z=clamp(ctl.z,-44,44);g=0;}
 ctl.gy=damp(ctl.gy,g,3,dt);
 camera.position.set(ctl.x,Math.max(ctl.gy+ctl.alt,g+1.4),ctl.z);
 curLook.copy(camera.position).addScaledVector(dirOf(ctl.yaw,ctl.pitch),20);}
// keep frame rate steady: lower render resolution when the device struggles, raise it again when there is headroom
let perfT=0,perfN=0,perfS=0;
function adapt(raw){perfS+=raw;perfN++;perfT+=raw;if(perfT<2)return;const avg=perfS/perfN;perfT=perfS=perfN=0;
 let np=pr;if(avg>1/45&&pr>.75)np=Math.max(.75,pr-.25);else if(avg<1/58&&pr<PR_MAX)np=Math.min(PR_MAX,pr+.25);
 if(np!==pr){pr=np;renderer.setPixelRatio(pr);resize();}}
function frame(){const raw=clock.getDelta(),dt=Math.min(raw,.05);adapt(raw);stepEnv(dt);if(world==='surface')updateEnvMap(dt);
 if(mode==='explore')stepExplore(dt);
 else if(mode==='tween'&&tw){tw.t+=dt;const k=ease(Math.min(1,tw.t/tw.dur));camera.position.lerpVectors(tw.fp,tw.tp,k);camera.position.y+=Math.sin(Math.PI*k)*tw.lift;if(world==='surface'&&!isNaN(tcx))camera.position.y=Math.max(camera.position.y,Hfast(camera.position.x,camera.position.z)+4);curLook.lerpVectors(tw.fl,tw.tl,k);if(tw.extra)tw.extra(k);if(tw.t>=tw.dur){const d=tw.done;tw=null;if(d)d();}}
 else if(mode==='inspect'&&orbit){if(!ptrs.size)orbit.thetaT+=dt*.045;orbit.theta=damp(orbit.theta,orbit.thetaT,6,dt);orbit.phi=damp(orbit.phi,orbit.phiT,6,dt);orbit.dist=damp(orbit.dist,orbit.distT,5,dt);camera.position.copy(orbitPos());curLook.copy(orbit.c);}
 if(world==='surface'){const cx=camera.position.x,cz=camera.position.z;placeAll(cx,cz);updateTerrain(cx,cz);updateRocks(cx,cz);updateGrass(cx,cz);grassU.uTime.value=clock.elapsedTime;grassU.uWind.value=Math.min(3,windMul);
  fc.subVectors(curLook,camera.position);fc.y=0;const L=Math.min(70,fc.length());fc.normalize().multiplyScalar(L).add(camera.position);fc.x=Math.round(fc.x);fc.z=Math.round(fc.z);fc.y=H(fc.x,fc.z);
  sun.position.copy(fc).addScaledVector(sunDir,320);sun.target.position.copy(fc);stepWind(dt,clock.elapsedTime);sky.position.copy(camera.position);}
 else{dust.rotation.y+=dt*.004;dust.position.y=Math.sin(clock.elapsedTime*.1)*.4;}
 camera.lookAt(curLook);
 // idle coverings
 const it0=idleT;idleT=clamp(idleT+(idle?dt:-dt)/1.4,0,1);
 if(it0!==idleT||idleT>0)for(const id of['runner','stool','vessel']){const it=items[id],d=it.drape;if(!d)continue;const k=ease(idleT);d.visible=k>.001;d.material.opacity=Math.min(1,k*1.4);d.position.y=(1-k)*1.6;it.g.visible=k<.97;}
 // ceramic to material
 for(const it of Object.values(items)){if(it.revealT===it.revealTo)continue;it.revealT=clamp(it.revealT+Math.sign(it.revealTo-it.revealT)*dt/1.6,0,1);reveal(it.g,ease(it.revealT));}
 // keep the inspected object clear of the panel
 const wide=vw>820;shiftX=damp(shiftX,panelOpen&&wide?190:0,4,dt);shiftY=damp(shiftY,panelOpen&&!wide?vh*.23:0,4,dt);
 if(Math.abs(shiftX)+Math.abs(shiftY)>.5)camera.setViewOffset(vw,vh,shiftX,shiftY,vw,vh);else if(camera.view&&camera.view.enabled)camera.clearViewOffset();
 renderer.render(world==='surface'?surface:under,camera);
 requestAnimationFrame(frame);}
updateTerrain(ctl.x,ctl.z);placeAll(ctl.x,ctl.z);setChrome();
requestAnimationFrame(()=>{frame();$('#load').remove();
 let i=0;const ids=['runner','stool','vessel'];const next=()=>{if(i<ids.length){makeDrape(items[ids[i++]]);setTimeout(next,120);}};setTimeout(next,800);});
