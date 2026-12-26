import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => new Map<string, number | null>());

vi.mock('expo-file-system', () => {
  class File {
    readonly path: string;
    constructor(parent: { path: string }, name: string) {
      this.path = `${parent.path}/${name}`;
    }
    get exists() {
      return disk.has(this.path);
    }
    get modificationTime() {
      return disk.get(this.path) ?? null;
    }
    create() {
      if (this.exists) throw new Error('File already exists');
      disk.set(this.path, Date.now());
    }
    delete() {
      if (this.path.endsWith('locked.png')) throw new Error('busy');
      disk.delete(this.path);
    }
  }
  class Directory {
    readonly path: string;
    constructor(parent: string, name: string) {
      this.path = `${parent}/${name}`;
    }
    create() {}
    list() {
      return [...disk.keys()].map((path) => new File(this, path.slice(this.path.length + 1)));
    }
  }
  return { Directory, File, Paths: { cache: '/cache' } };
});

import { createSharedFile } from '../apps/mobile/src/shared-file';

const NOW = 1_800_000_000_000;
const minutes = (count: number) => NOW - count * 60_000;

describe('files for the share sheet', () => {
  beforeEach(() => disk.clear());

  it('keeps a file that another app can still be reading', () => {
    disk.set('/cache/shared-files/recent.png', minutes(5));
    createSharedFile('chart.png', NOW);
    expect([...disk.keys()]).toEqual([
      '/cache/shared-files/recent.png',
      '/cache/shared-files/chart.png',
    ]);
  });

  it('removes files from old shares and continues when one cannot be removed', () => {
    disk.set('/cache/shared-files/locked.png', minutes(90));
    disk.set('/cache/shared-files/old.pcapng', minutes(90));
    disk.set('/cache/shared-files/unknown.png', null);
    createSharedFile('chart.png', NOW);
    expect([...disk.keys()]).toEqual([
      '/cache/shared-files/locked.png',
      '/cache/shared-files/unknown.png',
      '/cache/shared-files/chart.png',
    ]);
  });

  it('replaces a file with the same name', () => {
    disk.set('/cache/shared-files/chart.png', minutes(5));
    expect(createSharedFile('chart.png', NOW).exists).toBe(true);
  });
});
