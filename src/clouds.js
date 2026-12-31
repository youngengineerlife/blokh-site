// Volumetric clouds. A layer of real 3D cloud, 620 to 1080 m up, is traced into a round picture of the whole sky, one
// slice per frame. When the picture is complete it fades over the previous one. So the cost per frame is small and fixed,
// whatever the visitor looks at. A second small picture holds the shadow the clouds throw on the land.
import * as THREE from 'three';
import {W} from './terrain.js';

const VS='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
// tiling noise volume: billowy shape in red, finer detail in green
const NOISE_FS=`varying vec2 v;uniform float z;
vec3 h3(vec3 p,float n){p=mod(p,n);vec3 q=fract(p*vec3(.1031,.1030,.0973)+.071);q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yxx)*q.zyx);}
float per(vec3 p,float n){vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float r=0.;
 #define G(o) dot(h3(i+o,n)*2.-1.,f-o)
 return mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z);}
float wor(vec3 p,float n){vec3 i=floor(p),f=fract(p);float d=1.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){vec3 o=vec3(x,y,k);vec3 r=o+h3(i+o,n)-f;d=min(d,dot(r,r));}return 1.-sqrt(d);}
void main(){vec3 p=vec3(v,z);float a=0.,s=.5,n=4.;for(int i=0;i<4;i++){a+=per(p*n,n)*s;n*=2.;s*=.5;}a=clamp(a*.85+.5,0.,1.);
 float w=wor(p*4.,4.)*.6+wor(p*8.,8.)*.27+wor(p*16.,16.)*.13,d=wor(p*6.,6.)*.58+wor(p*12.,12.)*.28+wor(p*24.,24.)*.14;
 gl_FragColor=vec4(clamp((a-(1.-w)*.55)/(1.-(1.-w)*.55),0.,1.),d,a,1.);}`;
// how thick the cloud is at a point. off: how far the wind has carried the layer
const FIELD=`precision highp sampler3D;uniform sampler3D tN;uniform vec2 off;uniform float cov;uniform vec3 sunD;
const float B=620.,TH=460.;
float dens(vec3 p,bool fine){float h=(p.y-B)/TH;if(h<=0.||h>=1.)return 0.;vec2 q=p.xz-off;
 float big=textureLod(tN,vec3(q/${W.toFixed(1)},.31),0.).b,top=mix(.45,1.,smoothstep(.35,.7,big));
 float s=textureLod(tN,vec3(q.x,p.y*1.3,q.y)/1600.,0.).r,c=clamp(cov+(big-.5)*1.5,0.,1.);
 float d=s*smoothstep(0.,.1,h)*(1.-smoothstep(top*.35,top,h));d=(d-(1.-c)*.62)/.38;if(d<=0.)return 0.;
 if(fine){float e=textureLod(tN,vec3(q.x,p.y,q.y)/320.,0.).g;d-=(1.-e)*.42*(1.-d*.6);}return clamp(d*1.7,0.,1.);}
`;
const DOME_FS=`varying vec2 v;uniform vec3 cam,sunC,amb,low,hor;uniform float dark,jit;
#define STEPS 1
#define LIGHT 1
${FIELD}
void main(){gl_FragColor=vec4(0.);vec2 q=(v-.5)/.49;float r=dot(q,q);if(r>1.)return;vec3 d=vec3(2.*q.x,1.-r,2.*q.y)/(1.+r);if(d.y<.018)return;
 float a=(B-cam.y)/d.y,len=min(TH/d.y,2600.),st=len/float(STEPS),t=a+st*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+jit),T=1.;vec3 c=vec3(0.);
 float mu=dot(d,sunD),ph=.72+.5*pow(max(mu,0.),4.)+1.4*pow(max(mu,0.),40.);
 for(int i=0;i<STEPS;i++){vec3 p=cam+d*t;float n=dens(p,true);if(n>0.){float o=0.,s=22.,g=10.;for(int k=0;k<LIGHT;k++){o+=dens(p+sunD*g,k<2)*s;g+=s*1.5;s*=1.9;}
   float h=(p.y-B)/TH,l=exp(-o*.03)*.72+exp(-o*.007)*.28;l*=1.-.45*exp(-n*6.)*(1.-max(mu,0.));
   vec3 k=sunC*l*ph+mix(low,amb,smoothstep(0.,.75,h))*(1.-dark*.42*(1.-h));float x=exp(-n*st*.026);c+=T*(1.-x)*k;T*=x;if(T<.02){T=0.;break;}}
  t+=st;}
 float al=1.-T;if(al<=.002)return;c/=al;c=mix(c,hor,1.-exp(-a/9500.));al*=smoothstep(.018,.11,d.y);c=1.-exp(-c*1.9);gl_FragColor=vec4(clamp(c,0.,1.)*al,al);}`;
