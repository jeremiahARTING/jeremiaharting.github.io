// Crop geometry is translated back into the unchanged full-painting coordinate system.
export function fullPaintingPose(detail,crop){
 const {position:p,rotation:q,scale,scaledWidth}=detail;
 if(!p||!q)return null;
 const width=scale*(scaledWidth??crop.width/crop.height),fullWidth=width*769/crop.width;
 if(![p.x,p.y,p.z,q.x,q.y,q.z,q.w,fullWidth].every(Number.isFinite)||fullWidth<=0||Math.hypot(q.x,q.y,q.z,q.w)<1e-8)return null;
 const n=Math.hypot(q.x,q.y,q.z,q.w),x=q.x/n,y=q.y/n,z=q.z/n,w=q.w/n;
 const vx=(crop.left+crop.width/2-769/2)/769*fullWidth,vy=(1024/2-crop.top-crop.height/2)/769*fullWidth;
 const tx=2*(-z*vy),ty=2*(z*vx),tz=2*(x*vy-y*vx);
 const ox=vx+w*tx+y*tz-z*ty,oy=vy+w*ty+z*tx-x*tz,oz=w*tz+x*ty-y*tx;
 return {...detail,name:'fiery',position:{x:p.x-ox,y:p.y-oy,z:p.z-oz},rotation:{x,y,z,w},scale:fullWidth/(769/1024),scaledWidth:769/1024,sourceName:detail.name};
}
export function createTargetRouter(crops,place,hide,event,clock=()=>performance.now()){
 const poses=new Map();let active=null;
 return {update(detail){const crop=crops[detail.name];if(!crop)return;const pose=fullPaintingPose(detail,crop);if(!pose)return;poses.set(detail.name,{pose,ms:clock()});if(!active||active===detail.name){active=detail.name;place(pose);event('target-update',{target:active});}},lost(detail){poses.delete(detail.name);if(active!==detail.name)return;active=null;const candidate=[...poses.entries()].filter(([,p])=>clock()-p.ms<200).sort((a,b)=>b[1].ms-a[1].ms)[0];if(candidate){active=candidate[0];place(candidate[1].pose);event('target-handoff',{target:active});}else hide();},get active(){return active;}};
}
