import * as THREE from 'three';

const { year } = document.querySelector('script[data-year]').dataset;
const status = document.querySelector('#status');
const stage = document.querySelector('#stage');
const playButton = document.querySelector('#play');

try {
  const build = new URL('./' + year + '/', import.meta.url);

  const { createSparkArtwork } = await import(new URL('shared/spark-artwork.js', build));
  const [artwork, target] = await Promise.all([
    createSparkArtwork(new URL('assets/', build), {
      targetWidth: 0.3, opacity: 0.821917808219178, textSize: 32, fps: 5,
    }),
    new THREE.TextureLoader().loadAsync(new URL('image-targets/tree_original.png', build).href),
  ]);
  target.colorSpace = THREE.SRGBColorSpace;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.setAttribute('aria-label', 'Animated Christmas Tree ' + year);
  renderer.domElement.setAttribute('role', 'img');
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  camera.position.z = 3;
  const height = target.image.height / target.image.width;
  const painting = new THREE.Mesh(
    new THREE.PlaneGeometry(1, height),
    new THREE.MeshBasicMaterial({ map: target, transparent: true }),
  );
  scene.add(painting, artwork.root);

  function render(now) {
    artwork.update(now);
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: viewportHeight } = stage;
    if (!width || !viewportHeight) return;
    const aspect = width / viewportHeight;
    const halfHeight = Math.max(height * 0.64, 0.57 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight + 0.08;
    camera.bottom = -halfHeight + 0.08;
    camera.updateProjectionMatrix();
    renderer.setSize(width, viewportHeight, false);
    renderer.render(scene, camera);
  }

  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function applyPlayback() {
    playButton.textContent = playing ? 'Pause animation' : 'Play animation';
    renderer.setAnimationLoop(playing ? render : null);
  }

  playButton.addEventListener('click', () => {
    playing = !playing;
    applyPlayback();
  });
  artwork.root.visible = false;
  new ResizeObserver(resize).observe(stage);
  resize();
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  artwork.root.visible = true;
  render(performance.now());
  applyPlayback();
  playButton.hidden = false;
  status.hidden = true;
} catch (error) {
  status.textContent = 'The animation could not load. You can still open the original target from the Christmas Tree page.';
  console.error(error);
}

