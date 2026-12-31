// Picture quality: four levels, chosen automatically from how smoothly the site really runs, or by hand.
export const LEVELS=['Low','Medium','High','Max'];
export function settings(level,phone){const pick=a=>a[level];return{
 // sharpness. The second number is a ceiling in million pixels: big screens would otherwise do four times the work for no visible gain
 ratio:Math.min(devicePixelRatio||1,pick(phone?[1,1.5,2,2.5]:[.75,1,1.5,2]),Math.sqrt(pick([1.2,2.1,3.2,4.2])*1e6/(innerWidth*innerHeight))),
 corners:pick(phone?[0,0,0,1]:[0,0,1,1]),            // corner shading
 near:pick(phone?[1024,1024,2048,2048]:[1024,2048,2048,4096]),wide:pick([1024,1024,2048,2048]), // shadow maps
 land:pick(phone?[0,0,1,1]:[0,1,1,1]),               // hills cast shadows
 clouds:pick(phone?[{size:576,parts:16,steps:24,light:2},{size:896,parts:24,steps:36,light:3},{size:1152,parts:28,steps:44,light:4},{size:1408,parts:32,steps:52,light:4}]
  :[{size:512,parts:16,steps:24,light:2},{size:896,parts:20,steps:40,light:3},{size:1408,parts:24,steps:52,light:4},{size:2048,parts:32,steps:72,light:5}]),
 tex:pick(phone?[512,512,1024,1024]:[512,512,1024,2048]),
 deep:pick(phone?[0,0,0,0]:[0,0,1,1]),               // real depth in cracks and between stones
 soft:pick(phone?[0,0,0,0]:[0,0,1,1]),               // sun shadows that soften with distance
 mirror:pick(phone?[0,0,0,.3]:[0,0,.33,.5]),         // reflections in water, as a share of the picture size
 rocks:pick(phone?[0,0,1,1]:[0,1,1,1]),grass:pick(phone?[0,0,1,1]:[0,1,2,2]), // detail of stones, thickness of the grass
 aniso:pick([2,4,4,8]),rich:pick(phone?[0,0,1,1]:[0,1,1,1])};} // ground scans

/* Auto. Every two seconds it looks at the typical frame, so a single hiccup while something loads does not count.
   It steps down when the device struggles and back up when there is room. A level that failed twice is not tried again. */
export function autoQuality(start,change){
 let level=start,cap=60,times=[],sum=0,skip=2,good=0,bad=0,trial=null;const fails=[0,0,0,0],q={get level(){return level;},fps:0};
 const go=(l,why)=>{level=l;good=bad=0;skip=1;change(l,why);};
 q.sample=raw=>{if(raw>1.2)return;times.push(raw);sum+=raw;if(sum<2)return;const s=times.sort((a,b)=>a-b),fps=1/s[s.length>>1];times=[];sum=0;q.fps=fps;if(skip>0){skip--;return;}
  // some phones and laptops hold everything at 30 to save battery. If stepping down changed nothing, that is the reason
  if(trial){const t=trial;trial=null;if(Math.abs(fps-30)<3&&Math.abs(fps-t.fps)<2.5){cap=30;fails[t.level]--;go(t.level,'capped');return;}}
  if(fps<cap*.72){bad++;good=0;}else if(fps>=cap*.92){good++;bad=0;}else good=bad=0;
  const awful=fps<cap*.4;if(level>0&&(awful||bad>=2)){fails[level]++;if(cap===60&&Math.abs(fps-30)<3)trial={level,fps};go(Math.max(0,level-(fps<cap*.2?2:1)),'slow');return;}
  if(level<3&&fails[level+1]<2&&good>=(fails[level+1]?12:3))go(level+1,'smooth');};
 return q;}
