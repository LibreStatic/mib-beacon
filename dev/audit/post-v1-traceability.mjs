import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PLANS_DIR = join(ROOT, 'docs/plans/post-v1');

/** Commit whose tree the evidence map was last reconciled against. */
const EVIDENCE_COMMIT = 'bc13156';

/** Retained platform observations; an empty list means none has been recorded. */
const PLATFORM_EVIDENCE = {
  '09': ['docs/audits/post-v1-parser-baseline.md'],
  10: ['docs/audits/ui-browser/bc13156a5c30/report.md'],
  11: ['docs/audits/ui-browser/bc13156a5c30/report.md'],
};

/** Gates that need an account, credentials, moderation, a store, or a hosted run. */
const EXTERNAL_GATES = {
  23: 'apt, COPR, and Snap repository accounts and signing credentials',
  24: 'WinGet and Homebrew repository review',
  25: 'Google Play account, signing, policy declarations, and review',
  26: 'Apple Developer account, hosted macOS signing, and App Store review',
};

/** Plans that reconcile others and therefore own no declaration of their own. */
const CROSS_CUTTING_PLANS = new Set(['01', '27']);

const STATUSES = new Set([
  'implemented',
  'partial',
  'platform-evidence-pending',
  'external-gated',
  'post-v1-pending',
  'intentionally-excluded',
]);

/**
 * This map is intentionally conservative: a plan is only `implemented` when
 * both source and test evidence are named. Platform and account gates stay
 * separate from implementation status so this report cannot turn a local
 * build into a publication claim.
 */
