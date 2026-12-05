import * as THREE from 'three';
import { frameAt } from './shared/frame-sequence.js';
import { withCameraResolution, stopCameraSession, cameraErrorMessage } from './shared/camera-session.js';
import { TrackingHold } from './shared/tracking-hold.js';
import { trackingOptions } from './shared/tracking-options.js';

const $ = selector => document.querySelector(selector);
const stage = $('#stage');
const params = new URLSearchParams(location.search);
const publicBuild = document.documentElement.dataset.release === 'public';
const development = !publicBuild && (params.has('preview') || params.get('diagnostic') === '1');
const watch = publicBuild && params.has('watch');
const preview = watch || (development && params.has('preview'));
const trackingParams = new URLSearchParams(publicBuild ? '' : location.search);
if (!trackingParams.has('tracking')) trackingParams.set('tracking', 'smooth');
const tracking = trackingOptions(trackingParams);
const assets = './assets/';
const status = message => { $('#status').textContent = message; };
let cleanup;

function addSlice(positions, uvs, slice) {
  const left = (slice.l - .5) * slice.width;
  const right = (slice.r - .5) * slice.width;
  const top = slice.height / 2 - slice.z * .10;
  const bottom = top - slice.height;
  for (const [x, y, u, v] of [
    [left, bottom, slice.u0, 0], [right, bottom, slice.u1, 0], [right, top, slice.u1, 1],
    [left, bottom, slice.u0, 0], [right, top, slice.u1, 1], [left, top, slice.u0, 1],
  ]) {
    positions.push(x, y, slice.z);
    uvs.push(u, v);
  }
}

