// The surface of the land: scanned rock, soil and snow, tinted to the palette and mixed with noise so nothing repeats.
// The scans are CC0 (Poly Haven, ambientCG). Their own colour is taken out beforehand: a map value of 0.5 means
// "exactly the palette colour", so the palette below always decides how the ground looks.
import * as THREE from 'three';
import {W} from './terrain.js';
import {readScan} from './scan.js';
import {GU,ROOF_GLSL} from './cover.js';
import {MU} from './mirror.js';

export const LAYERS=['crust','soil','cliff','gravel','snow'];
// Lattices repeat with the world, so the noise wraps seamlessly.
export const NOISE_GLSL=`
float nh(vec2 i,float p){i=mod(i,p);vec3 q=fract(vec3(i.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 x,float p){vec2 i=floor(x),f=fract(x),u=f*f*(3.-2.*f);return mix(mix(nh(i,p),nh(i+vec2(1,0),p),u.x),mix(nh(i+vec2(0,1),p),nh(i+vec2(1,1),p),u.x),u.y);}
`;
const lin=h=>{const c=new THREE.Color(h);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;};
export const PW=c=>(W/c).toFixed(1);
// how the wind spreads the snow: 1 on average, thinner on some patches and deeper on others
const DRIFT=`float drift(vec2 p){return .35+.85*vn(p/16.,${PW(16)})+.45*vn(p/5.,${PW(5)});}\n`;

const n=LAYERS.length;
const array=(size,format,ch)=>{const t=new THREE.DataArrayTexture(new Uint8Array(size*size*ch*n).fill(128),size,size,n);t.format=format;t.needsUpdate=true;return t;};
export const TU={...GU,...MU,uBump:{value:.55},uSaltWet:{value:0},uPud:{value:0},uRain:{value:0},uT:{value:0},uDeep:{value:0},uHgt:{value:0},uTex:{value:0},uRich:{value:0},uLay:{value:new Float32Array(n)},
 tA:{value:array(1,THREE.RGBAFormat,4)},tN:{value:array(1,THREE.RGFormat,2)}};

/* The page opens with plain noise ground. Each scan is fetched when the visitor comes near ground that uses it, small
   version first, and fades in. A layer that is not there yet simply shows the palette colour. */
