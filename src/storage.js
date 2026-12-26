// Where the editor reads and saves.
//   localStore : `npm run dev` on your computer. Writes into public/, then you commit and push as usual.
//   githubStore: the live site. Commits to the repository with your token, which redeploys the site.
const REPO='youngengineerlife/blokh-site',BRANCH='main';
const EMPTY={models:[]};

export const localStore={
 savedNote:'Saved in the project. Commit and push to put it live.',maxMB:100,
 async load(){const r=await fetch('/scene.json',{cache:'no-store'});return r.ok?r.json():EMPTY;},
 async model(file){const r=await fetch('/models/'+file,{cache:'no-store'});if(!r.ok)throw new Error('missing');return r.arrayBuffer();},
 async save(scene,files){const post=async(url,body)=>{const r=await fetch(url,{method:'POST',headers:{'x-blokh-editor':'1','content-type':'application/octet-stream'},body});if(!r.ok)throw new Error((await r.json().catch(()=>({}))).error||'Could not save. Is npm run dev still running?');};
  for(const f of files)await post('/__editor/model?name='+f.file,f.buffer);
  await post('/__editor/scene',JSON.stringify(scene));}};

export function githubStore(token){
 const api=async(path,opt={},raw)=>{const r=await fetch(`https://api.github.com/repos/${REPO}${path}`,{cache:'no-store',...opt,headers:{authorization:'Bearer '+token,accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json','x-github-api-version':'2022-11-28',...(opt.body?{'content-type':'application/json'}:{})}});
  if(!r.ok){const e=new Error(r.status===401?'GitHub did not accept that token.':r.status===403||r.status===404?'That token cannot write to '+REPO+'. It needs Contents: Read and write.':'GitHub answered with an error ('+r.status+').');e.status=r.status;throw e;}
  return raw==='buffer'?r.arrayBuffer():r.json();};
 const post=(path,data,method='POST')=>api(path,{method,body:JSON.stringify(data)});
 const base64=buf=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.slice(f.result.indexOf(',')+1));f.onerror=()=>no(f.error);f.readAsDataURL(new Blob([buf]));});
 let head,current=EMPTY;
 const tip=async()=>(await api(`/git/ref/heads/${BRANCH}`)).object.sha;
 const sceneAt=async sha=>{try{return await api(`/contents/public/scene.json?ref=${sha}`,{},'json');}catch(e){if(e.status===404)return EMPTY;throw e;}};
 return{savedNote:'Saved. The live site updates in about a minute.',maxMB:35,
  async load(){await api('');head=await tip();return current=await sceneAt(head);},
  model:file=>api(`/contents/public/models/${file}?ref=${head}`,{},'buffer'),
  async save(scene,files){
   const parent=await tip();
   if(parent!==head&&JSON.stringify(await sceneAt(parent))!==JSON.stringify(current))throw new Error('Someone else changed the Field since you opened it. Reload the page to get their version.');
   const tree=[{path:'public/scene.json',mode:'100644',type:'blob',content:JSON.stringify(scene,null,2)+'\n'}];
   for(const f of files)tree.push({path:'public/models/'+f.file,mode:'100644',type:'blob',sha:(await post('/git/blobs',{content:await base64(f.buffer),encoding:'base64'})).sha});
   const keep=new Set(scene.models.map(p=>p.file));
   for(const p of current.models)if(!keep.has(p.file))tree.push({path:'public/models/'+p.file,mode:'100644',type:'blob',sha:null});
   const base=(await api('/git/commits/'+parent)).tree.sha,t=await post('/git/trees',{base_tree:base,tree}),c=await post('/git/commits',{message:'Update the Field',tree:t.sha,parents:[parent]});
   await post('/git/refs/heads/'+BRANCH,{sha:c.sha},'PATCH');head=c.sha;current=JSON.parse(JSON.stringify(scene));}};}
