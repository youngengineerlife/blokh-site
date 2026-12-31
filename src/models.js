// Loading and fitting GLB models. Shared by the public site and the editor.
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const draco=new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/'); // only fetched if a file uses Draco
const loader=new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);

const CERAMIC=new THREE.Color('#f2efe8');
// the six ways a model can rest: which side faces the ground
const Q=(x,z)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x*Math.PI/2,0,z*Math.PI/2));
const SIDES=[Q(0,0),Q(-1,0),Q(1,0),Q(2,0),Q(0,1),Q(0,-1)];
export const SIDE_COUNT=SIDES.length;

export async function parseModel(buffer){const gltf=await loader.parseAsync(buffer,'');return wrapModel(gltf.scene);}
export async function fetchModel(url){const r=await fetch(url);if(!r.ok)throw new Error(`${url}: ${r.status}`);return parseModel(await r.arrayBuffer());}

// root (turn + size) > holder (which side is down, recentred so the lowest point is exactly y = 0) > the file's own scene
function wrapModel(scene){
 const drop=[],uCer={value:0},uShow={value:1};let tris=0;const mats=new Map();
 scene.traverse(o=>{if(o.isLight||o.isCamera)drop.push(o);
  if(o.isMesh){o.castShadow=o.receiveShadow=true;tris+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3;
   o.material=Array.isArray(o.material)?o.material.map(m=>patch(m,uCer,uShow,mats)):patch(o.material,uCer,uShow,mats);}});
 drop.forEach(o=>o.removeFromParent());
 if(!tris)throw new Error('This file has no surfaces in it.');
 const root=new THREE.Group(),holder=new THREE.Group();holder.add(scene);root.add(holder);
 return{root,holder,uCer,uShow,tris:Math.round(tris),mats:[...mats.values()],setEnv(tex,k=.6){for(const m of mats.values())if('envMap' in m){const first=!m.envMap;m.envMap=tex;m.envMapIntensity=k;if(first)m.needsUpdate=true;}}};}
// every material can fade to plain ceramic and back
function patch(src,uCer,uShow,mats){if(mats.has(src))return mats.get(src);const m=src.clone();mats.set(src,m);
 m.onBeforeCompile=sh=>{sh.uniforms.uCer=uCer;sh.uniforms.uShow=uShow;const c=`vec3(${CERAMIC.r.toFixed(4)},${CERAMIC.g.toFixed(4)},${CERAMIC.b.toFixed(4)})`;
  sh.fragmentShader='uniform float uCer,uShow;\n'+sh.fragmentShader
   .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(uShow<1.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>uShow)discard;')
   .replace('#include <color_fragment>',`#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,${c},uCer);`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.4,uCer);')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=1.-uCer;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=1.-uCer;');};
 return m;}

// choose the side that rests on the ground; returns [width, height, depth] at scale 1, in metres
export function setSide(model,side){const{root,holder}=model;const keep=[root.position.clone(),root.rotation.y,root.scale.x,root.parent];
 root.removeFromParent();root.position.set(0,0,0);root.rotation.set(0,0,0);root.scale.setScalar(1);
 holder.position.set(0,0,0);holder.quaternion.copy(SIDES[side]||SIDES[0]);root.updateMatrixWorld(true);
 const b=new THREE.Box3().setFromObject(root,true),c=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3());
 holder.position.set(-c.x,-b.min.y,-c.z);
 root.position.copy(keep[0]);root.rotation.y=keep[1];root.scale.setScalar(keep[2]);if(keep[3])keep[3].add(root);root.updateMatrixWorld(true);
 return[s.x,s.y,s.z];}
