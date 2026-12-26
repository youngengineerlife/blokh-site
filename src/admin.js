// Field editor (/blokhadm): place, size and describe GLB models on a 3D map of the Field.
import * as THREE from 'three';
import {MapControls} from 'three/examples/jsm/controls/MapControls.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {CELL_M,START,NP,sample,SMP,clamp,lerp,sstep,setFlats,padFor,footprint,flatten} from './terrain.js';
import {parseModel,setSide,SIDE_COUNT} from './models.js';
import {localStore,githubStore} from './storage.js';

const $=s=>document.querySelector(s),round=(v,d=2)=>+v.toFixed(d);
let store=null;
if(import.meta.env.DEV){store=localStore;start().catch(fail);}
else{$('#gate').hidden=false;$('#gate').addEventListener('submit',async e=>{e.preventDefault();const b=$('#gate .main');b.disabled=true;$('#gateMsg').textContent='';
 try{const s=githubStore($('#token').value.trim()),scene=await s.load();store=s;$('#token').value='';$('#gate').hidden=true;await start(scene);}catch(err){$('#gate').hidden=false;$('#gateMsg').textContent=err.message;}b.disabled=false;});}
function fail(e){console.error(e);$('#app').hidden=false;toast(e.message);}

/* ---------- messages ---------- */
let toastT=0;function toast(text,label,fn,ms=7000){const t=$('#toast'),b=t.lastElementChild;t.firstElementChild.textContent=text;b.hidden=!label;b.textContent=label||'';b.onclick=()=>{t.hidden=true;fn&&fn();};t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,ms);}