export const POST_V1_EVIDENCE = {
  '01': {
    status: 'partial',
    evidence: [
      'packages/core/src/api/engine-api.ts',
      'packages/app/src/capabilities.ts',
      'tests/runtime-capabilities.test.ts',
    ],
    next: 'Retain target-host evidence that every supported runtime reports the capabilities of the matrix test.',
  },
  '02': {
    status: 'partial',
    evidence: [
      'packages/app/src/i18n',
      'packages/app/src/i18n/i18n.test.ts',
      'packages/app/src/i18n/catalog-parity.test.ts',
      'packages/app/src/AppRoot.tsx',
      'packages/app/src/screens/SettingsScreen.tsx',
    ],
    next: 'Interface copy is translated in five locales and laid out right to left; some MIB-set and Live MIB validation messages stay English. Get native-speaker review and native RTL evidence.',
  },
  '03': {
    status: 'partial',
    evidence: [
      'packages/core/src/automation/executors.test.ts',
      'packages/core/src/automation/effects.test.ts',
      'apps/desktop/src/main/host-effects.test.ts',
      'apps/mobile/src/host-effects.test.ts',
      'packages/core/src/automation',
      'packages/core/src/engine.ts',
      'packages/core/src/automation/scheduler.ts',
      'packages/core/src/automation/scheduler.test.ts',
      'packages/core/src/automation/store.ts',
      'packages/core/src/automation/engine-runtime.integration.test.ts',
      'packages/core/src/api/engine-api.ts',
      'packages/core/src/bridge.ts',
      'packages/core/src/proxy.ts',
      'apps/desktop/src/main/index.ts',
      'apps/server/src/server.ts',
    ],
    next: 'Executors, run history, settings rows and palette commands are wired. Delivery of notify, sound and forwarding on desktop and mobile is only unit-tested with fakes; run it on real hosts.',
  },
  '04': {
    status: 'partial',
    evidence: [
      'packages/app/src/automation/action-draft.test.ts',
      'packages/app/src/components/AutomationActionEditor.tsx',
      'packages/app/src/components/AutomationRunHistory.tsx',
      'packages/app/src/automation/watch-conflict.test.ts',
      'packages/app/src/automation/action-draft.ts',
      'packages/app/src/command-palette.ts',
    ],
    next: 'Rule and watch editors are connected to action drafts. Record responsive and native acceptance of the editors and run history, including conflict and uncertain states.',
  },
  '05': {
    status: 'partial',
    evidence: [
      'packages/core/src/db/mib-workspace-store.ts',
      'packages/core/src/db/mib-workspace-store.test.ts',
      'packages/smi/src/semantic-diff.ts',
      'packages/smi/src/semantic-diff.test.ts',
      'packages/core/src/mib-workspace-service.ts',
      'packages/core/src/mib-workspace-service.test.ts',
      'packages/core/src/api/engine-api.ts',
      'packages/core/src/bridge.ts',
      'packages/core/src/bridge.test.ts',
      'packages/core/src/proxy.ts',
      'packages/core/src/proxy.test.ts',
      'packages/app/src/mib-workspace/editor-types.ts',
      'packages/app/src/mib-workspace/editor-model.test.ts',
      'packages/app/src/components/MibSourceEditor.web.tsx',
      'packages/app/src/components/MibSourceEditor.native.tsx',
      'packages/app/src/components/MibSourceEditor.tsx',
      'packages/app/src/screens/MibWorkspaceScreen.tsx',
      'packages/app/src/mib-workspace-ui.test.ts',
      'packages/app/src/screens/SettingsScreen.tsx',
      'packages/app/src/settings-preference-catalog.ts',
      'packages/app/src/store.ts',
      'packages/app/src/keyboard-action-catalog.ts',
      'packages/app/src/navigation.ts',
      'packages/core/src/mibs.test.ts',
    ],
    next: 'Run browser/Android acceptance for editor adapters, hostile themes, conflict reconciliation, history, and export; then record evidence.',
  },
  '06': {
    status: 'partial',
    evidence: [
      'packages/resolver/src/sources/webdav.ts',
      'packages/resolver/src/sources/webdav.test.ts',
      'packages/resolver/src/ftp.ts',
      'packages/resolver/src/ftp.test.ts',
      'packages/transport/src/node/ssh.ts',
      'packages/transport/src/node/ssh.test.ts',
      'packages/core/src/resolver-service.ts',
      'packages/core/src/resolver-engine.test.ts',
      'packages/app/src/components/RemoteSourceBrowser.tsx',
      'packages/app/src/resolver-source-browser.test.ts',
    ],
    next: 'Run the localhost multi-protocol fixture and Android/native capability sweep; then record host-key rotation, FTPS, cancellation, and browser evidence.',
  },
  '07': {
    status: 'partial',
    evidence: [
      'packages/core/src/resolver-health.ts',
      'packages/core/src/resolver-health.test.ts',
      'packages/core/src/db/migrate.ts',
      'packages/core/src/resolver-service.ts',
      'packages/core/src/resolver-engine.test.ts',
      'packages/core/src/bridge.ts',
      'packages/core/src/bridge.test.ts',
      'packages/app/src/components/ResolverHealthDashboard.tsx',
      'packages/app/src/resolver-health-ui.test.ts',
    ],
    next: 'Run and retain native/browser health evidence, including restart recovery, real protocol probes, hostile themes, and user-facing reconciliation.',
  },
  '08': {
    status: 'partial',
    evidence: [
      'packages/app/src/components/MibPackManager.tsx',
      'packages/resolver/src/packs/manifest.ts',
      'packages/resolver/src/packs/manifest.test.ts',
      'packages/resolver/src/packs/trusted-publishers.ts',
      'packages/resolver/src/index.ts',
      'packages/core/src/db/mib-pack-store.ts',
      'packages/core/src/db/mib-pack-store.test.ts',
      'packages/core/src/db/migrate.ts',
      'packages/core/src/db/migrate.test.ts',
      'packages/core/src/mib-pack-service.ts',
      'packages/core/src/mib-pack-service.test.ts',
      'packages/core/src/api/engine-api.ts',
      'packages/core/src/bridge.ts',
      'packages/core/src/proxy.ts',
      'packages/core/src/events.ts',
    ],
    next: 'The pack manager is wired to trust, consent, install, update and remove. The signature verifier is proven in Node only, not on Hermes; key rotation with an overlap manifest is not implemented.',
  },
  '09': {
    status: 'partial',
    evidence: [
      'packages/smi/src/parse-benchmark.ts',
      'packages/smi/src/parse-benchmark.test.ts',
      'dev/audit/parser-responsiveness.ts',
      'docs/audits/post-v1-parser-baseline.md',
      'packages/smi/src/worker/protocol.ts',
      'packages/smi/src/worker/protocol.test.ts',
      'packages/smi/src/worker/node-client.ts',
      'packages/smi/src/worker/node-worker.ts',
      'packages/smi/src/worker/web-client.ts',
      'packages/smi/src/worker/web-worker.ts',
      'packages/smi/src/worker/worker-client.test.ts',
      'packages/core/src/engine.ts',
      'packages/app/src/file-import.ts',
      'packages/app/src/components/ImportProgressPanel.tsx',
      'packages/app/src/parser-progress.test.ts',
    ],
    next: 'Imports use the parser worker with progress and cancellation. React Native still parses and persists one file in blocking steps with no device measurement, and large imports can stall the renderer for more than 200 ms.',
  },
  10: {
    status: 'partial',
    evidence: [
      'packages/core/src/tools/switch-map/types.ts',
      'packages/core/src/tools/switch-map/normalize.ts',
      'packages/core/src/tools/switch-map/normalize.test.ts',
      'packages/core/src/tools/switch-map/fixtures.ts',
      'packages/core/src/tools/switch-map/service.ts',
      'packages/core/src/tools/switch-map/service.test.ts',
      'packages/core/src/tools/switch-map/diff.ts',
      'packages/core/src/tools/switch-map/diff.test.ts',
      'packages/core/src/db/switch-map-store.ts',
      'packages/core/src/db/switch-map-store-types.ts',
      'packages/core/src/db/switch-map-store.test.ts',
      'packages/core/src/db/migrate.ts',
      'packages/core/src/tools/service.ts',
      'packages/core/src/api/engine-api.ts',
      'packages/core/src/bridge.ts',
      'packages/core/src/proxy.ts',
      'packages/app/src/components/SwitchPortMapper.tsx',
      'packages/app/src/screens/ToolsScreen.tsx',
      'packages/app/src/screens/SettingsScreen.tsx',
      'packages/app/src/store.ts',
      'packages/app/src/switch-map-settings.test.ts',
      'packages/app/src/switch-port-mapper.test.ts',
      'packages/app/src/keyboard-action-catalog.ts',
      'docs/audits/ui-browser/bc13156a5c30/report.md',
    ],
    next: 'Retain full native/browser/RTL/theme acceptance evidence and exercise stale-operation reconciliation on a real host.',
  },
  11: {
    status: 'partial',
    evidence: [
      'packages/core/src/tools/cisco-snapshot/types.ts',
      'packages/core/src/tools/cisco-snapshot/probes.ts',
      'packages/core/src/tools/cisco-snapshot/probes.test.ts',
      'packages/core/src/tools/cisco-snapshot/collectors.ts',
      'packages/core/src/tools/cisco-snapshot/collectors.test.ts',
      'packages/core/src/tools/cisco-snapshot/diff.ts',
      'packages/core/src/tools/cisco-snapshot/diff.test.ts',
      'packages/core/src/db/cisco-snapshot-store.ts',
      'packages/core/src/db/cisco-snapshot-store.test.ts',
      'packages/core/src/db/migrate.ts',
      'packages/core/src/api/engine-api.ts',
      'packages/core/src/bridge.ts',
      'packages/core/src/proxy.ts',
      'packages/core/src/tools/service.ts',
      'packages/app/src/components/CiscoSnapshot.tsx',
      'packages/app/src/screens/ToolsScreen.tsx',
      'packages/app/src/cisco-snapshot.test.ts',
      'packages/app/src/screens/SettingsScreen.tsx',
      'packages/app/src/store.ts',
      'packages/app/src/keyboard-action-catalog.ts',
      'docs/audits/ui-browser/bc13156a5c30/report.md',
    ],
    next: 'Retain browser/native/RTL/theme acceptance and stale-operation reconciliation evidence; real Cisco hardware remains optional.',
  },
  12: {
    status: 'partial',
    evidence: [
      'packages/core/src/exports/monitoring-model.ts',
      'packages/core/src/exports/prometheus.ts',
      'packages/core/src/exports/zabbix.ts',
      'packages/core/src/exports/fixtures/prometheus/if-metrics.expected.yml',
      'packages/core/src/exports/fixtures/zabbix/system.expected.yml',
      'packages/core/src/exports/prometheus.test.ts',
      'packages/core/src/exports/zabbix.test.ts',
      'packages/app/src/components/MonitoringExportWizard.tsx',
      'docs/MONITORING-EXPORTS.md',
      'dev/audit/monitoring-export-validation.mjs',
      'dev/monitoring-export-fixture/compose.yml',
      'dev/monitoring-export-fixture/prometheus/README.md',
      'dev/monitoring-export-fixture/zabbix/README.md',
    ],
    next: 'Retain browser/native acceptance and run the pinned Docker validators when disposable runtime resources are available; record validator versions in the release evidence.',
  },
  13: {
    status: 'partial',
    evidence: [
      'apps/server/src/api/routes-auth.ts',
      'apps/server/src/api/security-regressions.test.ts',
      'packages/control-plane/src/schema.ts',
      'packages/control-plane/src/store.ts',
      'packages/control-plane/src/store.test.ts',
      'packages/control-plane/src/passwords.ts',
      'packages/control-plane/src/passwords.test.ts',
      'packages/control-plane/src/totp.ts',
      'packages/control-plane/src/totp.test.ts',
      'packages/control-plane/src/auth-service.ts',
      'packages/control-plane/src/auth-service.test.ts',
      'packages/control-plane/src/sessions.ts',
      'packages/control-plane/src/sessions.test.ts',
      'packages/control-plane/src/oidc.ts',
      'packages/control-plane/src/oidc.test.ts',
      'packages/control-plane/src/authorization.ts',
      'packages/control-plane/src/authorization.test.ts',
      'packages/control-plane/src/service-accounts.ts',
      'packages/control-plane/src/service-accounts.test.ts',
      'packages/control-plane/src/audit.ts',
      'packages/control-plane/src/audit.test.ts',
      'packages/control-plane/vitest.config.ts',
      'apps/server/src/bootstrap.ts',
      'apps/server/src/bootstrap.test.ts',
      'apps/server/src/server.ts',
      'apps/server/src/control-plane-http.ts',
      'apps/server/src/control-plane-http.test.ts',
      'apps/server/src/transport-security.ts',
      'apps/server/src/transport-security.test.ts',
      'apps/server/vitest.config.ts',
      'docs/APPLIANCE-BOOTSTRAP.md',
    ],
    next: 'OIDC, sessions and the authenticated API are wired. TOTP enrolment does not ask for re-authentication yet, and deployment proxy and direct-TLS wiring still need acceptance evidence.',
  },
  14: {
    status: 'partial',
    evidence: [
      'apps/server/src/workers/tenant-isolation.test.ts',
      'apps/server/src/workers/protocol.ts',
      'apps/server/src/workers/protocol.test.ts',
      'packages/control-plane/src/tenant-keys.ts',
      'packages/control-plane/src/tenant-keys.test.ts',
      'apps/server/src/workers/tenant-volume.ts',
      'apps/server/src/workers/tenant-volume.test.ts',
      'apps/server/src/workers/worker-launcher.ts',
      'apps/server/src/workers/supervisor.ts',
      'apps/server/src/workers/supervisor.test.ts',
      'apps/server/src/workers/worker-main.ts',
      'apps/server/src/workers/worker-main.test.ts',
      'apps/server/Dockerfile.worker',
      'apps/server/src/workers/child-process-launcher.ts',
      'apps/server/src/workers/child-process-launcher.test.ts',
      'apps/server/src/workers/docker-launcher.ts',
      'apps/server/src/workers/docker-launcher.test.ts',
      'apps/server/src/workers/tenant-engine-client.ts',
      'apps/server/src/workers/tenant-engine-client.test.ts',
      'apps/server/src/workers/checkpoint.ts',
      'apps/server/src/workers/checkpoint.test.ts',
      'apps/server/src/workers/in-process-transport.ts',
      'apps/server/src/workers/in-process-transport.test.ts',
      'apps/server/src/workers/socket-transport.ts',
      'apps/server/src/workers/socket-transport.test.ts',
      'apps/server/src/workers/integration.ts',
      'apps/server/src/workers/integration.test.ts',
      'apps/server/src/workers/docker-runtime.ts',
      'apps/server/src/workers/docker-runtime.test.ts',
      'apps/server/src/workers/docker-worker-transport.ts',
      'apps/server/src/workers/docker-worker-transport.test.ts',
      'apps/server/src/workers/docker-tenant-integration.ts',
      'apps/server/src/workers/docker-tenant-integration.test.ts',
      'apps/server/src/workers/worker-handshake.ts',
      'apps/server/src/workers/worker-handshake.test.ts',
      'apps/server/src/workers/worker-image-entrypoint.mjs',
      'apps/server/src/workers/worker-image-entrypoint.test.ts',
      'apps/server/src/workers/worker-process.ts',
      'apps/server/src/workers/worker-process.test.ts',
    ],
    next: 'Run checkpoint and isolation acceptance against an authorized rootful Docker daemon and rootless Podman; neither has been exercised.',
  },
  15: {
    status: 'partial',
    evidence: [
      'apps/server/src/api/routes-engine.ts',
      'apps/server/src/api/api.test.ts',
      'apps/server/src/api/openapi.test.ts',
      'packages/appliance-client/src/client.test.ts',
      'packages/app/src/appliance-admin.test.ts',
      'packages/app/src/appliance-admin-screens.test.tsx',
      'apps/server/src/control-plane-http.ts',
      'apps/server/src/control-plane-http.test.ts',
      'apps/server/src/control-plane-openapi.ts',
      'apps/server/src/server.ts',
    ],
    next: 'Versioned API, generated client and admin screens exist. Some engine methods stay socket-only, operation results are not persisted, and hostile themes were not browser-checked on the admin screens.',
  },
  16: {
    status: 'partial',
    evidence: [
      'apps/server/src/operations/backup-restore.test.ts',
      'apps/server/src/operations/switch-journal.test.ts',
      'apps/server/src/api/routes-backup.ts',
      'packages/app/src/screens/appliance-admin/BackupsSection.tsx',
      '.github/workflows/release.yml',
      'tests/release-workflow-steps.test.ts',
      'compose.yml',
      'apps/server/Dockerfile',
      'apps/server/src/secrets.ts',
      'apps/server/src/secrets.test.ts',
      'apps/server/src/operations/health.ts',
      'apps/server/src/operations/health.test.ts',
      'apps/server/Dockerfile.worker',
      'apps/server/build-server.mjs',
      'README.md',
    ],
    next: 'Backup, restore and upgrade are implemented and unit-tested. The release job that publishes server images with SBOM and attestation has never run on GitHub; rootful Docker and rootless Podman deployments were not exercised.',
  },
  17: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Add desktop daemon/tray lifecycle using service-manager persistence rather than UI survival assumptions.',
  },
  18: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Implement Android foreground-service runtime only after explicit notification permission and persisted-work contracts.',
  },
  19: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Add the local engine CLI after workspace, resolver and export contracts stabilize; the existing server maintenance command line is not it. Never share the desktop database concurrently.',
  },
  20: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Add the remote CLI on top of the generated appliance client once local command schemas are stable.',
  },
  21: {
    status: 'partial',
    evidence: [
      'packages/core/src/diagnostics/service.ts',
      'packages/core/src/diagnostics/service.test.ts',
      'packages/app/src/components/DiagnosticsExport.tsx',
      'packages/app/src/issue-guide.ts',
      'packages/app/src/issue-guide.test.ts',
      'docs/REPORTING-BUGS.md',
      '.github/ISSUE_TEMPLATE/bug_report.yml',
    ],
    next: 'Run native/browser acceptance and preserve the local-only/no-upload boundary; record redaction and issue-guide evidence.',
  },
  22: {
    status: 'partial',
    evidence: [
      'dev/visual/screenshots.spec.ts',
      'dev/visual/scenarios.mjs',
      'dev/visual/harness.mjs',
      'dev/visual/run.mjs',
      'playwright.config.ts',
      'docs/VISUAL-REGRESSION.md',
      'packages/app/src/motion-harness.test.ts',
      'packages/ui/src/motion.ts',
      'packages/ui/src/motion.test.ts',
      'packages/ui/src/primitives.tsx',
      'packages/ui/src/dialog.tsx',
      'packages/ui/src/index.ts',
      'packages/app/src/motion-preference.ts',
      'packages/app/src/motion-preference.test.ts',
      'packages/app/src/motion-settings.test.ts',
      'packages/app/src/components/ToastHost.tsx',
      'packages/app/src/motion-components.test.ts',
    ],
    next: 'Web screenshot regression covers workspaces and Administration with fixed fixtures; its CI job has not run on a hosted runner. Dialogs, the palette, hostile themes, content below the first viewport and native shells are not covered.',
  },
  23: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Write and locally verify apt, COPR, and Snap packaging artifacts.',
  },
  24: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Write WinGet and Homebrew manifests and record target-host install evidence.',
  },
  25: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Write the Play publishing workflow, listing, and policy artifacts with tests.',
  },
  26: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Write the privacy manifest, archive workflow, and store metadata with tests.',
  },
  27: {
    status: 'partial',
    evidence: [
      'docs/plans/README.md',
      'docs/MONITORING-EXPORTS.md',
      'packages/app/src/issue-guide.ts',
      'dev/audit/post-v1-traceability.mjs',
      'tests/post-v1-traceability.test.ts',
    ],
    next: 'Regenerate the traceability report after each delivered wave and update authoritative plan evidence/status without conflating external gates.',
  },
};