export function groundLoader(renderer){
 const gl=renderer.getContext(),maxAn=renderer.capabilities.getMaxAnisotropy(),tries=[0,0,0,0,0];let cur=null,size=512,aniso=4,want=[],busy=false,cv=null;
 const ext=gl.getExtension('EXT_texture_filter_anisotropic');
 // storage is reserved on the graphics card directly, so no empty megabytes are sent
 const reserve=(S,format,kind)=>{const t=new THREE.DataArrayTexture(null,S,S,n);t.format=format;const h=gl.createTexture(),q=renderer.properties.get(t);q.__webglTexture=h;q.__webglInit=true;q.__version=0;renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY,h);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY,Math.log2(S)+1,kind,S,S,n);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.REPEAT],[gl.TEXTURE_WRAP_T,gl.REPEAT],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v);
  if(ext)gl.texParameterf(gl.TEXTURE_2D_ARRAY,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(aniso,maxAn));renderer.state.unbindTexture();return t;};
 const release=o=>{for(const t of[o.tA,o.tN]){gl.deleteTexture(renderer.properties.get(t).__webglTexture);renderer.properties.remove(t);}};
 const make=S=>({S,have:new Set(),tA:reserve(S,THREE.RGBAFormat,gl.RGBA8),tN:reserve(S,THREE.RGFormat,gl.RG8)});
 // put one layer into its place without touching the others
 const put=(t,l,S,format,data)=>{renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY,renderer.properties.get(t).__webglTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,l,S,S,1,format,gl.UNSIGNED_BYTE,data);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);renderer.state.unbindTexture();};
 // pictures are unpacked in the background where the browser allows it
 let wk=null,id=0;const jobs=new Map();try{if(typeof OffscreenCanvas!=='undefined'){wk=new Worker(new URL('./scan.worker.js',import.meta.url),{type:'module'});wk.onmessage=({data:d})=>{const j=jobs.get(d.id);jobs.delete(d.id);if(j)d.error?j[1](new Error(d.error)):j[0](d);};wk.onerror=()=>{wk=null;for(const j of jobs.values())j[1](new Error('no worker'));jobs.clear();};}}catch(e){wk=null;}
 const scan=async(a,b,S)=>{if(wk)try{return await new Promise((y,x)=>{jobs.set(++id,[y,x]);wk.postMessage({id,a,b,S});});}catch(e){wk=null;}return readScan(a,b,S,cv||=document.createElement('canvas'));};
 async function layer(o,l){const S=o.S,u=f=>new URL('textures/'+f,document.baseURI).href,{A,N}=await scan(u(`${LAYERS[l]}-${S}.webp`),u(`${LAYERS[l]}-n-${S}.webp`),S);put(o.tA,l,S,gl.RGBA,A);await new Promise(r=>setTimeout(r));put(o.tN,l,S,gl.RG,N);o.have.add(l);}
 const use=o=>{const old=cur;cur=o;TU.tA.value=o.tA;TU.tN.value=o.tN;TU.uHgt.value=o.S>512?1:0;if(old)release(old);};
 async function work(){if(busy)return;busy=true;try{for(;;){if(!cur)use(make(512));
   const l=want.find(l=>!cur.have.has(l)&&tries[l]<3);
   if(l!==undefined){try{await layer(cur,l);TU.uTex.value=1;}catch(e){tries[l]++;console.warn('Ground texture could not be loaded:',e);await new Promise(r=>setTimeout(r,2000));}continue;}
   // changing size: the new set is filled in the background and swapped in only when it is complete
   if(size!==cur.S&&cur.have.size){const o=make(size),S=size;try{for(const l of cur.have){await layer(o,l);if(size!==S)break;}}catch(e){console.warn('Ground texture could not be loaded:',e);size=cur.S;}
    if(o.have.size===cur.have.size&&size===S)use(o);else release(o);continue;}
   break;}}finally{busy=false;}}
 return{need(list){want=list;work();},quality(S,an){size=S;aniso=an;if(cur)for(const t of[cur.tA,cur.tN]){if(ext){renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY,renderer.properties.get(t).__webglTexture);gl.texParameterf(gl.TEXTURE_2D_ARRAY,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(an,maxAn));renderer.state.unbindTexture();}}work();},
  tick(dt){if(cur)for(const l of cur.have)if(TU.uLay.value[l]<1)TU.uLay.value[l]=Math.min(1,TU.uLay.value[l]+dt/1.6);},
  get info(){return cur?{S:cur.S,have:[...cur.have].map(l=>LAYERS[l])}:null;}};}

export function groundMaterial(){
 const mat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1});
 mat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,TU);
  sh.vertexShader='attribute vec4 aReg,aExt;varying vec4 vReg;varying vec3 vCl,vWP,vWN;uniform float uDepth;\n'+NOISE_GLSL+DRIFT+ROOF_GLSL+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
vWP=(modelMatrix*vec4(transformed,1.)).xyz;
if(uDepth>0.){float up=uDepth*smoothstep(.62,.9,objectNormal.y)*mix(drift(vWP.xz),1.,smoothstep(90.,150.,distance(vWP.xz,cameraPosition.xz)))*openAt(vWP,1.);transformed.y+=up;vWP.y+=up;}
`+'vReg=aReg;vCl=vec3(aExt.yz,aExt.x*1.275);vWN=objectNormal;');
  sh.fragmentShader=`precision highp sampler2DArray;
