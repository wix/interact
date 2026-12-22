import { describe, expect, it } from 'vitest';
import { sequenceOffsets } from './TimelineEngine';

describe('sequenceOffsets', () => {
  it('staggers steps linearly by default', () => {
    expect(sequenceOffsets(4, 100)).toEqual([0, 100, 200, 300]);
  });

  it('starts a single step immediately', () => {
    expect(sequenceOffsets(1, 100)).toEqual([0]);
  });

  it('distributes offsets with the offset easing', () => {
    const offsets = sequenceOffsets(5, 100, 'quadIn');
    expect(offsets[0]).toBe(0);
    expect(offsets[4]).toBe(400);
    expect(offsets[1]).toBeLessThan(100);
  });
});
