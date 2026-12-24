import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('versioned AGENTS validation matrix', () => {
  const matrix = JSON.parse(fs.readFileSync('dev/audit/validation-matrix.v1.json', 'utf8')) as {
    schemaVersion: number;
    routes: { id: string }[];
    viewports: { id: string; width: number; height: number }[];
    browserAssertions: string[];
    nativeAssertions: string[];
  };

  it('covers every route, breakpoint edge, and short landscape viewport', () => {
    expect(matrix.schemaVersion).toBe(1);
    expect(matrix.routes.map(({ id }) => id)).toEqual([
      'browse',
      'live-mibs',
      'results',
      'agents',
      'traps',
      'tools',
      'mibs',
      'settings',
    ]);
    expect(matrix.viewports.map(({ width }) => width)).toEqual(
      expect.arrayContaining([390, 639, 640, 820, 1023, 1024, 1280]),
    );
    expect(matrix.viewports).toContainEqual(
      expect.objectContaining({ id: 'short-landscape', width: 640, height: 480 }),
    );
  });

  it('requires bounds, occlusion, last-control, nested panes, dialogs, native adapters, and freshness', () => {
    expect(matrix.browserAssertions).toEqual(
      expect.arrayContaining([
        'horizontal-bounds',
        'vertical-bounds',
        'hit-target-occlusion',
        'last-control-reachability',
        'nested-pane-viability',
        'dialog-reachability',
        'tested-commit-freshness',
      ]),
    );
    expect(matrix.nativeAssertions).toEqual(
      expect.arrayContaining([
        'android-emulator-launch',
        'notification-permission-and-delivery',
        'binary-png-sharing',
        'tested-commit-freshness',
      ]),
    );
  });

  it('audits every route of the browser audit and executes each declared assertion', () => {
    const script = fs.readFileSync('dev/audit/validation-matrix.py', 'utf8');
    const audit = fs.readFileSync('dev/audit/ui-browser-audit.py', 'utf8');
    const block = audit.split('ROUTES = (')[1]!.split('\nVIEWPORTS')[0]!;
    for (const [, id] of block.matchAll(/\("([a-z-]+)",/g)) {
      expect(matrix.routes.map((route) => route.id)).toContain(id);
    }
    for (const assertion of matrix.browserAssertions) {
      expect(script, assertion).toContain(`"${assertion}"`);
    }
    expect(matrix.routes.some((route) => (route as { split?: boolean }).split)).toBe(true);
    expect(script).toContain('split workspace has no pane divider');
  });

  it('is enforced by CI and Android release jobs', () => {
    const ci = fs.readFileSync('.github/workflows/ci.yml', 'utf8');
    const release = fs.readFileSync('.github/workflows/release.yml', 'utf8');
    const browserAudit = fs.readFileSync('dev/audit/validation-matrix.py', 'utf8');
    expect(ci).toContain('python3 dev/audit/validation-matrix.py');
    expect(ci).toContain('MIB_BEACON_AUDIT_COMMIT: ${{ github.sha }}');
    expect(release).toContain('reactivecircus/android-emulator-runner@');
    expect(release).toContain(
      `dev/audit/android-native-effects/run.sh "$(find apps/mobile/android/app/build/outputs/apk/release -name '*.apk' -print -quit)"`,
    );
    expect(release).toContain('MIB_BEACON_AUDIT_COMMIT="${{ github.sha }}"');
    expect(browserAudit).toContain('"status", "--porcelain=v1", "--untracked-files=all"');
    expect(browserAudit).toContain('cannot attest MIB_BEACON_AUDIT_COMMIT from a dirty worktree');
    const nativeAudit = fs.readFileSync('dev/audit/android-native-effects/run.sh', 'utf8');
    expect(nativeAudit).toContain('dumpsys notification --noredact');
    expect(nativeAudit).toContain('uiautomator dump');
    expect(nativeAudit).toContain("grep -Fq 'PNG_RECEIVER_PASS'");
    expect(nativeAudit).toContain("PNG_FILE='mib-beacon-native-adapter-audit.png'");
    expect(nativeAudit).toContain('testedCommit');
  });
});
