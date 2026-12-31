import {setFlats} from './terrain.js';
import {makeLand} from './land.js';
let land=null;
onmessage=({data:d})=>{if(d.pads){setFlats(d.pads);land=makeLand(d.phone);}
 const g=land.build(d.x,d.z,d.reuse);postMessage({x:d.x,z:d.z,g},g.flatMap(o=>[o.P.buffer,o.N.buffer,o.E.buffer,o.R.buffer,o.B.buffer]));};
