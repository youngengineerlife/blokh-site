// BLOKH.SYSTEMS environment. The land, weather and materials are generated in code; the models in the Field
// come from public/scene.json and public/models/, which the editor at /blokhadm writes.
import * as THREE from 'three';
import {W,TAU,START,wrap,clamp,lerp,sstep,NP,REGIONS,regionW,sample,SMP,flats,setFlats,padFor,footprint,flatten,H} from './terrain.js';
import {fetchModel,setSide} from './models.js';
import {NOISE_GLSL,PW,TU,groundMaterial,groundLoader} from './ground.js';
import {makeLand,layout,onGrid,hash3,SNAP,TILES} from './land.js';
import {LEVELS,settings,autoQuality} from './quality.js';
import {sunShadows,cornerShading} from './shade.js';
import {weathered,makeRoof,GU,ROOFED} from './cover.js';
import {makeMirror,MIRRORED} from './mirror.js';
import {stoneGeo,stoneMaterial} from './stones.js';
import {makeClouds,lit,DOME,DOME_GLSL} from './clouds.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const damp=(a,b,l,dt)=>lerp(a,b,1-Math.exp(-l*dt));
let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const touch=matchMedia('(pointer:coarse)').matches;
document.body.classList.toggle('touch',touch);if(touch)$('#hint').textContent='Swipe to move · Hold, then drag to look around';

/* ---------- content of the fixed places (the Cleft and KOBLIVRA); models in the Field carry their own details ---------- */
const INFO={
 entrance:{name:'Entrance',kind:'Threshold · The Cleft',type:'arch',desc:'A single opening excavated into the mountain at the end of the Cleft. Black mineral walls, failing light, and the way down to KOBLIVRA.',spec:[['Status','Permanent'],['Height','26 m'],['Structure','Excavated rock, cast concrete']]},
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
let pr=1;renderer.setPixelRatio(pr);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
const camera=new THREE.PerspectiveCamera(50,1,.4,4500);camera.layers.enable(1); // layer 1: sky, air, weather and grass, which take no part in corner shading
const air=o=>{o.layers.set(1);return o;};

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
const sandMat=groundMaterial();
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
const voidMat=new THREE.MeshBasicMaterial({color:'#0a0908'});
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
const UP=new THREE.Vector3(0,1,0);
function M(geo,mat,x=0,y=0,z=0,parent){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;if(parent)parent.add(m);return m;}

/* ---------- the entrance in the Cleft ---------- */
function entrance(){const g=new THREE.Group();
 M(B(16,34,8),concMat,-9.5,15,0,g);M(B(16,34,8),concMat,9.5,15,0,g);M(B(3,6,8),concMat,0,29,0,g);
 M(B(3.05,26,1),voidMat,0,13,-2.6,g);for(const x of[-1.52,1.52])M(B(.06,26,7),voidMat,x,13,.3,g);
 M(B(9,.6,22),slabMat,0,-.1,10,g);
 return g;}
/* ---------- surface scene ---------- */
const surface=new THREE.Scene();
const HORIZON=new THREE.Color('#cbc8c4');
surface.background=HORIZON;surface.fog=new THREE.Fog(HORIZON,90,520);
// sky: a soft gradient, brighter and slightly cooler overhead, so air and ground read as separate
const sky=new THREE.Mesh(new THREE.SphereGeometry(1300,48,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
 uniforms:{uTop:{value:new THREE.Color('#f4f3f0')},uMid:{value:new THREE.Color('#ebe8e2')},uHor:{value:HORIZON},uSun:{value:new THREE.Vector3(0,1,0)},uSunC:{value:new THREE.Color('#fff4e6')},uGlow:{value:0},uBand:{value:0},uBandC:{value:new THREE.Color('#e2e7ec')},uFlash:{value:0},uMoon:{value:new THREE.Vector3(0,1,0)},uMoonK:{value:0},...DOME},
 vertexShader:`varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.9999999;}`,
 fragmentShader:DOME_GLSL+NOISE_GLSL+`uniform vec3 uMoon;uniform float uMoonK;
// the moon: a lit ball with darker seas, and a soft glow in the air around it
vec3 moon(vec3 d,vec3 c){float m=dot(d,uMoon);if(m<.6)return c;vec3 x=normalize(cross(vec3(0.,1.,0.),uMoon)),y=cross(uMoon,x);vec2 p=vec2(dot(d,x),dot(d,y))/.0165;float r=length(p),e=fwidth(r);
 c+=vec3(.55,.66,.86)*uMoonK*(pow(m,900.)*.3+pow(m,60.)*.11+pow(m,8.)*.035);
 float sea=smoothstep(.42,.62,vn(p*1.7+7.3,512.)*.6+vn(p*3.9+2.1,512.)*.28+vn(p*9.+5.,512.)*.12),z=sqrt(max(0.,1.-r*r));
 return mix(c,vec3(.93,.94,.92)*(1.-.3*sea)*(.8+.2*z),uMoonK*(1.-smoothstep(1.-e,1.+e,r)));}
uniform float uFlash;uniform vec3 uTop,uMid,uHor,uSun,uSunC,uBandC;uniform float uGlow,uBand;varying vec3 vD;void main(){float y=vD.y;vec3 c=mix(uHor,uMid,smoothstep(0.,.08,y));c=mix(c,uTop,smoothstep(.08,.6,y));float s=max(dot(normalize(vD),uSun),0.);c+=uSunC*uGlow*(pow(s,900.)*1.4+pow(s,12.)*.22);c=mix(c,uBandC,uBand*(1.-smoothstep(0.,.05,abs(y-.02))));if(uMoonK>0.)c=moon(normalize(vD),c);vec4 cl=cloudSoft(normalize(vD));c=c*(1.-cl.a)+cl.rgb*(1.+uFlash*1.2)+uFlash*.12*cl.a;if(uMoonK>0.){float m=max(dot(normalize(vD),uMoon),0.);c+=vec3(.6,.7,.9)*uMoonK*cl.a*(pow(m,700.)*.35+pow(m,40.)*.1);}gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`}));
sky.renderOrder=99; // painted last, only where nothing else is
sky.frustumCulled=false;surface.add(air(sky));sky.layers.enable(MIRRORED);
const pmrem=new THREE.PMREMGenerator(renderer),envScene=new THREE.Scene();envScene.add(new THREE.Mesh(sky.geometry,sky.material));let envRT=null,envT=99;
function updateEnvMap(dt){envT+=dt;if(envT<2)return;envT=0;const rt=pmrem.fromScene(envScene,0,1,1500),first=!envRT;if(envRT)envRT.dispose();envRT=rt;
 sandMat.envMap=rt.texture;for(const it of models)if(it.model)it.model.setEnv(rt.texture);
 if(first)sandMat.needsUpdate=true;}
for(const m of[concMat,slabMat])weathered(m);for(const m of[sandMat,concMat,slabMat])lit(m);
const roof=makeRoof(renderer,surface),mirror=makeMirror(renderer);
const clouds=makeClouds(renderer);
const hemi=new THREE.HemisphereLight('#f6f4ef','#cdc3b1',1.45);surface.add(hemi);
const sun=new THREE.DirectionalLight('#fff4e6',2.6);
const sunDir=new THREE.Vector3(-.7,.46,-.3).normalize();
const sunShadow=sunShadows(surface,sun,touch);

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
 const p=new THREE.Points(g,m);p.frustumCulled=false;p.renderOrder=2;surface.add(air(p));
 winds.push({p,pos,hy,ph,n,R,speed,bob});}
windLayer(170,16,46,.022,.055,190,.5,5,1.3,2.2,.5,22,'#efe9df');   // low drifting haze
windLayer(1400,.025,.06,.25,.55,70,.1,3,3,1.4,.35,1.5,'#efe8dc'); // fine grains
windLayer(130,45,110,.016,.04,420,10,60,2.2,2.6,3,120,'#d9dad9');  // fog moving between elevations (Mountains, Cleft)
function stepWind(dt,t){const cx=camera.position.x,cz=camera.position.z;
 for(const w of winds){const R2=2*w.R,a=w.pos;
  for(let i=0;i<w.n;i++){let x=a[i*3]+WIND.x*w.speed*windMul*dt,z=a[i*3+2]+WIND.z*w.speed*windMul*dt;
   x=cx+((x-cx+w.R)%R2+R2)%R2-w.R;z=cz+((z-cz+w.R)%R2+R2)%R2-w.R;
   a[i*3]=x;a[i*3+2]=z;a[i*3+1]=Hfast(x,z)+w.hy[i]+Math.sin(t*.25+w.ph[i])*w.bob;}
  w.p.geometry.attributes.position.needsUpdate=true;}}

