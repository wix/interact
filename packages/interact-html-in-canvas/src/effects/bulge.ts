import { htmlShaderEffect } from './shader';

/**
 * A lens. Values: `x`, `y` (its centre, 0..1), `strength` (0..0.6), `radius` (of the height).
 *
 * The lens leaves its own centre where it is. With `x` and `y` on the pointer, what is drawn under
 * the pointer is what layout has there, so clicks land without a geometry of its own.
 */
export const bulge = htmlShaderEffect({
  uniforms: { x: 0.5, y: 0.5, strength: 0, radius: 0.5 },
  fragment: `
    vec2 center = vec2(x, y);
    vec2 offset = (uv - center) * vec2(resolution.x / resolution.y, 1.0);
    float lens = strength * (1.0 - smoothstep(0.0, radius, length(offset)));
    color = html(mix(uv, center, lens));`,
});
