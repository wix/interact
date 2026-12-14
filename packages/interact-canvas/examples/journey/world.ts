import * as THREE from 'three';
import type { CanvasEffect, SceneValues } from '../../src';

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const smooth = (t: number) => t * t * (3 - 2 * t);

const valueNoise = (x: number, y: number) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};

const fbm = (x: number, y: number) => {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let octave = 0; octave < 5; octave++) {
    value += amplitude * valueNoise(x * frequency, y * frequency);
    frequency *= 2;
    amplitude *= 0.5;
  }
  return value;
};

const bump = (x: number, z: number, cx: number, cz: number, radius: number) =>
  Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * radius * radius));

export const LANDMARKS = {
  grove: new THREE.Vector3(-95, 0, 40),
  lake: new THREE.Vector3(70, 0, 15),
  observatory: new THREE.Vector3(115, 0, -95),
  summit: new THREE.Vector3(-30, 0, -205),
};

const terrainHeight = (x: number, z: number) => {
  let height = (fbm(x * 0.007 + 3.1, z * 0.007 + 7.7) - 0.42) * 70;
  height += 120 * bump(x, z, LANDMARKS.summit.x, LANDMARKS.summit.z, 60);
  height += 26 * bump(x, z, LANDMARKS.observatory.x, LANDMARKS.observatory.z, 28);
  height -= 34 * bump(x, z, LANDMARKS.lake.x, LANDMARKS.lake.z, 48);
  const grove = bump(x, z, LANDMARKS.grove.x, LANDMARKS.grove.z, 34);
  return height * (1 - grove) + 7 * grove;
};

const TERRAIN_COLORS: [number, InstanceType<typeof THREE.Color>][] = [
  [-100, new THREE.Color(0.32, 0.29, 0.22)],
  [1.5, new THREE.Color(0.78, 0.7, 0.5)],
  [14, new THREE.Color(0.27, 0.44, 0.21)],
  [42, new THREE.Color(0.17, 0.31, 0.17)],
  [78, new THREE.Color(0.43, 0.41, 0.39)],
  [105, new THREE.Color(0.93, 0.94, 0.97)],
];

const terrainColor = (height: number, target: InstanceType<typeof THREE.Color>) => {
  let color = TERRAIN_COLORS[0][1];
  for (const [threshold, candidate] of TERRAIN_COLORS) {
    if (height >= threshold) {
      color = candidate;
    }
  }
  return target.copy(color).offsetHSL(0, 0, (hash(height, height * 3.1) - 0.5) * 0.04);
};

type Station = {
  position: InstanceType<typeof THREE.Vector3>;
  target: InstanceType<typeof THREE.Vector3>;
  shift: number;
};

const createStations = (): Station[] => {
  const lift = (point: InstanceType<typeof THREE.Vector3>, height: number) =>
    new THREE.Vector3(point.x, terrainHeight(point.x, point.z) + height, point.z);
  return [
    { position: new THREE.Vector3(10, 95, 250), target: new THREE.Vector3(0, 10, 0), shift: 0 },
    {
      position: lift(new THREE.Vector3(-50, 0, 98), 16),
      target: lift(LANDMARKS.grove, 10),
      shift: 0.32,
    },
    {
      position: new THREE.Vector3(18, 9, 78),
      target: new THREE.Vector3(LANDMARKS.lake.x, 6, LANDMARKS.lake.z),
      shift: -0.32,
    },
    {
      position: lift(new THREE.Vector3(62, 0, -36), 26),
      target: lift(LANDMARKS.observatory, 26),
      shift: 0.32,
    },
    {
      position: lift(new THREE.Vector3(-30, 0, -188), 26),
      target: new THREE.Vector3(-50, 105, -520),
      shift: -0.28,
    },
  ];
};

const SKY_VERTEX = `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAGMENT = `
uniform float dusk;
uniform float time;
varying vec3 vDirection;

float starHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  float altitude = clamp(vDirection.y, -0.2, 1.0);
  vec3 dayHorizon = vec3(1.0, 0.56, 0.36);
  vec3 dayZenith = vec3(0.24, 0.32, 0.58);
  vec3 nightHorizon = vec3(0.09, 0.12, 0.22);
  vec3 nightZenith = vec3(0.01, 0.015, 0.05);
  vec3 horizon = mix(dayHorizon, nightHorizon, dusk);
  vec3 zenith = mix(dayZenith, nightZenith, dusk);
  vec3 color = mix(horizon, zenith, pow(max(altitude, 0.0), 0.55));
  vec3 sunDirection = normalize(vec3(0.3, mix(0.08, -0.25, dusk), -1.0));
  float sun = pow(max(dot(vDirection, sunDirection), 0.0), 220.0);
  float halo = pow(max(dot(vDirection, sunDirection), 0.0), 8.0);
  color += vec3(1.0, 0.75, 0.45) * (sun * 2.5 + halo * 0.35) * (1.0 - dusk);
  vec3 cell = floor(vDirection * 260.0);
  float star = step(0.9965, starHash(cell));
  float twinkle = 0.6 + 0.4 * sin(time * 3.0 + starHash(cell + 7.0) * 40.0);
  color += vec3(star * twinkle) * smoothstep(0.35, 1.0, dusk) * smoothstep(0.02, 0.2, altitude);
  gl_FragColor = vec4(color, 1.0);
}`;

const WATER_VERTEX = `
varying vec3 vWorld;
varying float vDistance;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 view = viewMatrix * world;
  vDistance = -view.z;
  gl_Position = projectionMatrix * view;
}`;

const WATER_FRAGMENT = `
uniform float time;
uniform float dusk;
uniform vec3 fogColor;
uniform float lanterns;
varying vec3 vWorld;
varying float vDistance;

void main() {
  vec2 p = vWorld.xz;
  vec3 normal = normalize(vec3(
    sin(p.x * 0.11 + time * 1.3) * 0.12 + sin(p.y * 0.23 - time * 0.9) * 0.06,
    1.0,
    cos(p.y * 0.13 + time * 1.1) * 0.12 + cos(p.x * 0.19 + time * 0.7) * 0.06
  ));
  vec3 view = normalize(cameraPosition - vWorld);
  float fresnel = pow(1.0 - max(dot(normal, view), 0.0), 3.0);
  vec3 deep = mix(vec3(0.03, 0.18, 0.24), vec3(0.01, 0.04, 0.09), dusk);
  vec3 sky = mix(vec3(1.0, 0.62, 0.42), vec3(0.12, 0.16, 0.3), dusk);
  vec3 sunDirection = normalize(vec3(0.3, mix(0.25, 0.05, dusk), -1.0));
  float specular = pow(max(dot(reflect(-sunDirection, normal), view), 0.0), 120.0) * (1.0 - dusk);
  vec3 color = mix(deep, sky, fresnel) + specular * vec3(1.0, 0.8, 0.6);
  color += vec3(1.0, 0.6, 0.25) * lanterns * 0.08 * (1.0 - fresnel);
  float fog = smoothstep(180.0, 760.0, vDistance);
  gl_FragColor = vec4(mix(color, fogColor, fog), 0.9);
}`;

const POINTS_VERTEX = `
attribute float seed;
uniform float time;
uniform float rise;
uniform float size;
varying float vSeed;
varying float vAlpha;
void main() {
  vSeed = seed;
  vec3 p = position;
  p.y += rise * (6.0 + seed * 34.0) + sin(time * 1.4 + seed * 18.0) * 0.8;
  p.x += sin(time * 0.6 + seed * 9.0) * 1.2 * (0.3 + rise);
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vAlpha = 0.55 + 0.45 * sin(time * 2.3 + seed * 30.0);
  gl_PointSize = size * (0.6 + seed) * (300.0 / -view.z);
  gl_Position = projectionMatrix * view;
}`;

const POINTS_FRAGMENT = `
uniform vec3 color;
uniform float opacity;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float glow = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(color * (0.6 + glow), glow * vAlpha * opacity);
}`;

const AURORA_VERTEX = `
uniform float time;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  p.z += sin(p.x * 0.012 + time * 0.25) * 40.0;
  p.y += sin(p.x * 0.02 + time * 0.4) * 8.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const AURORA_FRAGMENT = `
uniform float time;
uniform float intensity;
uniform vec3 colorA;
uniform vec3 colorB;
varying vec2 vUv;
void main() {
  float bands = sin(vUv.x * 38.0 + sin(vUv.x * 7.0 + time * 0.5) * 3.0 + time * 0.3);
  bands = pow(bands * 0.5 + 0.5, 3.0);
  float curtain = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
  vec3 color = mix(colorA, colorB, vUv.y);
  gl_FragColor = vec4(color * bands * curtain * intensity * 1.6, bands * curtain * intensity);
}`;

