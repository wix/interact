import { generate } from '../generate';
import type { CompiledGraph, GeneratedShader } from '../types';
import type { ImageSource, RendererOptions, RenderValues, ShaderRenderer } from './shared';
import { clock, FULL_SCREEN, grid, sourceSize, uniformValue } from './shared';

type GPUObject = object;

export type GPUTextureLike = {
  width: number;
  height: number;
  createView(): GPUObject;
  destroy(): void;
};

type GPUBufferLike = { destroy(): void };

type GPUPassLike = {
  setPipeline(pipeline: GPUObject): void;
  setBindGroup(index: number, group: GPUObject): void;
  setVertexBuffer(slot: number, buffer: GPUBufferLike): void;
  draw(count: number): void;
  end(): void;
};

export type GPUDeviceLike = {
  createShaderModule(descriptor: { code: string }): GPUObject;
  createBindGroupLayout(descriptor: object): GPUObject;
  createPipelineLayout(descriptor: object): GPUObject;
  createRenderPipeline(descriptor: object): GPUObject;
  createBuffer(descriptor: { size: number; usage: number }): GPUBufferLike;
  createSampler(descriptor: object): GPUObject;
  createTexture(descriptor: object): GPUTextureLike;
  createBindGroup(descriptor: object): GPUObject;
  createCommandEncoder(): {
    beginRenderPass(descriptor: object): GPUPassLike;
    finish(): GPUObject;
  };
  queue: {
    writeBuffer(buffer: GPUBufferLike, offset: number, data: Float32Array): void;
    writeTexture(destination: object, data: Uint8Array, layout: object, size: number[]): void;
    copyExternalImageToTexture(source: object, destination: object, size: number[]): void;
    submit(buffers: GPUObject[]): void;
  };
};

export type GPUCanvasContextLike = {
  getCurrentTexture(): GPUTextureLike;
};

export type WebGPURendererOptions = RendererOptions & {
  format: string;
};

const BUFFER_VERTEX = 0x20;
const BUFFER_UNIFORM = 0x40;
const BUFFER_COPY_DST = 0x8;
const TEXTURE_COPY_DST = 0x2;
const TEXTURE_BINDING = 0x4;
const TEXTURE_RENDER = 0x10;
const STAGE_BOTH = 0x1 | 0x2;

export type WebGPUShaderRenderer = ShaderRenderer & { shader: GeneratedShader };

export function createWebGPURenderer(
  device: GPUDeviceLike,
  context: GPUCanvasContextLike,
  compiled: CompiledGraph,
  options: WebGPURendererOptions,
): WebGPUShaderRenderer {
  const shader = generate(compiled, 'wgsl');
  const module = device.createShaderModule({ code: shader.vertex });
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: STAGE_BOTH, buffer: { type: 'uniform' } },
      { binding: 1, visibility: STAGE_BOTH, sampler: {} },
      ...shader.images.map((img) => ({
        binding: img.binding,
        visibility: STAGE_BOTH,
        texture: {},
      })),
    ],
  });
  const pipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: {
      module,
      entryPoint: 'sg_vertex',
      buffers: [
        { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] },
      ],
    },
    fragment: { module, entryPoint: 'sg_fragment', targets: [{ format: options.format }] },
    primitive: { topology: 'triangle-list' },
    ...(shader.deforms
      ? {
          depthStencil: {
            format: 'depth24plus',
            depthWriteEnabled: true,
            depthCompare: 'less-equal',
          },
        }
      : {}),
  });

  const positions = shader.deforms ? grid(options.segments ?? 64) : FULL_SCREEN;
  const vertexBuffer = device.createBuffer({
    size: positions.byteLength,
    usage: BUFFER_VERTEX | BUFFER_COPY_DST,
  });
  device.queue.writeBuffer(vertexBuffer, 0, positions);
  const uniformSize = shader.uniformBufferSize ?? 16;
  const uniformBuffer = device.createBuffer({
    size: uniformSize,
    usage: BUFFER_UNIFORM | BUFFER_COPY_DST,
  });
  const sampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    addressModeU: 'clamp-to-edge',
    addressModeV: 'clamp-to-edge',
  });

  const createTexture = (width: number, height: number) =>
    device.createTexture({
      size: [width, height],
      format: 'rgba8unorm',
      usage: TEXTURE_BINDING | TEXTURE_COPY_DST | TEXTURE_RENDER,
    });
  const textures = new Map(
    shader.images.map((img) => {
      const texture = createTexture(1, 1);
      device.queue.writeTexture({ texture }, new Uint8Array(4), { bytesPerRow: 4 }, [1, 1]);
      return [img.param, texture];
    }),
  );
  let bindGroup: GPUObject | null = null;
  const bind = () =>
    (bindGroup ??= device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: sampler },
        ...shader.images.map((img) => ({
          binding: img.binding,
          resource: (textures.get(img.param) as GPUTextureLike).createView(),
        })),
      ],
    }));
  let depth: GPUTextureLike | null = null;
  const elapsed = clock();

  return {
    shader,
    setImage(param: string, source: ImageSource) {
      const current = textures.get(param);
      if (!current) {
        throw new Error(`shader-graph: no image param "${param}"`);
      }
      const [width, height] = sourceSize(source);
      let texture = current;
      if (current.width !== width || current.height !== height) {
        current.destroy();
        texture = createTexture(width, height);
        textures.set(param, texture);
        bindGroup = null;
      }
      device.queue.copyExternalImageToTexture(
        { source, flipY: false },
        { texture, premultipliedAlpha: true },
        [width, height],
      );
    },
    render(values: RenderValues = {}, time = elapsed()) {
      const target = context.getCurrentTexture();
      const data = new Float32Array(uniformSize / 4);
      data.set([target.width, target.height, time]);
      for (const uniform of shader.uniforms) {
        data.set(uniformValue(uniform, values), (uniform.offset ?? 0) / 4);
      }
      device.queue.writeBuffer(uniformBuffer, 0, data);
      if (
        shader.deforms &&
        (!depth || depth.width !== target.width || depth.height !== target.height)
      ) {
        depth?.destroy();
        depth = device.createTexture({
          size: [target.width, target.height],
          format: 'depth24plus',
          usage: TEXTURE_RENDER,
        });
      }
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: target.createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
        ...(depth && shader.deforms
          ? {
              depthStencilAttachment: {
                view: depth.createView(),
                depthClearValue: 1,
                depthLoadOp: 'clear',
                depthStoreOp: 'store',
              },
            }
          : {}),
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bind());
      pass.setVertexBuffer(0, vertexBuffer);
      pass.draw(positions.length / 2);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    destroy() {
      textures.forEach((t) => t.destroy());
      depth?.destroy();
      vertexBuffer.destroy();
      uniformBuffer.destroy();
    },
  };
}
