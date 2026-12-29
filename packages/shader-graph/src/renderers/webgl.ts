import { generate } from '../generate';
import type { CompiledGraph, GeneratedShader } from '../types';
import type { ImageSource, RendererOptions, RenderValues, ShaderRenderer } from './shared';
import { clock, FULL_SCREEN, grid, sourceSize, uniformValue } from './shared';

type GL = WebGLRenderingContext | WebGL2RenderingContext;

const isWebGL2 = (gl: GL): gl is WebGL2RenderingContext =>
  typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

const compileShader = (gl: GL, type: number, source: string) => {
  const shader = gl.createShader(type) as WebGLShader;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(
      `shader-graph: ${type === gl.VERTEX_SHADER ? 'vertex' : 'fragment'} shader failed: ${log}`,
    );
  }
  return shader;
};

export type WebGLShaderRenderer = ShaderRenderer & { shader: GeneratedShader };

export function createWebGLRenderer(
  gl: GL,
  compiled: CompiledGraph,
  options: RendererOptions = {},
): WebGLShaderRenderer {
  const shader = generate(compiled, isWebGL2(gl) ? 'glsl300' : 'glsl100');
  for (const extension of shader.extensions) {
    if (!gl.getExtension(extension)) {
      throw new Error(`shader-graph: this graph needs the ${extension} WebGL extension`);
    }
  }
  const vertex = compileShader(gl, gl.VERTEX_SHADER, shader.vertex);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, shader.fragment);
  const program = gl.createProgram() as WebGLProgram;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'sg_position');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`shader-graph: program failed to link: ${gl.getProgramInfoLog(program)}`);
  }

  const positions = shader.deforms ? grid(options.segments ?? 64) : FULL_SCREEN;
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

  const location = (name: string) => gl.getUniformLocation(program, name);
  const builtins = { resolution: location('sg_resolution'), time: location('sg_time') };
  const uniforms = shader.uniforms.map((u) => ({ binding: u, location: location(u.name) }));
  const images = shader.images.map((img) => {
    const texture = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) {
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    }
    return {
      binding: img,
      texture,
      size: [1, 1] as [number, number],
      sampler: location(img.name),
      sizeUniform: img.sizeUniform ? location(img.sizeUniform) : null,
    };
  });
  const elapsed = clock();

  return {
    shader,
    setImage(param: string, source: ImageSource) {
      const image = images.find((i) => i.binding.param === param);
      if (!image) {
        throw new Error(`shader-graph: no image param "${param}"`);
      }
      gl.bindTexture(gl.TEXTURE_2D, image.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      image.size = sourceSize(source);
    },
    render(values: RenderValues = {}, time = elapsed()) {
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(builtins.resolution, width, height);
      gl.uniform1f(builtins.time, time);
      for (const { binding, location: at } of uniforms) {
        const value = uniformValue(binding, values);
        if (value.length === 1) {
          gl.uniform1f(at, value[0]);
        } else if (value.length === 2) {
          gl.uniform2fv(at, value);
        } else if (value.length === 3) {
          gl.uniform3fv(at, value);
        } else {
          gl.uniform4fv(at, value);
        }
      }
      images.forEach((image, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, image.texture);
        gl.uniform1i(image.sampler, unit);
        if (image.sizeUniform) {
          gl.uniform2f(image.sizeUniform, image.size[0], image.size[1]);
        }
      });
      gl.disable(gl.BLEND);
      if (shader.deforms) {
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.clearColor(0, 0, 0, 0);
        gl.clearDepth(1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      } else {
        gl.disable(gl.DEPTH_TEST);
      }
      gl.drawArrays(gl.TRIANGLES, 0, positions.length / 2);
    },
    destroy() {
      images.forEach((image) => gl.deleteTexture(image.texture));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    },
  };
}
