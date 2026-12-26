import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => ({ folders: new Set<string>(), listFails: false }));

vi.mock('expo-file-system', () => {
  class Entry {
    readonly path: string;
    constructor(parent: string | { path: string }, name: string) {
      this.path = `${typeof parent === 'string' ? parent : parent.path}/${name}`;
    }
    get name() {
      return this.path.slice(this.path.lastIndexOf('/') + 1);
    }
    create() {}
  }
  class File extends Entry {}
  class Directory extends Entry {
    override create() {
      disk.folders.add(this.name);
    }
    delete() {
      if (this.name.endsWith('locked')) throw new Error('busy');
      disk.folders.delete(this.name);
    }
    list() {
      if (disk.listFails) throw new Error('unreadable');
      return [...disk.folders]
        .filter((name) => name !== 'shared-files')
        .map((name) => new Directory(this, name));
    }
  }
  return { Directory, File, Paths: { cache: '/cache' } };
});

import { createSharedFile } from '../apps/mobile/src/shared-file';

const NOW = 1_800_000_000_000;
const folder = (minutesAgo: number, suffix: string) => `${NOW - minutesAgo * 60_000}-${suffix}`;
const path = (file: unknown) => (file as { path: string }).path;

describe('files for the share sheet', () => {
  beforeEach(() => {
    disk.folders.clear();
    disk.listFails = false;
  });

  it('keeps a file that another app can still be reading', () => {
    disk.folders.add(folder(5, 'recent'));
    createSharedFile('chart.png', NOW);
    expect(disk.folders).toContain(folder(5, 'recent'));
  });

  it('gives two shares with the same name different files', () => {
    const first = path(createSharedFile('chart.png', NOW));
    const second = path(createSharedFile('chart.png', NOW));
    expect(first).not.toBe(second);
    expect(first.endsWith('/chart.png') && second.endsWith('/chart.png')).toBe(true);
  });

  it('removes old shares and continues when one cannot be removed', () => {
    disk.folders.add(folder(90, 'locked')).add(folder(90, 'old')).add('unknown');
    createSharedFile('chart.png', NOW);
    expect(disk.folders).toContain(folder(90, 'locked'));
    expect(disk.folders).not.toContain(folder(90, 'old'));
    expect(disk.folders).not.toContain('unknown');
  });

  it('still shares when the earlier files cannot be listed', () => {
    disk.listFails = true;
    expect(path(createSharedFile('chart.png', NOW))).toMatch(/\/chart\.png$/);
  });
});