const placed=[],surfPick=[],underPick=[],items={},colliders=[];
function finishItem(it,list){it.site.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(it.g);it.center=box.getCenter(new THREE.Vector3()).sub(it.site.position);it.radius=box.getSize(new THREE.Vector3()).length()/2;it.top=box.max.y-it.site.position.y;it.g.traverse(o=>{if(o.isMesh){o.userData.item=it;list.push(o);}});}
const aoTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(0,0,0,1)');gr.addColorStop(.45,'rgba(0,0,0,.6)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);})();
const aoMat=new THREE.MeshBasicMaterial({color:'#000',alphaMap:aoTex,transparent:true,opacity:.28,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
const aoGeo=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
function contact(parent,obj,y,pad=1.25){parent.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(obj),sz=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3()).sub(parent.position);const m=new THREE.Mesh(aoGeo,aoMat);m.scale.set(sz.x*pad+2,1,sz.z*pad+2);m.position.set(c.x,y,c.z);m.renderOrder=1;parent.add(air(m));}
// the Cleft: one architectural entrance excavated into the mountain at the end of the rupture
const ENTRANCE={x:2402,z:415,r:16,f:10};
const scene=await fetch(new URL('scene.json',document.baseURI),{cache:'no-cache'}).then(r=>r.ok?r.json():{models:[]}).catch(()=>({models:[]}));
setFlats([ENTRANCE,...scene.models.map(padFor)]);
{const site=new THREE.Group();site.userData.w=[ENTRANCE.x,ENTRANCE.z];site.position.y=flats[0].base;surface.add(site);placed.push(site);
 const g=entrance();g.traverse(o=>o.layers.enable(ROOFED));g.rotation.y=.97;site.add(g);contact(site,g,.05);
 const it={id:'entrance',...INFO.entrance,site,g,world:'surface',base0:0};finishItem(it,surfPick);items.entrance=it;colliders.push({site,r:10,h:it.top});}

/* ---------- models placed in the Field with the editor ---------- */
// Each one is selectable at once through a plain box; the file itself loads in the background, nearest first.
const models=scene.models.map((p,i)=>{const[sw,sh,sd]=p.size.map(v=>v*p.scale),r=footprint(p);
 const site=new THREE.Group();site.userData.w=[p.x,p.z];site.position.y=flats[i+1].base;surface.add(site);placed.push(site);
 const g=new THREE.Group();g.rotation.y=p.rot;site.add(g);
 const hit=new THREE.Mesh(B(Math.max(sw,1.5),Math.max(sh,1.5),Math.max(sd,1.5)));hit.position.y=Math.max(sh,1.5)/2;hit.visible=false;g.add(hit);
 const ao=new THREE.Mesh(aoGeo,aoMat);ao.scale.set(sw*1.25+sh*.15,1,sd*1.25+sh*.15);ao.position.y=.04;ao.renderOrder=1;ao.visible=false;g.add(air(ao));
 const own=p.look==='ceramic'?0:1; // 0 = pale ceramic in the landscape, 1 = its own materials
 const it={...p,id:'m:'+p.id,spec:(p.spec||[]).length?p.spec:null,site,g,hit,ao,world:'surface',base0:0,center:new THREE.Vector3(0,sh/2,0),radius:Math.hypot(sw,sh,sd)/2,top:sh,own,revealT:own,revealTo:own};
 hit.userData.item=it;surfPick.push(hit);items[it.id]=it;if(sh>4)colliders.push({site,r:r*1.02,h:sh,it});return it;});
const drapeable=()=>models.filter(it=>it.type==='product'&&it.model);
/* Models are fetched when they matter: within 600 m whichever way the visitor looks, so turning around never shows an empty
   place, and further away only once they are actually in view. The nearest goes first, two at a time. */
let fetching=0,modelT=9;
function wantModels(dt){modelT+=dt;if(modelT<.4||fetching>1)return;modelT=0;let best=null,bd=1e9;
 for(const it of models){if(it.model||it.failed||it.busy)continue;const d=it.asked?0:it.site.position.distanceTo(camera.position);if(d>=bd||(d>600&&(d>surface.fog.far||!inView(it.site.position,it.radius,it.top/2))))continue;best=it;bd=d;}
 if(best){loadModel(best);modelT=9;}}
async function loadModel(it){it.busy=true;fetching++;try{const m=await fetchModel(new URL('models/'+encodeURIComponent(it.file),document.baseURI));
   setSide(m,it.side||0);m.root.scale.setScalar(it.scale);m.uCer.value=1-it.revealT;m.uShow.value=0;m.mats.forEach(q=>lit(weathered(q)));m.root.traverse(o=>o.layers.enable(ROOFED));if(sandMat.envMap)m.setEnv(sandMat.envMap);it.g.add(m.root);
   // the land repeats, and with this much view the same building can be in sight in two directions: a stand-in shows the further one
   const twin=it.twin=new THREE.Group();twin.rotation.y=it.rot;twin.add(m.root.clone());twin.visible=false;surface.add(twin);it.model=m;roof.renew();sunShadow.renew();it.ao.visible=true;}
  catch(e){console.warn('Model could not be loaded:',it.file,e);drop(it);}
 it.busy=false;fetching--;}
function drop(it){it.failed=true;const k=surfPick.indexOf(it.hit);if(k>=0)surfPick.splice(k,1);const c=colliders.findIndex(o=>o.it===it);if(c>=0)colliders.splice(c,1);renderIndex();}

/* ---------- the drawn land ----------
   Four grids inside each other, 2 m cells around the visitor and 32 m cells at the horizon, computed in the background
   (land.js). Each is drawn in pieces, so whatever is behind the visitor is skipped. */
const landBase=new THREE.Group();surface.add(landBase);
const grids=layout(touch).map((o,level)=>{const{n,cell,hole}=o,R1=n+1,NV=R1*R1,half=n*cell/2,g={n,cell,half,P:null,tiles:[],at:{}};
 const add=(name,arr,size,norm)=>{const a=g.at[name]=new THREE.BufferAttribute(arr,size,norm);a.setUsage(THREE.DynamicDrawUsage);return a;};
 add('position',new Float32Array(NV*3),3);add('normal',new Int16Array(NV*4),4,true);add('aExt',new Uint8Array(NV*4),4,true);add('aReg',new Uint8Array(NV*4),4,true);
 const s=n/TILES;for(let t=0;t<TILES*TILES;t++){const i0=(t%TILES)*s,j0=Math.floor(t/TILES)*s,idx=[];
  for(let j=j0;j<j0+s;j++)for(let i=i0;i<i0+s;i++){if(hole&&Math.abs((i+.5)*cell-half)<hole&&Math.abs((j+.5)*cell-half)<hole)continue;const a=j*R1+i,b=a+1,p=a+R1,q=p+1;idx.push(a,p,b,p,q,b);}
  if(!idx.length)continue;const geo=new THREE.BufferGeometry();for(const k in g.at)geo.setAttribute(k,g.at[k]);geo.setIndex(NV>65535?new THREE.Uint32BufferAttribute(idx,1):new THREE.Uint16BufferAttribute(idx,1));
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3((i0+s/2)*cell-half,0,(j0+s/2)*cell-half),1);const m=new THREE.Mesh(geo,sandMat);m.receiveShadow=true;m.userData={t,r:s*cell*Math.SQRT1_2,cast:level>1};landBase.add(m);g.tiles.push(m);}
 return g;});
const[,,wide,fine8]=grids,FH=fine8.half,FC=fine8.cell,FN=fine8.n,pads=flats.map(f=>({...f}));
let tcx=NaN,tcz=NaN,landBusy=false,spare=null,worker=null,local=null,landReady;const firstLand=new Promise(r=>landReady=r);
function showLand({x,z,g}){const old=grids.map(o=>o.P&&{P:o.at.position.array,N:o.at.normal.array,E:o.at.aExt.array,R:o.at.aReg.array,B:o.B});
 grids.forEach((o,i)=>{const d=g[i],A=o.at;A.position.array=d.P;A.normal.array=d.N;A.aExt.array=d.E;A.aReg.array=d.R;o.P=d.P;o.B=d.B;for(const k in A)A[k].needsUpdate=true;
  for(const m of o.tiles){const lo=d.B[m.userData.t*2],hi=d.B[m.userData.t*2+1],b=m.geometry.boundingSphere;b.center.y=(lo+hi)/2;b.radius=Math.hypot(m.userData.r,(hi-lo)/2);}});
 if(old[0])spare=old;const far=isNaN(tcx)||Math.hypot(wrap(tcx-camera.position.x),wrap(tcz-camera.position.z))>70;tcx=x;tcz=z;landBusy=false;if(far){rci=gci=NaN;gJob=null;}landReady();}
function askLand(x,z,first){landBusy=true;if(local){showLand({x,z,g:local.build(x,z,spare)});return;}
 const reuse=spare;spare=null;worker.postMessage({x,z,reuse,...(first?{pads,phone:touch}:{})},reuse?reuse.flatMap(o=>[o.P.buffer,o.N.buffer,o.E.buffer,o.R.buffer,o.B.buffer]):[]);}
// browsers that refuse the background worker build the land here instead
const noWorker=()=>{if(local)return;worker&&worker.terminate();spare=null;local=makeLand(touch);askLand(Math.round(camera.position.x/SNAP)*SNAP,Math.round(camera.position.z/SNAP)*SNAP);};
try{worker=new Worker(new URL('./land.worker.js',import.meta.url),{type:'module'});worker.onmessage=e=>showLand(e.data);worker.onerror=e=>{console.warn('Building the land without a worker:',e.message);noWorker();};}catch(e){worker=null;}
function updateTerrain(cx,cz){const sx=Math.round(cx/SNAP)*SNAP,sz=Math.round(cz/SNAP)*SNAP;if(!landBusy&&(Math.abs(wrap(sx-tcx))>1||Math.abs(wrap(sz-tcz))>1))askLand(sx,sz);
 landBase.position.set(cx+wrap(tcx-cx),0,cz+wrap(tcz-cz));}
// height of the drawn ground under any point near the camera (cheap: reads the grids)
function Hfast(x,z){const lx=wrap(x-tcx),lz=wrap(z-tcz),d=Math.max(Math.abs(lx),Math.abs(lz));if(!(d<wide.half-wide.cell))return H(x,z);
 if(d<FH){const g=fine8,fx=(lx+FH)/FC,fz=(lz+FH)/FC,i=Math.min(FN-1,Math.floor(fx)),j=Math.min(FN-1,Math.floor(fz)),u=fx-i,v=fz-j,R=FN+1,a=(j*R+i)*3+1,Y=g.P;return lerp(lerp(Y[a],Y[a+3],u),lerp(Y[a+R*3],Y[a+R*3+3],u),v);}
 return onGrid(wide,lx,lz);}

/* ---------- what is in view ---------- */
const tmpV=new THREE.Vector3(),viewCam=new THREE.PerspectiveCamera(),viewF=new THREE.Frustum(),viewM=new THREE.Matrix4(),viewS=new THREE.Sphere(),viewQ=new THREE.Quaternion(9,9,9,9),viewP=new THREE.Vector3(1e9,0,0);
const inView=(p,r,up=0)=>{viewS.center.copy(p);viewS.center.y+=up;viewS.radius=r;return viewF.intersectsSphere(viewS);};
// slightly wider than the screen, so it only needs renewing after a small turn. Returns true when it was renewed
function updateView(){if(viewQ.angleTo(camera.quaternion)<.06&&viewP.distanceToSquared(camera.position)<4&&viewCam.aspect===camera.aspect)return false;
 viewQ.copy(camera.quaternion);viewP.copy(camera.position);viewCam.fov=66;viewCam.aspect=camera.aspect;viewCam.near=.4;viewCam.far=4500;viewCam.updateProjectionMatrix();viewCam.position.copy(camera.position);viewCam.quaternion.copy(camera.quaternion);viewCam.updateMatrixWorld(true);
 // nearest land first: whatever it hides behind it is then skipped
 for(const g of grids)for(const m of g.tiles){const b=m.geometry.boundingSphere;m.renderOrder=1+.001*Math.max(0,tmpV.copy(b.center).add(landBase.position).distanceTo(camera.position)-b.radius*.7);}
 viewF.setFromProjectionMatrix(viewM.multiplyMatrices(viewCam.projectionMatrix,viewCam.matrixWorldInverse));return true;}