varying vec4 vReg;varying vec3 vCl,vWP,vWN;uniform float uBump,uSnow,uDepth,uWet,uSaltWet,uPud,uRain,uT,uDeep,uHgt,uTex,uRich,uLay[5],uRefK,uRefY;uniform sampler2DArray tA,tN;uniform sampler2D uRef;uniform mat4 uRefM;
${NOISE_GLSL}${DRIFT}${ROOF_GLSL}
// rings from raindrops on standing water
vec2 rings(vec2 p){vec2 r=vec2(0.);for(int i=0;i<2;i++){vec2 q=p*(1.7+float(i)*1.1)+float(i)*7.3,c=floor(q),f=q-c-.5;float a=nh(c,4096.),s=uT*(1.1+.5*a)+a*9.,h=fract(s),e=floor(s);vec2 o=(vec2(nh(c+e*3.,4096.),nh(c+e*7.+5.,4096.))-.5)*.55,d=f-o;float l=length(d)+1e-4,w=h*.42;r+=d/l*sin((l-w)*52.)*smoothstep(.1,0.,abs(l-w))*(1.-h)*(1.-h);}return r;}
float hgt(float l,vec2 p,vec2 dx,vec2 dy,float k){float i=floor(k),f=smoothstep(.25,.75,k-i);return mix(textureGrad(tA,vec3(p+sin(vec2(3.,7.)*i),l),dx,dy).a,textureGrad(tA,vec3(p+sin(vec2(3.,7.)*(i+1.)),l),dx,dy).a,f);}
vec2 voro(vec2 x,float p){vec2 i=floor(x),f=fract(x);float d1=8.,d2=8.;for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){vec2 g=vec2(float(k),float(y));vec2 o=vec2(nh(i+g,p),nh(i+g+vec2(17.,31.),p));float d=length(g+o-f);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return vec2(d1,d2);}
struct Tx{vec3 c;vec2 n;};
// one scan, read twice at shifting offsets and blended, so the eye never finds the tile
Tx rd(float l,vec2 uv,vec2 dx,vec2 dy,float k){Tx t;if(uRich>.5){
 float i=floor(k),f=smoothstep(.3,.7,k-i);vec2 a=uv+sin(vec2(3.,7.)*(f<1.?i:i+1.));t.c=textureGrad(tA,vec3(a,l),dx,dy).rgb;t.n=textureGrad(tN,vec3(a,l),dx,dy).rg;
 if(f>0.&&f<1.){vec2 b=uv+sin(vec2(3.,7.)*(i+1.));t.c=mix(t.c,textureGrad(tA,vec3(b,l),dx,dy).rgb,f);t.n=mix(t.n,textureGrad(tN,vec3(b,l),dx,dy).rg,f);}
 }else{
 t.c=textureGrad(tA,vec3(uv,l),dx,dy).rgb;t.n=textureGrad(tN,vec3(uv,l),dx,dy).rg;}
 t.c*=2.;t.c*=t.c;t.n=t.n*2.-1.;float on=uLay[int(l)];t.c=mix(vec3(1.),t.c,on);t.n*=on;return t;}
Tx mx(Tx a,Tx b,float k){a.c=mix(a.c,b.c,k);a.n=mix(a.n,b.n,k);return a;}
// cliff rock from three sides, so steep faces are not stretched. T: metres per tile
void cliff(vec3 p,vec3 dx,vec3 dy,vec3 w,float T,float k,out vec3 c,out vec3 nd){c=vec3(0.);nd=vec3(0.);Tx t;
 if(w.y>.03){t=rd(2.,p.xz/T,dx.xz/T,dy.xz/T,k);c+=t.c*w.y;nd+=vec3(t.n.x,0.,t.n.y)*w.y;}
 if(w.x>.03){t=rd(2.,vec2(p.z,-p.y)/T,vec2(dx.z,-dx.y)/T,vec2(dy.z,-dy.y)/T,k);c+=t.c*w.x;nd+=vec3(0.,-t.n.y,t.n.x)*w.x;}
 if(w.z>.03){t=rd(2.,vec2(p.x,-p.y)/T,vec2(dx.x,-dx.y)/T,vec2(dy.x,-dy.y)/T,k);c+=t.c*w.z;nd+=vec3(t.n.x,-t.n.y,0.)*w.z;}}
