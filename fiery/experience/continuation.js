import * as THREE from 'three';
import { limits } from './effect-settings.js';

export async function loadContinuation() {
  const [response, atlas] = await Promise.all([
    fetch('./assets/ember-tracks.json'),
    new THREE.TextureLoader().loadAsync('./assets/ember-atlas.png'),
  ]);
  if (!response.ok) throw Error('Ember trajectory data could not load');
  const tracks = await response.json();
  if (!Array.isArray(tracks) || tracks.length < 8) throw Error('Missing ember trajectories');
  atlas.flipY = false;
  atlas.generateMipmaps = false;
  atlas.minFilter = THREE.LinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.needsUpdate = true;
  return { tracks, atlas };
}

export function createContinuation(data, uniforms, width, height) {
  const {tracks,atlas}=data;
  const geometry=new THREE.InstancedBufferGeometry();
  const quad=new THREE.PlaneGeometry(1,1);
  geometry.copy(quad);
  quad.dispose();
  const events=[], motion=[], sprites=[], changes=[];
  for(let i=0;i<limits.quantity[1];i++){
    const index=i%tracks.length;
    const track=tracks[index];
    const variation=i>=tracks.length;
    const seed=((i*0.61803398875)+.17)%1;
    // Original observations take priority. Only extra slider slots reuse motifs.
    const offset=variation?(seed-.5)*.13:0;
    events.push(track.frame/25+1/25+offset,track.x/384,1-track.y/512,seed);
    motion.push(track.vx*25/384,-track.vy*25/512,
      Math.min(.85,Math.max(.25,track.strengths.at(-1)/track.peak)),track.remainingRed/255);
    sprites.push(index%16,Math.floor(index/16),variation?.88:1);
    const strengths=track.strengths;
    const mean=strengths.reduce((a,b)=>a+b,0)/strengths.length;
    const flicker=Math.min(.23,Math.max(.04,(Math.max(...strengths)-Math.min(...strengths))/(4*mean)));
    changes.push(THREE.MathUtils.clamp(track.ax*625/384,-.24,.24),
      THREE.MathUtils.clamp(-track.ay*625/512,-.24,.24),flicker);
  }
  for(const [name,values,size] of [['aEvent',events,4],['aMotion',motion,4],['aSprite',sprites,3],['aChange',changes,3]]){
    geometry.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(values),size));
  }
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
    blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    uniforms:{...uniforms,uAtlas:{value:atlas},uVideoTime:{value:0},uSourcePixel:{value:new THREE.Vector2(width/384,height/512)}},
    vertexShader:`
      attribute vec4 aEvent,aMotion;
      attribute vec3 aSprite,aChange;
      uniform float uVideoTime,uSize,uSpeed,uLifetime,uDepth,uFront;
      uniform vec2 uPlane,uSourcePixel;
      varying vec2 vAtlas;
      varying float vOpacity;
      void main(){
        float elapsed=mod(uVideoTime-aEvent.x+7.44,7.44);
        float seed=aEvent.w;
        float life=min(7.12,uLifetime*mix(.82,1.18,seed));
        float age=elapsed/life;
        if(age>=1.0){gl_Position=vec4(2.,2.,2.,1.);vOpacity=0.;vAtlas=vec2(0.);return;}
        float handoff=.18+.26*aMotion.w;
        // Match initial screen motion, then let the faster streaks decelerate into a drift.
        float travel=elapsed/(1.+elapsed*.62);
        float speed=mix(1.,uSpeed,smoothstep(0.,.55,elapsed));
        vec2 velocity=aMotion.xy;
        vec2 uv=aEvent.yz+velocity*(.04+travel*speed);
        float measuredTime=min(elapsed,.16);
        uv+=aChange.xy*(.5*measuredTime*measuredTime);
        float peel=smoothstep(.03,.75,elapsed);
        uv+=peel*vec2(sin(elapsed*2.+seed*11.)*.013*age,elapsed*.075*uSpeed);
        float z=uFront+.0005+uDepth*peel*(.35+age*.65)*mix(.75,1.2,seed);
        vec3 center=vec3((uv-.5)*uPlane,z);
        float spin=(seed-.5)*elapsed*1.25;
        mat2 rotation=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
        vec2 corners=rotation*(position.xy*uSourcePixel*16.*uSize*aSprite.z);
        // At launch the sprite lies in the artwork plane. Ease to a camera-facing sprite in space.
        vec4 inPlane=modelViewMatrix*vec4(center+vec3(corners,0.),1.);
        vec4 inSpace=modelViewMatrix*vec4(center,1.);
        inSpace.xy+=corners*length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*mix(inPlane,inSpace,peel);
        vec2 texel=clamp(vec2(position.x+.5,.5-position.y)*16.,vec2(.5),vec2(15.5));
        vAtlas=(aSprite.xy*16.+texel)/256.;
        float flicker=1.-aChange.z+aChange.z*(.7*sin(elapsed*17.+seed*47.)+.3*sin(elapsed*27.+seed*19.));
        vOpacity=smoothstep(0.,handoff,elapsed)*(1.-smoothstep(.39,1.,age))*flicker*mix(aMotion.z,1.,peel);
      }`,
    fragmentShader:`
      uniform sampler2D uAtlas;
      uniform float uBrightness;
      varying vec2 vAtlas;
      varying float vOpacity;
      void main(){
        vec4 ember=texture2D(uAtlas,vAtlas);
        float opacity=ember.a*vOpacity*uBrightness;
        if(opacity<.007) discard;
        gl_FragColor=vec4(ember.rgb,min(opacity,1.));
      }`,
  });
  return {geometry,material};
}