function planFiles() {
  return readdirSync(PLANS_DIR)
    .filter((file) => /^2026-07-20-\d{2}-.+\.md$/.test(file))
    .sort();
}

function read(path) {
  return readFileSync(join(ROOT, path), 'utf8');
}

/** Rows of the "Declaration traceability" table in the post-v1 index. */
function declarationRows(readme) {
  const section = readme.split(/^## Declaration traceability$/m)[1]?.split(/^## /m)[0] ?? '';
  return section
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) => {
      const [declaration = '', source = '', disposition = ''] = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim());
      const owners = [...disposition.matchAll(/(\d{2})(?:–(\d{2}))?/g)].flatMap(([, from, to]) => {
        const first = Number(from);
        const last = Number(to ?? from);
        return Array.from({ length: last - first + 1 }, (_, index) =>
          String(first + index).padStart(2, '0'),
        );
      });
      return { declaration, source, disposition, owners };
    });
}

export function buildTraceability({
  readme = read('docs/plans/post-v1/README.md'),
  evidence = POST_V1_EVIDENCE,
} = {}) {
  const files = planFiles();
  const plans = files.map((file) => {
    const id = file.slice('2026-07-20-'.length, '2026-07-20-'.length + 2);
    const heading = read(join('docs/plans/post-v1', file)).match(/^# (.+)$/m)?.[1] ?? file;
    const entry = evidence[id];
    if (!entry) throw new Error(`Missing evidence map entry for plan ${id}`);
    return {
      id,
      file,
      title: heading,
      validation: entry.evidence.filter((path) => /(\.test\.tsx?|test_[^/]+\.py)$/.test(path)),
      platformEvidence: PLATFORM_EVIDENCE[id] ?? [],
      externalGate: EXTERNAL_GATES[id] ?? 'none',
      commit: EVIDENCE_COMMIT,
      ...entry,
    };
  });

  const linkedPlans = [...readme.matchAll(/\((2026-07-20-\d{2}-.+?\.md)\)/g)].map(
    (match) => match[1],
  );
  const missingLinks = files.filter((file) => !linkedPlans.includes(file));

  const rows = declarationRows(readme);
  const planIds = new Set(plans.map((plan) => plan.id));
  const owned = new Set(rows.flatMap((row) => row.owners));
  const missingDeclarations = rows.length
    ? plans.map((plan) => plan.id).filter((id) => !owned.has(id) && !CROSS_CUTTING_PLANS.has(id))
    : ['declaration traceability table'];
  const invalidDeclarations = rows
    .filter(
      (row) =>
        !row.declaration ||
        !row.source ||
        !row.owners.length ||
        row.owners.some((id) => !planIds.has(id)),
    )
    .map((row) => row.declaration || row.disposition);
  const duplicateOwners = rows
    .map((row) => row.declaration.toLowerCase())
    .filter((name, index, names) => names.indexOf(name) !== index);

  const missingEvidence = plans
    .filter(
      (plan) =>
        (plan.status === 'implemented' && (!plan.evidence.length || !plan.validation.length)) ||
        [...plan.evidence, ...plan.platformEvidence].some((path) => !existsSync(join(ROOT, path))),
    )
    .map((plan) => plan.id);
  const incompleteEntries = plans
    .filter((plan) => !plan.commit || !plan.externalGate || !plan.next)
    .map((plan) => plan.id);
  const invalidStatuses = plans
    .filter(
      (plan) =>
        !STATUSES.has(plan.status) ||
        // Only the gate may be missing: the local work has to exist first.
        (plan.status === 'external-gated' &&
          (plan.externalGate === 'none' || !plan.evidence.length)) ||
        (plan.status === 'platform-evidence-pending' && !plan.validation.length),
    )
    .map((plan) => plan.id);

  const checks = {
    missingLinks,
    missingDeclarations,
    invalidDeclarations,
    duplicateOwners,
    missingEvidence,
    incompleteEntries,
    invalidStatuses,
  };
  return {
    schemaVersion: 2,
    generatedAt: new Date().toISOString(),
    declarations: rows,
    plans,
    checks: { ...checks, ok: Object.values(checks).every((list) => list.length === 0) },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const report = buildTraceability();
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.checks.ok) process.exitCode = 1;
}
