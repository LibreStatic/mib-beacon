import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareText } from './share-text';
import { toolsScreenSource } from './tools-screen-source.test-helper';

const share = vi.hoisted(() => vi.fn());
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Share: { share } }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Tools text exports', () => {
  it('downloads CSV files in a web browser instead of using the unsupported share API', async () => {
    vi.useFakeTimers();
    const anchor = { href: '', download: '', click: vi.fn() };
    const blobs: Blob[] = [];
    vi.stubGlobal('document', { createElement: () => anchor });
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      blobs.push(blob as Blob);
      return 'blob:csv';
    });
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    await shareText('a,b', 'walk-diff.csv');

    expect(share).not.toHaveBeenCalled();
    expect(anchor.click).toHaveBeenCalled();
    expect(anchor.download).toBe('walk-diff.csv');
    expect(blobs[0]!.type).toBe('text/csv;charset=utf-8');
    // Revoking straight away can produce an empty download.
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:csv');
  });

  it('routes every Tools text export through that download path', () => {
    expect(toolsScreenSource).not.toContain('Share.share');
    for (const file of ["'walk-diff.csv'", 'item.name}.csv', "'switch-map.csv'"])
      expect(toolsScreenSource).toContain(file);
  });
});
