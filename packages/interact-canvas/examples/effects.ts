import type { CanvasEffect } from '../src';

const VERTEX_SHADER = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `
precision mediump float;
uniform float time;
uniform float strength;
uniform vec3 color;
varying vec2 uv;
void main() {
  float wave = sin(distance(uv, vec2(0.5)) * 40.0 - time * 4.0);
  float shade = 0.5 + 0.5 * wave * strength;
  gl_FragColor = vec4(color * shade, 1.0);
}`;

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'shader failed to compile');
  }
  return shader;
};

export const ripple: CanvasEffect<'webgl'> = {
  type: 'webgl',
  attributes: { preserveDrawingBuffer: true },
  setup(gl, { params }) {
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const [r, g, b] = (params.color as number[] | undefined) ?? [0.2, 0.5, 1];
    gl.uniform3f(gl.getUniformLocation(program, 'color'), r, g, b);
    const time = gl.getUniformLocation(program, 'time');
    const strength = gl.getUniformLocation(program, 'strength');

    return {
      render(values) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.uniform1f(time, values.time ?? 0);
        gl.uniform1f(strength, values.strength ?? 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      destroy() {
        gl.deleteProgram(program);
      },
    };
  },
};

export const tint: CanvasEffect<'2d'> = {
  type: '2d',
  setup(context) {
    return {
      render({ reveal = 0 }) {
        const level = Math.round(reveal * 255);
        context.fillStyle = `rgb(${level}, ${level}, ${level})`;
        context.fillRect(0, 0, context.canvas.width, context.canvas.height);
      },
    };
  },
};

export const spot: CanvasEffect<'2d'> = {
  type: '2d',
  setup(context) {
    return {
      render({ spotX = 0.5, spotY = 0.5 }) {
        const { width, height } = context.canvas;
        context.fillStyle = '#101018';
        context.fillRect(0, 0, width, height);
        context.fillStyle = '#ffd23f';
        context.beginPath();
        context.arc(spotX * width, spotY * height, Math.min(width, height) / 8, 0, Math.PI * 2);
        context.fill();
      },
    };
  },
};