// stones and grass: all of them are known, only the ones in view (or close enough to throw a shadow into it) are handed over
const scatter=(mesh,max,fine=null)=>({mesh,fine,n:0,M:new Float32Array(max*16),C:new Float32Array(max*3)});
function put(sc,m,c){m.toArray(sc.M,sc.n*16);c.toArray(sc.C,sc.n*3);sc.n++;}
function showScatter(sc,keep){const p=camera.position,k2=keep*keep,on=sc.fine&&rockFine;let c=0,f=0;const send=(m,c)=>{m.count=c;if(!c)return;const M=m.instanceMatrix,C=m.instanceColor;M.clearUpdateRanges();M.addUpdateRange(0,c*16);M.needsUpdate=true;C.clearUpdateRanges();C.addUpdateRange(0,c*3);C.needsUpdate=true;};
 for(let i=0;i<sc.n;i++){const a=i*16,x=sc.M[a+12],y=sc.M[a+13],z=sc.M[a+14],dx=x-p.x,dy=y-p.y,dz=z-p.z,d=dx*dx+dz*dz;viewS.center.set(x,y,z);viewS.radius=1.5;if(d>k2&&!viewF.intersectsSphere(viewS))continue;
  let m=sc.mesh,o=c;if(on&&f<ROCKNEAR){const s2=sc.M[a]**2+sc.M[a+1]**2+sc.M[a+2]**2;if(s2>(d+dy*dy)*.00016){m=sc.fine;o=f++;}}if(m===sc.mesh)c++;
  const M=m.instanceMatrix.array,C=m.instanceColor.array;for(let q=0;q<16;q++)M[o*16+q]=sc.M[a+q];for(let q=0;q<3;q++)C[o*3+q]=sc.C[i*3+q];}
 send(sc.mesh,c);if(sc.fine)send(sc.fine,f);}

/* ---------- stones and grass, placed by a fixed pattern so they wrap with the world; each region has its own ---------- */
const rockMat=lit(weathered(stoneMaterial()));
const ROCKMAX=1800;
// each shape comes twice: plain for the many small and distant ones, detailed for those that are large on screen
const ROCKNEAR=160,stones=(k,detail,max)=>{const m=new THREE.InstancedMesh(stoneGeo(k+3,detail),rockMat,max);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;m.count=0;m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(max*3),3);surface.add(m);return m;};
const rocks=[0,1,2].map(k=>scatter(stones(k,2,ROCKMAX),ROCKMAX,stones(k,touch?6:10,ROCKNEAR)));let rockFine=0;
// per region: density, base size, size spread, colour
const ROCKR=[[.5,.035,.32,'#9c9184'],[.38,.05,.5,'#8d7d6e'],[.5,.08,1.6,'#3e3d3b'],[.04,.02,.05,'#c4bcb0'],[.32,.08,1.2,'#2b2b2a']].map(a=>({d:a[0],s:a[1],v:a[2],c:new THREE.Color(a[3])}));
const CELL=3.2,RR=36,PER=Math.round(W/CELL),rockC=new THREE.Color(),rm=new THREE.Matrix4(),rq=new THREE.Quaternion(),re=new THREE.Euler(),rpos=new THREE.Vector3(),rsc=new THREE.Vector3(),rr=new Float32Array(5);
let rci=NaN,rcj=NaN,fresh=true;
function updateRocks(cx,cz){const ci=Math.floor(cx/CELL),cj=Math.floor(cz/CELL);if(ci===rci&&cj===rcj)return;rci=ci;rcj=cj;fresh=true;for(const m of rocks)m.n=0;
 for(let di=-RR;di<=RR;di++)for(let dj=-RR;dj<=RR;dj++){if(di*di+dj*dj>RR*RR)continue;const i=ci+di,j=cj+dj,im=((i%PER)+PER)%PER,jm=((j%PER)+PER)%PER;
  const roll=hash3(im,jm,1);if(roll>.5)continue;const x=(i+hash3(im,jm,2))*CELL,z=(j+hash3(im,jm,3))*CELL;
  regionW(x,z,rr);let b=0;for(let q=1;q<5;q++)if(rr[q]>rr[b])b=q;const R=ROCKR[b];if(roll>R.d)continue;
  if(flats.some(f=>Math.hypot(wrap(x-f.x),wrap(z-f.z))<f.clear))continue;
  const k=Math.floor(hash3(im,jm,4)*3),m=rocks[k];if(m.n>=ROCKMAX)continue;
  const sz=R.s+Math.pow(hash3(im,jm,5),5)*R.v;
  re.set((hash3(im,jm,6)-.5)*.5,hash3(im,jm,7)*TAU,(hash3(im,jm,8)-.5)*.5);rq.setFromEuler(re);
  const lay=(x,z,sz,h)=>{rpos.set(x,Hfast(x,z)+sz*.12,z);rsc.set(sz,sz,sz);rm.compose(rpos,rq,rsc);put(m,rm,rockC.copy(R.c).multiplyScalar(.84+h*.3));};lay(x,z,sz,hash3(im,jm,9));
  // broken pieces lie around the larger ones
  if(sz>.3)for(let q=0;q<7&&m.n<ROCKMAX;q++){const a=hash3(im,jm,20+q)*TAU,d=sz*(1.05+hash3(im,jm,30+q)*1.9);re.set(a*3,a*5,a);rq.setFromEuler(re);lay(x+Math.cos(a)*d,z+Math.sin(a)*d,sz*(.05+.17*hash3(im,jm,40+q)**2)+.02,hash3(im,jm,50+q));}}}
// Steppe grass: dead silver clumps with bare soil between. Blades bend in two pieces and gusts travel across them
const tuft=(n,seg)=>{const pos=[],v=[];for(let b=0;b<n;b++){const a=b*2.39996+hash3(b,3,7)*.8,lean=.18+hash3(b,5,1)*.5,h=.55+hash3(b,9,2)*.6,w=.02+.012*hash3(b,2,2)+(n<12?.03:0),r=Math.sqrt(hash3(b,4,4))*(n<12?.16:.42),cx=Math.cos(a),cz=Math.sin(a),px=-cz*w,pz=cx*w;
  const at=t=>[cx*(r+lean*h*t*t),h*t*(1-.22*t*lean),cz*(r+lean*h*t*t),1-t*.9];for(let s=0;s<seg;s++){const A=at(s/seg),E=at((s+1)/seg),q=(o,k)=>[o[0]+px*o[3]*k,o[1],o[2]+pz*o[3]*k];if(s===seg-1)pos.push(...q(A,-1),...q(A,1),E[0],E[1],E[2]);else pos.push(...q(A,-1),...q(A,1),...q(E,1),...q(A,-1),...q(E,1),...q(E,-1));}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(pos.map((_,i)=>i%3===1?1:0),3));return g;};
// thickness per level: clump spacing (m), reach in cells, blades
const GRASS=[{c:2.2,r:34,geo:()=>tuft(9,1)},{c:1.3,r:46,geo:()=>tuft(16,2)},{c:.9,r:66,geo:()=>tuft(20,2)}],grassU={uTime:{value:0},uWind:{value:1},uEdge:{value:70},uSnow:GU.uSnow};
const grassMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.9,side:THREE.DoubleSide});
grassMat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,grassU);sh.vertexShader='uniform float uTime,uWind,uEdge;varying float vGH;\n'+NOISE_GLSL+sh.vertexShader.replace('#include <begin_vertex>',
 `#include <begin_vertex>
 vec3 ip=vec3(instanceMatrix[3]);vGH=position.y;float gh=position.y*position.y;vec2 gw=ip.xz-uTime*vec2(7.,2.5)*min(uWind,2.);float gust=vn(gw/14.,4096.)*.75+vn(gw/4.,4096.)*.25;
 float sway=(gust*.75-.12+sin(uTime*2.3+ip.x*1.7+ip.z*2.1)*.07)*uWind*gh;transformed.xz+=vec2(.94,.34)*sway*.55*mat2(normalize(instanceMatrix[0].xz),normalize(instanceMatrix[2].xz));transformed.y-=sway*sway*.12;
 transformed*=1.-smoothstep(uEdge*.72,uEdge,distance(ip.xz,cameraPosition.xz));`);
 sh.fragmentShader='uniform float uSnow;varying float vGH;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(.42,1.12,smoothstep(0.,.75,vGH));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.8,.85),uSnow*.6*smoothstep(.15,.6,vGH));');
 // both sides of a blade are lit like the ground beneath it
 sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);');};
lit(grassMat);
const GMAX=touch?5000:12000,grass=new THREE.InstancedMesh(GRASS[0].geo(),grassMat,GMAX);grass.receiveShadow=true;grass.frustumCulled=false;grass.count=0;grass.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(GMAX*3),3);surface.add(air(grass));const grassS=scatter(grass,GMAX);grassS.back={M:new Float32Array(GMAX*16),C:new Float32Array(GMAX*3)};
const grassBase=new THREE.Color('#BEB49F');let gci=NaN,gcj=NaN,gq=0;
function setGrass(q){if(q===gq)return;gq=q;grass.geometry.dispose();grass.geometry=GRASS[q].geo();gci=NaN;gJob=null;}
grassU.uEdge.value=GRASS[0].c*GRASS[0].r;
// renewed every few metres; the outermost clumps are shrunk to nothing, so none of them pops up
// The work is spread over several frames: rows are prepared aside and shown all at once when done
let gJob=null;
function updateGrass(cx,cz){const{c:GC,r:GR}=GRASS[gq],GPER=Math.round(W/GC),gs=W/GPER,ci=Math.floor(cx/gs),cj=Math.floor(cz/gs),first=isNaN(gci);
 if(!gJob&&(first||Math.abs(ci-gci)>4||Math.abs(cj-gcj)>4)){gci=ci;gcj=cj;let any=false;for(let a=0;a<9&&!any;a++){const d=a?GR*gs*.8:0;regionW(cx+Math.cos(a*TAU/8)*d,cz+Math.sin(a*TAU/8)*d,rr);any=rr[1]>.15;}
  if(!any){if(grassS.n){grassS.n=0;fresh=true;}return;}gJob={ci,cj,di:-GR,n:0};}
 if(!gJob)return;const J=gJob,S=grassS.back;
 for(let rows=first?999:14;rows>0&&J.di<=GR;rows--,J.di++)for(let dj=-GR;dj<=GR&&J.n<GMAX;dj++){if(J.di*J.di+dj*dj>GR*GR)continue;const i=J.ci+J.di,j=J.cj+dj,im=((i%GPER)+GPER)%GPER,jm=((j%GPER)+GPER)%GPER,roll=hash3(im,jm,13);
  const x=(i+hash3(im,jm,11))*gs,z=(j+hash3(im,jm,12))*gs,clump=sstep(-.2,.12,NP(x,z,400)+.35*NP(x,z,64));if(clump<.04||roll>clump)continue;
  regionW(x,z,rr);if(rr[1]<.3||roll>sstep(.25,.7,rr[1])*clump)continue;
  if(flats.some(f=>Math.hypot(wrap(x-f.x),wrap(z-f.z))<f.r))continue;
  const s=(.3+hash3(im,jm,14)*.55)*(.65+.35*clump);re.set(0,hash3(im,jm,15)*TAU,0);rq.setFromEuler(re);rpos.set(x,Hfast(x,z)-.03,z);rsc.set(s,s*(.7+hash3(im,jm,16)*.6),s);rm.compose(rpos,rq,rsc);
  rm.toArray(S.M,J.n*16);rockC.copy(grassBase).multiplyScalar(.95+hash3(im,jm,17)*.38).toArray(S.C,J.n*3);J.n++;}
 if(J.di>GR){[grassS.M,S.M]=[S.M,grassS.M];[grassS.C,S.C]=[S.C,grassS.C];grassS.n=J.n;grassU.uEdge.value=(GR-6)*gs;gJob=null;fresh=true;}}
