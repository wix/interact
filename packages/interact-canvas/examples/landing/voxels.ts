import * as THREE from 'three';
import type { CanvasEffect, SceneValues } from '../../src';

const VERTEX_SHADER = `
attribute vec2 instanceUv;
attribute float instanceSeed;
uniform float time;
uniform float explode;
varying vec2 vUv;
varying float vShade;

void main() {
  vUv = instanceUv;
  vec4 world = instanceMatrix * vec4(position, 1.0);
  float wave = sin(world.x * 1.1 + time * 1.8) * cos(world.y * 1.3 + time * 1.4);
  float scatter = explode;
  world.z += wave * 0.3 + scatter * (instanceSeed - 0.35) * 16.0;
  world.xy *= 1.0 + scatter * instanceSeed * 0.8;
  vShade = 0.62 + 0.38 * max(dot(normalize(normalMatrix * normal), normalize(vec3(0.4, 0.6, 1.0))), 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * world;
}`;

const FRAGMENT_SHADER = `
uniform sampler2D map;
varying vec2 vUv;
varying float vShade;

void main() {
  gl_FragColor = vec4(texture2D(map, vUv).rgb * vShade, 1.0);
}`;

const waitForVideo = (video: HTMLVideoElement) =>
  video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
    ? Promise.resolve()
    : new Promise((resolve) => video.addEventListener('loadeddata', resolve, { once: true }));

export const voxels: CanvasEffect<'webgl2'> = {
  type: 'webgl2',
  attributes: { antialias: true },
  async setup(gl, { params, root }) {
    const video = root.querySelector<HTMLVideoElement>(params.source as string)!;
    await waitForVideo(video);

    const canvas = gl.canvas as HTMLCanvasElement;
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
    renderer.resetState();
    renderer.setSize(canvas.width, canvas.height, false);
    renderer.setClearColor(0x05060a);

    const columns = (params.columns as number) ?? 64;
    const rows = Math.round(columns / (canvas.width / canvas.height));
    const size = 0.16;
    const count = columns * rows;
    const geometry = new THREE.BoxGeometry(size * 0.86, size * 0.86, size * 0.86);
    const uvs = new Float32Array(count * 2);
    const seeds = new Float32Array(count);
    const texture = new THREE.VideoTexture(video);
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, time: { value: 0 }, explode: { value: 0 } },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
    });
    const wall = new THREE.InstancedMesh(geometry, material, count);
    const matrix = new THREE.Matrix4();

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const index = row * columns + column;
        matrix.makeTranslation(
          (column - columns / 2 + 0.5) * size,
          (row - rows / 2 + 0.5) * size,
          0,
        );
        wall.setMatrixAt(index, matrix);
        uvs.set([(column + 0.5) / columns, (row + 0.5) / rows], index * 2);
        seeds[index] = Math.random();
      }
    }
    geometry.setAttribute('instanceUv', new THREE.InstancedBufferAttribute(uvs, 2));
    geometry.setAttribute('instanceSeed', new THREE.InstancedBufferAttribute(seeds, 1));

    const scene = new THREE.Scene();
    scene.add(wall);
    const camera = new THREE.PerspectiveCamera(32, canvas.width / canvas.height, 0.1, 100);
    camera.position.z = (rows * size) / 2 / Math.tan(THREE.MathUtils.degToRad(16)) + 0.4;

    const setters: Record<string, (value: number) => void> = {
      time: (value) => (material.uniforms.time.value = value),
      explode: (value) => (material.uniforms.explode.value = value),
      tiltX: (value) => (wall.rotation.x = value),
      tiltY: (value) => (wall.rotation.y = value),
    };

    return {
      render(values: SceneValues) {
        Object.entries(values).forEach(([name, value]) => setters[name]?.(value));
        renderer.render(scene, camera);
      },
      destroy() {
        geometry.dispose();
        material.dispose();
        texture.dispose();
        renderer.dispose();
      },
    };
  },
};