async function loadArtwork() {
  const response = await fetch(assets + 'scene.json');
  if (!response.ok) throw new Error('Prepare the Version 17 assets before opening the experience.');
  const data = await response.json();
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const video = document.createElement('video');
  let videoMap;
  if (video.canPlayType('video/mp4; codecs="avc1.64001f"')) {
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = 'auto';
    video.src = assets + 'background.mp4?rev=back-and-forth';
    videoMap = new THREE.VideoTexture(video);
    videoMap.colorSpace = THREE.SRGBColorSpace;
  }
  async function texture(file) {
    const map = await loader.loadAsync(assets + file);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }
  const batches = new Map();
  for (const slice of data.slices) {
    if (!batches.has(slice.image)) batches.set(slice.image, { positions: [], uvs: [] });
    const { positions, uvs } = batches.get(slice.image);
    addSlice(positions, uvs, slice);
  }
  await Promise.all([...batches].map(async ([file, { positions, uvs }]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const material = new THREE.MeshBasicMaterial({
      map: await texture(file), alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(geometry, material));
  }));

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(data.width * .996, .105),
    new THREE.MeshBasicMaterial({ color: 0x212121, side: THREE.DoubleSide, depthWrite: false }));
  ground.rotation.x = Math.atan2(1, -.1);
  ground.scale.y = Math.hypot(1, .1);
  ground.position.set(0, -data.height / 2 - .0545 * .10, .0545);
  ground.renderOrder = -1;
  group.add(ground);
  if (data.roads.length) {
    const vertices = [];
    for (const [[x0, z0], [x1, z1]] of data.roads) {
      const length = Math.hypot(x1 - x0, z1 - z0);
      if (length === 0) continue;
      const dx = (z1 - z0) * .00054 / length;
      const dz = (x0 - x1) * .00054 / length;
      for (const [x, z] of [
        [x0 + dx, z0 + dz], [x0 - dx, z0 - dz], [x1 + dx, z1 + dz],
        [x1 + dx, z1 + dz], [x0 - dx, z0 - dz], [x1 - dx, z1 - dz],
      ]) vertices.push(x, -data.height / 2 - z * .10, z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    const streets = new THREE.Mesh(geometry,
      new THREE.MeshBasicMaterial({ color: 0x393737, side: THREE.DoubleSide, depthWrite: false }));
    streets.renderOrder = -.5;
    group.add(streets);
  }

  const frames = new Map();
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(data.width, data.height),
    new THREE.MeshBasicMaterial({ map: await texture(data.frames[0]), depthWrite: false }));
  sky.renderOrder = -2;
  frames.set(0, { map: sky.material.map });
  group.add(sky);
  let displayed = 0;
  let frame = -1;
  let dropped = 0;
  let active = true;
  function playBackground() {
    if (videoMap) video.play().catch(() => { videoMap?.dispose(); videoMap = undefined; });
  }
  const lastFrame = data.frames.length - 1;
  const cycle = Math.max(1, lastFrame * 2);
  function sourceFrame(step) {
    const position = ((step % cycle) + cycle) % cycle;
    return Math.min(position, cycle - position);
  }
  function update(elapsed) {
    const step = frameAt(elapsed, data.fps, cycle);
    const next = sourceFrame(step);
    if (videoMap && !video.error) {
      if (!video.paused && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        sky.material.map = videoMap;
        displayed = sourceFrame(frameAt(video.currentTime * 1000, data.fps, cycle));
      }
      return { frame: next, displayed, dropped, width: data.width, background: 'video' };
    }
    if (next !== frame) {
      if (frame >= 0 && displayed !== frame) dropped++;
      frame = next;
      const wanted = new Set([displayed]);
      for (let offset = -2; offset <= 3; offset++) {
        wanted.add(sourceFrame(step + offset));
      }
      for (const [index, entry] of frames) {
        if (!wanted.has(index)) {
          entry.map?.dispose();
          frames.delete(index);
        }
      }
      for (const index of wanted) {
        if (frames.has(index)) continue;
        const entry = {};
        frames.set(index, entry);
        texture(data.frames[index]).then(map => {
          if (active && frames.get(index) === entry) entry.map = map;
          else map.dispose();
        }).catch(() => { if (frames.get(index) === entry) frames.delete(index); });
      }
    }
    for (let lag = 0; lag <= 2; lag++) {
      const index = sourceFrame(step - lag);
      if (index === displayed) break;
      const nextMap = frames.get(index)?.map;
      if (!nextMap) continue;
      sky.material.map = nextMap;
      displayed = index;
      break;
    }
    return { frame, displayed, dropped, width: data.width };
  }
  function dispose() {
    active = false;
    video.pause();
    video.removeAttribute('src');
    video.load();
    videoMap?.dispose();
    for (const entry of frames.values()) entry.map?.dispose();
    group.traverse(mesh => {
      mesh.geometry?.dispose();
      if (mesh !== sky) mesh.material?.map?.dispose();
      mesh.material?.dispose();
    });
  }
  return { group, update, dispose, playBackground, width: data.width };
}

async function start() {
  $('#start').disabled = true;
  status('Loading artwork…');
  let renderer, scene, camera, artwork, mindar, resize, hold, anchor;
  const posePosition = new THREE.Vector3();
  const poseRotation = new THREE.Quaternion();
  const poseScale = new THREE.Vector3();
  const displayedRotation = new THREE.Quaternion();
  let lastPoseTime = null;
  cleanup = () => {
    renderer?.setAnimationLoop(null);
    if (mindar) stopCameraSession(mindar);
    if (resize) window.removeEventListener('resize', resize);
    artwork?.dispose();
    renderer?.dispose();
    stage.replaceChildren();
    $('#stop').hidden = true;
    $('#controls').hidden = false;
    $('#start').disabled = false;
    cleanup = undefined;
  };
  try {
    if (preview) {
      artwork = await loadArtwork();
      stage.classList.add('preview');
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setClearColor(0x27292d);
      const fov = 2 * Math.atan(650 / (2 * 2800 * .7)) * 180 / Math.PI;
      camera = new THREE.PerspectiveCamera(fov, 1100 / 650, .01, 10);
      camera.position.z = .7;
      scene = new THREE.Scene();
      scene.add(artwork.group);
      stage.append(renderer.domElement);
      resize = () => renderer.setSize(stage.clientWidth, stage.clientHeight);
      window.addEventListener('resize', resize);
      resize();
      if (development) document.querySelector('#view').hidden = false;
      status(watch ? 'Playing without AR.' : 'Version 17 · 3D preview');
    } else {
      if (!(await fetch(assets + 'target.mind', { method: 'HEAD' })).ok) {
        throw new Error('The painting target has not been compiled. Use the 3D preview or compile the development target.');
      }
      if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires a secure origin.');
      const { MindARThree } = await import('./shared/vendor/mindar/mindar-image-three.prod.js');
      const Camera = withCameraResolution(MindARThree, tracking.camera === 'auto' ? '720' : tracking.camera);
      mindar = new Camera({
        container: stage, imageTargetSrc: assets + 'target.mind', maxTrack: 1,
        uiLoading: 'no', uiScanning: 'no', uiError: 'no', ...tracking.options,
      });
      ({ renderer, scene, camera } = mindar);
      anchor = mindar.addAnchor(0);
      hold = new TrackingHold();
      const presentation = new THREE.Group();
      presentation.matrixAutoUpdate = false;
      presentation.visible = false;
      scene.add(presentation);
      status('Starting camera…');
      const loading = loadArtwork().then(loaded => {
        artwork = loaded;
        artwork.update(0);
      });
      const results = await Promise.allSettled([loading, mindar.start().then(() => {
        status('Camera ready. Loading skyline…');
      })]);
      const failure = results.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
      artwork.group.scale.setScalar(1 / artwork.width);
      presentation.add(artwork.group);
      anchor.presentation = presentation;
      status('Aim your camera at the full painting.');
      $('#stop').hidden = false;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, preview ? 1.5 : 1));
    if (resize) resize();
    let started = null;
    artwork.update(0);
    if (preview) {
      renderer.render(scene, camera);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!cleanup) return;
      started = performance.now();
      artwork.playBackground();
    }
    let lastReport = 0;
    let visible = false;
    const diagnostics = development && params.get('diagnostic') === '1' ? $('#diagnostics') : null;
    if (diagnostics) diagnostics.hidden = false;
    renderer.setAnimationLoop(now => {
      if (!preview) {
        const valid = anchor.group.visible && !!mindar.controller?.trackingStates?.[0]?.isTracking;
        hold.update(valid, anchor.group.matrix, now);
        if (hold.state === 'tracked' || hold.state === 'recovering') {
          hold.matrix.decompose(posePosition, poseRotation, poseScale);
          if (lastPoseTime === null || !visible) displayedRotation.copy(poseRotation);
          else {
            const error = displayedRotation.angleTo(poseRotation);
            const motion = THREE.MathUtils.smoothstep(error, .025, .10);
            const response = THREE.MathUtils.lerp(190, 45, motion);
            displayedRotation.slerp(poseRotation, 1 - Math.exp(-Math.min(50, now - lastPoseTime) / response));
          }
          anchor.presentation.matrix.compose(posePosition, displayedRotation, poseScale);
          lastPoseTime = now;
        } else if (!hold.visible) {
          lastPoseTime = null;
        }
        anchor.presentation.matrixWorldNeedsUpdate = true;
        anchor.presentation.visible = hold.visible;
        if (visible !== hold.visible) status(hold.visible ? 'Painting found.' : 'Aim your camera at the full painting.');
        visible = hold.visible;
      }
      if (started === null && visible) {
        started = now;
        artwork.playBackground();
      }
      if (preview && development) artwork.group.rotation.y = Number(document.querySelector('#angle').value) * Math.PI / 180;
      const frame = artwork.update(started === null ? 0 : now - started);
      renderer.render(scene, camera);
      if (diagnostics && now - lastReport >= 250) {
        lastReport = now;
        diagnostics.textContent = JSON.stringify({
          ...frame, drawCalls: renderer.info.render.calls,
          camera: mindar ? [mindar.video?.videoWidth, mindar.video?.videoHeight] : null,
          tracking: hold?.snapshot(now),
        }, null, 2);
      }
    });
  } catch (error) {
    cleanup?.();
    status(error?.name === 'NotAllowedError' || error?.name === 'NotFoundError'
      ? cameraErrorMessage(error) : error?.message ?? String(error));
  }
}

$('#start').addEventListener('click', start);
$('#stop').addEventListener('click', () => { cleanup?.(); status('Camera stopped.'); });
window.addEventListener('pagehide', () => cleanup?.());
if (preview) {
  $('#start').hidden = true;
  if (watch) {
    const link = document.querySelector('a[href="?watch"]');
    link.href = './';
    link.textContent = 'Back to viewing options';
  }
  start();
}
