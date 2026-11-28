import * as THREE from 'three';
import {defaults,sanitize,limits} from './effect-settings.js';
import {createContinuation} from './continuation.js';
export function createEffects(config,paintingMaterial,continuation){
 let settings={...defaults},comparison=false,time=0,last=null,active=false;
 const width=config.plane.width*config.plane.transform.sx,height=config.plane.height*config.plane.transform.sy,front=config.plane.transform.z;
 const uniforms={uTime:{value:0},uSize:{value:settings.size},uBrightness:{value:settings.brightness},uSpeed:{value:settings.speed},uLifetime:{value:settings.lifetime},uDepth:{value:width*settings.depth/100},uPlane:{value:new THREE.Vector2(width,height)},uFront:{value:front},uHeat:{value:1},uHeatIntensity:{value:settings.heatIntensity},uHeatSpeed:{value:settings.heatSpeed},uHeatArea:{value:new THREE.Vector4(.48,.72,.76,.46)}};
 const {geometry,material}=createContinuation(continuation,uniforms,width,height);
 const particles=new THREE.Mesh(geometry,material);particles.name='Fiery v21 tracked ember continuation';particles.frustumCulled=false;particles.renderOrder=2;
 const root=new THREE.Group();root.name='Fiery v21 effects in original painting units';root.add(particles);
 // One source-video sample, localized UV refraction; no camera copy or full-screen pass.
 paintingMaterial.onBeforeCompile=shader=>{Object.assign(shader.uniforms,{uTime:uniforms.uTime,uHeat:uniforms.uHeat,uHeatIntensity:uniforms.uHeatIntensity,uHeatSpeed:uniforms.uHeatSpeed,uHeatArea:uniforms.uHeatArea});shader.fragmentShader='uniform float uTime,uHeat,uHeatIntensity,uHeatSpeed;uniform vec4 uHeatArea;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
 #ifdef USE_MAP
 vec2 fieryUV=vMapUv;
 if(uHeat>.5&&uHeatIntensity>0.0){vec2 local=(fieryUV-uHeatArea.xy)/(uHeatArea.zw*.5);float mask=(1.0-smoothstep(.45,1.0,dot(local,local)))*smoothstep(.0,.08,fieryUV.x)*smoothstep(.0,.08,1.0-fieryUV.x)*smoothstep(.0,.08,fieryUV.y)*smoothstep(.0,.08,1.0-fieryUV.y);
 float protect=smoothstep(.14,.24,length((fieryUV-vec2(.47,.34))*vec2(1.0,1.25)));mask*=protect;
 if(mask>.0001){float t=uTime*uHeatSpeed;vec2 wave=vec2(sin(fieryUV.y*58.0-t*2.1)+.45*sin(fieryUV.y*99.0+fieryUV.x*23.0-t*3.3),.3*sin(fieryUV.x*44.0+fieryUV.y*32.0-t*1.4));
 fieryUV=clamp(fieryUV+wave*(.0025*uHeatIntensity*mask),vec2(.001),vec2(.999));}}
 diffuseColor*=texture2D(map,fieryUV);
 #endif`);};
 paintingMaterial.customProgramCacheKey=()=> 'fiery-v20-local-heat-1';paintingMaterial.needsUpdate=true;
 function apply(input){settings=sanitize({...settings,...input});geometry.instanceCount=settings.quantity;uniforms.uSize.value=settings.size;uniforms.uBrightness.value=settings.brightness;uniforms.uSpeed.value=settings.speed;uniforms.uLifetime.value=settings.lifetime;uniforms.uDepth.value=width*settings.depth/100;uniforms.uHeatIntensity.value=settings.heatIntensity;uniforms.uHeatSpeed.value=settings.heatSpeed;uniforms.uHeatArea.value.set(settings.heatX/100,settings.heatY/100,settings.heatWidth/100,settings.heatHeight/100);particles.visible=settings.embers&&!comparison&&settings.quantity>0&&settings.brightness>0;uniforms.uHeat.value=settings.heat&&!comparison?1:0;window.fieryPerformance&&(window.fieryPerformance.effects={version:21,comparison,settings:{...settings},particleDrawCalls:particles.visible?1:0});return {...settings};}
 const api={root,particles,uniforms,get settings(){return {...settings};},get comparison(){return comparison;},get time(){return time;},apply,compare(value){comparison=!!value;apply({});},update(ms,isActive=true,videoTime=0){active=!!isActive&&!document.hidden;if(last!==null&&active)time+=Math.min(.1,Math.max(0,(ms-last)/1000));last=ms;uniforms.uTime.value=time;material.uniforms.uVideoTime.value=videoTime;},warmup(){return root.clone(true);},dispose(){geometry.dispose();material.dispose();}};
 apply({});window.fieryEffects=api;return api;
}
export function mountEffectControls(effects){
 const host=document.createElement('details');host.id='effects-controls';host.innerHTML='<summary>v21 effects · adjust</summary><nav aria-label="Compare versions"><a id="open-v19">Open v19</a> <a id="open-v20">Open v20</a></nav><button id="compare-v19" aria-pressed="false">Compare v19 · effects off</button><label><input id="embers-enabled" type="checkbox"> Floating embers</label><label><input id="heat-enabled" type="checkbox"> Heat shimmer</label><div id="effect-sliders"></div><button id="reset-effects">Reset subtle defaults</button><p class="effect-note">Heat refracts the animation locally; it does not distort the live camera background.</p>';
 const page=location.pathname.endsWith('/ar.html')?'ar.html':'';
 for(const version of [19,20]) {const link=host.querySelector('#open-v'+version);link.href='./v'+version+'/'+page+location.search;link.target='_blank';link.rel='noopener';}
 document.body.append(host);
 const names={quantity:'Ember quantity',size:'Ember size (source scale)',brightness:'Ember brightness',speed:'Ember rise speed',lifetime:'Ember lifetime (seconds)',depth:'Ember 3D depth (% width)',heatIntensity:'Shimmer intensity',heatSpeed:'Shimmer speed',heatWidth:'Shimmer area width (%)',heatHeight:'Shimmer area height (%)',heatX:'Shimmer horizontal center (%)',heatY:'Shimmer vertical center (%)'};
 try{effects.apply(JSON.parse(localStorage.getItem('fiery-v21-effects')||'{}'));}catch{}
 for(const [key,[min,max,step]] of Object.entries(limits)){const label=document.createElement('label');label.htmlFor='effect-'+key;label.innerHTML=`${names[key]} <output id="value-${key}"></output><input id="effect-${key}" type="range" min="${min}" max="${max}" step="${step}">`;host.querySelector('#effect-sliders').append(label);label.querySelector('input').oninput=e=>{effects.apply({[key]:Number(e.target.value)});reflect();save();};}
 const save=()=>{try{localStorage.setItem('fiery-v21-effects',JSON.stringify(effects.settings));}catch{}};
 function reflect(){const s=effects.settings;for(const key of Object.keys(limits)){host.querySelector('#effect-'+key).value=s[key];host.querySelector('#value-'+key).textContent=s[key];}host.querySelector('#embers-enabled').checked=s.embers;host.querySelector('#heat-enabled').checked=s.heat;host.querySelector('#compare-v19').textContent=effects.comparison?'Return to v21 effects':'Compare v19 · effects off';host.querySelector('#compare-v19').setAttribute('aria-pressed',String(effects.comparison));}
 for(const [id,key] of [['embers-enabled','embers'],['heat-enabled','heat']])host.querySelector('#'+id).onchange=e=>{effects.apply({[key]:e.target.checked});reflect();save();};
 host.querySelector('#compare-v19').onclick=()=>{effects.compare(!effects.comparison);reflect();};host.querySelector('#reset-effects').onclick=()=>{effects.apply(defaults);effects.compare(false);reflect();save();};reflect();
}