function placeAll(cx,cz){for(const s of placed){const w=s.userData.w;s.position.x=cx+wrap(w[0]-cx);s.position.z=cz+wrap(w[1]-cz);}
 for(const it of models){const t=it.twin;if(!t)continue;let dx=wrap(it.x-cx),dz=wrap(it.z-cz);if(Math.abs(dx)>Math.abs(dz))dx-=Math.sign(dx)*W;else dz-=Math.sign(dz)*W;t.position.set(cx+dx,it.site.position.y,cz+dz);t.visible=Math.hypot(dx,dz)<surface.fog.far;}}

/* ---------- fabric coverings (idle condition) ---------- */
const ray=new THREE.Raycaster(),tmp=new THREE.Vector3();
function makeDrape(it){if(it.drape)return;const s=it.site,src=it.model?it.model.root:it.g;s.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(src),c=box.getCenter(new THREE.Vector3()),sz=box.getSize(new THREE.Vector3());
 const big=Math.max(sz.x,sz.z,sz.y*.6),pad=big*.012,ext=Math.max(sz.x,sz.z)*1.15+big*.3,n=56,row=n+1,base0=it.base0,cell=ext/n;
 const geo=new THREE.PlaneGeometry(ext,ext,n,n);geo.rotateX(-Math.PI/2);const pos=geo.attributes.position;
 // highest surface under each point of the cloth: every triangle is rasterised into the grid
 const sY=new Float32Array(pos.count).fill(base0+.02),ox=c.x-ext/2,oz=c.z-ext/2,a=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
 const put=(i,j,y)=>{if(i>=0&&j>=0&&i<=n&&j<=n){const k=j*row+i;if(y>sY[k])sY[k]=y;}};
 src.traverse(o=>{if(!o.isMesh)return;const P=o.geometry.attributes.position,I=o.geometry.index,cnt=I?I.count:P.count;
  for(let t=0;t<cnt;t+=3){for(let q=0;q<3;q++){a[q].fromBufferAttribute(P,I?I.getX(t+q):t+q).applyMatrix4(o.matrixWorld);a[q].set((a[q].x-ox)/cell,a[q].y-s.position.y+pad,(a[q].z-oz)/cell);put(Math.round(a[q].x),Math.round(a[q].z),a[q].y);}
   const [A,E,D]=a,den=(E.z-D.z)*(A.x-D.x)+(D.x-E.x)*(A.z-D.z);if(Math.abs(den)<1e-9)continue;
   const i0=Math.max(0,Math.ceil(Math.min(A.x,E.x,D.x))),i1=Math.min(n,Math.floor(Math.max(A.x,E.x,D.x))),j0=Math.max(0,Math.ceil(Math.min(A.z,E.z,D.z))),j1=Math.min(n,Math.floor(Math.max(A.z,E.z,D.z)));
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const u=((E.z-D.z)*(i-D.x)+(D.x-E.x)*(j-D.z))/den,v=((D.z-A.z)*(i-D.x)+(A.x-D.x)*(j-D.z))/den;if(u<-.001||v<-.001||u+v>1.001)continue;put(i,j,u*A.y+v*E.y+(1-u-v)*D.y);}}});
 const y=Float32Array.from(sY);
 for(let k=0;k<90;k++)for(let j=1;j<n;j++)for(let i=1;i<n;i++){const id=j*row+i;y[id]=Math.max((y[id-1]+y[id+1]+y[id-row]+y[id+row])*.25,sY[id]);}
 const cx=c.x-s.position.x,cz=c.z-s.position.z,fold=big*.012;
 for(let i=0;i<pos.count;i++){const px=pos.getX(i),pz=pos.getZ(i),lift=(y[i]-base0)/big;pos.setXYZ(i,cx+px,y[i]+(lift>.04?Math.sin(Math.atan2(pz,px)*11+px/big*3)*fold*Math.min(1,lift*3):0),cz+pz);}
 geo.computeVertexNormals();
 const m=new THREE.Mesh(geo,(it.world==='under'?x=>x:lit)(new THREE.MeshPhysicalMaterial({color:'#E8E3DB',roughness:.92,sheen:.7,sheenRoughness:.7,sheenColor:new THREE.Color('#ffffff'),side:THREE.DoubleSide,transparent:true,opacity:0})));
 if(it.world!=='under')weathered(m.material);m.castShadow=m.receiveShadow=true;m.visible=false;s.add(m);if(it.world==='under'){m.userData.item=it;underPick.push(m);}it.drape=m;it.rise=big*.15;}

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
 const cone=new THREE.Mesh(new THREE.CylinderGeometry(.8,Math.tan(ang)*len*1.15,len,48,1,true),shaftMat);cone.position.copy(a).addScaledVector(d,.5);cone.quaternion.setFromUnitVectors(UP,d.normalize());under.add(air(cone));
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
const dust=new THREE.Points(dg,new THREE.PointsMaterial({color:'#e9dfce',size:.07,transparent:true,opacity:.45,depthWrite:false}));under.add(air(dust));
makeDrape(cov);cov.drape.visible=true;cov.drape.material.opacity=1;cov.drape.material.transparent=false;cov.drape.material.color.set('#42403D');cov.drape.material.sheenColor.set('#5b5955');cov.g.visible=false;

/* ---------- state ---------- */
let world='surface',mode='explore',cur=null,save=null,surfSave=null,orbit=null,tw=null,idle=false,idleT=0;
const LIM={surface:{min:5,max:70},under:{min:1.7,max:9}};
const ctl={x:START.x,z:START.z,alt:20,altT:20,yaw:0,pitch:.03,vx:0,vz:0,gy:0};
const curLook=new THREE.Vector3();
ctl.gy=H(ctl.x,ctl.z);
const dirOf=(yaw,p)=>new THREE.Vector3(-Math.sin(yaw)*Math.cos(p),Math.sin(p),-Math.cos(yaw)*Math.cos(p));
camera.position.set(ctl.x,ctl.gy+ctl.alt,ctl.z);curLook.copy(camera.position).addScaledVector(dirOf(ctl.yaw,ctl.pitch),20);
const ground=(x,z)=>world==='surface'?H(x,z):0;
function syncCtl(){const p=camera.position,d=tmp.subVectors(curLook,p);ctl.x=p.x;ctl.z=p.z;ctl.yaw=Math.atan2(-d.x,-d.z);ctl.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));const g=ground(p.x,p.z);ctl.gy=g;ctl.alt=ctl.altT=clamp(p.y-g,LIM[world].min,LIM[world].max);ctl.vx=ctl.vz=0;}
function tween(toP,toL,dur,done,extra){const dist=camera.position.distanceTo(toP);tw={fp:camera.position.clone(),fl:curLook.clone(),tp:toP,tl:toL,t:0,dur,done,extra,lift:dist>60?Math.min(world==='surface'?170:40,dist*.15):0};mode='tween';}

/* ---------- inspection ---------- */
function orbitPos(){const o=orbit,v=new THREE.Vector3(Math.sin(o.theta)*Math.cos(o.phi),Math.sin(o.phi),Math.cos(o.theta)*Math.cos(o.phi)).multiplyScalar(o.dist).add(o.c);v.y=Math.max(v.y,ground(v.x,v.z)+1.5);return v;}
const settle=it=>{if(it.model)it.revealTo=it.own;}; // back to how it looks in the landscape
function enterInspect(it){it.asked=true;if(mode==='tween')return;closeIndex();
 if(!cur)save={pos:camera.position.clone(),look:curLook.clone()};else settle(cur);
 cur=it;const c=it.site.position.clone().add(it.center),arch=it.type==='arch';
 const th=Math.atan2(camera.position.x-c.x,camera.position.z-c.z);const dist=it.radius*(arch?2.1:2.7)/clamp(camera.aspect,.48,1),phi=arch?.3:.42;
 orbit={c,r:it.radius,theta:th,thetaT:th,phi,phiT:phi,dist,distT:dist,max:dist*1.9,over:0};
 const to=orbitPos();tween(to,c.clone(),clamp(1.3+camera.position.distanceTo(to)/220,1.4,3.4),()=>{mode='inspect';});
 if(it.model&&it.type==='product'&&!idle)it.revealTo=1;openPanel(it);hideHint();}
function leaveInspect(){if(!cur||mode==='tween')return;settle(cur);closePanel();const s=save;
 tween(s.pos.clone(),s.look.clone(),clamp(1.2+camera.position.distanceTo(s.pos)/220,1.3,3),()=>{cur=null;orbit=null;syncCtl();mode='explore';});}

