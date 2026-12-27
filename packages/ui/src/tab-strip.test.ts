import { describe, expect, it } from 'vitest';
import { centeredOffset, hiddenSides } from './tab-strip';

const strip = { viewport: 400, content: 1000 };

describe('tab strip', () => {
  it('tells which sides hide more tabs', () => {
    expect(hiddenSides({ ...strip, offset: 0 })).toEqual({ left: false, right: true });
    expect(hiddenSides({ ...strip, offset: 300 })).toEqual({ left: true, right: true });
    expect(hiddenSides({ ...strip, offset: 599.5 })).toEqual({ left: true, right: false });
  });

  it('hides nothing when every tab fits', () => {
    expect(hiddenSides({ viewport: 400, content: 380, offset: 0 })).toEqual({
      left: false,
      right: false,
    });
  });

  it('reads the negative offsets of a right-to-left strip in a browser', () => {
    const rtl = { ...strip, negativeOffsets: true };
    expect(hiddenSides({ ...rtl, offset: 0 })).toEqual({ left: true, right: false });
    expect(hiddenSides({ ...rtl, offset: -600 })).toEqual({ left: false, right: true });
  });

  it('centers a tab and stops at the ends', () => {
    expect(centeredOffset({ x: 0, width: 100 }, strip)).toBe(0);
    expect(centeredOffset({ x: 450, width: 100 }, strip)).toBe(300);
    expect(centeredOffset({ x: 900, width: 100 }, strip)).toBe(600);
    expect(centeredOffset({ x: 900, width: 100 }, { ...strip, negativeOffsets: true })).toBe(0);
    expect(centeredOffset({ x: 0, width: 100 }, { ...strip, negativeOffsets: true })).toBe(-600);
  });
});