const SHADE_FS=`varying vec2 v;
${FIELD}
void main(){vec3 s=sunD/max(sunD.y,.16);vec3 p=vec3(v.x*${W.toFixed(1)},0.,v.y*${W.toFixed(1)})+s*B;float o=0.;for(int i=0;i<9;i++)o+=dens(p+s*TH*(float(i)+.5)/9.,false)*TH/9.;gl_FragColor=vec4(exp(-o*.035),0.,0.,1.);}`;

/* Put on every material that receives sunlight; shade.js applies it to the sun only. */
export const CU={uCM:{value:null},uCO:{value:new THREE.Vector3()},uCS:{value:new THREE.Vector2()},uSoft:{value:new THREE.Vector2()}};
export function lit(mat){if(mat.isMeshBasicMaterial||mat.userData.lit)return mat;mat.userData.lit=true;const old=mat.onBeforeCompile,key=mat.customProgramCacheKey();mat.defines={...mat.defines,CLOUDS:''};
 mat.onBeforeCompile=function(sh,r){old.call(this,sh,r);Object.assign(sh.uniforms,CU);};mat.customProgramCacheKey=()=>'lit'+key;mat.needsUpdate=true;return mat;}

// for the sky, the stars and the light rays: the cloud picture in a given direction
export const DOME={uD0:{value:null},uD1:{value:null},uDK:{value:0},uDA:{value:0}};
export const DOME_GLSL=`uniform sampler2D uD0,uD1;uniform float uDK,uDA;
vec4 cloudAt(vec3 d){if(uDA<=0.||d.y<=0.)return vec4(0.);vec2 u=d.xz/(1.+d.y)*.49+.5;vec4 c=mix(textureLod(uD0,u,0.),textureLod(uD1,u,0.),uDK);return c*uDA;}
// the same, smoothed over neighbouring points: removes the grain of the tracing
vec4 cloudSoft(vec3 d){if(uDA<=0.||d.y<=0.)return vec4(0.);vec2 u=d.xz/(1.+d.y)*.49+.5,a=vec2(.85,.33)/vec2(textureSize(uD1,0)),b=vec2(-a.y,a.x);
 return (mix(textureLod(uD0,u+a,0.)+textureLod(uD0,u-a,0.)+textureLod(uD0,u+b,0.)+textureLod(uD0,u-b,0.),textureLod(uD1,u+a,0.)+textureLod(uD1,u-a,0.)+textureLod(uD1,u+b,0.)+textureLod(uD1,u-b,0.),uDK))*.25*uDA;} // colour already multiplied by how solid the cloud is
`;

