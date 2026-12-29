import * as sg from '../../src';
import type { CompiledGraph, RenderValues, ShaderGraph } from '../../src';
import * as fixtures from '../../test/fixtures';
import { opCases } from '../../test/opGraphs';

type RenderOptions = {
  width: number;
  height: number;
  values?: RenderValues;
  time?: number;
  image?: boolean;
};

type Result = { pixels?: number[]; error?: string; unsupported?: boolean };

const source = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 48;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  const g = c.createLinearGradient(0, 0, 64, 48);
  g.addColorStop(0, '#1d3557');
  g.addColorStop(0.5, '#e63946');
  g.addColorStop(1, '#f1faee');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 48);
  c.fillStyle = '#ffd166';
  c.fillRect(8, 8, 20, 12);
  c.fillStyle = '#06d6a0';
  c.beginPath();
  c.arc(44, 30, 10, 0, Math.PI * 2);
  c.fill();
  return canvas;
})();

const sourceData = (source.getContext('2d') as CanvasRenderingContext2D).getImageData(
  0,
  0,
  source.width,
  source.height,
);

const bilinear = (u: number, v: number): [number, number, number, number] => {
  const { width, height, data } = sourceData;
  const x = Math.min(Math.max(u * width - 0.5, 0), width - 1);
  const y = Math.min(Math.max(v * height - 0.5, 0), height - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (px: number, py: number, k: number) => data[(py * width + px) * 4 + k] / 255;
  return [0, 1, 2, 3].map((k) => {
    const top = at(x0, y0, k) * (1 - fx) + at(x1, y0, k) * fx;
    const bottom = at(x0, y1, k) * (1 - fx) + at(x1, y1, k) * fx;
    return top * (1 - fy) + bottom * fy;
  }) as [number, number, number, number];
};

const compileOrThrow = (graph: ShaderGraph): CompiledGraph => {
  const result = sg.compile(graph);
  if (!result.ok) {
    throw new Error(result.errors.map((e) => e.message).join('; '));
  }
  return result;
};

function webgl(version: 1 | 2, graph: ShaderGraph, options: RenderOptions): Result {
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const attributes = {
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    antialias: false,
    depth: true,
  };
  const gl = (
    version === 2 ? canvas.getContext('webgl2', attributes) : canvas.getContext('webgl', attributes)
  ) as WebGLRenderingContext | WebGL2RenderingContext | null;
  if (!gl) {
    return { unsupported: true };
  }
  try {
    const renderer = sg.createWebGLRenderer(gl, compileOrThrow(graph));
    if (options.image && graph.params?.some((p) => p.id === 'source')) {
      renderer.setImage('source', source);
    }
    renderer.render(options.values, options.time ?? 0);
    const raw = new Uint8Array(options.width * options.height * 4);
    gl.readPixels(0, 0, options.width, options.height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    const pixels: number[] = [];
    for (let y = options.height - 1; y >= 0; y--) {
      pixels.push(...raw.subarray(y * options.width * 4, (y + 1) * options.width * 4));
    }
    renderer.destroy();
    return { pixels };
  } catch (error) {
    return { error: (error as Error).message };
  } finally {
    (gl.getExtension('WEBGL_lose_context') as { loseContext(): void } | null)?.loseContext();
  }
}

let devicePromise: Promise<any> | null = null;
const gpuDevice = () =>
  (devicePromise ??= (async () => {
    const gpu = (navigator as any).gpu;
    const adapter = gpu ? await gpu.requestAdapter() : null;
    return adapter ? adapter.requestDevice() : null;
  })());

async function webgpu(graph: ShaderGraph, options: RenderOptions): Promise<Result> {
  const device = await gpuDevice();
  if (!device) {
    return { unsupported: true };
  }
  const { width, height } = options;
  const target = device.createTexture({
    size: [width, height],
    format: 'rgba8unorm',
    usage: 0x10 | 0x1,
  });
  device.pushErrorScope('validation');
  let renderer;
  try {
    renderer = sg.createWebGPURenderer(
      device,
      { getCurrentTexture: () => target },
      compileOrThrow(graph),
      {
        format: 'rgba8unorm',
      },
    );
    if (options.image && graph.params?.some((p) => p.id === 'source')) {
      renderer.setImage('source', source);
    }
    renderer.render(options.values, options.time ?? 0);
  } catch (error) {
    await device.popErrorScope();
    return { error: (error as Error).message };
  }
  const validation = await device.popErrorScope();
  if (validation) {
    return { error: validation.message };
  }
  const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
  const buffer = device.createBuffer({ size: bytesPerRow * height, usage: 0x8 | 0x1 });
  const encoder = device.createCommandEncoder();
  encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow }, [width, height]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(1);
  const raw = new Uint8Array(buffer.getMappedRange());
  const pixels: number[] = [];
  for (let y = 0; y < height; y++) {
    pixels.push(...raw.subarray(y * bytesPerRow, y * bytesPerRow + width * 4));
  }
  buffer.unmap();
  renderer.destroy();
  target.destroy();
  return { pixels };
}

async function threejs(
  graph: ShaderGraph,
  options: RenderOptions & { backend: 'webgl' | 'webgpu' },
): Promise<Result> {
  let THREE: any;
  let TSL: any;
  try {
    const webgpu = 'three/webgpu';
    const tsl = 'three/tsl';
    THREE = await import(/* @vite-ignore */ webgpu);
    TSL = await import(/* @vite-ignore */ tsl);
  } catch {
    return { unsupported: true };
  }
  if (options.backend === 'webgpu' && !(await gpuDevice())) {
    return { unsupported: true };
  }
  const { width, height } = options;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGPURenderer({
    canvas,
    forceWebGL: options.backend === 'webgl',
    antialias: false,
    alpha: true,
  });
  try {
    await renderer.init();
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    const texture = new THREE.CanvasTexture(source);
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    const compiled = compileOrThrow(graph);
    const nodes = sg.createThreeNodes(compiled, {
      tsl: TSL,
      three: THREE,
      images: { source: texture },
    });
    nodes.update(options.values ?? {});
    const material = new THREE.MeshBasicNodeMaterial();
    material.side = THREE.DoubleSide;
    nodes.applyTo(material);
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 64, 64), material));
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 2;
    await renderer.renderAsync(scene, camera);
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    const context = copy.getContext('2d') as CanvasRenderingContext2D;
    context.drawImage(canvas, 0, 0);
    const data = context.getImageData(0, 0, width, height).data;
    return {
      pixels: Array.from(data, (v, i) => (i % 4 === 3 ? v : (v * data[i - (i % 4) + 3]) / 255)),
    };
  } catch (error) {
    return { error: (error as Error).message };
  } finally {
    renderer.dispose();
  }
}

