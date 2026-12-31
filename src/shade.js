// Shadows and corner shading.
import * as THREE from 'three';
import {W} from './terrain.js';
import {DOME,DOME_GLSL,CU} from './clouds.js';

/* Two sun shadows, one sharp around the visitor and one wide for the land beyond. The second light carries no light of
   its own: it only supplies the wide shadow, and every material blends from the first to the second near its edge. */
{const c=THREE.ShaderChunk.lights_fragment_begin,a=c.indexOf('	#pragma unroll_loop_start',c.indexOf('NUM_DIR_LIGHTS > 0')),end='	#pragma unroll_loop_end',b=c.indexOf(end,a)+end.length;
 THREE.ShaderChunk.lights_fragment_begin=c.slice(0,a)+`	#if NUM_DIR_LIGHTS == 2 && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
	directionalLight=directionalLights[0];getDirectionalLightInfo(directionalLight,directLight);
	if(receiveShadow){vec3 sc=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;float m=max(abs(sc.x-.5),abs(sc.y-.5))*2.,k=smoothstep(.78,.96,m),s=0.;
		
	#ifdef CLOUDS
		if(k<1.&&uSoft.x>.5)s+=(1.-k)*sunSoft(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w);else
	#endif
		if(k<1.)s+=(1.-k)*getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
		if(k>0.){vec3 wc=vDirectionalShadowCoord[1].xyz/vDirectionalShadowCoord[1].w;float e=smoothstep(.7,.98,max(abs(wc.x-.5),abs(wc.y-.5))*2.);s+=k*mix(getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]),1.,e);}
		directLight.color*=s;}
	#ifdef CLOUDS
	directLight.color*=cloudShade(geometryPosition);
	#endif
	RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
	#else
`+c.slice(a,b)+'\n	#endif'+c.slice(b);}

/* Clouds passing in front of the sun (clouds.js draws the picture, one tile of which covers the whole world). */
THREE.ShaderChunk.lights_pars_begin+=`
#ifdef CLOUDS
uniform sampler2D uCM;uniform vec3 uCO;uniform vec2 uCS,uSoft;
float cloudShade(vec3 v){vec3 w=cameraPosition+v*mat3(viewMatrix);return mix(1.,texture2D(uCM,(w.xz-uCS*w.y)/${W.toFixed(1)}-uCO.xy).r,uCO.z);}
#endif
`;

THREE.ShaderChunk.shadowmap_pars_fragment+=`
#if defined(USE_SHADOWMAP)&&defined(CLOUDS)
// sun shadows as they really are: sharp where an object touches the ground, softer the further the shadow falls.
// uSoft.y: how much a shadow widens per unit of depth. Open ground costs only the eight first looks
float sunSoft(sampler2D m,vec2 size,float bias,vec3 p){if(p.z>1.)return 1.;float px=1./size.x,R=min(uSoft.y*.028,.012),n=0.,b=0.,z=p.z+bias-R*.03/uSoft.y;
 for(int i=0;i<8;i++){float a=float(i)*2.39996,r=sqrt((float(i)+.5)/8.)*R;float d=unpackRGBAToDepth(texture2D(m,p.xy+vec2(cos(a),sin(a))*r));if(d<z){n+=1.;b+=d;}}
 if(n<.5)return texture2DCompare(m,p.xy,p.z+bias);
 float w=clamp((p.z-b/n)*uSoft.y,px*1.3,R),s=0.;z=p.z+bias-(w-px)*.03/uSoft.y;for(int i=0;i<22;i++){float a=float(i)*2.39996,r=sqrt((float(i)+.5)/22.)*w;s+=texture2DCompare(m,p.xy+vec2(cos(a),sin(a))*r,z);}return s/22.;}
#endif
`;
// a passing cloud also takes a little of the sky's light away
THREE.ShaderChunk.lights_fragment_maps='#if defined(CLOUDS)&&defined(RE_IndirectDiffuse)\n	irradiance*=mix(1.,cloudShade(geometryPosition),.36);\n#endif\n'+THREE.ShaderChunk.lights_fragment_maps;

/* Haze that lies low and collects in valleys, on top of the distance mist. three.js gives fog only a near and a far
   distance, so the thickness of the low haze travels in the decimals of "near": 420.03 means near 420 m, thickness .03. */
{const C=THREE.ShaderChunk;C.fog_pars_vertex=C.fog_pars_vertex.replace('varying float vFogDepth;','varying float vFogDepth;varying float vFogY;');
 C.fog_vertex=C.fog_vertex.replace('vFogDepth = - mvPosition.z;','vFogDepth=-mvPosition.z;vFogY=dot(viewMatrix[1].xyz,mvPosition.xyz)+cameraPosition.y;');
 C.fog_pars_fragment=C.fog_pars_fragment.replace('varying float vFogDepth;','varying float vFogDepth;varying float vFogY;');
 C.fog_fragment=C.fog_fragment.replace('float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',`float hzK=fract(fogNear),hzC=max(cameraPosition.y,-12.),hzD=(max(vFogY,-12.)-hzC)/15.,hzF=abs(hzD)<.01?1.:(1.-exp(-hzD))/hzD;
		float fogFactor=1.-(1.-smoothstep(floor(fogNear),fogFar,vFogDepth))*exp(-hzK*.01*vFogDepth*exp(-hzC/15.)*hzF);`);}

