import { describe, expect, it } from 'vitest';

import { planReleaseCleanup } from '../dev/release-policy.mjs';

let nextId = 1;
function release(
  tag: string,
  options: { draft?: boolean; prerelease?: boolean; size?: number } = {},
) {
  const size = options.size ?? 1_500_000_000;
  return {
    id: nextId++,
    tag_name: tag,
    draft: options.draft ?? false,
    prerelease: options.prerelease ?? tag.includes('-'),
    assets: size === 0 ? [] : [{ size }],
  };
}

const deletedTags = (releases: ReturnType<typeof release>[], targetTag: string) =>
  planReleaseCleanup({ releases, targetTag }).deleted.map(({ tag }) => tag);

describe('release cleanup policy', () => {
  it('keeps the last five stable releases regardless of their size', () => {
    const releases = ['1', '2', '3', '4', '5', '6', '7'].map((minor) => release(`v0.${minor}.0`));

    expect(deletedTags(releases, 'v0.7.0')).toEqual(['v0.1.0', 'v0.2.0']);
  });

  it('keeps the previous prerelease so an rc1 to rc2 update can run', () => {
    const releases = [
      release('v0.6.0'),
      release('v0.7.0-beta.1'),
      release('v0.7.0-rc.1'),
      release('v0.7.0-rc.2'),
    ];

    expect(deletedTags(releases, 'v0.7.0-rc.2')).toEqual(['v0.7.0-beta.1']);
  });

  it('does not count prereleases against the five stable releases', () => {
    const releases = [
      ...['1', '2', '3', '4', '5'].map((minor) => release(`v0.${minor}.0`)),
      release('v0.6.0-rc.1'),
    ];

    expect(deletedTags(releases, 'v0.6.0-rc.1')).toEqual([]);
  });

  it('orders by version, not by list position', () => {
    const releases = ['0.10.0', '0.2.0', '0.9.0', '0.1.0', '0.3.0', '0.4.0'].map((version) =>
      release(`v${version}`),
    );

    expect(deletedTags(releases, 'v0.10.0')).toEqual(['v0.1.0']);
  });

  it('never deletes newer releases or releases this pipeline did not create', () => {
    const releases = [
      release('v1.0.0'),
      release('manual-snapshot'),
      release('v0.9.0-rc.1'),
      release('v0.9.0-rc.2'),
      release('v0.9.0-rc.3'),
      release('v0.8.0', { draft: true, size: 0 }),
    ];

    expect(deletedTags(releases, 'v0.9.0-rc.3')).toEqual(['v0.8.0', 'v0.9.0-rc.1']);
  });

  it.each([
    ['missing', []],
    ['still a draft', [release('v0.7.0', { draft: true })]],
    ['without assets', [release('v0.7.0', { size: 0 })]],
  ])('refuses to delete anything while the new release is %s', (_state, target) => {
    expect(() =>
      planReleaseCleanup({ releases: [release('v0.1.0'), ...target], targetTag: 'v0.7.0' }),
    ).toThrow(/refusing to delete/);
  });
});
