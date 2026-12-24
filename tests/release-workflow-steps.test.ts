import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8');

/** Text of one named step, up to the next step or job. */
function step(name: string): string {
  const start = workflow.indexOf(`- name: ${name}\n`);
  expect(start, name).toBeGreaterThan(-1);
  return workflow.slice(start).split(/\n {6}- |\n {2}[a-z-]+:\n/)[0]!;
}

describe('release workflow steps', () => {
  it.each([
    ['true', 'false'],
    ['false', 'true'],
    ['true', 'true'],
  ])('writes the Linux summary with AppImage=%s and deb=%s', (appimage, deb) => {
    const source = step('Exercise hosted AppImage and deb packages');
    const block = /\n {10}\{\n([\s\S]*?)\n {10}\} >> "\$GITHUB_STEP_SUMMARY"/.exec(source)?.[1];
    const result = spawnSync('bash', ['-euo', 'pipefail', '-c', `{\n${block}\n} >/dev/null`], {
      env: { ...process.env, BUILD_APPIMAGE: appimage, BUILD_DEB: deb },
    });
    expect(block).toBeTruthy();
    expect(result.status).toBe(0);
  });

  it('asks the uninstall registry where the per-machine installer put the app', () => {
    const smoke = step('Exercise NSIS rc1 to rc2 update');
    expect(smoke).toContain('HKLM:');
    expect(smoke).toContain('InstallLocation');
    expect(smoke).not.toContain('LOCALAPPDATA');
  });

  it('checks for the previous candidate before publishing an rc2', () => {
    expect(
      workflow.indexOf('Require the previous release candidate for the update smoke'),
    ).toBeLessThan(workflow.indexOf('gh release create'));
  });

  it('deletes the Android keystore right after the build, even on failure', () => {
    const cleanup = step('Delete the release keystore');
    expect(cleanup).toContain('if: always()');
    expect(cleanup).toContain('rm -f "$RUNNER_TEMP/mibbeacon-release.jks"');
    expect(workflow.indexOf('Delete the release keystore')).toBeLessThan(
      workflow.indexOf('android-emulator-runner@'),
    );
  });

  it('pins the Linux runner image and enables KVM before the emulator starts', () => {
    expect(workflow).not.toContain('ubuntu-latest');
    expect(
      readFileSync(new URL('../dev/release-selection.mjs', import.meta.url), 'utf8'),
    ).not.toContain('ubuntu-latest');
    const kvm = workflow.indexOf('Enable KVM for the Android emulator');
    expect(kvm).toBeGreaterThan(-1);
    expect(kvm).toBeLessThan(workflow.indexOf('android-emulator-runner@'));
    expect(step('Validate signed release APK native effects in Android emulator')).toContain(
      'target: google_apis',
    );
  });

  it('publishes curated notes and warns about unsigned packages', () => {
    const { version } = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { version: string };
    expect(existsSync(new URL(`../docs/releases/v${version}.md`, import.meta.url))).toBe(true);
    expect(step('Write release notes')).toContain('## Unsigned packages');
    expect(workflow).toContain('--notes-file release-notes.md');
    expect(workflow).not.toContain('--generate-notes');
  });

  it('opens the packaged payload before anything is published', () => {
    expect(step('Scan desktop application payload')).toContain('apps/desktop/release');
    expect(workflow).toContain('squashfs-tools');
  });

  it('publishes server images by digest with SBOM, attestation, and licenses', () => {
    const build = step('Build and push the server images');
    expect(build).toContain('--sbom=true --provenance=mode=max');
    expect(build).toContain('"containerimage.digest"');
    expect(build).toContain('server-licenses.json');
    for (const name of ['server', 'worker']) {
      const attest = step('Attest the ' + name + ' image');
      expect(attest).toMatch(/attest-build-provenance@[0-9a-f]{40} /);
      expect(attest).toContain('subject-digest: ' + '\u0024{{ steps.build.outputs.' + name + ' }}');
    }
    expect(workflow).toContain('needs: [verify, desktop, flatpak, android, ios, server-images]');
    expect(workflow).toContain('attestations: write');
  });
});
