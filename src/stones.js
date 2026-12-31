// Stones: boulders broken along flat faces with worn edges, wearing the scanned rock surface.
import * as THREE from 'three';
import {TU} from './ground.js';
import {hash3} from './land.js';

// a shape is the space inside a dozen random cuts through a ball, with the edges rounded off
export function stoneGeo(seed,detail){const cuts=[];for(let i=0;i<15;i++){const y=1-2*(i+.5)/15,a=i*2.39996+hash3(seed,i,1)*1.1,r=Math.sqrt(1-y*y);cuts.push([Math.cos(a)*r,y+(hash3(seed,i,2)-.5)*.3,Math.sin(a)*r,.62+hash3(seed,i,3)*.36]);}
 for(const c of cuts){const l=Math.hypot(c[0],c[1],c[2]);c[0]/=l;c[1]/=l;c[2]/=l;}
 const wob=(x,y,z)=>.05*Math.sin(x*3.1+seed*2)*Math.sin(y*3.7+seed)*Math.sin(z*2.9)+.018*Math.sin(x*9+y*4+seed)*Math.sin(z*8-y*5);
 const at=(d,o)=>{let s=0;for(const c of cuts){const k=(d.x*c[0]+d.y*c[1]+d.z*c[2])/c[3];if(k>0)s+=k**14;}const r=1/(s**(1/14))+wob(d.x,d.y,d.z);return o.set(d.x*r,d.y*r*(.62+(seed%3)*.09),d.z*r*(.82+(seed%2)*.12));};
 const g=new THREE.IcosahedronGeometry(1,detail),p=g.attributes.position,n=g.attributes.normal,d=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),t=new THREE.Vector3(),u=new THREE.Vector3(),q=new THREE.Vector3(),e=.03;
 for(let i=0;i<p.count;i++){d.fromBufferAttribute(p,i).normalize();t.set(Math.abs(d.y)<.9?0:1,Math.abs(d.y)<.9?1:0,0).cross(d).normalize();u.crossVectors(d,t);
  at(d,a);at(q.copy(d).addScaledVector(t,e).normalize(),b).sub(a);at(q.copy(d).addScaledVector(u,e).normalize(),c).sub(a);b.cross(c).normalize();p.setXYZ(i,a.x,a.y,a.z);n.setXYZ(i,b.x,b.y,b.z);}
 g.deleteAttribute('uv');g.computeBoundingSphere();return g;}

export function stoneMaterial(){const m=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.95});
 m.onBeforeCompile=sh=>{for(const k of['tA','tN','uLay'])sh.uniforms[k]=TU[k];
  sh.vertexShader='varying vec3 vSP,vSN;varying mat3 vSM;varying float vSS;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   transformed*=1.-smoothstep(82.,112.,distance(instanceMatrix[3].xz,cameraPosition.xz)); // the outermost ones shrink to nothing
   vSS=length(vec3(instanceMatrix[0]));vSP=position*vSS+vec3(instanceMatrix[3].x*.37,0.,instanceMatrix[3].z*.41);vSN=normal;vSM=mat3(viewMatrix)*mat3(instanceMatrix)/vSS;`);
  sh.fragmentShader=`precision highp sampler2DArray;uniform sampler2DArray tA,tN;uniform float uLay[5];varying vec3 vSP,vSN;varying mat3 vSM;varying float vSS;vec3 stN;
`+sh.fragmentShader.replace('#include <map_fragment>',`
  {vec3 w=pow(abs(normalize(vSN)),vec3(4.));w/=w.x+w.y+w.z;float T=clamp(vSS*2.2,.7,3.2);vec3 p=vSP/T;vec2 X=p.zy,Y=p.xz,Z=p.xy;
   vec3 c=texture(tA,vec3(X,2.)).rgb*w.x+texture(tA,vec3(Y,2.)).rgb*w.y+texture(tA,vec3(Z,2.)).rgb*w.z;c*=2.;c*=c;
   vec2 a=texture(tN,vec3(X,2.)).rg*2.-1.,b=texture(tN,vec3(Y,2.)).rg*2.-1.,d=texture(tN,vec3(Z,2.)).rg*2.-1.;
   stN=(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(d.x,d.y,0.)*w.z)*uLay[2]*1.5;
   diffuseColor.rgb*=mix(vec3(1.),c,uLay[2]);}`)
  .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(vSM*normalize(normalize(vSN)+stN));');};
 return m;}
