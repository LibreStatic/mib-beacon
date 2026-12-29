import { beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ OS: 'android', Version: 33 as number | string }));
vi.mock('react-native', () => ({ Platform: platform }));

import { readerGroup } from './reader-group';

describe('readerGroup', () => {
  beforeEach(() => Object.assign(platform, { OS: 'android', Version: 33 }));

  it('adds no Tab stop on Android', () => {
    expect(readerGroup()).toEqual({ screenReaderFocusable: true });
  });

  it('is an accessible view elsewhere, and on Android 8', () => {
    platform.Version = 27;
    expect(readerGroup()).toEqual({ accessible: true });
    Object.assign(platform, { OS: 'ios', Version: '18.0' });
    expect(readerGroup()).toEqual({ accessible: true });
    Object.assign(platform, { OS: 'web', Version: 0 });
    expect(readerGroup()).toEqual({ accessible: true });
  });
});
