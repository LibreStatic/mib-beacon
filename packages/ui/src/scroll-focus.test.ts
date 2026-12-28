import { describe, expect, it } from 'vitest';
import { contentFits, isOwnFocus } from './scroll-focus';

describe('contentFits', () => {
  it('is false until both sizes are known', () => {
    expect(contentFits(undefined, 100)).toBe(false);
    expect(contentFits(100, undefined)).toBe(false);
    expect(contentFits(0, 0)).toBe(false);
  });

  it('accepts empty content and rounding of one point', () => {
    expect(contentFits(0, 100)).toBe(true);
    expect(contentFits(100.6, 100)).toBe(true);
    expect(contentFits(102, 100)).toBe(false);
  });
});

describe('isOwnFocus', () => {
  it('ignores the focus of a child', () => {
    const view = {};
    expect(isOwnFocus({ target: view, currentTarget: view })).toBe(true);
    expect(isOwnFocus({ target: {}, currentTarget: view })).toBe(false);
  });
});
