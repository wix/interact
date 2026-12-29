import { describe, expect, it } from 'vitest';
import { describeOps, listOps } from '../src';

describe('describeOps', () => {
  it('lists every op with a signature and a doc', () => {
    const text = describeOps();
    const ops = listOps();
    expect(ops.length).toBeGreaterThan(90);
    for (const op of ops) {
      expect(op.doc.length).toBeGreaterThan(2);
      expect(text).toContain(`${op.name}(`);
    }
  });

  it('marks optional ports and defaults', () => {
    const text = describeOps();
    expect(text).toContain('vec4(x: gen?, y: gen?, z: gen?, w: gen?) → vec4');
    expect(text).toContain('wrap: transparent|clamp|repeat|mirror = "transparent"');
  });
});