/* ---------- crossing between the worlds: a slow fade, no walk-through ---------- */
const fadeEl=$('#fade');const fade=v=>fadeEl.style.opacity=v;const V=(x,y,z)=>new THREE.Vector3(x,y,z);
function cross(toWorld,place,arrive){if(mode==='tween'||world===toWorld)return;closeIndex();closeBook();tip.style.opacity=0;
 if(cur){settle(cur);closePanel();}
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
const NIGHT={top:'#0b0f18',mid:'#141a26',hor:'#222a38',sun:'#a9bde0',si:2,hs:'#55637f',hg:'#1f2129',hi:.62};
const KF=[[0,NIGHT],[5,NIGHT],
 [6.2,{top:'#5d6678',mid:'#a99a95',hor:'#d9b49a',sun:'#ffb27a',si:.9,hs:'#b8b2b0',hg:'#6d5e50',hi:.8}],
 [8,{top:'#b3bbc0',mid:'#cbcbc6',hor:'#d3cbc1',sun:'#ffe9cf',si:2.2,hs:'#eeeeec',hg:'#b8aa9c',hi:1.3}],
 [12.5,{top:'#a9b3ba',mid:'#c6c8c5',hor:'#cbc8c4',sun:'#fff4e6',si:2.6,hs:'#eef0f2',hg:'#b8aa9c',hi:1.45}],
 [16.5,{top:'#b2b8ba',mid:'#cdcac2',hor:'#d2c8bb',sun:'#ffe3c2',si:2.3,hs:'#f0eeea',hg:'#b8aa9c',hi:1.35}],
 [18.4,{top:'#8e95a6',mid:'#d4ab95',hor:'#e6a985',sun:'#ff9655',si:1.2,hs:'#c9b3a6',hg:'#6b5444',hi:.85}],
 [19.6,{top:'#1d2130',mid:'#3c3a48',hor:'#5a4a4c',sun:'#9db0d4',si:.7,hs:'#4c526a',hg:'#1f1f25',hi:.6}],
 [21,NIGHT],[24,NIGHT]].map(([h,k])=>[h,{top:C(k.top),mid:C(k.mid),hor:C(k.hor),sun:C(k.sun),si:k.si,hs:C(k.hs),hg:C(k.hg),hi:k.hi}]);
const WX={
 clear:   {label:'Clear',   near:420,far:2050,tint:'#ffffff',ta:0,  sun:1,  hemi:1,   wind:1,  haze:1,  grain:1,  rain:0,wet:0,stars:1,glow:1,snow:0,storm:0,cov:.52,gloom:.45,low:.006,veil:0},
 overcast:{label:'Overcast',near:260,far:1400,tint:'#b9bab9',ta:.55,sun:.22,hemi:1.25,wind:1.4,haze:.9, grain:.8, rain:0,wet:0,stars:0,glow:.1,snow:0,storm:0,cov:1.05,gloom:.6,low:.02,veil:0},
 mist:    {label:'Mist',    near:18,far:320,tint:'#dedcd9',ta:.6, sun:.45,hemi:1.15,wind:.5, haze:1.6,grain:.4, rain:0,wet:0,stars:0,glow:.3,snow:0,storm:0,cov:.6,gloom:.4,low:.4,veil:0.45},
 dust:    {label:'Dust storm',near:26,far:440,tint:'#a58469',ta:.7,sun:.3,hemi:1.05,wind:6, haze:3.6,grain:2.2,rain:0,wet:0,stars:0,glow:.2,snow:0,storm:0,cov:.45,gloom:.5,low:.14,veil:0.72},
 storm:   {label:'Thunderstorm',near:90,far:780,tint:'#59626c',ta:.75,sun:.08,hemi:.8,wind:3.2,haze:.5,grain:0,rain:1.5,wet:1,stars:0,glow:0,snow:0,storm:1,cov:1.25,gloom:1,low:.08,veil:0},
 snow:    {label:'Snow',    near:110,far:900,tint:'#e2e7ec',ta:.6, sun:.45,hemi:1.75,wind:.7,haze:.4,grain:0,rain:0,wet:.2,stars:0,glow:.1,snow:1,storm:0,cov:1.05,gloom:.45,low:.07,veil:0.1},
 rain:    {label:'Rain',    near:140,far:1050,tint:'#98a1a5',ta:.6, sun:.15,hemi:1.1, wind:1.6,haze:.6, grain:0,  rain:1,wet:1,stars:0,glow:0,snow:0,storm:0,cov:1.15,gloom:.85,low:.09,veil:0}};
const WXK=Object.keys(WX);
const env={hour:10,play:false,live:false,secPerDay:120,weather:'clear',wcycle:false,wtimer:0};
const wc={};for(const k in WX.clear)if(typeof WX.clear[k]==='number')wc[k]=WX.clear[k];const wTint=C('#ffffff');
// stars
const starN=1400,sp=new Float32Array(starN*3);const starMat=new THREE.PointsMaterial({color:'#dfe6f2',size:1.6,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
starMat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,DOME);sh.vertexShader='varying float vHid;\n'+DOME_GLSL+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHid=1.-cloudAt(normalize(position)).a;');sh.fragmentShader='varying float vHid;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vHid;');};
for(let i=0;i<starN;i++){const u=rnd()*TAU,v=Math.acos(rnd()*.95);sp[i*3]=Math.sin(v)*Math.cos(u)*850;sp[i*3+1]=Math.cos(v)*850;sp[i*3+2]=Math.sin(v)*Math.sin(u)*850;}
const sg2=new THREE.BufferGeometry();sg2.setAttribute('position',new THREE.BufferAttribute(sp,3));
const stars=new THREE.Points(sg2,starMat);stars.frustumCulled=false;stars.scale.setScalar(5); // behind the farthest hills
surface.add(air(stars));
// rain streaks around the camera
const rainN=2200,rp=new Float32Array(rainN*6);
const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(rp,3));
const rainL=new THREE.LineSegments(rg,new THREE.LineBasicMaterial({color:'#d3d9de',transparent:true,opacity:0,depthWrite:false}));rainL.frustumCulled=false;rainL.visible=false;surface.add(air(rainL));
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
const snowP=new THREE.Points(sng,new THREE.PointsMaterial({map:flakeTex,color:'#ffffff',size:.16,transparent:true,opacity:0,depthWrite:false}));snowP.frustumCulled=false;snowP.visible=false;surface.add(air(snowP));
let snowInit=false,snowCover=0;
function stepSnow(dt,t){const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;if(!snowInit){for(let i=0;i<snowN;i++){snp[i*3]+=cx;snp[i*3+1]+=cy;snp[i*3+2]+=cz;}snowInit=true;}
 for(let i=0;i<snowN;i++){const o=i*3;let x=snp[o]+(WIND.x*1.2+Math.sin(t*.6+snPh[i])*.5)*dt,y=snp[o+1]-1.3*dt,z=snp[o+2]+(WIND.z*1.2+Math.cos(t*.5+snPh[i])*.5)*dt;
  if(y<cy-12||Math.abs(x-cx)>45||Math.abs(z-cz)>45){x=cx+(rnd()-.5)*90;z=cz+(rnd()-.5)*90;y=cy+20+rnd()*10;}
  snp[o]=x;snp[o+1]=y;snp[o+2]=z;}
 sng.attributes.position.needsUpdate=true;}
// lightning: a distant bolt, a flash of the whole sky, thunder a moment later
let flash=0,flashT=4,flashSeq=[];
const boltG=new THREE.BufferGeometry(),boltP=new Float32Array(60*3);boltG.setAttribute('position',new THREE.BufferAttribute(boltP,3));
const bolt=new THREE.Line(boltG,new THREE.LineBasicMaterial({color:'#f3f6ff',transparent:true,opacity:0,fog:false,depthWrite:false}));bolt.frustumCulled=false;bolt.visible=false;surface.add(air(bolt));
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
let dayK=1,nightK=0,darkUI=null,rayK=0;const rayC=C(0),CS={cam:camera.position,sunDir,sun:C(0),amb:C(0),low:C(0),hor:C(0),wind:new THREE.Vector3(),cov:.4,dark:0,shadow:0,veil:0};
const SNOWMAX=.55;let wetP=0,saltWet=0,snowD=0,pud=0,camRegT=9,regionIdx=0;const camReg=new Float32Array([1,0,0,0,0]),camRegNow=new Float32Array(5),RNEAR=[1.2,1.05,.6,1.3,.45],RFAR=[1.3,1.15,.8,1.35,.65],RHAZE=[1,1.15,1.5,.6,1.2];const concSnow=new THREE.Color().setRGB(1.02,1.04,1.08),concBase=C('#e4ded4'),concWet=C('#c9c2b6');
function stepEnv(dt){
 if(env.play||env.live){env.hour=(env.hour+dt*24/(env.live?86400:env.secPerDay))%24;syncTimeUI();}
 if(env.wcycle){env.wtimer+=dt;if(env.wtimer>25){env.wtimer=0;setWeather(WXK[(WXK.indexOf(env.weather)+1)%WXK.length]);}}
 const W0=WX[env.weather],k=1-Math.exp(-dt*.7);for(const key in wc)wc[key]=lerp(wc[key],W0[key],k);wTint.lerp(tc.set(W0.tint),k);
 // time palette
 const h=env.hour;let i=0;while(i<KF.length-2&&h>=KF[i+1][0])i++;const [h0,a]=KF[i],[h1,b]=KF[i+1];const t=sstep(0,1,(h-h0)/(h1-h0));
 for(const key of['top','mid','hor','sun','hs','hg'])T[key].copy(a[key]).lerp(b[key],t);const si=lerp(a.si,b.si,t),hi=lerp(a.hi,b.hi,t);
 // sun and moon
 const e=Math.sin((h-6)/12*Math.PI),az=(h-6)/12*Math.PI;
 sunV.set(Math.cos(az),Math.max(e,.05)*1.1,-.35).normalize();{const a=(h-18)/12*Math.PI;moonV.set(Math.cos(a)*.95+.22,.15+.17*Math.max(0,Math.sin(a)),-.85).normalize();} // rises as the sun sets, crosses the sky, fades at dawn
 dayK=sstep(-.05,.35,e);nightK=1-sstep(-.25,.02,e);
 const day=e>-.17,swap=sstep(0,.1,Math.abs(e+.17));sunDir.copy(day?sunV:moonV);
 // weather tint, darkened at night
 const bright=clamp((T.hor.r+T.hor.g+T.hor.b)/2.2,.08,1);tc.copy(wTint).multiplyScalar(bright);
 T.hor.lerp(tc,wc.ta);T.mid.lerp(tc,wc.ta*.85);T.top.lerp(tc,Math.min(1,wc.ta*1.15));
 stepLightning(dt);if(flash>0){const fl=tc.set('#dfe5f2');T.hor.lerp(fl,flash*.55);T.mid.lerp(fl,flash*.7);T.top.lerp(fl,flash*.8);}
 bolt.visible=flash>.25;bolt.material.opacity=flash;
 camRegT+=dt;if(camRegT>.25&&world==='surface'){camRegT=0;regionW(camera.position.x,camera.position.z,camRegNow);let b=0;for(let q=1;q<5;q++)if(camRegNow[q]>camRegNow[b])b=q;if(b!==regionIdx){regionIdx=b;setChrome();}}
 for(let q=0;q<5;q++)camReg[q]=lerp(camReg[q],camRegNow[q],1-Math.exp(-dt*1.2));
 let nm=0,fm=0,hm=0;for(let q=0;q<5;q++){nm+=camReg[q]*RNEAR[q];fm+=camReg[q]*RFAR[q];hm+=camReg[q]*RHAZE[q];}
 surface.fog.color.copy(T.hor);{const dawn=sstep(-.12,.02,e)*(1-sstep(.08,.5,e));surface.fog.near=Math.floor(wc.near*nm)+clamp(wc.low+dawn*.07+nightK*.015,0,.95);}surface.fog.far=Math.min(2700,wc.far*fm);surface.background.copy(T.hor);
 const u=sky.material.uniforms;u.uHor.value.copy(T.hor);u.uMid.value.copy(T.mid);u.uTop.value.copy(T.top);u.uSun.value.copy(sunV);u.uMoon.value.copy(moonV);u.uMoonK.value=(1-sstep(-.3,-.05,e))*(1-wc.veil);u.uSunC.value.copy(T.sun);u.uGlow.value=wc.glow*sstep(-.08,.1,e);u.uBand.value=clamp(wc.storm*.55+wc.rain*.25,0,.6)*lerp(.25,1,dayK);u.uBandC.value.copy(T.hor).lerp(tc.set('#E2E7EC'),.6);
 sun.color.copy(T.sun).lerp(tc.set('#A9B3C1'),wc.snow*.7*dayK);sun.intensity=si*lerp(lerp(.15,1,wc.sun),wc.sun,dayK)*swap; // light dims to nothing for the moment it changes from sun to moon
 hemi.color.copy(T.hs);hemi.groundColor.copy(T.hg);hemi.intensity=hi*wc.hemi+flash*3.2;
 if(world==='surface'){const low=dayK*(1-sstep(.1,.6,e)),lk=1.2*si/2.6*(.5+.5*wc.sun)*(1+1.3*low);CS.sun.copy(sun.color).multiplyScalar(lk);CS.amb.copy(T.mid).lerp(T.top,.5).multiplyScalar(.8-.3*low);CS.low.copy(T.mid).lerp(T.top,.45).multiplyScalar(.5-.14*low);CS.hor.copy(T.hor);CS.cov=wc.cov-.13*nightK*wc.stars; // clear nights open up for the moon and stars
  CS.dark=wc.gloom;CS.veil=wc.veil;CS.shadow=.8*lerp(.8,1,dayK)*lerp(.35,1,wc.sun);
  CS.wind.copy(WIND).multiplyScalar(7+wc.wind*4);clouds.update(dt,CS);u.uFlash.value=flash;rayK=wc.glow*sstep(-.06,.03,e)*(1-sstep(.2,.52,e));rayC.copy(T.sun);}
 stars.material.opacity=nightK*wc.stars*.9;stars.visible=stars.material.opacity>.01;stars.position.copy(camera.position);
 windMul=wc.wind;
 const hz=winds[0].p.material.uniforms,gr=winds[1].p.material.uniforms;hz.uMul.value=wc.haze*hm;gr.uMul.value=wc.grain*lerp(.35,1,dayK)*(1-.7*(camReg[2]+camReg[4]+camReg[3]));
 const mf=winds[2].p.material.uniforms;mf.uMul.value=(camReg[2]+camReg[4])*(.7+wc.haze*.3)*lerp(.4,1,dayK);mf.uColor.value.copy(T.hor).lerp(tc.set('#ffffff'),.08*bright);
 hz.uColor.value.copy(T.hor).lerp(tc.set('#ffffff'),.12*bright);gr.uColor.value.copy(T.hor).multiplyScalar(1.04);
 for(const w of winds){w.p.material.uniforms.uNear.value=surface.fog.near;w.p.material.uniforms.uFar.value=surface.fog.far*.8;}
 rainL.visible=wc.rain>.02;rainL.material.opacity=Math.min(.55,.32*wc.rain)*lerp(.45,1,dayK)+flash*.2;if(rainL.visible&&world==='surface')stepRain(dt);
 snowP.visible=wc.snow>.02;snowP.material.opacity=wc.snow*lerp(.5,1,dayK);if(snowP.visible&&world==='surface')stepSnow(dt,clock.elapsedTime);
 // snow piles up while it falls (it slows down and stops at SNOWMAX metres, after about three minutes) and melts slowly, faster in rain; rain fills the hollows and dries out
 snowD=clamp(snowD+(wc.snow>.5?SNOWMAX/120*wc.snow*(1-.6*snowD/SNOWMAX):-SNOWMAX/170*(1+2.5*wc.rain)*lerp(.35,1,dayK))*dt,0,SNOWMAX);snowCover=sstep(0,.07,snowD);
 pud=clamp(pud+(wc.rain>.3?wc.rain/80:snowD>0&&wc.snow<.5&&pud<.5?1/240:-1/170)*dt,0,1);
 wetP=Math.max(wc.wet,wetP-dt*.011);saltWet=Math.max(Math.min(1,pud*1.5),saltWet-dt*.012);GU.uWet.value=wetP*(1-snowCover*.8);GU.uSnow.value=snowCover;GU.uDepth.value=snowD;TU.uSaltWet.value=saltWet;TU.uPud.value=pud;TU.uRain.value=wc.rain;TU.uT.value=clock.elapsedTime%1000;
 renderer.toneMappingExposure=lerp(.95,1.3,nightK);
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
function showEnv(v){$('#env').hidden=!v;$('#bEnv').setAttribute('aria-expanded',String(v));document.body.classList.toggle('envopen',v);}
$('#bEnv').addEventListener('click',()=>{showEnv($('#env').hidden);hideHint();});$('#xEnv').addEventListener('click',()=>showEnv(false));
// phone menu: everything that is not needed at every moment
function closeMenu(){const was=$('#more').classList.contains('open');$('#more').classList.remove('open');$('#bMenu').setAttribute('aria-expanded','false');return was;}
$('#bMenu').addEventListener('click',()=>{const v=$('#more').classList.toggle('open');$('#bMenu').setAttribute('aria-expanded',String(v));});
$('#more').addEventListener('click',closeMenu);
$('#bHelp').addEventListener('click',()=>{$('#help').hidden=false;$('#xHelp').focus();hideHint();});$('#xHelp').addEventListener('click',()=>$('#help').hidden=true);$('#help').addEventListener('click',e=>{if(e.target===$('#help'))$('#help').hidden=true;});

/* ---------- interface ---------- */
const panel=$('#panel');let panelOpen=false;
function openPanel(it){const dormant=idle&&it.type==='product';
 $('#pKind').textContent=dormant?'Withheld':it.kind;$('#pName').textContent=it.name;
 $('#pDesc').textContent=dormant?'This work is dormant. Its form remains here; its details are withheld until the next release. KOBLIVRA and the Libretto stay open.':it.desc;
 $('#pSpec').innerHTML=dormant?'':(it.spec||[]).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');$('#pSpec').hidden=dormant||!it.spec;
 $('#pMat').hidden=!('own' in it)||dormant;$('#pNote').hidden='own' in it;setMatButtons(it.revealTo);
 $('#pPrice').textContent=dormant?'':(it.price||'');$('#pPrice').hidden=dormant||!it.price;
 const go=$('#pGo');go.hidden=it.world==='under';go.textContent=dormant||it.id==='entrance'?'Descend to KOBLIVRA':it.type==='product'?'Acquire':'Inquire';
 $('#pBack').textContent=it.world==='under'?'Return':'Return to landscape';$('#pMsg').textContent='';
 fold(false);$('#pBody').scrollTop=0;panel.classList.add('open');panelOpen=true;document.body.classList.add('sheet');showEnv(false);}
function closePanel(){panel.classList.remove('open');panelOpen=false;document.body.classList.remove('sheet');}
// on phones the panel is a sheet: tap or swipe its handle to fold it down to the title and see more of the object
let panelH=0;new ResizeObserver(()=>{panelH=panel.offsetHeight;}).observe(panel);
const fold=v=>{panel.classList.toggle('folded',v);$('#pGrip').setAttribute('aria-expanded',String(!v));};
{const g=$('#pGrip');let y0=null,done=false;g.addEventListener('pointerdown',e=>{y0=e.clientY;done=false;g.setPointerCapture(e.pointerId);});
 g.addEventListener('pointermove',e=>{if(y0===null||done)return;const d=e.clientY-y0;if(Math.abs(d)>18){done=true;fold(d>0);}});
 g.addEventListener('pointerup',()=>y0=null);g.addEventListener('pointercancel',()=>y0=null);g.addEventListener('click',()=>{if(!done)fold(!panel.classList.contains('folded'));done=false;});}
function setMatButtons(v){for(const b of $('#pMat').children)b.setAttribute('aria-pressed',String(+b.dataset.m===v));}
$('#pMat').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!cur)return;cur.revealTo=+b.dataset.m;setMatButtons(cur.revealTo);});
$('#pBack').addEventListener('click',leaveInspect);
$('#pGo').addEventListener('click',()=>{if(!cur)return;if((idle&&cur.type==='product')||cur.id==='entrance'){descend();return;}
 $('#pMsg').textContent=cur.type==='product'?'Checkout connects to the store in a later phase of this build.':'The inquiry form opens here in a later phase of this build.';});
