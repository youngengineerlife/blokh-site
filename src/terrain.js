// The land itself: heights, regions and the level ground under each placed model.
// Shared by the public site (main.js) and the editor (/blokhadm), so both always agree on where the ground is.
export const W=3200,TAU=Math.PI*2;
export const wrap=d=>d-W*Math.round(d/W);
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t;
export const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};

export const START={x:800,z:905}; // where visitors arrive, looking north (towards smaller z)

/* ---------- territories: one flat world that wraps every W metres, divided into five regions ---------- */
// periodic gradient (Perlin-style) noise. Each lattice has a fixed seed: change one and the landscape changes shape.
const NOISE_SEEDS={4: 1650244388, 5: 1207563575, 9: 764614451, 12: 1297144460, 14: 1907882941, 16: 802873327, 19: 749828195, 24: 185676454, 30: 1309319924, 40: 653690971, 41: 2113242171, 64: 1550312526, 90: 2059555838, 160: 1179291327, 200: 1529352133, 240: 547356595, 300: 851612640, 400: 2132803971};
const GT={};function grads(p){if(GT[p])return GT[p];let s=NOISE_SEEDS[p]||p*7919+11;const rnd=()=>(s=s*16807%2147483647)/2147483647;const g=new Float32Array(p*p*2);for(let i=0;i<p*p;i++){const a=rnd()*TAU;g[i*2]=Math.cos(a);g[i*2+1]=Math.sin(a);}return GT[p]=g;}
function pn(x,y,p){const g=grads(p),ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,f=t=>t*t*t*(t*(t*6-15)+10);
 const d=(i,j,dx,dy)=>{const k=((((j%p)+p)%p)*p+(((i%p)+p)%p))*2;return g[k]*dx+g[k+1]*dy;};
 const u=f(fx),v=f(fy);return lerp(lerp(d(ix,iy,fx,fy),d(ix+1,iy,fx-1,fy),u),lerp(d(ix,iy+1,fx,fy-1),d(ix+1,iy+1,fx-1,fy-1),u),v);}
export const NP=(x,z,p)=>pn(x/W*p,z/W*p,p);
export const REGIONS=[
 {id:'field',name:'The Field',view:[800,1010,0]},
 {id:'steppe',name:'The Steppe',view:[1900,560,0]},
 {id:'mountains',name:'The Mountains',view:[2700,1760,0]},
 {id:'salt',name:'The Salt Basin',view:[2200,2330,0]},
 {id:'cleft',name:'The Cleft',view:[2510,488,.97]}];
// region seeds on the wrapping plane: x, z, size bias (m), region, [stretch, angle]
const SEEDS=[[800,850,240,0],[1700,1650,180,0],[2550,2650,140,0],[250,2400,90,0],[1900,400,185,1],[350,1550,175,1],[2700,1500,150,2],[1100,2600,130,2],[2950,250,60,2],[2200,2150,70,3],[1500,3000,30,3],[2600,550,-110,4,4,.6]];
const CLEFT={x:2600,z:550,ang:.6},RT=55,dsT=new Float32Array(SEEDS.length);
export function regionW(x,z,out){const qx=x+170*NP(x,z,4)+45*NP(x,z,16),qz=z+170*pn(x/W*4+3.1,z/W*4+7.7,4)+45*pn(x/W*16+2.3,z/W*16+5.9,16);
 let dmin=1e9;for(let i=0;i<SEEDS.length;i++){const s=SEEDS[i];let dx=wrap(qx-s[0]),dz=wrap(qz-s[1]);if(s[4]){const c=Math.cos(s[5]),n=Math.sin(s[5]),a=dx*c+dz*n,b=-dx*n+dz*c;dx=a/s[4];dz=b;}const d=Math.hypot(dx,dz)-s[2];dsT[i]=d;if(d<dmin)dmin=d;}
 out.fill(0);let tot=0;for(let i=0;i<SEEDS.length;i++){const w=Math.exp(-(dsT[i]-dmin)/RT);out[SEEDS[i][3]]+=w;tot+=w;}for(let i=0;i<5;i++)out[i]/=tot;return out;}
