import {readScan} from './scan.js';
let c=null;onmessage=async({data:{id,a,b,S}})=>{try{c||=new OffscreenCanvas(1,1);const{A,N}=await readScan(a,b,S,c);postMessage({id,A,N},[A.buffer,N.buffer]);}catch(e){postMessage({id,error:String(e)});}};
