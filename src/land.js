// Computes the drawn land around a point: four square grids inside each other, finest in the middle, each melting into
// the next. Runs in a background worker (land.worker.js) so that building new ground never holds up a frame.
import {W,wrap,clamp,lerp,sstep,sample,SMP,flatten} from './terrain.js';

export const SNAP=32;      // the grids move in steps of this many metres
export const TILES=4;      // each grid is drawn as 4 x 4 pieces, so the ones behind the visitor can be skipped
export function hash3(a,b,c){let h=(a*374761393+b*668265263+c*1440662683)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
// outermost first. n: cells per side · cell: metres · hole: half-width left out for the finer grid · rim: metres over which it melts outward
export const layout=phone=>phone
 ?[{n:176,cell:32,hole:1024,rim:0},{n:128,cell:16,hole:512,rim:128},{n:128,cell:8,hole:128,rim:64},{n:64,cell:4,hole:0,rim:24}]
 :[{n:176,cell:32,hole:2048,rim:0},{n:256,cell:16,hole:1024,rim:128},{n:256,cell:8,hole:160,rim:64},{n:160,cell:2,hole:0,rim:24}];
export const REACH=176*32/2;

// height of a grid exactly as its triangles are drawn; with out, also slope and shade
export function onGrid(g,lx,lz,out){const n=g.n,h=n*g.cell/2,fx=clamp((lx+h)/g.cell,0,n-.0001),fz=clamp((lz+h)/g.cell,0,n-.0001),i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j,R=n+1,a=j*R+i,b=a+1,c=a+R,d=c+1,low=u+v<=1;
 const wa=low?1-u-v:0,wb=low?u:1-v,wc=low?v:1-u,wd=low?0:u+v-1,P=g.P,y=P[a*3+1]*wa+P[b*3+1]*wb+P[c*3+1]*wc+P[d*3+1]*wd;
 if(out){const N=g.N,C=g.C;out[0]=y;for(let q=0;q<3;q++)out[1+q]=N[a*3+q]*wa+N[b*3+q]*wb+N[c*3+q]*wc+N[d*3+q]*wd;out[4]=C[a]*wa+C[b]*wb+C[c]*wc+C[d]*wd;}return y;}

// small unevenness only the fine grid can show
const lump=(x,z,c)=>{const p=W/c,fx=x/c,fz=z/c,i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j,a=u*u*(3-2*u),b=v*v*(3-2*v),h=(q,r)=>hash3((((i+q)%p)+p)%p,(((j+r)%p)+p)%p,c*10|0);return lerp(lerp(h(0,0),h(1,0),a),lerp(h(0,1),h(1,1),a),b)-.5;};

export function makeLand(phone){
 const wv=new Float32Array(5),grids=layout(phone).map((o,level)=>{const{n,cell}=o,R1=n+1,NV=R1*R1,half=n*cell/2,fine=level===3,g={...o,R1,NV,half,cx:NaN,cz:NaN,Y:new Float32Array(NV),Q:new Float32Array(NV*6),P:new Float32Array(NV*3),N:new Float32Array(NV*3),C:new Float32Array(NV)};
  let Y2=new Float32Array(NV),Q2=new Float32Array(NV*6);const P=g.P;for(let j=0,k=0;j<=n;j++)for(let i=0;i<=n;i++,k++){P[k*3]=i*cell-half;P[k*3+2]=j*cell-half;}
  const take=(k,x,z,Y,Q)=>{let h=sample(x,z);const r=SMP.r;if(fine)h+=(r[0]*.16+r[1]*.4+r[2]*2.6+r[3]*.01+r[4]*2.2)*(lump(x,z,6.4)+.45*lump(x,z,3.2));const o=k*6;Q[o]=r[0];Q[o+1]=r[1];Q[o+2]=r[2];Q[o+3]=r[3];Q[o+4]=r[4];Q[o+5]=SMP.t;Y[k]=flatten(x,z,h);};
  // known samples are shifted; only new edge rows are computed
  g.move=(sx,sz)=>{const di=Math.round(wrap(sx-g.cx)/cell),dj=Math.round(wrap(sz-g.cz)/cell);
   if(isNaN(g.cx)||Math.abs(di)>n/2||Math.abs(dj)>n/2){for(let k=0;k<NV;k++)take(k,sx+P[k*3],sz+P[k*3+2],g.Y,g.Q);}
   else if(di||dj){for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const k=j*R1+i,a=i+di,b=j+dj;if(a>=0&&a<=n&&b>=0&&b<=n){const q=b*R1+a;Y2[k]=g.Y[q];for(let w=0;w<6;w++)Q2[k*6+w]=g.Q[q*6+w];}else take(k,sx+P[k*3],sz+P[k*3+2],Y2,Q2);}
    [g.Y,Y2]=[Y2,g.Y];[g.Q,Q2]=[Q2,g.Q];}
   g.cx=sx;g.cz=sz;};
  // slopes, and a little darkness in hollows
  g.shade=()=>{const Y=g.Y,N=g.N,C=g.C,m=Math.max(1,Math.round(24/cell)),q=.5/cell;for(let j=0,k=0;j<=n;j++){const u=j?-R1:0,d=j<n?R1:0,U=-Math.min(j,m)*R1,D=Math.min(n-j,m)*R1;for(let i=0;i<=n;i++,k++){
   const nx=(Y[i?k-1:k]-Y[i<n?k+1:k])*q,nz=(Y[k+u]-Y[k+d])*q,l=1/Math.sqrt(nx*nx+1+nz*nz),a=k*3,y=Y[k];P[a+1]=y;N[a]=nx*l;N[a+1]=l;N[a+2]=nz*l;
   const c=1-((Y[k-(i<m?i:m)]+Y[k+(n-i<m?n-i:m)]+Y[k+U]+Y[k+D])*.25-y)*.022;C[k]=c<.62?.62:c>1.06?1.06:c;}}};
  // bend the rim onto the coarser grid outside, so there is never a gap or a visible line
  g.melt=outer=>{const edge=Math.ceil(g.rim/cell);for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const r=Math.min(i,j,n-i,n-j);if(r>=edge){if(i<n-edge)i=n-edge;continue;}
   const k=j*R1+i,a=k*3,e=sstep(0,g.rim,r*cell);onGrid(outer,P[a],P[a+2],wv);P[a+1]=lerp(wv[0],P[a+1],e);for(let q=0;q<3;q++)g.N[a+q]=lerp(wv[1+q],g.N[a+q],e);g.C[k]=lerp(wv[4],g.C[k],e);}};
  // compact copy for the graphics card. B: lowest and highest point of each piece
  g.pack=o=>{const out=o||{P:new Float32Array(NV*3),N:new Int16Array(NV*4),E:new Uint8Array(NV*4),R:new Uint8Array(NV*4),B:new Float32Array(TILES*TILES*2)},Q=g.Q;out.P.set(P);
   for(let k=0;k<NV;k++){const a=k*4,b=k*3,q=k*6;out.N[a]=g.N[b]*32767;out.N[a+1]=g.N[b+1]*32767;out.N[a+2]=g.N[b+2]*32767;out.E[a]=g.C[k]*200+.5;out.E[a+1]=Q[q+4]*255+.5;out.E[a+2]=Q[q+5]*255+.5;for(let w=0;w<4;w++)out.R[a+w]=Q[q+w]*255+.5;}
   const s=n/TILES;for(let t=0;t<TILES*TILES;t++){const i0=(t%TILES)*s,j0=Math.floor(t/TILES)*s;let lo=1e9,hi=-1e9;for(let j=j0;j<=j0+s;j++)for(let i=i0;i<=i0+s;i++){const y=P[(j*R1+i)*3+1];if(y<lo)lo=y;if(y>hi)hi=y;}out.B[t*2]=lo;out.B[t*2+1]=hi;}
   return out;};
  return g;});
 return{grids,build(sx,sz,reuse){grids.forEach((g,i)=>{g.move(sx,sz);g.shade();if(i)g.melt(grids[i-1]);});return grids.map((g,i)=>g.pack(reuse&&reuse[i]));}};}