function setChrome(){const s=world==='surface';$('#where').textContent=s?REGIONS[regionIdx].name+(idle?' · dormant':''):'KOBLIVRA';$('#bIndex').hidden=!s;$('#bIdle').hidden=!s;$('#bCross').setAttribute('aria-label',s?'Descend to KOBLIVRA':'Return to the surface');$('#bCross span').textContent=s?'KOBLIVRA':'Surface';$('#bCross').classList.toggle('up',!s);$('#bBook').hidden=s;}
$('#bIdle').addEventListener('click',()=>{idle=!idle;$('#bIdle').setAttribute('aria-pressed',String(idle));if(idle)drapeable().forEach(makeDrape);if(cur&&cur.type==='product'){openPanel(cur);}setChrome();});
$('#bCross').addEventListener('click',()=>world==='surface'?descend():ascend());
$('#bBook').addEventListener('click',openBook);
// index
const SHARE=['40%','20%','25%','10%','5%'];
function renderIndex(){const live=models.filter(it=>!it.failed),group=(t,list)=>list.length?`<div><h3>${t}</h3><ul>${list.map(it=>`<li><button data-id="${esc(it.id)}"><span>${esc(it.name)}</span><small>${esc(it.kind||'')}</small></button></li>`).join('')}</ul></div>`:'';
 $('#idxList').innerHTML=`<div><h3>Territories</h3><ul>${REGIONS.map((r,k)=>`<li><button data-reg="${k}"><span>${esc(r.name)}</span><small>${SHARE[k]}</small></button></li>`).join('')}</ul></div>`
  +group('Objects',live.filter(it=>it.type==='product'))+group('Architecture',[...live.filter(it=>it.type!=='product'),items.entrance]);}
