import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ platform: { OS: 'android' }, share: vi.fn() }));
const copyResultText = vi.hoisted(() => vi.fn());
vi.mock('react-native', () => ({ Platform: native.platform, Share: { share: native.share } }));
vi.mock('./query-result-actions', () => ({ copyResultText }));

import { copyOrShareText } from './share-text';

describe('copy or share text', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens the share sheet on native, which has no browser clipboard', async () => {
    native.platform.OS = 'android';
    await expect(copyOrShareText('SHA256:ab')).resolves.toBe('shared');
    expect(native.share).toHaveBeenCalledWith({ message: 'SHA256:ab' });
    expect(copyResultText).not.toHaveBeenCalled();
  });

  it('copies on the web', async () => {
    native.platform.OS = 'web';
    await expect(copyOrShareText('SHA256:ab')).resolves.toBe('copied');
    expect(copyResultText).toHaveBeenCalledWith('SHA256:ab');
    expect(native.share).not.toHaveBeenCalled();
  });
});