`+sh.fragmentShader
  .replace('#include <map_fragment>',`
  vec2 wp=vWP.xz;float dist=length(vViewPosition);vec3 wn=normalize(vWN);float slope=1.-clamp(wn.y,0.,1.);
  float n1=vn(wp/160.,${PW(160)}),n2=vn(wp/40.,${PW(40)}),n3=vn(wp/8.,${PW(8)}),n4=vn(wp/1.6,${PW(1.6)});
  float fine=(n4-.5)*(1.-smoothstep(15.,70.,dist)),hK=0.,hH=1.;vec2 sp=wp;
  // surface detail: d* multiplies the palette colour (1 = unchanged), nd tilts the surface
  vec3 dF=vec3(1.),dS=vec3(1.),dM=vec3(1.),dL=vec3(1.),dN=vec3(1.),nd=vec3(0.);float snK=0.,rock=smoothstep(.1,.26,slope),strata=smoothstep(.12,.32,slope);
  if(uTex>0.){vec3 px=dFdx(vWP),py=dFdy(vWP);vec2 ax=px.xz,ay=py.xz;float k=vn(wp/12.8,250.)*7.,g=smoothstep(.47,.6,n2*.5+n3*.35+n4*.15);
   // real depth close by: the view runs into the cracks and behind the stones instead of over a flat picture
   hK=uDeep*uHgt*uRich*(1.-smoothstep(16.,38.,dist))*smoothstep(.12,.04,slope)*(1.-uSnow);
   if(hK>.01){vec3 vv=normalize(cameraPosition-vWP);float hl=vReg.x>.5?0.:vReg.y>.5?1.:vReg.w>.5?0.:3.,ht=hl==1.?3.2:hl==3.?8.:5.;hK*=uLay[int(hl)]*smoothstep(.45,.7,max(max(vReg.x,vReg.y),max(vReg.z,vReg.w)));
    vec2 st=-vv.xz/max(vv.y,.22)*hK*(vReg.w>.5?.025:.085);for(int i=0;i<5;i++){hH=hgt(hl,sp/ht,ax/ht,ay/ht,k);sp=mix(sp,wp+st*(1.-hH),.7);}}
   vec3 bw=pow(abs(wn),vec3(5.));bw/=bw.x+bw.y+bw.z;
   // with distance the fine scans average out to nothing, so they are faded and then skipped
   float cl=1.-smoothstep(200.,380.,dist),cm=1.-smoothstep(450.,800.,dist);Tx no=Tx(vec3(1.),vec2(0.));vec3 cc=vec3(1.),cn=vec3(0.);float cw=vReg.z+vCl.x+vReg.y*strata;
   // broad mottling seen from above and far away
   vec3 big=rd(3.,vec2(wp.x*37.+wp.y*15.,wp.y*37.-wp.x*15.)/${W.toFixed(1)},vec2(ax.x*37.+ax.y*15.,ax.y*37.-ax.x*15.)/${W.toFixed(1)},vec2(ay.x*37.+ay.y*15.,ay.y*37.-ay.x*15.)/${W.toFixed(1)},n1*5.).c;big=mix(vec3(1.),big,.45);
   Tx gr=no;if(cl>0.&&(g>.01||vReg.z+vCl.x>.01))gr=mx(no,rd(3.,sp/8.,ax/8.,ay/8.,k),cl);
   if(vReg.x>.01){Tx t=gr;if(cl>0.&&g<.99)t=mx(mx(no,rd(0.,sp/5.,ax/5.,ay/5.,k),cl),gr,g);dF=t.c*big;nd+=vec3(t.n.x,0.,t.n.y)*vReg.x*1.15;}
   if(vReg.y>.01){Tx t=no;if(cl>0.)t=mx(mx(no,rd(1.,sp/3.2,ax/3.2,ay/3.2,k),cl),gr,g*.6);dS=t.c*big;nd+=vec3(t.n.x,0.,t.n.y)*vReg.y*(1.-strata);}
   if(cw>.01){vec3 c2,n2_;if(cm>0.){cliff(vWP,px,py,bw,10.,k,cc,cn);cc=mix(vec3(1.),cc,cm);cn*=cm;}
    if(uRich>.5){cliff(vWP,px,py,bw,40.,n1*6.,c2,n2_);cc*=mix(vec3(1.),c2,.6);cn=cn*.8+n2_*1.1;}
    dM=mix(gr.c*big,cc,.35+.65*rock);nd+=(cn*1.5*(.35+.65*rock)+vec3(gr.n.x,0.,gr.n.y)*(1.-rock)*.8)*(vReg.z+vCl.x)+cn*1.2*vReg.y*strata;dS=mix(dS,cc,strata);}
   if(vReg.w>.01&&cl>0.){Tx t=rd(4.,wp/4.,ax/4.,ay/4.,k),t2=rd(0.,sp/5.,ax/5.,ay/5.,k);dL=mix(vec3(1.),t.c*mix(vec3(1.),t2.c,.22),cl);t.n*=cl;t2.n*=cl;nd+=vec3(t.n.x+t2.n.x*.2,0.,t.n.y+t2.n.y*.2)*vReg.w*.32;}
   if(uSnow>0.){float o=openAt(vWP-vec3(0.,uDepth,0.),.35);snK=smoothstep(0.,.3,uSnow*1.42-(n3*.42+n4*.3+hH*.28))*smoothstep(.45,.15,slope)*o;}float sn=snK;if(sn>.01){Tx t=rd(4.,wp/4.,ax/4.,ay/4.,k);dN=t.c;nd=mix(nd,vec3(t.n.x,0.,t.n.y)*1.2,sn*.85);}
   dF=mix(vec3(1.),dF,uTex);dS=mix(vec3(1.),dS,uTex);dM=mix(vec3(1.),dM,uTex);dL=mix(vec3(1.),dL,uTex);dN=mix(vec3(1.),dN,uTex);nd*=uTex;}
  vec3 LIME=${lin('#B8AA9C')},CHALK=${lin('#D8D0C3')},BONE=${lin('#E8E3DB')},MARL=${lin('#A49180')},GRASS=${lin('#BEB49F')},BASALT=${lin('#373634')},GRAPH=${lin('#5B5955')},ASH=${lin('#CBC8C4')},FROST=${lin('#E2E7EC')},OBS=${lin('#232323')},RAINS=${lin('#98A1A5')},WCLAY=${lin('#6C6056')};
  // 01 Field: bone-coloured limestone, compacted earth, thin salt deposits on flat ground with broken edges
  float dep=smoothstep(.55,.66,n2*.55+n3*.3+n4*.15)*smoothstep(.1,.02,slope);
  vec3 cF=mix(LIME,CHALK,.3+.25*(n1-.5)+dep*.28);cF*=1.+(n3-.5)*.07+fine*.05;
  // 02 Steppe: bare soil between grass clumps, exposed horizontal sediment on slopes
  float band=smoothstep(.45,.55,fract(vWP.y/2.4+n2*.4));
  vec3 soil=mix(LIME,MARL,.4+.25*(n3-.5));soil=mix(soil,GRASS,(.25+smoothstep(.42,.62,n2)*.45)*(1.-strata));
  vec3 cS=mix(soil,mix(MARL*.92,mix(MARL,CHALK,.35),band),strata);cS*=1.+(n1-.5)*.08+fine*.05;
  // 03 Mountains: charcoal stone, lighter scree on gentle ground, permanent snow pockets up high
  vec3 scree=mix(BASALT,GRAPH,.35+n3*.4);vec3 cM=mix(scree,BASALT*.85,smoothstep(.06,.22,slope));cM*=1.+(n2-.5)*.22+fine*.07;
  float pocket=smoothstep(95.,135.,vWP.y+n2*30.)*smoothstep(.28,.08,slope)*smoothstep(.6,.72,n3*.6+n1*.4);
  // 04 Salt Basin: level white crust with irregular polygon cracks; shallow water after rain
  vec3 cL=mix(CHALK,BONE,.6+.3*(n2-.5));float water=0.;
  if(vReg.w>.01){vec2 vr=voro(wp/5.,${PW(5)});float crack=(1.-smoothstep(.02,.07,vr.y-vr.x))*smoothstep(.3,.55,n3);cL=mix(cL,ASH*.8,crack*.6);
   water=smoothstep(.72-uSaltWet*.55,.76-uSaltWet*.55,n1*.65+n2*.35)*(1.-smoothstep(.5,.68,mix(n4*.4+n3*.6,.56,smoothstep(120.,500.,dist)))*.7)*smoothstep(.012,.003,slope)*smoothstep(.35,.7,vReg.w);cL=mix(cL,RAINS*.42,water*.9);}
  if(uTex<=0.)snK=uSnow*smoothstep(.45,.15,slope);
  // 05 Cleft: black mineral walls, light falling away with depth
  vec3 cC=mix(OBS,BASALT,.3+n3*.4)*mix(1.,.45,vCl.y);
  vec3 col=cF*dF*vReg.x+cS*dS*vReg.y+mix(cM*dM,FROST*dN,pocket)*vReg.z+cL*mix(dL,vec3(1.),water)*vReg.w+cC*dM*vCl.x;
  float wetK=uWet*(1.-vReg.w)*smoothstep(.42,.62,n2*.7+n3*.3);col=mix(col,WCLAY*mix(vec3(1.),dF,vReg.x),wetK*.5);col*=1.-uWet*.18*(1.-vReg.w);
  col*=mix(1.,.62+.38*smoothstep(.05,.6,hH),hK);
  // puddles: the lowest hollows fill first and grow into each other while it rains
  float pd=0.;if(uPud>0.){pd=(mix(.2,.475,uPud)-(n2*.46+mix(n3,.5,smoothstep(250.,900.,dist))*.36+mix(n4,.5,smoothstep(60.,220.,dist))*.12+(hH-.6)*.1*hK))/.07;float at=smoothstep(.02,.004,slope)*(1.-vReg.w)*(1.-vCl.x)*openAt(vWP,.5);
   col*=1.-.3*smoothstep(-1.6,0.,pd)*at;pd=smoothstep(0.,.35+fwidth(pd)*1.5,pd)*at*(.75+.25*clamp(pd*.5,0.,1.));col=mix(col,col*.42+RAINS*.03,pd);}
  col=mix(col,FROST*dN,snK*(.9+.1*n3));
  diffuseColor.rgb*=col*vCl.z;float reflK=max(water*vReg.w,pd)*(1.-snK);wetK*=1.-snK;`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.96,.5,wetK),.03,smoothstep(0.,.03,reflK));')
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  {if(uTex>0.)normal=normalize((viewMatrix*vec4(normalize(wn+nd*(1.-reflK)),0.)).xyz);
   float hb=0.;if(dist<170.)hb=vn(wp/3.2,${PW(3.2)})*.55+vn(wp/1.,${PW(1)})*.3+vn(wp/.32,${PW(.32)})*.15*(1.-uTex);
   vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);float dhx=dFdx(hb),dhy=dFdy(hb); // never inside the condition above: slopes are undefined along its edge, which draws a ring
  
   vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);
   float bs=uBump*(1.-.45*uTex)*(1.-smoothstep(25.,130.,dist))*(1.-vReg.w*.85)*(1.+vReg.z*.8);normal=normalize(abs(det)*normal-sign(det)*(dhx*r1+dhy*r2)*bs*(1.-.8*snK));
   if(snK>0.&&uDepth>0.){float d0=drift(wp);vec2 dg=vec2(drift(wp+vec2(.6,0.))-d0,drift(wp+vec2(0.,.6))-d0)/.6;normal=normalize(normal-(viewMatrix*vec4(dg.x,0.,dg.y,0.)).xyz*uDepth*3.*snK);}}
  vec2 rip=vec2(0.);if(reflK>.01){rip=(vec2(vn(wp*2.1+uT*.7,4096.),vn(wp*2.3-uT*.6,4096.))-.5)*.022*(1.-smoothstep(20.,90.,dist));if(uRain>.05)rip+=rings(wp)*.16*min(uRain,1.)*(1.-smoothstep(12.,45.,dist));
   normal=normalize(mix(normal,(viewMatrix*vec4(normalize(vec3(rip.x,1.,rip.y)),0.)).xyz,smoothstep(.1,.6,reflK)));}`)
  .replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\niblIrradiance*=0.;if(uRefK>0.&&reflK>.01){vec4 rq=uRefM*vec4(vWP.x,uRefY,vWP.z,1.);vec2 ru=rq.xy/rq.w+rip*.35;radiance=mix(radiance,texture2D(uRef,clamp(ru,.002,.998)).rgb,uRefK*(1.-smoothstep(1.,3.,abs(vWP.y-uRefY))));}radiance*=max(reflK*1.35,wetK*.3);');};
 return mat;}
