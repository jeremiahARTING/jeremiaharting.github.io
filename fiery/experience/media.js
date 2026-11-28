import {downloadProgress,visitorError} from './visitor-ui.js';
import {metrics,monitorVideo} from './metrics.js';
let singleton;
export function createMedia(){if(singleton)return singleton;
 const params=new URLSearchParams(),files={18:'Fiery-v18.mp4',19:'Fiery-v19-optimized.webm',20:'Fiery-v19-optimized.webm'};
 let current=['18','19','20'].includes(params.get('version'))?Number(params.get('version')):20,alphaReport=null;
 const versions={},jobs={},monitors={},validated=new Set();
 for(const key of Object.keys(files)){const v=document.createElement('video');v.muted=true;v.defaultMuted=true;v.loop=true;v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');v.preload='auto';v.setAttribute('aria-label',key==='20'?'Fiery v19 buffered experiment':'Fiery v'+key);versions[key]=v;monitors[key]=monitorVideo(v,key==='20'?'v19 buffered':'v'+key,true);}
 function message(text){const e=document.querySelector('#loading');if(e)e.textContent=text;}
 function prepare(version=current){if(jobs[version])return jobs[version];const video=versions[version];
  jobs[version]=(async()=>{metrics.mark('download-start-'+version);const url=new URL('./assets/'+files[version]+'?revision=performance-1',location.href).href;
   let cache;try{cache=await caches.open('fiery-performance-assets-1');}catch{}
   let response=await cache?.match(url),cached=!!response;if(!response){response=await fetch(url);if(!response.ok)throw Error('Animation download failed: '+response.status);}
   const expected=Number(response.headers.get('content-length'))||17612538,reader=response.body?.getReader();let blob,received=0;
   if(reader){const chunks=[];for(;;){const {value,done}=await reader.read();if(done)break;chunks.push(value);received+=value.byteLength;downloadProgress(received,expected);}blob=new Blob(chunks,{type:version===18?'video/mp4':'video/webm'});}else{blob=await response.blob();received=blob.size;}
   if(!cached&&cache)try{await cache.put(url,new Response(blob,{headers:{'content-type':blob.type,'content-length':String(blob.size)}}));}catch{}
   if(video.src.startsWith('blob:'))URL.revokeObjectURL(video.src);video.src=URL.createObjectURL(blob);video.load();metrics.mark('download-complete-'+version,{bytes:received,cacheHit:cached});downloadProgress(received,expected,true);return video;
  })().catch(e=>{delete jobs[version];visitorError(e,false);throw e;});return jobs[version];
 }
 const ready=v=>v.readyState>=1?Promise.resolve():new Promise((resolve,reject)=>{const done=()=>{v.removeEventListener('error',bad);resolve();},bad=()=>{v.removeEventListener('loadedmetadata',done);reject(Error(v.error?.message||'Video metadata unavailable'));};v.addEventListener('loadedmetadata',done,{once:true});v.addEventListener('error',bad,{once:true});});
 function frame(v){return new Promise((resolve,reject)=>{let id;const timeout=setTimeout(()=>finish(Error('Video decode timed out. Tap Start to retry.')),30000),fail=()=>finish(Error(v.error?.message||'Video decode failed'));function finish(error){clearTimeout(timeout);v.removeEventListener('error',fail);if(id&&v.cancelVideoFrameCallback)v.cancelVideoFrameCallback(id);error?reject(error):resolve();}v.addEventListener('error',fail,{once:true});if(v.requestVideoFrameCallback)id=v.requestVideoFrameCallback(()=>finish());else if(v.readyState>=2)requestAnimationFrame(()=>finish());else v.addEventListener('loadeddata',()=>finish(),{once:true});});}
 function inspectAlpha(v){const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(v,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let min=255,max=0,transparent=0,partial=0,opaque=0,point=null;for(let i=3;i<d.length;i+=4){const a=d[i];min=Math.min(min,a);max=Math.max(max,a);if(a===0){transparent++;const p=(i-3)/4,x=p%c.width,y=Math.floor(p/c.width);if(!point&&x>c.width*.15&&x<c.width*.85&&y>c.height*.15&&y<c.height*.85)point={x,y};}else if(a===255)opaque++;else partial++;}return {min,max,transparent,partial,opaque,point,width:c.width,height:c.height};}
 async function start(version=current){const v=versions[version];if(!v)throw Error('Unknown version');metrics.mark('play-request-'+version);
  try{await prepare(version);await ready(v);if(v.videoWidth!==384||v.videoHeight!==512||Math.abs(v.duration-7.44)>.05)throw Error('Unexpected animation dimensions or duration');
   const first=frame(v);await Promise.all([first,v.play()]);
   if(!validated.has(version)){message('Preparing smooth playback…');for(let i=0;i<7;i++)await frame(v);v.pause();v.currentTime=0;const firstAtZero=frame(v);await Promise.all([firstAtZero,v.play()]);
    if(version!==18){alphaReport=inspectAlpha(v);if(alphaReport.min!==0||alphaReport.max!==255||!alphaReport.partial)throw Error('This browser did not preserve transparency. Please use another browser.');}
    validated.add(version);metrics.mark('warmup-complete-'+version);monitors[version].reset();}
   metrics.mark('play-ready-'+version,{bufferedSeconds:v.buffered.length?v.buffered.end(v.buffered.length-1):0});message('Ready');return v;
  }catch(e){v.pause();throw e;}
 }
 function commit(version){const old=versions[current];current=version;if(old!==versions[current])old.pause();}
 singleton={versions,ready,prepare,start,commit,inspectAlpha,get version(){return current;},get video(){return versions[current];},get alphaReport(){return alphaReport;}};
 prepare().catch(()=>{});return singleton;
}
// Download the chosen clip alongside XR8 rather than after engine initialization.
createMedia();

