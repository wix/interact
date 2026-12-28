type Uniform = { name: string; type: 'f' | 'i'; data: number[] | Float32Array; size?: number };

const uniformAccessor = (uniforms: Uniform[], index: number) => ({
  get: () => uniforms[index].data[0],
  set: (value: number) => {
    uniforms[index].data[0] = value;
  },
});

export const tiles = ({ count = 1, shift = 0 }: { count?: number; shift?: number } = {}) => {
  const uniforms: Uniform[] = [
    { name: 'u_tiles', type: 'f', data: [count] },
    { name: 'u_tileShift', type: 'f', data: [shift] },
  ];
  const tilesCount = uniformAccessor(uniforms, 0);
  const tileShift = uniformAccessor(uniforms, 1);

  return {
    fragment: {
      uniform: { u_tiles: 'float', u_tileShift: 'float' },
      source: `
    vec2 tileGrid = sourceCoord * u_tiles;
    float tileRow = floor(tileGrid.y);
    tileGrid.x += u_tileShift * (mod(tileRow, 2.0) * 2.0 - 1.0);
    vec2 tileIndex = floor(tileGrid);
    vec2 tileCell = fract(tileGrid);
    sourceCoord = mix(tileCell, 1.0 - tileCell, mod(tileIndex, 2.0));`,
    },
    uniforms,
    get count() {
      return tilesCount.get();
    },
    set count(value: number) {
      tilesCount.set(value);
    },
    get shift() {
      return tileShift.get();
    },
    set shift(value: number) {
      tileShift.set(value);
    },
  };
};

const ASCII_GLYPHS = [4096, 65600, 332772, 15255086, 23385164, 15252014, 13199452, 11512810];

export const ascii = ({
  columns = 96,
  aspect = 1.6,
  split = 1,
}: { columns?: number; aspect?: number; split?: number } = {}) => {
  const uniforms: Uniform[] = [
    { name: 'u_asciiColumns', type: 'f', data: [columns] },
    { name: 'u_asciiAspect', type: 'f', data: [aspect] },
    { name: 'u_asciiSplit', type: 'f', data: [split] },
  ];
  const asciiColumns = uniformAccessor(uniforms, 0);
  const asciiSplit = uniformAccessor(uniforms, 2);
  const glyphs = ASCII_GLYPHS.map(
    (glyph, index) =>
      `if (asciiGray > ${((index + 1) / (ASCII_GLYPHS.length + 1)).toFixed(3)}) asciiGlyph = ${glyph}.0;`,
  ).join('\n    ');

  return {
    fragment: {
      uniform: { u_asciiColumns: 'float', u_asciiAspect: 'float', u_asciiSplit: 'float' },
      constant: `
float asciiCharacter(float glyph, vec2 position) {
    position = floor(position * vec2(4.0, -4.0) + 2.5);
    if (clamp(position.x, 0.0, 4.0) == position.x && clamp(position.y, 0.0, 4.0) == position.y) {
        if (mod(floor(glyph / exp2(position.x + 5.0 * position.y)), 2.0) == 1.0) {
            return 1.0;
        }
    }
    return 0.0;
}`,
      source: `
    vec2 asciiGrid = vec2(u_asciiColumns, floor(u_asciiColumns / u_asciiAspect));
    vec2 asciiInner = fract(sourceCoord * asciiGrid) * 2.0 - 1.0;
    float asciiOn = step(v_texCoord.x, u_asciiSplit);
    sourceCoord = mix(sourceCoord, (floor(sourceCoord * asciiGrid) + 0.5) / asciiGrid, asciiOn);`,
      main: `
    float asciiGray = dot(color, lumcoeff);
    float asciiGlyph = 0.0;
    ${glyphs}
    vec3 asciiColor = mix(vec3(0.02, 0.03, 0.05), color * 1.35, asciiCharacter(asciiGlyph, asciiInner));
    color = mix(color, asciiColor, asciiOn);`,
    },
    uniforms,
    get columns() {
      return asciiColumns.get();
    },
    set columns(value: number) {
      asciiColumns.set(value);
    },
    get split() {
      return asciiSplit.get();
    },
    set split(value: number) {
      asciiSplit.set(value);
    },
  };
};

export const trail = ({
  length = 28,
  life = 1.1,
  radius = 0.14,
  strength = 0.012,
  spacing = 0.008,
}: {
  length?: number;
  life?: number;
  radius?: number;
  strength?: number;
  spacing?: number;
} = {}) => {
  const points = new Float32Array(length * 3).fill(-1000);
  const uniforms: Uniform[] = [
    { name: 'u_trail', type: 'f', size: 3, data: points },
    { name: 'u_trailTime', type: 'f', data: [0] },
    { name: 'u_trailLife', type: 'f', data: [life] },
    { name: 'u_trailRadius', type: 'f', data: [radius] },
    { name: 'u_trailStrength', type: 'f', data: [strength] },
  ];
  let head = 0;
  let pointerX = 0.5;
  let last = { x: -1, y: -1 };

  const push = (y: number) => {
    if (Math.hypot(pointerX - last.x, y - last.y) < spacing) {
      return;
    }
    points.set([pointerX, 1 - y, uniforms[1].data[0]], head * 3);
    head = (head + 1) % length;
    last = { x: pointerX, y };
  };

  return {
    fragment: {
      uniform: {
        [`u_trail[${length}]`]: 'vec3',
        u_trailTime: 'float',
        u_trailLife: 'float',
        u_trailRadius: 'float',
        u_trailStrength: 'float',
      },
      constant: `const int TRAIL_LENGTH = ${length};`,
      source: `
    vec2 trailPush = vec2(0.0);
    float trailGlow = 0.0;
    for (int i = 0; i < TRAIL_LENGTH; i++) {
        vec3 trailPoint = u_trail[i];
        float trailAge = u_trailTime - trailPoint.z;
        float trailLife = clamp(1.0 - trailAge / u_trailLife, 0.0, 1.0);
        vec2 trailDelta = (v_texCoord - trailPoint.xy) * vec2(1.6, 1.0);
        float trailDistance = length(trailDelta);
        float trailFalloff = (1.0 - smoothstep(0.0, u_trailRadius, trailDistance)) * trailLife;
        float trailWave = sin(trailDistance / u_trailRadius * 18.0 - trailAge * 14.0) * trailFalloff;
        trailPush += trailDelta / max(trailDistance, 0.0001) * trailWave;
        trailGlow += trailWave;
    }
    sourceCoord -= trailPush * u_trailStrength;`,
      main: `
    color += vec3(0.16, 0.2, 0.26) * clamp(trailGlow, -1.0, 1.0);`,
    },
    uniforms,
    set time(value: number) {
      uniforms[1].data[0] = value;
    },
    set x(value: number) {
      pointerX = value;
    },
    set y(value: number) {
      push(value);
    },
  };
};

export const landingEffects = { tiles, ascii, trail };
