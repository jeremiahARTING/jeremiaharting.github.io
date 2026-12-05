import scene from './scene.js';
const by=id=>document.getElementById(id),pane=by('camera'),feed=by('feed'),overlay=by('overlay'),message=by('message');
let startup,renderer,resizeListener,active=false,dispose;
function engine(){
 if(window.XR8)return Promise.resolve(window.XR8);
 startup??=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   const timeout=setTimeout(()=>{script.remove();reject(Error('XR8 load timeout'));},16000);
   addEventListener('xrloaded',()=>{clearTimeout(timeout);resolve(window.XR8);},{once:true});
   script.src='/fiery/experience/external/xr/xr.js';script.dataset.preloadChunks='slam';
   script.onerror=()=>{clearTimeout(timeout);reject(Error('XR8 failed to load'));};
   document.head.append(script);
 }).catch(e=>{startup=null;throw e;});
 return startup;
}
function close(){
 active=false;
 try{window.XR8?.stop();window.XR8?.clearCameraPipelineModules();}catch{}
 if(resizeListener)removeEventListener('resize',resizeListener);
 if(renderer)renderer.clear();
 dispose?.();dispose=null;pane.hidden=true;by('ar').focus();
}
by('close').addEventListener('click',close);
addEventListener('pagehide',()=>{if(active)close()});
export async function open(art){
 pane.hidden=false;message.textContent='Starting the camera…';active=true;
 try {
  const [xr,T]=await Promise.all([engine(),import('/fiery/experience/vendor/three.module.js')]);
  if(!active)return;
  const [w,h]=scene.target,ratio=w/h,target=new URL('./assets/target-luminance.png',import.meta.url).href;
  xr.clearCameraPipelineModules();
  xr.XrController.configure({disableWorldTracking:true,imageTargetData:[{imagePath:target,name:'deluge-2022',type:'PLANAR',loadAutomatically:true,metadata:null,resources:{luminanceImage:target},properties:{top:0,left:0,width:w,height:h,isRotated:false,originalWidth:w,originalHeight:h}}]});
  const world=new T.Scene(),camera=new T.PerspectiveCamera();
  const tex=new T.CanvasTexture(art.canvas);tex.colorSpace=T.SRGBColorSpace;
  const geom=new T.PlaneGeometry(art.width/.3,art.height/.3),mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
  const mesh=new T.Mesh(geom,mat);mesh.visible=false;world.add(mesh);
  dispose=()=>{geom.dispose();mat.dispose();tex.dispose()};
  renderer??=new T.WebGLRenderer({canvas:overlay,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));resizeListener=()=>renderer.setSize(innerWidth,innerHeight,false);
  resizeListener();addEventListener('resize',resizeListener);
  feed.width=Math.round(innerWidth*devicePixelRatio);feed.height=Math.round(innerHeight*devicePixelRatio);
  let reality;
  function put(detail){
   if(detail?.name!=='deluge-2022')return;
   const p=detail.position,q=detail.rotation,width=detail.scale*(detail.scaledWidth??ratio);
   if(![p?.x,p?.y,p?.z,q?.x,q?.y,q?.z,q?.w,width].every(Number.isFinite)||width<=0)return;
   mesh.position.copy(p);mesh.quaternion.copy(q).normalize();mesh.scale.setScalar(width);
   if(!mesh.visible)message.textContent='Deluge acquired.';mesh.visible=true;
  }
  xr.addCameraPipelineModules([xr.GlTextureRenderer.pipelineModule(),xr.XrController.pipelineModule(),{
   name:'deluge2022',
   onStart:()=>xr.XrController.updateCameraProjectionMatrix({cam:{pixelRectWidth:feed.width,pixelRectHeight:feed.height,nearClipPlane:.01,farClipPlane:1000}}),
   onUpdate:({processCpuResult})=>{reality=processCpuResult?.reality??reality;},
   onCameraStatusChange:({status})=>{if(status==='hasVideo')message.textContent='Point your camera at Deluge.';if(status==='failed')message.textContent='Camera unavailable. Exit to watch without AR.';},
   onRender:()=>{
    if(reality?.intrinsics?.length!==16||!reality.position||!reality.rotation)return;
    camera.projectionMatrix.fromArray(reality.intrinsics);camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.position.copy(reality.position);camera.quaternion.copy(reality.rotation);
    tex.needsUpdate=mesh.visible;renderer.render(world,camera);
   },
   listeners:[{event:'reality.imagefound',process:({detail})=>put(detail)},{event:'reality.imageupdated',process:({detail})=>put(detail)},
     {event:'reality.imagelost',process:({detail})=>{if(detail?.name==='deluge-2022'){mesh.visible=false;message.textContent='Point your camera at Deluge.';}}}]
  }]);
  await xr.run({canvas:feed,allowedDevices:xr.XrConfig.device().ANY,cameraConfig:{direction:xr.XrConfig.camera().BACK}});
 }catch(err){close();throw err;}
}