function expected(graph: ShaderGraph, options: RenderOptions): number[] {
  const compiled = compileOrThrow(graph);
  const pixels: number[] = [];
  for (let y = 0; y < options.height; y++) {
    for (let x = 0; x < options.width; x++) {
      const color = sg.evaluateOutput(compiled, 'color', {
        uv: [(x + 0.5) / options.width, (y + 0.5) / options.height],
        resolution: [options.width, options.height],
        time: options.time ?? 0,
        values: options.values,
        sample: (_image, [u, v]) => bilinear(u, v),
      }) as number[];
      const clamped = color.map((c) => Math.min(Math.max(c, 0), 1));
      const a = clamped[3];
      pixels.push(clamped[0] * a * 255, clamped[1] * a * 255, clamped[2] * a * 255, a * 255);
    }
  }
  return pixels;
}

async function compileAll(
  target: 'webgl1' | 'webgl2' | 'webgpu',
): Promise<{ failures: string[]; skipped: string[] }> {
  const failures: string[] = [];
  const skipped: string[] = [];
  for (const { name, graph } of opCases()) {
    const options = { width: 4, height: 4 };
    const result =
      target === 'webgpu'
        ? await webgpu(graph, options)
        : webgl(target === 'webgl1' ? 1 : 2, graph, options);
    if (result.unsupported) {
      return { failures, skipped: ['all'] };
    }
    if (result.error) {
      const vertexTextures = /vertex/.test(name) && graph.params?.some((p) => p.type === 'image');
      (vertexTextures && target === 'webgl1' ? skipped : failures).push(
        `${name}: ${result.error.slice(0, 300)}`,
      );
    }
  }
  return { failures, skipped };
}

declare global {
  interface Window {
    sg: typeof sg;
    fixtures: typeof fixtures;
    harness: {
      webgl: typeof webgl;
      webgpu: typeof webgpu;
      threejs: typeof threejs;
      expected: typeof expected;
      compileAll: typeof compileAll;
    };
    ready: boolean;
  }
}

window.sg = sg;
window.fixtures = fixtures;
window.harness = { webgl, webgpu, threejs, expected, compileAll };
window.ready = true;
