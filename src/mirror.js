// Real reflections in standing water: hills and buildings are drawn once more from below the water, at a lower size.
// Only runs while there is water to see, on the higher quality levels.
import * as THREE from 'three';
export const MIRRORED=3; // layer for things that are normally left out (the sky)
export const MU={uRef:{value:null},uRefM:{value:new THREE.Matrix4()},uRefY:{value:0},uRefK:{value:0}};
export function makeMirror(renderer){const blank=new THREE.DataTexture(new Uint8Array(4),1,1);blank.needsUpdate=true;MU.uRef.value=blank;
 const cam=new THREE.PerspectiveCamera(),bias=new THREE.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),size=new THREE.Vector2(),look=new THREE.Vector3();cam.layers.set(0);cam.layers.enable(MIRRORED);let rt=null,on=0,warm=false;
 return{off(dt){on=Math.max(0,on-dt);MU.uRefK.value=on;if(!on&&rt){rt.dispose();rt=null;MU.uRef.value=blank;}},
  update(scene,camera,y,scale,dt,sky,cheap){renderer.getDrawingBufferSize(size);const w=Math.max(8,Math.round(size.x*scale)),h=Math.max(8,Math.round(size.y*scale));
   if(!rt)rt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:0});else if(rt.width!==w||rt.height!==h)rt.setSize(w,h);
   camera.updateMatrixWorld();cam.position.copy(camera.position);cam.position.y=2*y-cam.position.y;camera.getWorldDirection(look);look.y*=-1;cam.up.set(0,1,0);cam.lookAt(look.add(cam.position));
   cam.projectionMatrix.copy(camera.projectionMatrix);cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);cam.near=camera.near;cam.far=camera.far;cam.updateMatrixWorld(true);
   MU.uRefY.value=y;MU.uRefM.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
   const sh=renderer.shadowMap.autoUpdate,near=scene.fog.near,sp=sky.position.y;renderer.shadowMap.autoUpdate=false;scene.fog.near=Math.floor(near);sky.position.y=cam.position.y;MU.uRef.value=blank;MU.uRefK.value=0;cheap(true);
   renderer.setRenderTarget(rt);
   // the first time, let the graphics card prepare in the background instead of stopping the picture
   if(!warm){warm='busy';renderer.compileAsync(scene,cam).then(()=>warm=true,()=>warm=true);}
   if(warm===true){renderer.clear();renderer.render(scene,cam);on=Math.min(1,on+dt/1.2);}
   renderer.setRenderTarget(null);cheap(false);sky.position.y=sp;scene.fog.near=near;renderer.shadowMap.autoUpdate=sh;MU.uRef.value=rt.texture;MU.uRefK.value=on;}};}