const scatter = (
  count: number,
  place: (index: number) => [number, number] | null,
  attempts = 8,
): [number, number][] => {
  const points: [number, number][] = [];
  for (let index = 0; points.length < count && index < count * attempts; index++) {
    const point = place(index);
    if (point) {
      points.push(point);
    }
  }
  return points;
};

export const world: CanvasEffect<'webgl2'> = {
  type: 'webgl2',
  attributes: { antialias: true },
  async setup(gl) {
    const canvas = gl.canvas as HTMLCanvasElement;
    const host = canvas.parentElement!;
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
    renderer.resetState();
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xff9a6c, 160, 820);
    const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 3000);
    const disposables: { dispose(): void }[] = [];
    const track = <T extends { dispose(): void }>(item: T) => {
      disposables.push(item);
      return item;
    };

    const sky = new THREE.Mesh(
      track(new THREE.SphereGeometry(1500, 48, 24)),
      track(
        new THREE.ShaderMaterial({
          uniforms: { dusk: { value: 0 }, time: { value: 0 } },
          vertexShader: SKY_VERTEX,
          fragmentShader: SKY_FRAGMENT,
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
        }),
      ),
    );
    scene.add(sky);

    const terrainGeometry = track(new THREE.PlaneGeometry(900, 900, 260, 260));
    terrainGeometry.rotateX(-Math.PI / 2);
    const positions = terrainGeometry.attributes.position as InstanceType<
      typeof THREE.BufferAttribute
    >;
    const colors = new Float32Array(positions.count * 3);
    const color = new THREE.Color();
    for (let index = 0; index < positions.count; index++) {
      const height = terrainHeight(positions.getX(index), positions.getZ(index));
      positions.setY(index, height);
      terrainColor(height, color).toArray(colors, index * 3);
    }
    terrainGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeometry.computeVertexNormals();
    scene.add(
      new THREE.Mesh(
        terrainGeometry,
        track(
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            flatShading: true,
            roughness: 0.95,
          }),
        ),
      ),
    );

    const water = new THREE.Mesh(
      track(new THREE.PlaneGeometry(900, 900)),
      track(
        new THREE.ShaderMaterial({
          uniforms: {
            time: { value: 0 },
            dusk: { value: 0 },
            lanterns: { value: 0 },
            fogColor: { value: new THREE.Color() },
          },
          vertexShader: WATER_VERTEX,
          fragmentShader: WATER_FRAGMENT,
          transparent: true,
        }),
      ),
    );
    water.rotation.x = -Math.PI / 2;
    scene.add(water);

    const treeSpots = scatter(1800, (index) => {
      const x = (hash(index, 1.3) - 0.5) * 820;
      const z = (hash(index, 7.9) - 0.5) * 820;
      const height = terrainHeight(x, z);
      const clear = bump(x, z, LANDMARKS.grove.x, LANDMARKS.grove.z, 22) < 0.3;
      return height > 3 && height < 62 && clear ? [x, z] : null;
    });
    const trees = new THREE.InstancedMesh(
      track(new THREE.ConeGeometry(2.2, 9, 6).translate(0, 4.5, 0)),
      track(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 })),
      treeSpots.length,
    );
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const point = new THREE.Vector3();
    treeSpots.forEach(([x, z], index) => {
      const size = 0.7 + hash(x, z) * 0.9;
      matrix.compose(
        point.set(x, terrainHeight(x, z) - 0.5, z),
        quaternion,
        scale.set(size, size * (0.9 + hash(z, x) * 0.5), size),
      );
      trees.setMatrixAt(index, matrix);
      trees.setColorAt(
        index,
        color.setHSL(0.27 + hash(index, 4.4) * 0.1, 0.42, 0.2 + hash(index, 2.2) * 0.12),
      );
    });
    scene.add(trees);

    const crystalSpots = scatter(240, (index) => {
      const angle = hash(index, 3.3) * Math.PI * 2;
      const radius = 6 + Math.sqrt(hash(index, 5.5)) * 30;
      return [
        LANDMARKS.grove.x + Math.cos(angle) * radius,
        LANDMARKS.grove.z + Math.sin(angle) * radius,
      ];
    });
    const crystalMaterial = track(
      new THREE.MeshStandardMaterial({
        color: 0x6fd6ff,
        emissive: 0x3aa8ff,
        emissiveIntensity: 0.2,
        roughness: 0.25,
        metalness: 0.1,
        flatShading: true,
      }),
    );
    const crystals = new THREE.InstancedMesh(
      track(new THREE.OctahedronGeometry(1, 0)),
      crystalMaterial,
      crystalSpots.length,
    );
    const euler = new THREE.Euler();
    crystalSpots.forEach(([x, z], index) => {
      const size = 0.8 + hash(index, 9.1) * 1.8;
      quaternion.setFromEuler(
        euler.set(
          (hash(index, 1.1) - 0.5) * 0.6,
          hash(index, 2.7) * 6,
          (hash(index, 6.6) - 0.5) * 0.6,
        ),
      );
      matrix.compose(
        point.set(x, terrainHeight(x, z) + size * 1.6, z),
        quaternion,
        scale.set(size * 0.7, size * 3.2, size * 0.7),
      );
      crystals.setMatrixAt(index, matrix);
      crystals.setColorAt(index, color.setHSL(0.52 + hash(index, 8.8) * 0.28, 0.7, 0.62));
    });
    scene.add(crystals);
    const groveLight = new THREE.PointLight(0x66ccff, 0, 140, 1.6);
    groveLight.position.set(
      LANDMARKS.grove.x,
      terrainHeight(LANDMARKS.grove.x, LANDMARKS.grove.z) + 14,
      LANDMARKS.grove.z,
    );
    scene.add(groveLight);

    const pointsMaterial = (hex: number, size: number) =>
      track(
        new THREE.ShaderMaterial({
          uniforms: {
            time: { value: 0 },
            rise: { value: 0 },
            size: { value: size },
            opacity: { value: 1 },
            color: { value: new THREE.Color(hex) },
          },
          vertexShader: POINTS_VERTEX,
          fragmentShader: POINTS_FRAGMENT,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
    const pointCloud = (
      count: number,
      place: (index: number) => [number, number, number],
      material: InstanceType<typeof THREE.ShaderMaterial>,
    ) => {
      const geometry = track(new THREE.BufferGeometry());
      const cloudPositions = new Float32Array(count * 3);
      const seeds = new Float32Array(count);
      for (let index = 0; index < count; index++) {
        cloudPositions.set(place(index), index * 3);
        seeds[index] = hash(index, 0.37);
      }
      geometry.setAttribute('position', new THREE.BufferAttribute(cloudPositions, 3));
      geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      scene.add(points);
      return material;
    };

    const lanternMaterial = pointCloud(
      320,
      (index) => {
        const angle = hash(index, 4.2) * Math.PI * 2;
        const radius = Math.sqrt(hash(index, 6.1)) * 42;
        return [
          LANDMARKS.lake.x + Math.cos(angle) * radius,
          0.8,
          LANDMARKS.lake.z + Math.sin(angle) * radius,
        ];
      },
      pointsMaterial(0xffa24a, 5),
    );
    const fireflyMaterial = pointCloud(
      700,
      (index) => {
        const x = LANDMARKS.grove.x + (hash(index, 1.7) - 0.5) * 160;
        const z = LANDMARKS.grove.z + (hash(index, 2.9) - 0.5) * 160;
        return [x, terrainHeight(x, z) + 2 + hash(index, 3.8) * 10, z];
      },
      pointsMaterial(0xc8ff7a, 1.6),
    );

    const observatoryBase = terrainHeight(LANDMARKS.observatory.x, LANDMARKS.observatory.z);
    const observatory = new THREE.Group();
    observatory.position.set(LANDMARKS.observatory.x, observatoryBase, LANDMARKS.observatory.z);
    const stone = track(
      new THREE.MeshStandardMaterial({ color: 0xb9b2a6, roughness: 0.85, flatShading: true }),
    );
    const tower = new THREE.Mesh(track(new THREE.CylinderGeometry(4.5, 6.5, 30, 12)), stone);
    tower.position.y = 15;
    const dome = new THREE.Mesh(
      track(new THREE.SphereGeometry(7, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
      track(new THREE.MeshStandardMaterial({ color: 0x8fa3c4, metalness: 0.6, roughness: 0.3 })),
    );
    dome.position.y = 30;
    observatory.add(tower, dome);
    const ringMaterial = track(
      new THREE.MeshStandardMaterial({
        color: 0xffd27a,
        emissive: 0xffb347,
        emissiveIntensity: 0.4,
        metalness: 0.8,
        roughness: 0.25,
      }),
    );
    const rings = [0, 1, 2].map((index) => {
      const ring = new THREE.Mesh(
        track(new THREE.TorusGeometry(13 + index * 4.5, 0.32, 8, 120)),
        ringMaterial,
      );
      ring.position.y = 31;
      observatory.add(ring);
      return ring;
    });
    scene.add(observatory);

    const auroraMaterial = track(
      new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          intensity: { value: 0 },
          colorA: { value: new THREE.Color(0x2bffa4) },
          colorB: { value: new THREE.Color(0x8a5cff) },
        },
        vertexShader: AURORA_VERTEX,
        fragmentShader: AURORA_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    [0, 1, 2].forEach((index) => {
      const curtain = new THREE.Mesh(
        track(new THREE.PlaneGeometry(900, 190, 160, 1)),
        auroraMaterial,
      );
      curtain.position.set(-60 + index * 70, 230 + index * 25, -470 - index * 60);
      curtain.rotation.x = 0.25;
      scene.add(curtain);
    });

    const hemisphere = new THREE.HemisphereLight(0xffc9a3, 0x2a3b2e, 1.1);
    const sun = new THREE.DirectionalLight(0xffb37a, 2.2);
    sun.position.set(120, 90, -300);
    const moon = new THREE.DirectionalLight(0x8fb2ff, 0);
    moon.position.set(-150, 200, 120);
    scene.add(hemisphere, sun, moon);

    const fade = new THREE.Mesh(
      track(new THREE.PlaneGeometry(4, 4)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0x05060a,
          transparent: true,
          depthTest: false,
          fog: false,
        }),
      ),
    );
    fade.position.z = -1;
    fade.renderOrder = 999;
    camera.add(fade);
    scene.add(camera);

    const stations = createStations();
    const positionPath = new THREE.CatmullRomCurve3(
      stations.map(({ position }) => position),
      false,
      'centripetal',
    );
    const targetPath = new THREE.CatmullRomCurve3(
      stations.map(({ target }) => target),
      false,
      'centripetal',
    );
    const fogDay = new THREE.Color(0xff9a6c);
    const fogNight = new THREE.Color(0x0c1324);
    const state = {
      legs: stations.slice(1).map(() => 0),
      look: new THREE.Vector2(),
      shift: 0,
    };
    const position = new THREE.Vector3();
    const target = new THREE.Vector3();
    const side = new THREE.Vector3();
    const fadeMaterial = fade.material as InstanceType<typeof THREE.MeshBasicMaterial>;

    const setters: Record<string, (value: number) => void> = {
      ...Object.fromEntries(
        state.legs.map((_, index) => [
          `leg${index + 1}`,
          (value: number) => (state.legs[index] = value),
        ]),
      ),
      lookX: (value) => (state.look.x = value),
      lookY: (value) => (state.look.y = value),
      reveal: (value) => (fadeMaterial.opacity = 1 - value),
      time: (value) => {
        [sky.material, water.material, lanternMaterial, fireflyMaterial, auroraMaterial].forEach(
          (material) =>
            ((material as InstanceType<typeof THREE.ShaderMaterial>).uniforms.time.value = value),
        );
        rings.forEach(
          (ring, index) => (ring.rotation.z = value * 0.12 * (index % 2 ? -1 : 1) * (index + 1)),
        );
      },
      dusk: (value) => {
        (sky.material as InstanceType<typeof THREE.ShaderMaterial>).uniforms.dusk.value = value;
        (water.material as InstanceType<typeof THREE.ShaderMaterial>).uniforms.dusk.value = value;
        const fog = scene.fog as InstanceType<typeof THREE.Fog>;
        fog.color.copy(fogDay).lerp(fogNight, value);
        (water.material as InstanceType<typeof THREE.ShaderMaterial>).uniforms.fogColor.value.copy(
          fog.color,
        );
        hemisphere.intensity = 1.1 - value * 0.75;
        sun.intensity = 2.2 * (1 - value);
        moon.intensity = 0.9 * value;
        fireflyMaterial.uniforms.opacity.value = 0.2 + value;
      },
      glow: (value) => {
        crystalMaterial.emissiveIntensity = 0.2 + value * 3.2;
        groveLight.intensity = value * 9000;
      },
      lanterns: (value) => {
        lanternMaterial.uniforms.rise.value = value;
        lanternMaterial.uniforms.opacity.value = Math.min(1, value * 4);
        (water.material as InstanceType<typeof THREE.ShaderMaterial>).uniforms.lanterns.value =
          value;
      },
      rings: (value) =>
        rings.forEach((ring, index) => {
          ring.rotation.x = Math.PI / 2 + value * (0.5 + index * 0.55);
          ring.rotation.y = value * (index - 1) * 0.45;
          ringMaterial.emissiveIntensity = 0.4 + value * 2.6;
        }),
      aurora: (value) => (auroraMaterial.uniforms.intensity.value = value),
    };

    const values: SceneValues = {
      reveal: 0,
      leg1: 0,
      leg2: 0,
      leg3: 0,
      leg4: 0,
      glow: 0,
      dusk: 0,
      lanterns: 0,
      rings: 0,
      aurora: 0,
      time: 0,
    };

    const place = () => {
      const travel = state.legs.reduce((total, leg) => total + leg, 0);
      const segment = Math.min(Math.floor(travel), stations.length - 2);
      const progress = travel - segment;
      const u = (segment + progress) / (stations.length - 1);
      positionPath.getPoint(u, position);
      targetPath.getPoint(u, target);
      state.shift =
        stations[segment].shift +
        (stations[segment + 1].shift - stations[segment].shift) * progress;
      side.subVectors(target, position).cross(camera.up).normalize();
      position.addScaledVector(side, state.look.x * 4).y += state.look.y * -2.5;
      camera.position.copy(position);
      camera.lookAt(target);
      const { width, height } = canvas;
      const framing = width > height ? state.shift : 0;
      camera.setViewOffset(width, height, -framing * width * 0.5, 0, width, height);
    };

    const draw = () => {
      place();
      renderer.render(scene, camera);
    };

    const resize = () => {
      const ratio = Math.min(devicePixelRatio, 1.5);
      const width = Math.max(1, Math.round(host.clientWidth * ratio));
      const height = Math.max(1, Math.round(host.clientHeight * ratio));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    const observer = new ResizeObserver(() => {
      resize();
      draw();
    });
    observer.observe(host);
    resize();
    Object.entries(values).forEach(([name, value]) => setters[name](value));

    return {
      render(next) {
        Object.entries(next).forEach(([name, value]) => {
          if (values[name] !== value) {
            values[name] = value;
            setters[name]?.(value);
          }
        });
        draw();
      },
      destroy() {
        observer.disconnect();
        camera.remove(fade);
        disposables.forEach((item) => item.dispose());
        trees.dispose();
        crystals.dispose();
        renderer.dispose();
      },
    };
  },
};