// crests are rounded by a few metres, just enough for the 8 m grid to draw them without saw teeth
const ridge=(x,z,p)=>{const n=NP(x,z,p),e=p<12?.03:.02,v=1-(Math.sqrt(n*n+e*e)-e);return v*v;};
const hField=(x,z)=>2.2*NP(x,z,12)+1.1*NP(x,z,24)+.4*NP(x,z,64)+.12*NP(x,z,200);                  // compacted, almost level plain
const hSteppe=(x,z)=>5+11*NP(x,z,14)+6*NP(x,z,30)+2.4*NP(x,z,64)+.6*NP(x,z,160);                  // rolling, wind-eroded hills
const hMount=(x,z)=>{const r1=ridge(x,z,9);return 18+135*r1*r1*(.6+.5*NP(x,z,5))+55*ridge(x,z,19)*r1+24*ridge(x,z,41)*r1+9*ridge(x,z,90)*(.4+r1)+2*NP(x,z,240);}; // fractured ridges and ravines
const hSalt=(x,z)=>-4+.05*NP(x,z,300);                                                           // near-perfect level crust
function trenchK(x,z){const dx=wrap(x-CLEFT.x),dz=wrap(z-CLEFT.z),across=-dx*Math.sin(CLEFT.ang)+dz*Math.cos(CLEFT.ang);return 1-sstep(8,34,Math.abs(across+14*NP(x,z,40)));}
export const SMP={r:new Float32Array(5),t:0};
export function sample(x,z,o=SMP){const r=regionW(x,z,o.r);let h=0,hm=0;
 if(r[0]>.002)h+=r[0]*hField(x,z);if(r[1]>.002)h+=r[1]*hSteppe(x,z);if(r[2]>.002||r[4]>.002)hm=hMount(x,z);h+=r[2]*hm;if(r[3]>.002)h+=r[3]*hSalt(x,z);
 let tk=0;if(r[4]>.002){tk=trenchK(x,z);h+=r[4]*lerp(hm*.75+35,-48,tk);}o.t=tk*r[4];return h;}
export const rawH=(x,z)=>sample(x,z);

/* ---------- level ground: every placed model gets a flat pad, so its underside meets the surface everywhere ---------- */
// x, z: centre · r: level radius · f: distance over which it eases back into the land · base: height · clear: radius kept free of stones
export const CELL_M=8;                     // spacing of the drawn terrain grid, in metres
export const footprint=p=>Math.hypot(p.size[0],p.size[2])/2*p.scale;
export const flats=[];
export function setFlats(list){
 const n=list.map(p=>({x:p.x,z:p.z,r:p.r,f:p.f,clear:p.clear??p.r,base:rawH(p.x,p.z),k:-1}));
 // pads that overlap share one height, otherwise one model would lift the ground through its neighbour
 for(let i=0;i<n.length;i++){if(n[i].k>=0)continue;const group=[n[i]];n[i].k=i;
  for(let q=0;q<group.length;q++)for(const o of n)if(o.k<0&&Math.hypot(wrap(o.x-group[q].x),wrap(o.z-group[q].z))<o.r+group[q].r){o.k=i;group.push(o);}
  let a=0,b=0;for(const g of group){a+=g.base*g.r*g.r;b+=g.r*g.r;}for(const g of group)g.base=a/b;}
 flats.splice(0,flats.length,...n);return n;}
// the pad reaches past the footprint by more than one grid cell, so every ground triangle under the model is level
export const padFor=p=>{const r=footprint(p);return{x:p.x,z:p.z,r:r+CELL_M*1.5,f:Math.max(16,r*.6),clear:r+.6};};
export function flatten(x,z,h){let top=0,gs=0,bs=0;
 for(const s of flats){const dx=wrap(x-s.x),dz=wrap(z-s.z),R=s.r+s.f;if(dx>R||dx<-R||dz>R||dz<-R)continue;const d=Math.hypot(dx,dz);if(d>=R)continue;if(d<=s.r)return s.base;
  const w=1-sstep(s.r,R,d),g=w/(1-w+1e-6);gs+=g;bs+=g*s.base;if(w>top)top=w;}
 return gs?lerp(h,bs/gs,top):h;}
export const H=(x,z)=>flatten(x,z,sample(x,z));
