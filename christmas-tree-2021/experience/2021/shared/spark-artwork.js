import * as THREE from 'three';

import { frameAt } from './frame-sequence.js';

export function findNodes(node, predicate) {
  return [...(predicate(node) ? [node] : []), ...(node.children || []).flatMap(child => findNodes(child, predicate))];
}

export function applySparkTransform(object, { x, y, z, rx, ry, rz, sx, sy, sz }) {
  object.position.set(x, y, z);
  object.rotation.set(rx, ry, rz);
  object.scale.set(sx, sy, sz);
}

function textGeometry(font, text, size, depth) {
  // OpenType supplies glyph positions/kerning. Flip its screen-space Y for Three.
  const path = new THREE.ShapePath();
  for (const c of font.getPath(text, 0, 0, size).commands) {
    if (c.type === 'M') path.moveTo(c.x, -c.y);
    else if (c.type === 'L') path.lineTo(c.x, -c.y);
    else if (c.type === 'Q') path.quadraticCurveTo(c.x1, -c.y1, c.x, -c.y);
    else if (c.type === 'C') path.bezierCurveTo(c.x1, -c.y1, c.x2, -c.y2, c.x, -c.y);
    else if (c.type === 'Z') path.currentPath.closePath();
  }
  return new THREE.ExtrudeGeometry(path.toShapes(), { depth, bevelEnabled: false, steps: 1, curveSegments: 8 });
}

async function checkedFetch(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
  return response;
}

export async function createSparkArtwork(base, config) {
  const loader = new THREE.TextureLoader();
  const [document, letteringAsset, ...textures] = await Promise.all([
    checkedFetch(new URL('spark-scene.json', base)).then(r => r.json()),
    checkedFetch(new URL('lettering.gltf', base)).then(r => r.json()),
    ...['decorations.png', 'frame-1.png', 'frame-2.png', 'red.png', 'darkred.png'].map(name => loader.loadAsync(new URL(name, base).href)),
  ]);
  for (const texture of textures) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
  }
  const root = new THREE.Group();
  root.name = 'Spark artwork in target-width units';
  root.scale.setScalar(1 / config.targetWidth);
  const decorationNode = findNodes(document, n => n.modelName === 'plane' && n.name === 'decurations')[0];
  const lightsNode = findNodes(document, n => n.modelName === 'plane' && n.name === 'lights')[0];
  const letteringNode = findNodes(document, n => n.modelName === 'text_extrusion_model')[0];
  if (!decorationNode || !lightsNode || !letteringNode) throw new Error('Expected Spark scene nodes are missing.');
  const makePlane = (node, map, opacity) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(node.textureWidth, node.textureHeight),
      new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }),
    );
    mesh.name = node.name;
    applySparkTransform(mesh, node.transform);
    return mesh;
  };
  const decorations = makePlane(decorationNode, textures[0], 1);
  const lights = makePlane(lightsNode, textures[1], config.opacity);
  decorations.renderOrder = 1;
  lights.renderOrder = 2;
  decorations.add(lights); // Retain inherited XY scale and local Z offset.
  root.add(decorations);

  const geometry = new THREE.BufferGeometry();
  const raw = Uint8Array.from(atob(letteringAsset.buffers[0].uri.split(',')[1]), c => c.charCodeAt(0));
  const positions = [], normals = [];
  for (const primitive of letteringAsset.meshes[0].primitives) {
    const append = (attribute, destination) => {
      const accessor = letteringAsset.accessors[primitive.attributes[attribute]];
      const view = letteringAsset.bufferViews[accessor.bufferView];
      const values = new Float32Array(raw.buffer, view.byteOffset, accessor.count * 3);
      for (const value of values) destination.push(value);
    };
    const offset = positions.length / 3;
    append('POSITION', positions);
    append('NORMAL', normals);
    geometry.addGroup(offset, positions.length / 3 - offset, primitive.material);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  // Both original lettering maps are solid color.
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(positions.length / 3 * 2).fill(.5), 2));
  const lettering = new THREE.Mesh(
    geometry,
    [new THREE.MeshPhongMaterial({ map: textures[3], shininess: 1 }), new THREE.MeshPhongMaterial({ map: textures[4], shininess: 1 })],
  );
  lettering.name = letteringNode.name;
  applySparkTransform(lettering, letteringNode.transform);
  root.add(lettering);
  const ambient = findNodes(document, n => n.modelName === 'ambient_light_source_model')[0];
  const directional = findNodes(document, n => n.modelName === 'directional_light_source_model')[0];
  root.add(new THREE.AmbientLight(0xffffff, ambient.intensity));
  const light = new THREE.DirectionalLight(0xffffff, directional.intensity);
  // Source light local -Z direction, converted to Three's position-to-target form.
  const towardSource = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(directional.transform.rx, directional.transform.ry, directional.transform.rz));
  light.position.copy(towardSource);
  root.add(light, light.target);
  const startFrame = Math.floor(Math.random() * 2);
  const epoch = performance.now();
  let currentFrame = -1;
  return {
    root,
    update(now) {
      const frame = frameAt(now - epoch, config.fps, 2, startFrame);
      if (frame !== currentFrame) { lights.material.map = textures[1 + frame]; currentFrame = frame; }
      return frame;
    },
    dispose() {
      root.traverse(object => { object.geometry?.dispose(); if (object.material) for (const material of [].concat(object.material)) material.dispose(); });
      textures.forEach(texture => texture.dispose());
    },
    stats: { font: 'Baked original lettering', text: letteringNode.text, vertices: lettering.geometry.attributes.position.count },
  };
}