renderIndex();
$('#idxList').addEventListener('click',e=>{const r=e.target.closest('button[data-reg]');if(r){closeIndex();goRegion(+r.dataset.reg);return;}const b=e.target.closest('button[data-id]');if(!b)return;const it=items[b.dataset.id];closeIndex();enterInspect(it);});
function goRegion(k){if(mode==='tween'||world!=='surface')return;if(cur){settle(cur);closePanel();cur=null;orbit=null;}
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

/* ---------- input ----------
   Touch     swipe up or down: move · swipe right or left: rise or descend · hold, then drag: look around · pinch: zoom · tap: select
   Trackpad  two fingers slide: the same as a swipe · pinch: zoom to the cursor · click, hold, then drag: look around
   Mouse     drag: move · hold, then drag, or right-drag: look around · wheel: rise or descend */
const SIDEWAYS='height';   // what a sideways swipe does: 'height' (right rises, left descends) or 'move' (slides sideways over the land)
const HOLD=280;            // milliseconds a finger rests before dragging looks around
const ptrs=new Map();let drag=null,pinch=0,lastMove=0;const keys={};
const ndc=new THREE.Vector2(),tip=$('#tip');
const gnd=(x,z)=>world==='surface'?Hfast(x,z):0,near=(a,b)=>world==='surface'?b+wrap(a-b):a; // near: the copy of a wrapped coordinate closest to b
function pickHit(x,y){ndc.set(x/innerWidth*2-1,-(y/innerHeight)*2+1);ray.setFromCamera(ndc,camera);return ray.intersectObjects(world==='surface'?surfPick:underPick,false)[0];}
function pickAt(x,y){const h=pickHit(x,y);return h&&h.object.userData.item;}
// the place on the land, or the object, that a screen point refers to
function aim(x,y){const h=pickHit(x,y),far=world==='surface'?240:45,o=ray.ray.origin,d=ray.ray.direction;
 if(h&&h.distance<far*2)return h.point.clone();
 let a=0;for(let t=2;t<far;t*=1.12){if(o.y+d.y*t<gnd(o.x+d.x*t,o.z+d.z*t)){for(let q=0;q<8;q++){const m=(a+t)/2;if(o.y+d.y*m<gnd(o.x+d.x*m,o.z+d.z*m))t=m;else a=m;}return o.clone().addScaledVector(d,t);}a=t;}
 return o.clone().addScaledVector(d,far*.5);}
function pan(dx,dy,gain=1){const k=(ctl.alt*1.25+10)/innerHeight*1.5*gain,fx=-Math.sin(ctl.yaw),fz=-Math.cos(ctl.yaw),rx=Math.cos(ctl.yaw),rz=-Math.sin(ctl.yaw);
 const mx=(fx*dy-rx*dx)*k,mz=(fz*dy-rz*dx)*k;ctl.x+=mx;ctl.z+=mz;return[mx,mz];}
const glide=([mx,mz],t)=>{const dt=Math.max(.008,(t-lastMove)/1000);lastMove=t;ctl.vx=lerp(ctl.vx,mx/dt,.5);ctl.vz=lerp(ctl.vz,mz/dt,.5);};
const rise=k=>{ctl.altT=clamp(ctl.altT*Math.exp(k),LIM[world].min,LIM[world].max);};
// a swipe follows one direction at a time, so moving forward never changes the height by accident
function lane(s,dx,dy){s.ax=(s.ax||0)*.88+Math.abs(dx);s.ay=(s.ay||0)*.88+Math.abs(dy);
 if(!s.axis)s.axis=s.ax>s.ay*1.2?'x':'y';else if(s.axis==='y'&&s.ax>s.ay*3)s.axis='x';else if(s.axis==='x'&&s.ay>s.ax*3)s.axis='y';return s.axis;}
function swipe(s,dx,dy,gain,full){if(SIDEWAYS==='move')return pan(dx,dy,gain);if(lane(s,dx,dy)==='y')return pan(0,dy,gain);rise(dx/full*1.6);return[0,0];}
// look around from where you stand
const look=(dx,dy,k)=>{ctl.yaw-=dx*.0035*k;ctl.pitch=clamp(ctl.pitch-dy*.003*k,-1.2,.8);};
// zoom towards a point, eased over a few frames
let zq=0,zoomP=null;
function zoom(l,x,y){if(mode==='inspect'){const o=orbit,want=o.distT*Math.exp(-l);o.distT=clamp(want,o.r*1.1,o.max);o.over=l>0?0:want>o.max?o.over-l:o.over;if(o.over>.3)leaveInspect();return;} // pulling back far enough returns to the landscape
 if(mode!=='explore')return;if(l*zq<0)zq=0;zq+=l;zoomP=aim(x,y);}
function stepZoom(dt){if(!zoomP||Math.abs(zq)<.0005){zq=0;return;}const L=LIM[world],k=zq*(1-Math.exp(-dt*11));zq-=k;
 if(k<0&&ctl.alt>=L.max-.05){zq=0;return;}const P=zoomP,px=near(P.x,ctl.x),pz=near(P.z,ctl.z),y=ctl.gy+ctl.alt;if(k>0&&Math.hypot(ctl.x-px,ctl.z-pz)<6){zq=0;return;}
 const f=Math.exp(-k);ctl.x=px+(ctl.x-px)*f;ctl.z=pz+(ctl.z-pz)*f;const g=gnd(ctl.x,ctl.z);ctl.gy=g;ctl.alt=ctl.altT=clamp(P.y+(y-P.y)*f-g,L.min,L.max);}

const holdEl=$('#hold');
const release=()=>{holdEl.classList.remove('on');if(drag)clearTimeout(drag.timer);};
const spread=()=>{const p=[...ptrs.values()];return Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)||1;};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});tip.style.opacity=0;closeMenu();
 if(ptrs.size===1){const finger=e.pointerType!=='mouse',d=drag={x0:e.clientX,y0:e.clientY,t0:performance.now(),ts:e.timeStamp,far:0,finger,how:e.button===2||e.ctrlKey||e.shiftKey||e.altKey?'look':null};ctl.vx=ctl.vz=0;zq=0;lastMove=e.timeStamp;
  if(!d.how)d.timer=setTimeout(()=>{if(drag!==d||d.how||mode!=='explore')return;d.how='turn';ctl.vx=ctl.vz=0;
   if(finger){holdEl.style.left=d.x0+'px';holdEl.style.top=d.y0+'px';holdEl.classList.add('on');if(navigator.vibrate)navigator.vibrate(8);}},HOLD);}
 else if(ptrs.size===2){release();if(drag){drag.how='pinch';drag.far=99;}pinch=spread();}});
canvas.addEventListener('pointermove',e=>{
 if(!ptrs.has(e.pointerId)){if(mode==='explore'&&!touch){const it=pickAt(e.clientX,e.clientY);canvas.style.cursor=it?'pointer':'grab';if(it){tip.textContent=idle&&it.type==='product'?'Withheld':it.name;tip.style.transform=`translate(${e.clientX+14}px,${e.clientY+12}px)`;tip.style.opacity=1;}else tip.style.opacity=0;}return;}
 const p=ptrs.get(e.pointerId),dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
 if(ptrs.size===2&&drag){const d=spread(),[a,b]=[...ptrs.values()];zoom(Math.log(d/pinch),(a.x+b.x)/2,(a.y+b.y)/2);pinch=d;hideHint();return;}
 const d=drag;if(!d||d.how==='pinch')return;d.far=Math.max(d.far,Math.hypot(e.clientX-d.x0,e.clientY-d.y0));
 if(mode==='inspect'){release();if(d.far>4){orbit.thetaT-=dx*.006;orbit.phiT=clamp(orbit.phiT+dy*.004,.04,1.25);}return;}
 if(mode!=='explore')return;
 // on a slow frame the timer can beat a drag that started in time: go by when the finger really moved
 if(d.how==='turn'&&!d.sure&&d.far>(d.finger?9:4)){d.sure=true;if(e.timeStamp-d.ts<HOLD){release();d.how='move';}}
 if(!d.how){if(d.far<(d.finger?9:4))return;clearTimeout(d.timer);d.how='move';}
 if(d.how==='turn'){if(d.far>4)holdEl.classList.remove('on');look(dx,dy,d.finger?1.35:1);}
 else if(d.how==='look')look(dx,dy,1);
 else glide(d.finger?swipe(d,dx,dy,2.2,innerWidth):pan(dx,dy),e.timeStamp);
 hideHint();});
function endPtr(e){ptrs.delete(e.pointerId);if(ptrs.size)return;release();const d=drag;drag=null;if(!d)return;
 if(e.type==='pointerup'&&d.far<9&&d.how!=='look'&&performance.now()-d.t0<500)onTap(e.clientX,e.clientY);if(e.timeStamp-lastMove>90)ctl.vx=ctl.vz=0;}
canvas.addEventListener('pointerup',endPtr);canvas.addEventListener('pointercancel',endPtr);
function onTap(x,y){const it=pickAt(x,y);if(!it||mode!=='explore')return;tip.style.opacity=0;
 if(it.type==='book')openBook();else enterInspect(it);}
// one stream of wheel events is either a trackpad slide or a mouse wheel; the first event decides
let slide={t:-1e9};
const notch=e=>{const v=e.deltaY||e.deltaX,w=e.wheelDeltaY||e.wheelDeltaX||0;return e.deltaMode!==0||(!(e.deltaX&&e.deltaY)&&Math.abs(v)>=50&&w!==0&&w%120===0);};
canvas.addEventListener('wheel',e=>{e.preventDefault();hideHint();
 if(e.ctrlKey||e.metaKey){zoom(clamp(-e.deltaY*.01,-.3,.3),e.clientX,e.clientY);return;}
 if(e.timeStamp-slide.t>250)slide={mouse:notch(e)};slide.t=e.timeStamp;
 if(slide.mouse){const v=(e.deltaY||e.deltaX)*(e.deltaMode?33:1);if(mode==='explore')rise(v*.0012);else if(mode==='inspect')zoom(-v*.0012);return;}
 if(mode==='explore'){swipe(slide,-e.deltaX,-e.deltaY,1.3,700);ctl.vx=ctl.vz=0;}
 else if(mode==='inspect'){orbit.thetaT+=e.deltaX*.004;orbit.phiT=clamp(orbit.phiT-e.deltaY*.003,.04,1.25);}},{passive:false});
// Safari reports trackpad pinches as gesture events; on phones the pointer code above already handles them
let gs=1;for(const n of['gesturestart','gesturechange','gestureend'])addEventListener(n,e=>{e.preventDefault();if(touch||e.target!==canvas)return;if(n==='gesturestart')gs=1;else if(n==='gesturechange'){zoom(Math.log(e.scale/gs),e.clientX,e.clientY);gs=e.scale;hideHint();}},{passive:false});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();
 if(!$('#book').hidden){if(k==='arrowright')turn(1);if(k==='arrowleft')turn(-1);if(k==='escape')closeBook();return;}
 if(k==='escape'){if(closeMenu())return;if(!$('#help').hidden)$('#help').hidden=true;else if(!$('#index').hidden)closeIndex();else if(cur)leaveInspect();return;}
 if(e.target.closest&&e.target.closest('button'))return;keys[k]=true;hideHint();});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});

