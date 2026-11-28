import {showVisitorState,visitorError,sceneReady} from './visitor-ui.js';
import {metrics,instrumentRenderer} from './metrics.js';
import {createTargetRouter} from './tracking.js';
const params = new URLSearchParams();
const localTest = location.hostname === '127.0.0.1' && location.search === '?test=1';
const trackingMode=params.get('tracking')||'original';
const worldMode=trackingMode==='world';
metrics.mark('camera-module-ready',{trackingMode});
const raw = params.get('raw') === '1';
const treeMode = raw ? null : 'full';
const showMarker = false;
const clean = treeMode === 'full' && !showMarker && params.get('diagnostic') !== '1';
const canvas = document.querySelector('#feed');
const start = document.querySelector('#start');
const resume = document.querySelector('#resume');
const panel = document.querySelector('#status');
const controls = document.querySelector('#controls');
const viewerMessage = document.querySelector('#viewer-message');
if (clean) {
  document.title = 'Fiery · Jeremiah Arting';
  panel.closest('details').hidden = true;
  document.querySelector('#switch').hidden = true;
}
const status = {
  Mode: raw ? 'Raw browser video' : treeMode ? 'Native XR8 Fiery · ' + treeMode : 'XR8 camera background only',
  Context: isSecureContext ? 'Secure' : 'Insecure',
  Engine: raw ? 'Bypassed' : 'Loading',
  Camera: 'Waiting for Start',
  Video: 'No frames yet',
  Render: 'Waiting',
  Errors: 'None',
};
const cameraStages = [];
const pageOpened = performance.now();
const report = (key, value) => {
  status[key] = value;
  if (key === 'Camera' && cameraStages.at(-1) !== value) {
    cameraStages.push(value);
    status['Camera stages'] = cameraStages.slice(-8).join(' → ');
  }
};
const fail = error => {report('Errors', error?.message || String(error)); visitorError(error,!!started);};
window.addEventListener('error', event => fail(event.error || event.message || event.target.src), true);
window.addEventListener('unhandledrejection', event => fail(event.reason));
let video, stream, started, initialized = false, rendered = 0, textures = 0, frames = 0;
let nativeHasVideo = false;
function observe(element) {
  if (!element || video === element) return;
  video = element;
  for (const name of ['loadedmetadata', 'playing', 'waiting', 'stalled', 'pause', 'error']) {
    element.addEventListener(name, () => {
      if (video === element) report('Last video event', element.error ? name + ': ' + element.error.message : name);
    });
  }
  const count = (_, metadata) => {
    if (video !== element) return;
    frames = metadata.presentedFrames;
    element.requestVideoFrameCallback(count);
  };
  element.requestVideoFrameCallback?.(count);
}
function drawDiagnostics() {
  if (!video && !raw) observe([...document.querySelectorAll('video')].find(v => v.srcObject === stream && stream));
  if (video) report('Video', `${video.videoWidth}×${video.videoHeight} · readyState ${video.readyState} · ${video.paused ? 'paused' : 'playing'} · ${video.currentTime.toFixed(2)} s · frames ${video.requestVideoFrameCallback ? frames : 'unsupported'}`);
  const track = stream?.getVideoTracks()[0];
  if (track) report('Track', `${track.readyState}${track.muted ? ' · muted' : ''}`);
  if (!raw && started) report('Render', `${textures} new textures · ${rendered} render callbacks · canvas ${canvas.width}×${canvas.height}`);
  const ready = raw ? video?.currentTime > 0 : rendered > 0 && textures > 0;
  const timedOut = started !== undefined && performance.now() - started >= 15000;
  resume.hidden = clean || raw || !video || nativeHasVideo || !timedOut;
  if (!raw && timedOut && !ready) {
    let stage = 'Camera acquisition';
    if (stream && !nativeHasVideo) stage = 'After acquisition, before hasVideo';
    if (nativeHasVideo) stage = textures ? 'After texture upload, before render' : 'After hasVideo, before first camera texture';
    report('Stall stage', stage);
  } else {
    delete status['Stall stage'];
  }
  if (started) report('Startup', ready ? 'First camera frames reached output' : performance.now() - started >= 15000 ? 'Stalled after 15 seconds' : 'Starting…');
  if (!raw && !started && start.disabled && performance.now() - pageOpened > 15000) {
    report('Startup', 'Still loading engine or scene assets. Check Engine and Errors.');
  }
  if (status.Camera.startsWith('failed') && status.Errors === 'None') {
    fail(new Error(status.Camera));
  } else if (status.Errors === 'None') {
    showVisitorState(started === undefined ? 'loading' :
      status.Target === 'Fiery acquired' ? 'tracked' :
      status.Target === 'Fiery lost' ? 'lost' :
      ready ? 'scan' : timedOut ? 'slow-camera' : 'camera');
  }
}
setInterval(drawDiagnostics, 250);
drawDiagnostics();
resume.onclick = async () => {
  const element = video;
  if (!element || nativeHasVideo) return;
  resume.disabled = true;
  // Keep XR8's stream and element. Match the raw preview's media settings.
  element.muted = true;
  element.playsInline = true;
  Object.assign(element.style, {
    display: 'block', position: 'fixed', width: '2px', height: '2px',
    left: '0', top: '0', opacity: '0.01', pointerEvents: 'none',
  });
  report('Playback probe', 'Calling play() on XR8 video');
  try {
    await element.play();
    report('Playback probe', 'play() resolved');
  } catch (error) {
    report('Playback probe', `${error.name}: ${error.message}`);
  } finally {
    resume.disabled = false;
  }
};
if (raw) {
  const link = document.querySelector('#switch');
  link.href = './';
  link.textContent = 'XR8 camera comparison';
  start.disabled = false;
} else {
  window.addEventListener('xrloaded', () => {
    report('Engine', 'XR8 loaded · GL renderer available');
    if (!treeMode) start.disabled = false;
    else prepareTree().then(module => {
      treeModule = module;
      metrics.mark('engine-scene-ready');
      sceneReady();
    }).catch(fail);
  }, {once: true});
  const script = document.createElement('script');
  script.src = './external/xr/xr.js';
  if (treeMode) script.dataset.preloadChunks = 'slam';
  script.onerror = () => fail('XR8 script failed to load');
  document.head.append(script);
}
let treeModule;
async function prepareTree() {
  const studio = new URL('./', location.href);
  const response = await fetch(new URL('image-targets/fiery.json', studio));
  if (!response.ok) throw new Error('Target manifest HTTP ' + response.status);
  const target = await response.json();
  const experiment=await (await fetch('./image-targets/experimental.json')).json();
  const targets=trackingMode==='regions'?experiment.targets:trackingMode==='canonical'?[experiment.targets[0]]:[target];
  for(const item of targets)item.imagePath=new URL(item.imagePath,studio).href;
  target.imagePath = new URL(target.imagePath, studio).href;
  XR8.XrController.configure({ disableWorldTracking: !worldMode, imageTargetData: targets });
  report('Target', 'Fiery configured; waiting for camera');
  let draw = () => {};
  let place = () => {};
  let hide = () => {};
  if (treeMode === 'full' || treeMode === 'marker') {
    const [THREE, {createSparkArtwork}] = await Promise.all([
      import('three'), import('./comparison-artwork.js'),
    ]);
    const art = treeMode === 'full' ? await createSparkArtwork(new URL('./assets/', location.href), {
      
    }) : null;
    const overlay = new THREE.WebGLRenderer({alpha: true, antialias: false, powerPreference:'high-performance'});
    const renderMetrics=instrumentRenderer(overlay);
    overlay.setPixelRatio(Math.min(devicePixelRatio, Number(params.get('dpr'))===2?2:1.5));
    overlay.setSize(innerWidth, innerHeight);
    Object.assign(overlay.domElement.style, {pointerEvents: 'none', zIndex: '2'});
    canvas.after(overlay.domElement);
    overlay.domElement.addEventListener('webglcontextlost', () => fail('Artwork WebGL context lost'));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const anchor = new THREE.Group();
    anchor.visible = false;
    if (art) anchor.add(art.root);
    if (localTest) window.__fieryArt = {art, overlay, scene, camera, anchor};
    if (showMarker) {
      const marker = new THREE.Mesh(
        new THREE.BoxGeometry(.3, .3, .12),
        new THREE.MeshBasicMaterial({color: 0xff00ff, depthTest: false, depthWrite: false}),
      );
      marker.position.z = .075;
      marker.renderOrder = 1000;
      anchor.add(marker);
    }
    scene.add(anchor);
    const warmedTextures=new Set();
    window.fieryGpuWarmup=()=>{
      if(!art||warmedTextures.has(art.texture))return;
      const warmScene=new THREE.Scene(),warmCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
      warmCamera.position.z=1;
      const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),art.mesh.material),target=new THREE.WebGLRenderTarget(16,16);
      warmScene.add(quad);art.texture.needsUpdate=true;
      warmScene.add(art.effects.warmup());
      overlay.setRenderTarget(target);overlay.render(warmScene,warmCamera);overlay.setRenderTarget(null);
      target.dispose();quad.geometry.dispose();warmedTextures.add(art.texture);metrics.mark('gpu-warmup');
    };
    let objects = 0;
    anchor.traverse(object => { if (object.isMesh) objects++; });
    let draws = 0, poses = 0, lastSceneReport = -Infinity;
    const ndc = new THREE.Vector3();
    let projectionReady = false;
    place = detail => {
      const p = detail.position, q = detail.rotation;
      // XR8 emits normalized geometry dimensions separately from detected scale.
      const width = detail.scale * (detail.scaledWidth ?? (769 / 1024));
      if (![p?.x, p?.y, p?.z, q?.x, q?.y, q?.z, q?.w, width].every(Number.isFinite) || width <= 0) {
        report('Pose', 'Invalid XR8 position, rotation or scale');
        anchor.visible = false;
        return;
      }
      anchor.position.copy(p);
      anchor.quaternion.copy(q).normalize();
      anchor.scale.setScalar(width);
      anchor.visible = true;
      poses++;
      report('Pose', `${poses} valid · xyz ${[p.x,p.y,p.z].map(v => v.toFixed(3)).join(', ')} · scale ${detail.scale} × width ${detail.scaledWidth ?? 'default'} = ${width.toFixed(3)}`);
    };
    hide = () => { anchor.visible = false; };
    let worldHoldUntil=0,worldNormal=false;
    const router=createTargetRouter(trackingMode==='regions'?experiment.crops:{fiery:{left:0,top:0,width:769,height:1024}},place,()=>{if(worldMode&&worldNormal)worldHoldUntil=performance.now()+1500;else hide();},(name,data)=>metrics.event(name,data));
    window.fieryTracking={mode:trackingMode,router,found:detail=>{worldHoldUntil=0;router.update(detail);},lost:detail=>router.lost(detail)};
    draw = reality => {
      worldNormal=reality?.trackingStatus==='NORMAL';
      if(worldMode&&worldHoldUntil&&(!worldNormal||performance.now()>worldHoldUntil)){hide();worldHoldUntil=0;}
      const matrix = reality?.intrinsics;
      if (matrix?.length === 16 && Array.from(matrix).every(Number.isFinite) && reality.position && reality.rotation) {
        camera.projectionMatrix.fromArray(reality.intrinsics);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        camera.position.copy(reality.position);
        camera.quaternion.copy(reality.rotation);
        if (!projectionReady) {
          const [, , , , , , , , , , depth, , , , offset] = reality.intrinsics;
          report('Projection', `XR8 intrinsics · near ${(offset / (depth - 1)).toPrecision(3)} · far ${(offset / (depth + 1)).toPrecision(3)}`);
        }
        projectionReady = true;
      } else if (reality && !projectionReady) {
        report('Projection', `XR8 result without usable projection · ${matrix?.length ?? 0} entries · ${Array.from(matrix || []).filter(Number.isFinite).length} finite`);
      }
      if (projectionReady) {
        const now = performance.now();
        art?.update(now,anchor.visible);
        const finishRender=renderMetrics.begin();
        overlay.render(scene, camera);finishRender();
        draws++;
        if (now - lastSceneReport > 500) {
          lastSceneReport = now;
          ndc.copy(anchor.position).project(camera);
          const inFront = ndc.z >= -1 && ndc.z <= 1;
          report('Scene', `${anchor.visible ? 'Visible' : 'Hidden'} · ${objects} meshes · ${draws} frames · ${overlay.info.render.calls} draw calls`);
          if (anchor.visible) report('Clip', `Center NDC ${ndc.toArray().map(v => v.toFixed(2)).join(', ')} · ${inFront && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 ? 'inside' : 'outside'} clip bounds`);
          else delete status.Clip;
        }
      }
    };
    window.addEventListener('resize', () => overlay.setSize(innerWidth, innerHeight));
    report('Artwork', 'Fiery v18 / v19 · shared aligned plane');
    report('Projection', 'Waiting for XR8 camera intrinsics');
  }
  let latestReality;
  const pipeline = {
    name: 'fiery-v18-native',
    onStart: () => {
      if (treeMode === 'target') return;
      XR8.XrController.updateCameraProjectionMatrix({
        cam: {pixelRectWidth: canvas.width, pixelRectHeight: canvas.height, nearClipPlane: .01, farClipPlane: 1000},
      });
    },
    onUpdate: ({processCpuResult}) => {
      const reality = processCpuResult?.reality;
      if (reality) latestReality = reality;
    },
    onRender: () => draw(window.__fieryPipeline && window.__fieryReality || latestReality),
    listeners: [
      {event: 'reality.imagescanning', process: () => report('Target', 'Scanning for Fiery')},
      {event: 'reality.imagefound', process: ({detail}) => {
        metrics.event('found',{target:detail.name});
        window.fieryTracking.found(detail);
        if(window.fieryTracking.router.active)report('Target', 'Fiery acquired');
      }},
      {event: 'reality.imageupdated', process: ({detail}) => { window.fieryTracking.found(detail); }},
      {event: 'reality.imagelost', process: ({detail}) => {
        metrics.event('lost',{target:detail.name});
        window.fieryTracking.lost(detail);
        if(!window.fieryTracking.router.active)report('Target', 'Fiery lost');
      }},
    ],
  };
  if (localTest) window.__fieryPipeline = pipeline;
  return pipeline;
}
start.onclick = async () => {
  start.disabled = true;
  started = performance.now();
  try {
    if (raw) {
      report('Camera', 'requesting');
      stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}}, audio: false});
      report('Camera', 'hasStream');
      const element = document.createElement('video');
      element.className = 'raw';
      element.muted = true;
      element.playsInline = true;
      document.body.append(element);
      observe(element);
      element.srcObject = stream;
      await element.play();
      report('Camera', 'hasVideo');
    } else {
      await window.fieryMedia.start();
      metrics.mark('animation-visible');
      canvas.hidden = false;
      canvas.width = Math.round(innerWidth * devicePixelRatio);
      canvas.height = Math.round(innerHeight * devicePixelRatio);
      canvas.addEventListener('webglcontextlost', () => fail('WebGL context lost'));
      XR8.addCameraPipelineModules([
        XR8.GlTextureRenderer.pipelineModule(),
        ...(treeModule ? [XR8.XrController.pipelineModule(), treeModule] : []),
        {
          name: 'camera-check',
          onInitialize: ({GLctx}) => {
            initialized = true;
            report('WebGL', GLctx ? GLctx.getParameter(GLctx.VERSION) : 'Initialization callback reached');
          },
          onStart: () => report('Engine', initialized ? 'Pipeline started · GL initialized' : 'Pipeline started'),
          onCameraStatusChange: event => {
            if (event.stream) stream = event.stream;
            if (event.status === 'hasVideo') nativeHasVideo = true;
            if(event.status==='hasVideo'){metrics.mark('camera-has-video');metrics.cameraSettings=stream?.getVideoTracks()[0]?.getSettings();}
            observe(event.video);
            report('Camera', event.status + (event.reason ? ': ' + event.reason : ''));
          },
          onProcessGpu: ({frameStartResult}) => {
            if (frameStartResult?.cameraTexture && !frameStartResult.repeatFrame) textures++;
          },
          onRender: () => { rendered++; },
          onException: fail,
        },
      ]);
      await XR8.run({canvas, allowedDevices: worldMode?XR8.XrConfig.device().MOBILE_AND_HEADSETS:XR8.XrConfig.device().ANY, cameraConfig: {direction: XR8.XrConfig.camera().BACK}});
      window.fieryRunning=true;metrics.mark('camera-running');
      document.querySelector('#loading').hidden=true;
    }
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    started = undefined; start.disabled = false;
    fail(error);
  }
};
window.addEventListener('pagehide', () => {
  stream?.getTracks().forEach(track => track.stop());
  window.fieryMedia?.video.pause();
  if (!raw && started) window.XR8?.stop();
});
