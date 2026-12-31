// What the weather leaves behind on objects, and what stays dry. A small picture taken from straight above records the
// highest roof over every point, so snow, wetness and puddles only appear where the sky can reach.
import * as THREE from 'three';

export const GU={uSnow:{value:0},uDepth:{value:0},uWet:{value:0},uRoof:{value:null},uRoofO:{value:new THREE.Vector4(0,0,-1,0)}}; // shared with ground.js
const TALL=260;
export const ROOF_GLSL=`uniform sampler2D uRoof;uniform vec4 uRoofO;
float openTap(vec2 u,float y){return smoothstep(.55,.2,uRoofO.w-textureLod(uRoof,u,0.).x*${TALL.toFixed(1)}-y);}
// 1 under the open sky, 0 under a roof. r: softness in metres
float openAt(vec3 w,float r){if(uRoofO.z<0.)return 1.;vec2 q=(w.xz-uRoofO.xy)/uRoofO.z;if(max(abs(q.x),abs(q.y))>.95)return 1.;vec2 u=vec2(q.x,-q.y)*.5+.5;r*=.5/uRoofO.z;
 return (openTap(u+vec2(r,r*.4),w.y)+openTap(u+vec2(-r*.4,r),w.y)+openTap(u+vec2(-r,-r*.4),w.y)+openTap(u+vec2(r*.4,-r),w.y))*.25;}
`;
export const ROOFED=2; // layer of everything that can keep the ground dry

export function makeRoof(renderer,scene){const S=2048,H=230,depth=new THREE.DepthTexture(S,S);depth.type=THREE.UnsignedIntType;const f={minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter};
 const rt=new THREE.WebGLRenderTarget(S,S,{...f,depthTexture:depth}),cam=new THREE.OrthographicCamera(-H,H,H,-H,0,TALL),flat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});cam.layers.set(ROOFED);cam.up.set(0,0,-1);
 const at=new THREE.Vector2(1e9,0);let old=true;GU.uRoof.value=depth;
 return{renew(){old=true;},update(p,base){if(!old&&Math.hypot(p.x-at.x,p.z-at.y)<60)return;old=false;at.set(p.x,p.z);const top=base+160;cam.position.set(p.x,top,p.z);cam.lookAt(p.x,top-1,p.z);
  const bg=scene.background,sh=renderer.shadowMap.autoUpdate,t=renderer.getRenderTarget();scene.background=null;scene.overrideMaterial=flat;renderer.shadowMap.autoUpdate=false;GU.uRoof.value=null;
  renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,cam);renderer.setRenderTarget(t);scene.background=bg;scene.overrideMaterial=null;renderer.shadowMap.autoUpdate=sh;GU.uRoof.value=depth;GU.uRoofO.value.set(p.x,p.z,H,top);}};}

/* Snow settles on whatever faces up, rain darkens it. For buildings, objects and stones. */
export function weathered(mat){if(mat.isMeshBasicMaterial||mat.userData.weathered)return mat;mat.userData.weathered=true;const old=mat.onBeforeCompile,key=mat.customProgramCacheKey();
 mat.onBeforeCompile=function(sh,r){old.call(this,sh,r);Object.assign(sh.uniforms,GU);
  sh.fragmentShader='uniform float uSnow,uDepth,uWet;\n'+ROOF_GLSL+sh.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  if(uSnow+uWet>.001){vec3 wuN=normalize(normal*mat3(viewMatrix)),wuP=cameraPosition-vViewPosition*mat3(viewMatrix);float wuO=openAt(vec3(wuP.x,wuP.y+.85/clamp(wuN.y,.2,1.),wuP.z),.3),wuE=.05*sin(wuP.x*.31+wuP.z*.17)*sin(wuP.z*.43-wuP.x*.11)+.025*sin(wuP.x*1.13-wuP.z*.71)*sin(wuP.z*.97+wuP.x*.39);
   float wuW=uWet*wuO*smoothstep(-.3,.5,wuN.y);diffuseColor.rgb*=1.-.32*wuW;roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.42),wuW*smoothstep(.5,.95,wuN.y));
   float wuS=wuO*smoothstep(1.-uSnow,1.35-uSnow,smoothstep(.36,.8,wuN.y+wuE*uSnow));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.8,.85),wuS);roughnessFactor=mix(roughnessFactor,.92,wuS);
   #ifdef STANDARD
   metalnessFactor*=1.-wuS;
   #endif
   normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,wuS*.35*smoothstep(.0,.3,uDepth)));}`);};
 mat.customProgramCacheKey=()=>'wea'+key;mat.needsUpdate=true;return mat;}