/* ---------- loop ---------- */
let vw=0,vh=0,shiftX=0,shiftY=0,Q=null;
function resize(){vw=innerWidth;vh=innerHeight;if(Q){const k=settings(level,touch).ratio;if(k!==pr){pr=k;renderer.setPixelRatio(pr);}}renderer.setSize(vw,vh,false);camera.aspect=vw/vh;camera.updateProjectionMatrix();const sc=vh*renderer.getPixelRatio()/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2));for(const w of winds)w.p.material.uniforms.uScale.value=sc;if(!$('#book').hidden)drawBook(false);}
addEventListener('resize',resize);resize();
const clock=new THREE.Clock();const fc=new THREE.Vector3(),fw=new THREE.Vector3();
function stepExplore(dt){const L=LIM[world];
 const fx=-Math.sin(ctl.yaw),fz=-Math.cos(ctl.yaw),rx=Math.cos(ctl.yaw),rz=-Math.sin(ctl.yaw);
 const mf=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0),ms=(keys.d?1:0)-(keys.a?1:0),tk=(keys.q||keys.arrowleft?1:0)-(keys.e||keys.arrowright?1:0);
 if(mf||ms){const sp=world==='surface'?ctl.alt*1.4+18:7;ctl.vx=damp(ctl.vx,(fx*mf+rx*ms)*sp,4,dt);ctl.vz=damp(ctl.vz,(fz*mf+rz*ms)*sp,4,dt);}
 ctl.yaw+=tk*dt*.9;if(keys.r)ctl.altT=clamp(ctl.altT*(1+dt*.9),L.min,L.max);if(keys.f)ctl.altT=clamp(ctl.altT*(1-dt*.9),L.min,L.max);
 stepZoom(dt);const dragging=drag&&drag.how!=='look'&&ptrs.size;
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
/* ---------- picture quality ---------- */
const scans=groundLoader(renderer),frugal=!!(navigator.connection&&navigator.connection.saveData);let corners=null,cornerTool=null;
let saved={};try{saved=JSON.parse(localStorage.getItem('blokh-quality'))||{};}catch(e){}
const store=()=>{try{localStorage.setItem('blokh-quality',JSON.stringify(saved));}catch(e){}};
let manual=[0,1,2,3].includes(saved.manual)?saved.manual:null,level=-1;
function setLevel(l){if(l===level)return;level=l;const q=Q=settings(l,touch);resize();rockFine=q.rocks;fresh=true;setGrass(q.grass);TU.uDeep.value=q.deep;sunShadow.soft(q.soft);if(!q.mirror)mirror.off(9);
 corners=q.corners?(cornerTool||=cornerShading(renderer)):null;sunShadow.size(q.near,q.wide);for(const g of grids)for(const m of g.tiles)m.castShadow=!!q.land&&m.userData.cast;
 TU.uRich.value=q.rich;clouds.quality(q.clouds);scans.quality(frugal?512:q.tex,q.aniso);showQuality();}
// which graphics chip the browser really uses: laptops with two often give the page the weak one
{const gl=renderer.getContext(),x=gl.getExtension('WEBGL_debug_renderer_info'),n=String(gl.getParameter(x?x.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||'');$('#eGpu').textContent=(n.match(/(NVIDIA|AMD|Radeon|GeForce|Intel|Apple|Adreno|Mali|SwiftShader)[^,(]*/i)?.[0]||n).replace(/ Direct3D.*| vs_.*/,'').replace(/^NVIDIA NVIDIA/,'NVIDIA').slice(0,40);}
const auto=autoQuality([0,1,2,3].includes(saved.auto)?saved.auto:touch?1:2,l=>{if(manual!==null)return;setLevel(l);saved.auto=l;store();});
function showQuality(fps=auto.fps){$('#eQ').textContent=`${fps?Math.round(fps)+' fps, ':''}${LEVELS[level]}`;{const cm=Math.round(snowD*100);$('#eGround').textContent=cm?`Snow ${cm} cm`:pud>.02?`Puddles ${Math.round(pud*100)} %`:wetP>.05?'Damp':'Dry';}for(const b of $('#eQual').children)b.setAttribute('aria-pressed',String(b.dataset.q===(manual===null?'auto':String(manual))));}
$('#eQual').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;manual=b.dataset.q==='auto'?null:+b.dataset.q;saved.manual=manual;store();setLevel(manual===null?auto.level:manual);showQuality();});
// a one-second reading for the panel
let mt=[],ms=0;function meter(raw){if($('#env').hidden){mt=[];ms=0;return;}mt.push(raw);ms+=raw;if(ms>1){mt.sort((a,b)=>a-b);showQuality(1/mt[mt.length>>1]);mt=[];ms=0;}}
// which ground scans are needed: everything used within 600 m, nearest first; snow as soon as it snows
const USES=[[0,3],[1,3,2],[2,3,4],[4,0],[2,3]],rn=new Float32Array(5);let scanT=9;
function wantGround(dt){scans.tick(dt);scanT+=dt;if(scanT<.8)return;scanT=0;const out=[],x=camera.position.x,z=camera.position.z;if(WX[env.weather].snow)out.push(4);
 for(const r of[0,180,380,600])for(let a=0;a<(r?10:1);a++){regionW(x+Math.cos(a*TAU/10)*r,z+Math.sin(a*TAU/10)*r,rn);for(let q=0;q<5;q++)if(rn[q]>.12)for(const l of USES[q])if(!out.includes(l))out.push(l);}
 if(level>0&&!out.includes(2))out.push(2);scans.need(out);}
let waterY=NaN,keepR=0,keepD=0;const cheap=on=>{if(on){keepR=TU.uRich.value;keepD=TU.uDeep.value;TU.uRich.value=TU.uDeep.value=0;}else{TU.uRich.value=keepR;TU.uDeep.value=keepD;}};
function frame(){const raw=clock.getDelta(),dt=Math.min(raw,.05);meter(raw);if(world==='surface'&&manual===null&&!document.hidden)auto.sample(raw);stepEnv(dt);if(world==='surface')updateEnvMap(dt);
 if(mode==='explore')stepExplore(dt);
 else if(mode==='tween'&&tw){tw.t+=dt;const k=ease(Math.min(1,tw.t/tw.dur));camera.position.lerpVectors(tw.fp,tw.tp,k);camera.position.y+=Math.sin(Math.PI*k)*tw.lift;if(world==='surface'&&!isNaN(tcx))camera.position.y=Math.max(camera.position.y,Hfast(camera.position.x,camera.position.z)+4);curLook.lerpVectors(tw.fl,tw.tl,k);if(tw.extra)tw.extra(k);if(tw.t>=tw.dur){const d=tw.done;tw=null;if(d)d();}}
 else if(mode==='inspect'&&orbit){if(!ptrs.size)orbit.thetaT+=dt*.045;orbit.theta=damp(orbit.theta,orbit.thetaT,6,dt);orbit.phi=damp(orbit.phi,orbit.phiT,6,dt);orbit.dist=damp(orbit.dist,orbit.distT,5,dt);camera.position.copy(orbitPos());curLook.copy(orbit.c);}
 if(world==='surface'){const cx=camera.position.x,cz=camera.position.z;placeAll(cx,cz);updateTerrain(cx,cz);updateRocks(cx,cz);updateGrass(cx,cz);wantGround(dt);grassU.uTime.value=clock.elapsedTime;grassU.uWind.value=Math.min(3,windMul);
  // the sharp shadow sits where the visitor is looking, the wide one covers the land around
  fc.subVectors(curLook,camera.position).setY(0).normalize();fw.copy(camera.position).addScaledVector(fc,140);fw.y=Hfast(camera.position.x,camera.position.z);
  let ext=50;if(orbit&&mode==='inspect'){fc.copy(orbit.c);ext=Math.max(24,orbit.r*2.2);}else{ext=clamp(Math.ceil((camera.position.y-fw.y)*2.2/15)*15,45,120);fc.multiplyScalar(ext*.7).add(camera.position);fc.y=Hfast(fc.x,fc.z);}
  sunShadow.place(fc,ext,fw,sunDir,dt);roof.update(camera.position,camera.position.y-ctl.alt);stepWind(dt,clock.elapsedTime);sky.position.copy(camera.position);}
 else{dust.rotation.y+=dt*.004;dust.position.y=Math.sin(clock.elapsedTime*.1)*.4;}
 camera.lookAt(curLook);
 if(world==='surface'){const v=updateView();if(v||fresh){fresh=false;for(const r of rocks)showScatter(r,30);showScatter(grassS,0);}wantModels(dt);}
 // idle coverings
 const it0=idleT;idleT=clamp(idleT+(idle?dt:-dt)/1.4,0,1);
 if(it0!==idleT||idleT>0)for(const it of drapeable()){if(!it.drape){if(!idle)continue;makeDrape(it);}const d=it.drape,k=ease(idleT);d.visible=k>.001;d.material.opacity=Math.min(1,k*1.4);d.position.y=(1-k)*it.rise;it.model.root.visible=k<.97;if(it0!==idleT)sunShadow.renew();}
 // ceramic to material, and new arrivals fading in
 for(const it of models)if(it.model&&it.model.uShow.value<1)it.model.uShow.value=Math.min(1,it.model.uShow.value+dt/.9);
 for(const it of models){if(!it.model||it.revealT===it.revealTo)continue;it.revealT=it.revealTo>it.revealT?Math.min(it.revealTo,it.revealT+dt/1.6):Math.max(it.revealTo,it.revealT-dt/1.6);it.model.uCer.value=1-ease(it.revealT);}
 // keep the inspected object clear of the panel
 const wide=vw>820;shiftX=damp(shiftX,panelOpen&&wide?190:0,4,dt);shiftY=damp(shiftY,panelOpen&&!wide?panelH/2:0,4,dt);
 if(Math.abs(shiftX)+Math.abs(shiftY)>.5)camera.setViewOffset(vw,vh,shiftX,shiftY,vw,vh);else if(camera.view&&camera.view.enabled)camera.clearViewOffset();
 const sc=world==='surface'?surface:under;
 // reflections, only while there is water in the picture
 if(sc===surface&&Q.mirror&&snowCover<.9&&(pud>.04||camReg[3]>.12)){fc.subVectors(curLook,camera.position).setY(0).normalize().multiplyScalar(26).add(camera.position);const y=Hfast(fc.x,fc.z);waterY=isNaN(waterY)||Math.abs(y-waterY)>6?y:damp(waterY,y,3,dt);mirror.update(surface,camera,waterY,Q.mirror,dt,sky,cheap);}else mirror.off(dt);
 if(corners){const up=sc===surface?snowD:0;landBase.position.y+=up;corners.prepare(sc,camera,sc.fog);landBase.position.y-=up;}renderer.render(sc,camera);if(corners){corners.apply();if(sc===surface&&rayK>.01)corners.rays(camera,sunV,rayC,rayK*1.1);}
 requestAnimationFrame(frame);}
placeAll(ctl.x,ctl.z);setChrome();setLevel(manual===null?auto.level:manual);
{const x=Math.round(ctl.x/SNAP)*SNAP,z=Math.round(ctl.z/SNAP)*SNAP;if(worker)askLand(x,z,true);else noWorker();}
firstLand.then(()=>requestAnimationFrame(()=>{frame();$('#load').remove();}));
