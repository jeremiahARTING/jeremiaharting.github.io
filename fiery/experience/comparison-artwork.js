import * as THREE from 'three';
import {createMedia} from './media.js';
import {createEffects} from './effects.js';
import {visitorError} from './visitor-ui.js';
import {loadContinuation} from './continuation.js';
const continuationReady=loadContinuation();
continuationReady.catch(()=>{});
export async function createSparkArtwork(){
 const response=await fetch('./config.json');if(!response.ok)throw Error('Fiery alignment configuration unavailable');const config=await response.json();
 const media=createMedia(),textures={};
 for(const [version,video] of Object.entries(media.versions)){
  Object.assign(video.style,{position:'fixed',width:'1px',height:'1px',left:'0',bottom:'0',opacity:'.01',pointerEvents:'none'});video.setAttribute('aria-hidden','true');document.body.append(video);
  const texture=new THREE.VideoTexture(video);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.flipY=true;textures[version]=texture;
 }
 
 const root=new THREE.Group();root.name='Fiery audited Spark units';root.scale.setScalar(1/config.targetWidth);
 const material=new THREE.MeshBasicMaterial({map:textures[media.version],transparent:media.version!==18,opacity:1,depthTest:true,depthWrite:media.version===18,side:THREE.FrontSide,toneMapped:false});
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(config.plane.width,config.plane.height),material);
 mesh.name='Fiery original aligned video plane';const t=config.plane.transform;mesh.position.set(t.x,t.y,t.z);mesh.rotation.set(t.rx,t.ry,t.rz);mesh.scale.set(t.sx,t.sy,t.sz);root.add(mesh);
 const effects=createEffects(config,material,await continuationReady);root.add(effects.root);
 const error=document.querySelector('#error'),retry=document.querySelector('#retry'),select=document.querySelector('#version');select.value=String(media.version);
 function reflect(){material.map=textures[media.version];material.transparent=media.version!==18;material.depthWrite=media.version===18;material.needsUpdate=true;select.value=String(media.version);document.querySelector('#active-version').textContent=media.version===20?'v19 buffered':'v'+media.version;}
 const start=async()=>{await media.start();reflect();window.fieryGpuWarmup?.();};
 const choose=async version=>{select.disabled=true;try{await media.start(version);media.commit(version);reflect();error.textContent='';}catch(e){select.value=String(media.version);error.textContent=e.message;throw e;}finally{select.disabled=false;}};
 select.onchange=()=>choose(Number(select.value)).catch(()=>{});
 window.fieryMedia={start,choose,media,get video(){return media.video;}};
 retry.onclick=()=>start().then(()=>{retry.hidden=true;error.textContent='';}).catch(e=>{error.textContent=e.message;});
 for(const video of Object.values(media.versions))video.addEventListener('error',()=>{if(media.video!==video)return;visitorError(video.error,false);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)Object.values(media.versions).forEach(v=>v.pause());else if(window.fieryRunning&&media.video.paused)start().catch(e=>{visitorError(e,false);});});
 return {root,get video(){return media.video;},get texture(){return textures[media.version];},mesh,config,media,choose,effects,update(now,visible=true){effects.update(now,visible&&!media.video.paused,media.video.currentTime);}};
}