export function sunShadows(scene,sun,small){const far=new THREE.DirectionalLight('#000',0);
 for(const l of[sun,far]){l.castShadow=true;l.shadow.mapSize.setScalar(1024);l.shadow.camera.near=1;scene.add(l,l.target);}
 far.shadow.autoUpdate=sun.shadow.autoUpdate=false;const nAt=new THREE.Vector3(1e9,0,0),nDir=new THREE.Vector3();let nExt=0,nAge=9;const x=new THREE.Vector3(),y=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),last=new THREE.Vector3(1e9,0,0),lastDir=new THREE.Vector3(),p=new THREE.Vector3();let age=9;
 // move in whole shadow pixels, otherwise edges crawl while the camera moves
 const put=(l,at,ext,dir)=>{const c=l.shadow.camera,px=ext*2/l.shadow.mapSize.x;if(c.right!==ext){c.left=c.bottom=-ext;c.right=c.top=ext;c.far=900;c.updateProjectionMatrix();l.shadow.normalBias=Math.min(.9,px*1.6);l.shadow.bias=-.00012-px*.0004;}
  x.crossVectors(up,dir).normalize();y.crossVectors(dir,x);const u=Math.round(at.dot(x)/px)*px,v=Math.round(at.dot(y)/px)*px;p.copy(x).multiplyScalar(u).addScaledVector(y,v).addScaledVector(dir,at.dot(dir));l.target.position.copy(p);l.position.copy(p).addScaledVector(dir,420);};
 const size=(l,n)=>{if(l.shadow.mapSize.x===n)return;l.shadow.mapSize.setScalar(n);if(l.shadow.map){l.shadow.map.dispose();l.shadow.map=null;}l.shadow.camera.right=0;age=nAge=9;};
 return{size(n,w){size(sun,n);size(far,w);},renew(){nAge=9;},soft(on){CU.uSoft.value.x=on;},place(near,ext,wide,dir,dt){nAge+=dt;if(nAge>1||ext!==nExt||nAt.distanceTo(near)>ext*.05||nDir.distanceTo(dir)>.0012){nAge=0;nExt=ext;nAt.copy(near);nDir.copy(dir);put(sun,near,ext,dir);sun.shadow.needsUpdate=true;CU.uSoft.value.y=900*.03/(2*ext);}age+=dt;if(age>1.5||last.distanceTo(wide)>14||lastDir.distanceTo(dir)>.004){age=0;last.copy(wide);lastDir.copy(dir);put(far,wide,small?260:420,dir);far.shadow.needsUpdate=true;}}};}

/* Corner shading: a quick half-size depth picture of the scene tells how enclosed each point is; the result darkens the
   finished frame. Drawn over the canvas, so colours elsewhere stay exactly as they were. */