async function start(given){
 const saved=given||await store.load();
 $('#app').hidden=false;
 /* ---------- view ---------- */
 const canvas=$('#map'),renderer=new THREE.WebGLRenderer({canvas,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;
 const scene=new THREE.Scene();scene.background=new THREE.Color('#DEDCD9');
 const env=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
 const camera=new THREE.PerspectiveCamera(42,1,1,6000);
 scene.add(new THREE.HemisphereLight('#eef0f2','#b8aa9c',1.7));
 const sun=new THREE.DirectionalLight('#fff4e6',2.4),SUN=new THREE.Vector3(-.6,.7,.35).normalize();sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.4;scene.add(sun,sun.target);

 /* ---------- the map: the Field solid, everything around it fading away ---------- */
 const X0=-200,Z0=-200,NX=312,NZ=316,R1=NX+1,NV=R1*(NZ+1),CX=START.x,CZ=START.z-90,RIM=24; // a grid of 8 m cells, the same one the site draws
 const raw=new Float32Array(NV),field=new Float32Array(NV),far=new Float32Array(NV).fill(1e9),pos=new Float32Array(NV*3),nor=new Float32Array(NV*3),col=new Float32Array(NV*4);
 for(let j=0,k=0;j<=NZ;j++)for(let i=0;i<=NX;i++,k++){const x=X0+i*CELL_M,z=Z0+j*CELL_M;raw[k]=pos[k*3+1]=sample(x,z);field[k]=SMP.r[0];pos[k*3]=x;pos[k*3+2]=z;}
 const cellAt=(x,z)=>{const i=Math.round((x-X0)/CELL_M),j=Math.round((z-Z0)/CELL_M);return i<0||j<0||i>NX||j>NZ?-1:j*R1+i;};
 // keep the one patch of Field visitors arrive in, then measure how far every other point is from it
 {const st=[cellAt(CX,CZ)];far[st[0]]=0;while(st.length){const k=st.pop(),i=k%R1,j=(k/R1)|0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const x=i+a,y=j+b,q=y*R1+x;if(x<RIM||y<RIM||x>NX-RIM||y>NZ-RIM||far[q]===0||field[q]<.5)continue;far[q]=0;st.push(q);}}
  const relax=(k,i,j,a,b,d)=>{const x=i+a,y=j+b;if(x>=0&&y>=0&&x<=NX&&y<=NZ)far[k]=Math.min(far[k],far[y*R1+x]+d);};const D=CELL_M*1.414;
  for(let j=0,k=0;j<=NZ;j++)for(let i=0;i<=NX;i++,k++){relax(k,i,j,-1,0,CELL_M);relax(k,i,j,0,-1,CELL_M);relax(k,i,j,-1,-1,D);relax(k,i,j,1,-1,D);}
  for(let j=NZ,k=NV-1;j>=0;j--)for(let i=NX;i>=0;i--,k--){relax(k,i,j,1,0,CELL_M);relax(k,i,j,0,1,CELL_M);relax(k,i,j,1,1,D);relax(k,i,j,-1,1,D);}}
 // slope at one grid point
 const shade=(i,j)=>{const k=j*R1+i,h=(a,b)=>pos[(clamp(j+b,0,NZ)*R1+clamp(i+a,0,NX))*3+1],nx=(h(-1,0)-h(1,0))/(2*CELL_M),nz=(h(0,-1)-h(0,1))/(2*CELL_M),l=Math.hypot(nx,1,nz);nor[k*3]=nx/l;nor[k*3+1]=1/l;nor[k*3+2]=nz/l;};
 for(let j=0;j<=NZ;j++)for(let i=0;i<=NX;i++)shade(i,j);
 const FADE=(RIM-1)*CELL_M,LIME=new THREE.Color('#B8AA9C'),CHALK=new THREE.Color('#D8D0C3'),STONE=new THREE.Color('#968D83'),c=new THREE.Color();
 for(let k=0;k<NV;k++){const x=pos[k*3],z=pos[k*3+2],d=far[k];c.copy(LIME).lerp(CHALK,clamp(.45+NP(x,z,40)*.7+NP(x,z,160)*.4,0,1)).lerp(STONE,sstep(0,60,d)*.7);
  col[k*4]=c.r;col[k*4+1]=c.g;col[k*4+2]=c.b;col[k*4+3]=d===0?1:lerp(1,.42,sstep(0,40,d))*(1-sstep(20,FADE,d));}
 const solid=[],soft=[];
 for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const a=j*R1+i,b=a+1,p=a+R1,q=p+1;for(const t of[[a,p,b],[p,q,b]]){const m=t.map(k=>col[k*4+3]);(Math.min(...m)>=1?solid:Math.max(...m)>.004?soft:[]).push(...t);}}
 const aP=new THREE.BufferAttribute(pos,3),aC=new THREE.BufferAttribute(col,4),aN=new THREE.BufferAttribute(nor,3);
 const part=idx=>{const g=new THREE.BufferGeometry();g.setAttribute('position',aP);g.setAttribute('normal',aN);g.setAttribute('color',aC);g.setIndex(idx);return g;};
 const land=(g,mat,order)=>{const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.frustumCulled=false;m.renderOrder=order;scene.add(m);return m;};
 const softG=part(soft);
 land(part(solid),new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}),0);
 land(softG,new THREE.MeshBasicMaterial({colorWrite:false,transparent:true}),1); // depth first, so the faded hills do not stack up on themselves
 land(softG,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,transparent:true,depthWrite:false}),2);
 const onField=(x,z)=>{const k=cellAt(x,z);return k>=0&&far[k]===0;};
 // a model fits where its whole footprint is on the Field
 const fits=(x,z,r)=>{if(!onField(x,z))return false;for(let a=0;a<12;a++)if(!onField(x+Math.cos(a*Math.PI/6)*r,z+Math.sin(a*Math.PI/6)*r))return false;return true;};

 /* ---------- where visitors arrive, and which way they look ---------- */
 const startAt=new THREE.Vector3(START.x,sample(START.x,START.z)+.4,START.z),startTag=document.createElement('span');startTag.textContent='Visitors start here';$('#labels').append(startTag);
 {const s=new THREE.Shape();s.moveTo(0,16);s.lineTo(9,-8);s.lineTo(0,-3);s.lineTo(-9,-8);const m=new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#191918',depthTest:false,transparent:true,opacity:.75}));m.position.copy(startAt);m.renderOrder=3;scene.add(m);}

 /* ---------- models ---------- */
 const entries=[];let sel=null,dirty=false;
 const boxGeo=new THREE.BoxGeometry(1,1,1).translate(0,.5,0);
 const ring=new THREE.Mesh(new THREE.RingGeometry(1,1.025,96).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#6A252A',transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide}));ring.visible=false;ring.renderOrder=3;scene.add(ring);
 function entry(p,model,buffer){const e={p,model,buffer,site:new THREE.Group(),hit:new THREE.Mesh(boxGeo)};e.hit.visible=false;e.hit.userData.e=e;e.site.add(e.hit);scene.add(e.site);
  e.tag=document.createElement('button');e.tag.type='button';e.tag.addEventListener('pointerdown',ev=>{ev.preventDefault();grab(e,ev);});e.tag.addEventListener('click',()=>select(e));$('#labels').append(e.tag);
  if(model)attach(e,model);entries.push(e);return e;}
 function attach(e,model){e.model=model;model.setEnv(env,.25);setSide(model,e.p.side);e.site.add(model.root);}
 // everything on screen follows from the saved numbers: ground first, then each model rests on its own level pad
 let pads=[];function layout(){const f=setFlats(entries.map(e=>padFor(e.p)));
  // only the ground around the pads changes: undo the last round, apply this one, then fix the shading of both
  const box=o=>{const R=o.r+o.f+CELL_M*2;return[Math.max(0,Math.floor((o.x-R-X0)/CELL_M)),Math.min(NX,Math.ceil((o.x+R-X0)/CELL_M)),Math.max(0,Math.floor((o.z-R-Z0)/CELL_M)),Math.min(NZ,Math.ceil((o.z+R-Z0)/CELL_M))];};
  const each=(l,fn)=>{for(const[a,b,c,d]of l)for(let j=c;j<=d;j++)for(let i=a;i<=b;i++)fn(i,j,j*R1+i);},now=f.map(box);
  each(pads,(i,j,k)=>{pos[k*3+1]=raw[k];});each(now,(i,j,k)=>{pos[k*3+1]=flatten(pos[k*3],pos[k*3+2],raw[k]);});each(pads,shade);each(now,shade);pads=now;
  aP.needsUpdate=aN.needsUpdate=true;
  entries.forEach((e,i)=>{const p=e.p;e.site.position.set(p.x,f[i].base,p.z);e.site.rotation.y=p.rot;const[w,h,d]=p.size.map(v=>Math.max(v*p.scale,.6));e.hit.scale.set(w,h,d);
   if(e.model){e.model.root.scale.setScalar(p.scale);e.model.uCer.value=p.look==='ceramic'?1:0;}e.tag.textContent=p.name||'Untitled';});
  ring.visible=!!sel;if(sel){ring.position.copy(sel.site.position);ring.position.y+=.12;ring.scale.setScalar(footprint(sel.p)*1.06+.3);}}
 const changed=()=>{dirty=true;$('#save').disabled=false;$('#status').textContent='Not saved';};
 const long=p=>Math.max(...p.size)*p.scale;

 function list(){$('#empty').hidden=!!entries.length;$('#list').replaceChildren(...entries.map(e=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.textContent=e.p.name||'Untitled';b.setAttribute('aria-current',String(e===sel));b.onclick=()=>{select(e);look(e);};li.append(b);return li;}));}
 function select(e){sel=e;for(const o of entries)o.tag.classList.toggle('on',o===e);$('#right').hidden=!e;$('#bar').classList.toggle('open',!!e);list();if(e)fill();layout();size();}
 let looked=false; // until the view is moved, new models go in front of where visitors arrive
 function look(e){looked=true;const r=Math.max(footprint(e.p),long(e.p)/2),t=e.site.position.clone();t.y+=e.p.size[1]*e.p.scale*.35;const dir=camera.position.clone().sub(controls.target).setY(0).normalize().multiplyScalar(.85);dir.y=.5;fly={a:camera.position.clone(),b:t.clone().addScaledVector(dir.normalize(),r*4.2+8),c:controls.target.clone(),d:t,t:0};}

 /* ---------- details panel ---------- */
 const press=(id,v)=>{for(const b of $(id).children)b.setAttribute('aria-pressed',String(b.dataset.v===v));};
 const S0=.1,S1=200,toR=v=>1000*Math.log(v/S0)/Math.log(S1/S0),fromR=r=>S0*Math.pow(S1/S0,r/1000);
 function sizes(){const p=sel.p,L=long(p),d=p.size.map(v=>v*p.scale),f=v=>v<10?v.toFixed(1):Math.round(v);if(document.activeElement!==$('#fSize'))$('#fSize').value=round(L,L<10?2:1);$('#fSizeR').value=toR(L);$('#dims').textContent=`${f(d[0])} m wide, ${f(d[2])} m deep, ${f(d[1])} m tall`;
  const a=Math.round(THREE.MathUtils.radToDeg(p.rot))%360;if(document.activeElement!==$('#fRot'))$('#fRot').value=a;$('#fRotR').value=a;}
 function fill(){const p=sel.p;$('#fName').value=p.name;$('#fKind').value=p.kind||'';$('#fDesc').value=p.desc||'';$('#fPrice').value=p.price||'';press('#fType',p.type);press('#fLook',p.look);sizes();rows();
  const m=sel.model,mb=p.bytes/1048576;$('#info').textContent=!m?(sel.missing?'The file for this model could not be loaded.':'Loading the model'):`${mb<.1?'Under 0.1':mb.toFixed(1)} MB, ${m.tris.toLocaleString('en')} triangles.${mb>12||m.tris>4e5?' That is heavy for phones. A smaller export will load faster.':''}`;}
 function rows(){const p=sel.p;$('#rows').replaceChildren(...p.spec.map((r,i)=>{const d=document.createElement('div');d.className='row';
   const f=(k,label,ph)=>{const n=document.createElement('input');n.value=r[k];n.maxLength=200;n.placeholder=ph;n.setAttribute('aria-label',label);n.oninput=()=>{r[k]=n.value;changed();};return n;};
   const x=document.createElement('button');x.type='button';x.textContent='×';x.setAttribute('aria-label','Remove this detail');x.onclick=()=>{p.spec.splice(i,1);changed();rows();};d.append(f(0,'Detail name','Material'),f(1,'Detail value','Oiled oak'),x);return d;}));}
 const text=(id,key,after)=>$(id).addEventListener('input',e=>{if(!sel)return;sel.p[key]=e.target.value;changed();after&&after();});
 text('#fName','name',()=>{sel.tag.textContent=sel.p.name||'Untitled';list();});text('#fKind','kind');text('#fDesc','desc');text('#fPrice','price');
 $('#addRow').onclick=()=>{sel.p.spec.push(['','']);rows();$('#rows').lastElementChild.firstElementChild.focus();};
 const seg=(id,key)=>$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;sel.p[key]=b.dataset.v;press(id,b.dataset.v);changed();layout();});seg('#fType','type');seg('#fLook','look');
 // growing near the edge moves the model inward; if there is no room at all, the size stays as it was
 function resizeTo(L){const p=sel.p,was=p.scale;if(!(L>0))return;p.scale=clamp(L,S0,S1)/Math.max(...p.size);if(p.scale>was&&!fits(p.x,p.z,footprint(p))){const s=spot(p.x,p.z,footprint(p),sel,true);if(s){p.x=s[0];p.z=s[1];}else p.scale=was;}changed();layout();sizes();}
 $('#fSizeR').oninput=e=>resizeTo(fromR(+e.target.value));$('#fSize').oninput=e=>resizeTo(+e.target.value);$('#fSize').onblur=sizes;
 const turn=v=>{sel.p.rot=THREE.MathUtils.degToRad(((v%360)+360)%360);changed();layout();sizes();};$('#fRotR').oninput=e=>turn(+e.target.value);$('#fRot').oninput=e=>e.target.value!==''&&turn(+e.target.value);$('#fRot').onblur=sizes;
 $('#fSide').onclick=()=>{const p=sel.p;if(!sel.model)return;p.side=(p.side+1)%SIDE_COUNT;p.size=setSide(sel.model,p.side).map(v=>round(v,5));if(!fits(p.x,p.z,footprint(p))){const s=spot(p.x,p.z,footprint(p),sel,true);if(s){p.x=s[0];p.z=s[1];}}changed();layout();sizes();};
 function remove(e){const i=entries.indexOf(e);if(i<0)return;entries.splice(i,1);e.site.removeFromParent();e.tag.remove();changed();select(null);
  toast(`Removed ${e.p.name||'the model'}.`,'Undo',()=>{entries.splice(i,0,e);scene.add(e.site);$('#labels').append(e.tag);changed();select(e);});}
 $('#remove').onclick=()=>remove(sel);

 /* ---------- adding files ---------- */
 // nearest free place to a point, spiralling outward
 function spot(x,z,r,self,overlap){for(let n=0;n<4000;n++){const a=n*2.39996,d=Math.sqrt(n)*6,X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d;if(fits(X,Z,r)&&(overlap||Math.hypot(X-START.x,Z-START.z)>r+30&&entries.every(e=>e===self||Math.hypot(e.p.x-X,e.p.z-Z)>footprint(e.p)+r+2)))return[round(X),round(Z)];}return null;}
 async function addFiles(files,at){for(const f of files)try{
   if(!/\.glb$/i.test(f.name))throw new Error(/\.3dm$/i.test(f.name)?`${f.name} is a Rhino file. In Rhino, export it as .glb and add that.`:`${f.name} is not a .glb file.`);
   if(f.size>store.maxMB*1048576)throw new Error(`${f.name} is ${Math.round(f.size/1048576)} MB. The limit here is ${store.maxMB} MB.`);
   $('#status').textContent='Reading '+f.name;
   const buffer=await f.arrayBuffer();let model;try{model=await parseModel(buffer);}catch(err){console.error(err);throw new Error(`${f.name} could not be opened: ${err.message}`);}
   const base=f.name.replace(/\.glb$/i,''),id=crypto.getRandomValues(new Uint32Array(1))[0].toString(36),slug=base.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'model';
   const p={id,file:`${slug}-${id}.glb`,name:base.replace(/[_-]+/g,' ').trim(),type:'product',kind:'',desc:'',spec:[],price:'',look:'material',x:0,z:0,rot:0,side:0,scale:1,size:setSide(model,0).map(v=>round(v,5)),bytes:f.size};
   const L=long(p);if(!(L>0))throw new Error(`${f.name} has no size.`);const refit=L<3||L>80;if(refit)p.scale=10/L;
   const s=spot(...(at||(looked?[controls.target.x,controls.target.z]:[CX,CZ])),footprint(p))||spot(CX,CZ,footprint(p));if(!s)throw new Error('There is no free space left for a model this size.');[p.x,p.z]=s;
   const e=entry(p,model,buffer);changed();select(e);look(e);
   if(refit)toast(`${p.name} is ${L<1?round(L*100,1)+' cm':round(L,1)+' m'} in its file, so it was set to 10 m to be visible. Change it under Longest side.`,null,null,9000);
  }catch(err){toast(err.message,null,null,9000);}
  $('#status').textContent=dirty?'Not saved':'';}
 $('#add').onclick=()=>$('#file').click();$('#file').onchange=e=>{addFiles([...e.target.files]);e.target.value='';};
 let over=0;addEventListener('dragenter',e=>{e.preventDefault();over++;$('#drop').hidden=false;});addEventListener('dragover',e=>e.preventDefault());addEventListener('dragleave',()=>{if(--over<=0){over=0;$('#drop').hidden=true;}});
 addEventListener('drop',e=>{e.preventDefault();over=0;$('#drop').hidden=true;const g=ground(e.clientX,e.clientY);addFiles([...e.dataTransfer.files],g&&onField(g.x,g.z)?[g.x,g.z]:null);});

 /* ---------- pointer: drag a model to move it, drag the ground to pan ---------- */
 const ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,1,0)),hitP=new THREE.Vector3();let drag=null;
 const aim=(x,y)=>{ndc.set(x/innerWidth*2-1,1-y/innerHeight*2);ray.setFromCamera(ndc,camera);};
 function ground(x,y,h){aim(x,y);plane.constant=-(h??sample(controls.target.x,controls.target.z));return ray.ray.intersectPlane(plane,hitP)&&hitP.clone();}
 const under=(x,y)=>{aim(x,y);const h=ray.intersectObjects(entries.map(e=>e.hit),false)[0];return h&&h.object.userData.e;};
 function grab(e,ev){if(ev.button)return;const g=ground(ev.clientX,ev.clientY,e.site.position.y);if(sel!==e)select(e);drag={e,id:ev.pointerId,x0:ev.clientX,y0:ev.clientY,on:false,dx:g?e.p.x-g.x:0,dz:g?e.p.z-g.z:0,h:e.site.position.y};controls.enabled=false;}
 canvas.addEventListener('pointerdown',ev=>{canvas.focus({preventScroll:true});fly=null;const e=ev.button===0&&!ev.ctrlKey&&!ev.shiftKey&&!ev.metaKey&&under(ev.clientX,ev.clientY);if(e)grab(e,ev);else if(ev.button===0)empty=[ev.clientX,ev.clientY];});
 let empty=null;
 addEventListener('pointermove',ev=>{if(!drag){if(ev.target===canvas&&!ev.buttons)canvas.style.cursor=under(ev.clientX,ev.clientY)?'move':'';return;}
  if(ev.pointerId!==drag.id)return;if(!drag.on&&Math.hypot(ev.clientX-drag.x0,ev.clientY-drag.y0)<4)return;drag.on=true;
  const g=ground(ev.clientX,ev.clientY,drag.h);if(!g)return;const p=drag.e.p,r=footprint(p),x=g.x+drag.dx,z=g.z+drag.dz,ok=fits(p.x,p.z,r)?(a,b)=>fits(a,b,r):onField;
  // at the edge of the Field it slides along instead of leaving
  if(ok(x,z)){p.x=round(x);p.z=round(z);}else if(ok(x,p.z))p.x=round(x);else if(ok(p.x,z))p.z=round(z);else return;moved=true;changed();});
 let moved=false;
 const drop=ev=>{if(drag&&ev.pointerId===drag.id){drag=null;controls.enabled=true;}if(empty){if(ev.target===canvas&&Math.hypot(ev.clientX-empty[0],ev.clientY-empty[1])<4)select(null);empty=null;}};
 addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
 addEventListener('keydown',ev=>{if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='s'){ev.preventDefault();save();return;}
  if(!sel||ev.target!==canvas)return;const step=ev.shiftKey?10:1,m={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[ev.key];
  if(m){ev.preventDefault();const p=sel.p,x=round(p.x+m[0]*step),z=round(p.z+m[1]*step);if(fits(x,z,footprint(p))){p.x=x;p.z=z;changed();layout();}}else if(ev.key==='Delete'||ev.key==='Backspace')remove(sel);else if(ev.key==='Escape')select(null);});

 /* ---------- saving ---------- */
 let saving=false,stored=new Set(saved.models.map(p=>p.file)); // files that already exist where we save
 async function save(){if(!dirty||saving)return;saving=true;$('#save').disabled=true;$('#status').textContent='Saving';dirty=false;
  const snap=JSON.parse(JSON.stringify(entries.map(e=>({...e.p,spec:e.p.spec.filter(r=>r[0]||r[1])})))),fresh=entries.filter(e=>e.buffer&&!stored.has(e.p.file)).map(e=>({file:e.p.file,buffer:e.buffer}));
  try{await store.save({models:snap},fresh);stored=new Set(snap.map(p=>p.file));
   $('#status').textContent=dirty?'Not saved':'Saved';toast(store.savedNote);}
  catch(err){dirty=true;$('#status').textContent='Not saved';toast(err.message,null,null,12000);}
  saving=false;$('#save').disabled=!dirty;}
 $('#save').onclick=save;addEventListener('beforeunload',e=>{if(dirty)e.preventDefault();});

 /* ---------- loop ---------- */
 const controls=new MapControls(camera,canvas);controls.addEventListener('start',()=>looked=true);controls.enableDamping=true;controls.dampingFactor=.12;controls.maxPolarAngle=1.42;controls.minDistance=3;controls.maxDistance=1900;controls.zoomToCursor=true;
 // open on the whole Field
 let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let k=0;k<NV;k++)if(far[k]===0){x0=Math.min(x0,pos[k*3]);x1=Math.max(x1,pos[k*3]);z0=Math.min(z0,pos[k*3+2]);z1=Math.max(z1,pos[k*3+2]);}
 {const w=Math.max(x1-x0,(z1-z0)*1.3);controls.target.set((x0+x1)/2,0,(z0+z1)/2);camera.position.set((x0+x1)/2,w*.95,(z0+z1)/2+w*.75);controls.maxDistance=w*1.6;}let fly=null;
 function size(){const w=innerWidth,h=innerHeight,wide=w>820;renderer.setSize(w,h,false);camera.aspect=w/h;
  // keep the map centred in the space between the side panels
  const off=wide?((sel?300:0)-220)/2:0;off?camera.setViewOffset(w,h,off,0,w,h):camera.clearViewOffset();camera.updateProjectionMatrix();}
 addEventListener('resize',size);size();
 const v=new THREE.Vector3(),clock=new THREE.Clock();
 renderer.setAnimationLoop(()=>{const dt=Math.min(clock.getDelta(),.05);if(moved){moved=false;layout();}
  if(fly){fly.t=Math.min(1,fly.t+dt/.9);const k=fly.t*fly.t*(3-2*fly.t);camera.position.lerpVectors(fly.a,fly.b,k);controls.target.lerpVectors(fly.c,fly.d,k);if(fly.t>=1)fly=null;}
  controls.update();const D=camera.position.distanceTo(controls.target),e=clamp(D*.7,30,700),sc=sun.shadow.camera;
  if(sc.right!==e){sc.left=sc.bottom=-e;sc.right=sc.top=e;sc.near=1;sc.far=e*2+900;sc.updateProjectionMatrix();}sun.target.position.copy(controls.target);sun.position.copy(controls.target).addScaledVector(SUN,e+400);
  renderer.render(scene,camera);
  const pin=(el,below)=>{v.project(camera);const show=v.z<1&&Math.abs(v.x)<1.1&&Math.abs(v.y)<1.1;el.style.visibility=show?'':'hidden';if(show)el.style.transform=`translate(${((v.x+1)/2*innerWidth).toFixed(1)}px,${((1-v.y)/2*innerHeight+(below?16:-10)).toFixed(1)}px) translate(-50%,${below?0:-100}%)`;};
  for(const o of entries){v.copy(o.site.position);v.y+=o.p.size[1]*o.p.scale;pin(o.tag);}v.copy(startAt);pin(startTag,true);});

 /* ---------- what is already placed ---------- */
 const existing=saved.models.map(p=>entry({side:0,rot:0,look:'material',spec:[],bytes:0,...JSON.parse(JSON.stringify(p))}));list();layout();
 for(const e of existing)try{const b=await store.model(e.p.file);const m=await parseModel(b);e.buffer=b;attach(e,m);layout();if(sel===e)fill();}catch(err){console.warn(e.p.file,err);e.missing=true;if(sel===e)fill();toast(`The file for ${e.p.name} could not be loaded.`);}
}
