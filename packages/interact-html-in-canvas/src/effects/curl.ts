import { IDENTITY } from '../geometry';
import type { HtmlCanvasEffect } from '../types';
import { createMesh } from './program';

// The page rolls over a cylinder that sweeps from the bottom right corner to the top left.
const VERTEX = `
precision highp float;
attribute vec2 position;
uniform vec2 resolution;
uniform float progress;
varying vec2 uv;
varying float turn;
const float PI = 3.14159265;
void main() {
  uv = position;
  vec2 direction = normalize(vec2(1.0, 0.45));
  float radius = 0.09 * min(resolution.x, resolution.y) + 0.02 * max(resolution.x, resolution.y);
  vec2 point = position * resolution;
  float axis = mix(dot(resolution, direction), -PI * radius, progress);
  float past = dot(point, direction) - axis;
  float height = 0.0;
  turn = 0.0;
  if (past > 0.0) {
    turn = min(past / radius, PI);
    float rolled = past < PI * radius ? sin(turn) * radius : PI * radius - past;
    point += direction * (rolled - past);
    height = (1.0 - cos(turn)) * radius;
  }
  vec2 clip = point / resolution * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, -height / (2.0 * radius + 1.0), 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
varying float turn;
uniform sampler2D u_html;
void main() {
  vec4 color = texture2D(u_html, uv);
  if (color.a < 0.01) discard;
  float back = step(1.5707963, turn);
  vec3 front = color.rgb * (1.0 - 0.35 * sin(turn));
  vec3 reverse = mix(vec3(0.94) * color.a, color.rgb, 0.12) * (1.0 - 0.3 * sin(turn));
  gl_FragColor = vec4(mix(front, reverse, back), color.a);
}`;

/** A page curl. Values: `progress` (0: flat, 1: turned away). Not clickable while it turns. */
export const curl: HtmlCanvasEffect<'webgl'> = {
  type: 'webgl',
  attributes: { depth: true, antialias: true },
  setup(gl, html) {
    const mesh = createMesh(gl, {
      vertex: VERTEX,
      fragment: FRAGMENT,
      segments: 80,
    });
    const texture = html.texture();
    return {
      render({ progress = 0 }) {
        const { width, height } = html.size();
        mesh.use(texture);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        mesh.uniform('resolution', width, height);
        mesh.uniform('progress', progress);
        mesh.draw();
      },
      geometry: ({ progress = 0 }) => (progress === 0 ? IDENTITY : null),
      destroy: mesh.destroy,
    };
  },
};