export function cornerShading(renderer){
 const depth=new THREE.DepthTexture(4,4);depth.type=THREE.UnsignedIntType;const opt={minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter};
 const D=new THREE.WebGLRenderTarget(4,4,{...opt,depthTexture:depth}),A=new THREE.WebGLRenderTarget(4,4,{depthBuffer:false}),B=new THREE.WebGLRenderTarget(4,4,{depthBuffer:false});
 const flat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),stage=new THREE.Scene();quad.frustumCulled=false;stage.add(quad);
 const U={tD:{value:depth},P:{value:new THREE.Matrix4()},Pi:{value:new THREE.Matrix4()},px:{value:new THREE.Vector2()},fade:{value:new THREE.Vector2(100,400)}};
 const vs='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
 const head='varying vec2 v;uniform sampler2D tD,tA;uniform mat4 P,Pi;uniform vec2 px,fade,dir;uniform float amt;\nvec3 at(vec2 u){vec4 p=Pi*vec4(vec3(u,texture2D(tD,u).x)*2.-1.,1.);return p.xyz/p.w;}\n';
 const mk=(fs,extra={})=>new THREE.ShaderMaterial({uniforms:{...U,...extra},vertexShader:vs,fragmentShader:head+fs,depthTest:false,depthWrite:false,toneMapped:false});
 const calc=mk(`void main(){float z=texture2D(tD,v).x;if(z>=1.){gl_FragColor=vec4(1.);return;}vec3 p=at(v);
  vec3 r=at(v+vec2(px.x,0.))-p,l=p-at(v-vec2(px.x,0.)),t=at(v+vec2(0.,px.y))-p,b=p-at(v-vec2(0.,px.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
  float d=-p.z,R=clamp(d*.05,.45,5.),a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,o=0.;vec2 s=vec2(P[0][0],P[1][1])*.5*R/d;
  for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,q=a+float(i)*2.3999632;vec2 u=v+vec2(cos(q),sin(q))*sqrt(k)*s;vec3 w=at(u)-p;float m=dot(w,w);o+=max(0.,dot(w,n)-.02*d*.1-.01)/(m+.02*R)*(1.-smoothstep(R*R*.5,R*R*2.,m));}
  o=clamp(1.-o*R*.17,0.,1.);gl_FragColor=vec4(vec3(o),1.);}`);
 const blur=mk(`void main(){float c=-at(v).z,s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 u=v+dir*float(i)*px;float z=-at(u).z,k=exp(-float(i*i)*.16)*max(0.,1.-abs(z-c)/(c*.03+.05));s+=texture2D(tA,u).x*k;w+=k;}gl_FragColor=vec4(vec3(s/max(w,1e-4)),1.);}`,{tA:{value:null},dir:{value:new THREE.Vector2()}});
 const lay=mk(`void main(){float o=texture2D(tA,v).x,d=-at(v).z;gl_FragColor=vec4(vec3(mix(1.,pow(o,1.35),amt*(1.-smoothstep(fade.x,fade.y,d)))),1.);}`,{tA:{value:null},amt:{value:.6}});
 Object.assign(lay,{transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.DstColorFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
 /* light rays: brightness of the open sky near the sun, smeared away from it. Hills, buildings and clouds cut it into beams */
 const RU={sunP:{value:new THREE.Vector3()},sunW:{value:new THREE.Vector3()},Cw:{value:new THREE.Matrix4()},asp:{value:1},...DOME};
 const beam=mk(DOME_GLSL+`uniform vec3 sunP,sunW;uniform mat4 Cw;uniform float asp;
  void main(){float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),s=0.,w=1.,n=0.;vec2 st=(sunP.xy-v)/30.;for(int i=0;i<30;i++){vec2 u=v+st*(float(i)+j);n+=w;
   if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.&&textureLod(tD,u,0.).x>=1.){vec4 p=Pi*vec4(u*2.-1.,1.,1.);vec3 d=normalize((Cw*vec4(p.xyz/p.w,0.)).xyz);float g=max(dot(d,sunW),0.);s+=w*(pow(g,14.)*.55+pow(g,90.)*.9)*(1.-cloudAt(d).a*.92);}w*=.975;}
   vec2 q=(v-sunP.xy)*vec2(asp,1.);gl_FragColor=vec4(vec3(clamp(s/n,0.,1.)*exp(-dot(q,q)*.9)),1.);}`,RU);
 const add=mk('uniform vec3 col;void main(){gl_FragColor=vec4(col*texture2D(tA,v).x,1.);}',{tA:{value:null},col:{value:new THREE.Color()}});
 Object.assign(add,{transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcColorFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
 const smooth=()=>{blur.uniforms.tA.value=A.texture;blur.uniforms.dir.value.set(1,0);draw(blur,B);blur.uniforms.tA.value=B.texture;blur.uniforms.dir.value.set(0,1);draw(blur,A);};
 const size=new THREE.Vector2(),draw=(m,to)=>{quad.material=m;renderer.setRenderTarget(to);renderer.render(stage,cam);};
 return{
  // before the main picture
  prepare(scene,camera,fog){renderer.getDrawingBufferSize(size);const w=Math.max(4,size.x>>1),h=Math.max(4,size.y>>1);if(D.width!==w||D.height!==h){for(const t of[D,A,B])t.setSize(w,h);U.px.value.set(1/w,1/h);}
   const bg=scene.background,sh=renderer.shadowMap.autoUpdate;scene.background=null;scene.overrideMaterial=flat;renderer.shadowMap.autoUpdate=false;camera.layers.disable(1);
   renderer.setRenderTarget(D);renderer.clear();renderer.render(scene,camera);camera.layers.enable(1);scene.background=bg;scene.overrideMaterial=null;renderer.shadowMap.autoUpdate=sh;
   U.P.value.copy(camera.projectionMatrix);U.Pi.value.copy(camera.projectionMatrixInverse);U.fade.value.set(fog.near*.6,Math.min(fog.far*.55,320));
   draw(calc,A);smooth();renderer.setRenderTarget(null);},
  // after it
  apply(){const k=renderer.autoClear;renderer.autoClear=false;lay.uniforms.tA.value=A.texture;draw(lay,null);renderer.autoClear=k;},
  // afterwards, when the sun is low and in or near the picture
  rays(camera,sun,color,power){const p=RU.sunP.value.copy(sun).multiplyScalar(1000).add(camera.position).project(camera);if(p.z>1||Math.abs(p.x)>1.7||Math.abs(p.y)>1.7)return;const f=1-THREE.MathUtils.smoothstep(Math.max(Math.abs(p.x),Math.abs(p.y)),1,1.7);
   p.x=p.x*.5+.5;p.y=p.y*.5+.5;RU.sunW.value.copy(sun);RU.Cw.value.copy(camera.matrixWorld);RU.asp.value=camera.aspect;const k=renderer.autoClear;renderer.autoClear=false;draw(beam,A);smooth();add.uniforms.tA.value=A.texture;add.uniforms.col.value.copy(color).multiplyScalar(power*f);draw(add,null);renderer.autoClear=k;}};}
