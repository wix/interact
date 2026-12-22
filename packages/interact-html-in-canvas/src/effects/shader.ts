import type { HtmlCanvasEffect } from '../types';
import { createMesh } from './program';

export type HtmlShader = {
  /** GLSL statements that change `vec4 color`, which starts as the HTML's pixel at `uv`. */
  fragment: string;
  /** GLSL functions and constants the statements use. */
  functions?: string;
  /** Float uniforms by name, with their values until the scene receives its own. */
  uniforms?: Record<string, number>;
};

const VERTEX = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position;
  gl_Position = vec4(position.x * 2.0 - 1.0, 1.0 - position.y * 2.0, 0.0, 1.0);
}`;

const fragmentSource = ({ fragment, functions = '', uniforms = {} }: HtmlShader) => `
precision highp float;
varying vec2 uv;
uniform sampler2D u_html;
uniform vec2 resolution;
${Object.keys(uniforms)
  .map((name) => `uniform float ${name};`)
  .join('\n')}
vec4 html(vec2 point) {
  vec2 inside = step(vec2(0.0), point) * step(point, vec2(1.0));
  return texture2D(u_html, point) * inside.x * inside.y;
}
${functions}
void main() {
  vec4 color = html(uv);
  ${fragment}
  gl_FragColor = color;
}`;

/** An effect from a fragment shader. `params.uniforms` changes the starting values per scene. */
export const htmlShaderEffect = (shader: HtmlShader): HtmlCanvasEffect<'webgl'> => ({
  type: 'webgl',
  setup(gl, html, { params }) {
    const uniforms = {
      ...shader.uniforms,
      ...(params.uniforms as HtmlShader['uniforms']),
    };
    const mesh = createMesh(gl, {
      vertex: VERTEX,
      fragment: fragmentSource({ ...shader, uniforms }),
    });
    const texture = html.texture();
    return {
      render(values) {
        mesh.use(texture);
        mesh.uniform('resolution', html.size().width, html.size().height);
        for (const [name, initial] of Object.entries(uniforms)) {
          mesh.uniform(name, values[name] ?? initial);
        }
        mesh.draw();
      },
      destroy: mesh.destroy,
    };
  },
});

/**
 * A fragment shader given in `params`: `{ fragment, functions?, uniforms? }`. The scene's values
 * set the uniforms of the same names.
 */
export const shader: HtmlCanvasEffect<'webgl'> = {
  type: 'webgl',
  setup(gl, html, options) {
    const { fragment, functions } = options.params as HtmlShader;
    if (typeof fragment !== 'string') {
      throw new Error('The shader effect needs params.fragment');
    }
    return htmlShaderEffect({ fragment, functions }).setup(gl, html, options);
  },
};
