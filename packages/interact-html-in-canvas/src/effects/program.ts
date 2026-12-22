type WebGLContext = WebGLRenderingContext | WebGL2RenderingContext;

const compile = (gl: WebGLContext, type: GLenum, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('The WebGL context is lost');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader does not compile: ${log}`);
  }
  return shader;
};

/** A linked program, and a mesh of `vec2 position` in 0..1 with its origin at the top left. */
export const createMesh = (
  gl: WebGLContext,
  { vertex, fragment, segments = 1 }: { vertex: string; fragment: string; segments?: number },
) => {
  const program = gl.createProgram();
  const vertexShader = compile(gl, gl.VERTEX_SHADER, vertex);
  const fragmentShader = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.bindAttribLocation(program, 0, 'position');
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Shader does not link: ${log}`);
  }

  const corners = [
    [0, 0],
    [1, 0],
    [0, 1],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  const points = new Float32Array(segments * segments * 12);
  for (let cell = 0; cell < segments * segments; cell++) {
    const column = cell % segments;
    const row = Math.floor(cell / segments);
    points.set(
      corners.flatMap(([x, y]) => [(column + x) / segments, (row + y) / segments]),
      cell * 12,
    );
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);

  const locations = new Map<string, WebGLUniformLocation | null>();
  return {
    uniform(name: string, ...value: number[]) {
      if (!locations.has(name)) {
        locations.set(name, gl.getUniformLocation(program, name));
      }
      gl[`uniform${value.length as 1 | 2 | 3 | 4}fv`](locations.get(name) ?? null, value);
    },
    /** Call before setting uniforms. Sets what it needs: the context may come from another scene. */
    use(texture: WebGLTexture) {
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
    },
    draw: () => gl.drawArrays(gl.TRIANGLES, 0, points.length / 2),
    destroy() {
      gl.disableVertexAttribArray(0);
      gl.disable(gl.DEPTH_TEST);
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
    },
  };
};
