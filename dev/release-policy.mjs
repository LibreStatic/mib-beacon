import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Number of stable releases that survive housekeeping, the new one included. */
export const KEPT_STABLE_RELEASES = 5;

const VERSION_TAG = /^v(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

function parseTag(tag) {
  const match = VERSION_TAG.exec(String(tag ?? ''));
  if (!match) return null;
  return { numbers: match.slice(1, 4).map(Number), pre: match[4]?.split('.') ?? [] };
}

/** SemVer precedence of two parsed version tags. */
function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    const difference = left.numbers[index] - right.numbers[index];
    if (difference !== 0) return Math.sign(difference);
  }
  if (!left.pre.length || !right.pre.length) {
    return Math.sign(right.pre.length - left.pre.length);
  }
  for (let index = 0; index < Math.max(left.pre.length, right.pre.length); index += 1) {
    const a = left.pre[index];
    const b = right.pre[index];
    if (a === undefined) return -1;
    if (b === undefined) return 1;
    if (a === b) continue;
    const aNumber = /^\d+$/.test(a);
    const bNumber = /^\d+$/.test(b);
    if (aNumber && bNumber) return Math.sign(Number(a) - Number(b));
    if (aNumber !== bNumber) return aNumber ? -1 : 1;
    return a < b ? -1 : 1;
  }
  return 0;
}

function assetBytes(release) {
  return (release.assets ?? []).reduce((total, asset) => total + Number(asset.size ?? 0), 0);
}

function kind(release) {
  if (release.draft) return 'draft';
  return release.prerelease ? 'prerelease' : 'stable';
}

/**
 * Plan release deletions without mutating GitHub state.
 *
 * Retention: the newest {@link KEPT_STABLE_RELEASES} stable releases and the
 * previous prerelease. Everything else is deleted, except releases newer than the
 * target and releases whose tag is not a version (they were not created by this
 * pipeline). Git tags are never touched.
 *
 * The plan is refused unless the target release is already published with assets,
 * so a failed or partial publication can never remove older downloads.
 */
export function planReleaseCleanup({ releases, targetTag }) {
  const target = releases.find((release) => release.tag_name === targetTag);
  const targetVersion = parseTag(targetTag);
  if (!targetVersion) throw new Error(`Target tag ${targetTag} is not a version tag`);
  if (!target || target.draft || assetBytes(target) === 0) {
    throw new Error(
      `Release ${targetTag} is not published with assets; refusing to delete any release`,
    );
  }

  const versioned = releases
    .map((release) => ({ release, version: parseTag(release.tag_name) }))
    .filter((entry) => entry.version)
    .sort((left, right) => compareVersions(right.version, left.version));

  const kept = new Set([target]);
  const stable = versioned.filter(({ release }) => kind(release) === 'stable');
  for (const { release } of stable.slice(0, KEPT_STABLE_RELEASES)) kept.add(release);
  const previousPrerelease = versioned.find(
    ({ release, version }) =>
      kind(release) === 'prerelease' && compareVersions(version, targetVersion) < 0,
  );
  if (previousPrerelease) kept.add(previousPrerelease.release);

  const deleted = versioned
    .filter(
      ({ release, version }) => !kept.has(release) && compareVersions(version, targetVersion) < 0,
    )
    // Oldest first, so an interrupted run leaves the most useful history.
    .reverse()
    .map(({ release }) => ({
      id: release.id,
      tag: release.tag_name,
      bytes: assetBytes(release),
      kind: kind(release),
    }));
  const deletedIds = new Set(deleted.map(({ id }) => id));

  return {
    target: targetTag,
    kept: releases.filter(({ id }) => !deletedIds.has(id)).map((release) => release.tag_name),
    deleted,
  };
}

function readArguments(argv) {
  const values = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith('--') || value === undefined) {
      throw new Error(`Invalid argument near ${key ?? '<end>'}`);
    }
    values.set(key.slice(2), value);
  }
  return values;
}

function main() {
  const args = readArguments(process.argv.slice(2));
  const releasesPath = args.get('releases');
  const targetTag = args.get('target-tag');
  if (!releasesPath || !targetTag) {
    throw new Error('Required: --releases FILE --target-tag TAG');
  }

  const parsed = JSON.parse(readFileSync(releasesPath, 'utf8'));
  const releases = Array.isArray(parsed[0]) ? parsed.flat() : parsed;
  const plan = planReleaseCleanup({ releases, targetTag });
  process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
