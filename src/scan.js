// Turns the two downloaded pictures of a ground scan into bytes for the graphics card.
// Picture 1: colour. Picture 2, side by side in grey: east-west slope, north-south slope, and (above 512 px) height.
// In the result the height sits in the fourth channel of the colour.
export async function readScan(a,b,S,canvas){const get=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(u+': '+r.status);return createImageBitmap(await r.blob());};
 const[p,q]=await Promise.all([get(a),get(b)]),deep=q.width>=S*3;canvas.width=q.width;canvas.height=S;const g=canvas.getContext('2d',{willReadFrequently:true});
 g.drawImage(p,0,0);const A=new Uint8Array(g.getImageData(0,0,S,S).data.buffer);g.drawImage(q,0,0);const w=q.width,d=g.getImageData(0,0,w,S).data,N=new Uint8Array(S*S*2);p.close();q.close();
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){const k=y*S+x,i=(y*w+x)*4;N[k*2]=d[i];N[k*2+1]=d[i+S*4];A[k*4+3]=deep?d[i+S*8]:255;}
 return{A,N};}