export function makeClouds(renderer){
 const cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),stage=new THREE.Scene();quad.frustumCulled=false;stage.add(quad);
 const draw=(m,rt,layer)=>{const t=renderer.getRenderTarget(),ac=renderer.autoClear,sh=renderer.shadowMap.autoUpdate;renderer.autoClear=false;renderer.shadowMap.autoUpdate=false;quad.material=m;renderer.setRenderTarget(rt,layer);renderer.render(stage,cam);renderer.setRenderTarget(t);renderer.autoClear=ac;renderer.shadowMap.autoUpdate=sh;};
 const mk=(fs,u)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:VS,fragmentShader:fs,depthTest:false,depthWrite:false,blending:THREE.NoBlending,toneMapped:false});
 const N=64,vol=new THREE.WebGL3DRenderTarget(N,N,N,{depthBuffer:false});vol.texture.minFilter=vol.texture.magFilter=THREE.LinearFilter;vol.texture.wrapS=vol.texture.wrapT=vol.texture.wrapR=THREE.RepeatWrapping;
 const nm=mk(NOISE_FS,{z:{value:0}});let slice=0; // the noise is made on the graphics card, a few slices per frame
 const F={tN:{value:vol.texture},off:{value:new THREE.Vector2()},cov:{value:.4},sunD:{value:new THREE.Vector3(0,1,0)}};
 const dome=mk(DOME_FS,{...F,cam:{value:new THREE.Vector3()},sunC:{value:new THREE.Color()},amb:{value:new THREE.Color()},low:{value:new THREE.Color()},hor:{value:new THREE.Color()},dark:{value:0},jit:{value:0}}),shade=mk(SHADE_FS,F);
 const rt=(s,wrap)=>{const t=new THREE.WebGLRenderTarget(s,s,{depthBuffer:false});t.texture.generateMipmaps=false;if(!wrap)t.texture.colorSpace=THREE.SRGBColorSpace;if(wrap)t.texture.wrapS=t.texture.wrapT=THREE.RepeatWrapping;return t;};
 let R=null,old=null,fresh=0,show=0,S=[rt(256,true),rt(256,true)],q=null,part=0,made=0,k=1;const wind=new THREE.Vector2(),at=new THREE.Vector2();
 return{
  quality(o){if(q&&q.size===o.size&&q.steps===o.steps&&q.parts===o.parts)return;q=o;dome.fragmentShader=DOME_FS.replace('STEPS 1','STEPS '+o.steps).replace('LIGHT 1','LIGHT '+o.light);dome.needsUpdate=true;
   // the sky on show stays until the new one is ready
   if(old)R.forEach(t=>t.dispose());else old=R;R=[0,1,2].map(()=>rt(o.size));part=0;fresh=0;},
  // s: what the sky is like now
  update(dt,s){if(!q)return;wind.x=(wind.x+s.wind.x*dt)%W;wind.y=(wind.y+s.wind.z*dt)%W;
   if(slice<N){for(let i=0;i<8&&slice<N;i++,slice++){nm.uniforms.z.value=(slice+.5)/N;draw(nm,vol,slice);}return;}
   if(part===0){F.off.value.copy(wind);F.cov.value=s.cov;F.sunD.value.copy(s.sunDir);if(F.sunD.value.y<.06){F.sunD.value.y=.06;F.sunD.value.normalize();}const u=dome.uniforms;u.cam.value.copy(s.cam);u.sunC.value.copy(s.sun);u.amb.value.copy(s.amb);u.low.value.copy(s.low);u.hor.value.copy(s.hor);u.dark.value=s.dark;u.jit.value=made*.618%1;}
   const n=q.parts,z=q.size,t=R[2],y0=Math.floor(part*z/n),y1=Math.floor((part+1)*z/n);t.scissorTest=true;t.scissor.set(0,y0,z,y1-y0);draw(dome,t);part++;
   if(part>=n){part=0;made++;fresh++;R=[R[1],R[2],R[0]];DOME.uD0.value=fresh>1?R[0].texture:old?DOME.uD1.value:R[1].texture;if(fresh>1&&old){old.forEach(t=>t.dispose());old=null;}DOME.uD1.value=R[1].texture;k=0;S.reverse();draw(shade,S[0]);CU.uCM.value=S[0].texture;at.copy(F.off.value);}
   k=Math.min(1,k+1/n);DOME.uDK.value=k;if(made)show=Math.min(1,show+dt/2);DOME.uDA.value=show*(1-s.veil);
   CU.uCO.value.set((wind.x-at.x)/W,(wind.y-at.y)/W,s.shadow*show);const d=F.sunD.value,m=Math.max(d.y,.16);CU.uCS.value.set(d.x/m,d.z/m);}};}
