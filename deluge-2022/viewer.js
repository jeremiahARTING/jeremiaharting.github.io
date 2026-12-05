import scene from './scene.js';
const by=id=>document.getElementById(id);
const canvas=by('art'),ctx=canvas.getContext('2d'),play=by('play'),lightning=by('lightning'),ar=by('ar'),status=by('status');
const art={canvas,width:.83,height:.79};
let time=0,last=0,playing=false,ready=false,frameId=0,loading;
const images=new Map(),layers=scene.layers.map(l=>({...l,images:[]})),emitters=scene.emitters.map(e=>({...e,img:null}));
function image(name){
 if(!images.has(name)){
   const img=new Image();img.src='./assets/'+name;
   images.set(name,img.decode().then(()=>img).catch(err=>{images.delete(name);throw err;}));
 }
 return images.get(name);
}
function draw(t,flash){
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
 ctx.setTransform(1000,0,0,1000,canvas.width/2,canvas.height/2);
 for(const l of layers){
   if(l.mode==='lighter'&&!flash)continue;
   const cell=l.frames[Math.floor(t*l.fps)%l.sequenceCount];
   const img=l.images[Math.floor(cell/l.cells)];if(!img)continue;
   const i=cell%l.cells;
   ctx.save();ctx.translate(l.x,-l.y);ctx.rotate(-l.angle);ctx.globalCompositeOperation=l.mode;
   ctx.drawImage(img,(i%l.cols)*l.w,Math.floor(i/l.cols)*l.h,l.w,l.h,-l.width/2,-l.height/2,l.width,l.height);
   ctx.restore();
 }
 for(const [j,e] of emitters.entries()){
   if(!e.img||!t)continue;
   for(let k=Math.max(0,Math.floor((t-e.duration)*e.rate));k<=Math.floor(t*e.rate);k++){
     const age=t-k/e.rate,u=(Math.sin((k+99*j)*121.71)*43728.44%1+1)%1;
     if(age<0||age>=e.duration)continue;
     const x=e.x+(u-.5)*(e.spread+age*.15),y=-e.y-.2*age-.5*e.g*age*age,s=e.size*(.6+u*.7);
     ctx.save();ctx.translate(x,y);ctx.rotate((u-.5+age)*1.2);
     ctx.globalAlpha=Math.min(1,age*7,(e.duration-age)*2)*.75;
     ctx.drawImage(e.img,-s/2,-s/2,s,s);ctx.restore();
   }
 }
}
function tick(now){
 if(playing)time+=Math.min(.12,(now-last)/1000);
 last=now;draw(time,lightning.checked);frameId=requestAnimationFrame(tick);
}
async function start(){
 if(!ready){
   status.textContent='Loading the six original animation layers…';
   loading??=Promise.all([...layers.flatMap(l=>l.atlases.map((a,i)=>image(a).then(img=>l.images[i]=img))),...emitters.map(e=>image(e.src).then(img=>e.img=img))]).catch(err=>{loading=null;throw err;});
   await loading;ready=true;
 }
 if(!frameId){last=performance.now();frameId=requestAnimationFrame(tick);}
 playing=true;play.textContent='Pause';status.textContent='Playing the 2022 animation.';
}
play.addEventListener('click',async()=>{
 if(playing){playing=false;play.textContent='Play without camera';status.textContent='Paused.';return;}
 play.disabled=true;try{await start();}catch{status.textContent='Could not load the animation. Press Play to try again.';}finally{play.disabled=false;}
});
ar.addEventListener('click',async()=>{
 ar.disabled=true;
 try{const camera=await import('./camera.js');await start();await camera.open(art);}
 catch{status.textContent='Camera AR could not start. You can still play without the camera.';}
 finally{ar.disabled=false;}
});
try{
 const base=layers[0];base.images[0]=await image(base.atlases[0]);
 draw(0,false);play.disabled=false;ar.disabled=!navigator.mediaDevices;
 status.textContent='Ready to play. Lightning flashes are off by default.';
}catch{status.textContent='The artwork could not load. Refresh to try again.';}
