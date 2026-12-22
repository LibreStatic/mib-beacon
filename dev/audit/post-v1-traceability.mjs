import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PLANS_DIR = join(ROOT, 'docs/plans/post-v1');

/**
 * This map is intentionally conservative: a plan is only `implemented` when
 * both source and test evidence are named. Platform and account gates stay
 * separate from implementation status so this report cannot turn a local
 * build into a publication claim.
 */
export const POST_V1_EVIDENCE = {
  '01': {
    status: 'implemented',
    evidence: [
      'packages/core/src/api/engine-api.ts',
      'packages/app/src/capabilities.ts',
      'tests/runtime-capabilities.test.ts',
    ],
    next: 'Repeat host capability checks on every supported runtime and retain target-host evidence.',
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
    next: 'Migrate remaining screen copy, verify catalog parity, and run Arabic/RTL browser and native sweeps.',
  },
  '03': {
    status: 'partial',
    evidence: [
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
    next: 'Complete supported executor/profile wiring and Settings/operational controls, then prove restart/reconciliation with a real runtime integration test.',
  },
  '04': {
    status: 'partial',
    evidence: [
      'packages/app/src/automation/action-draft.ts',
      'packages/app/src/command-palette.ts',
    ],
    next: 'Connect action drafts to the rule editors with confirmed/draft/uncertain state and responsive command surfaces.',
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
    next: 'Connect the verified service and manifest registry to refresh/install/update/remove with real stale reconciliation, then add the consent-gated pack manager UI without bundling payloads.',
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
    next: 'Integrate worker progress/cancellation into app imports, add the React Native measured fallback, and run Android/browser/Electron evidence without claiming untested hosts.',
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
      'docs/audits/ui-browser/report.md',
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
      'docs/audits/ui-browser/report.md',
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
    next: 'Complete persisted OIDC/server exchange and full authenticated server API integration; production TLS refusal and bounded security-header evidence are now present, but deployment proxy/direct-TLS wiring still needs acceptance evidence.',
  },
  14: {
    status: 'partial',
    evidence: [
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
    next: 'Run checkpoint/isolation acceptance with the explicitly authorized rootful Docker daemon; deployment must provide the Docker socket group, digest-pinned worker image, dedicated IPC root, and managed network before the live two-tenant drill.',
  },
  15: {
    status: 'partial',
    evidence: [
      'apps/server/src/control-plane-http.ts',
      'apps/server/src/control-plane-http.test.ts',
      'apps/server/src/control-plane-openapi.ts',
      'apps/server/src/server.ts',
    ],
    next: 'Complete the remaining authenticated admin, operations, event, generated-client, and responsive administration surfaces; the current slice also routes curated tenant health/MIB reads through the isolated Docker worker client.',
  },
  16: {
    status: 'partial',
    evidence: [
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
    next: 'Run the operator-owned Docker rootful deployment, backup/restore, upgrade rollback, and TLS acceptance; control/worker builds, authenticated health/readiness, bounded metrics, explicit socket/IPC configuration, and fail-closed key provisioning are present.',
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
    next: 'Add the local CLI after workspace/resolver/export contracts stabilize; never share the desktop database concurrently.',
  },
  20: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Add remote CLI/API client only after appliance API/auth and local command schemas are stable.',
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
    next: 'Build the deterministic fixture/screenshot matrix and extend Android layout evidence; retain Arabic, hostile-theme, overflow, focus, and scroll checks.',
  },
  23: {
    status: 'external-gated',
    evidence: [],
    next: 'Prepare local apt/COPR/Snap artifacts and verify them; publication requires repository credentials and hosted runs.',
  },
  24: {
    status: 'external-gated',
    evidence: [],
    next: 'Prepare WinGet/Homebrew manifests and target-host install evidence; publication remains account/host gated.',
  },
  25: {
    status: 'external-gated',
    evidence: [],
    next: 'Complete Play signing, policy declarations, staged rollout, and production review evidence.',
  },
  26: {
    status: 'external-gated',
    evidence: [],
    next: 'Complete hosted macOS archive/signing/TestFlight/App Store evidence with Apple credentials.',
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

export function buildTraceability() {
  const files = planFiles();
  const plans = files.map((file) => {
    const id = file.slice('2026-07-20-'.length, '2026-07-20-'.length + 2);
    const heading = read(join('docs/plans/post-v1', file)).match(/^# (.+)$/m)?.[1] ?? file;
    const entry = POST_V1_EVIDENCE[id];
    if (!entry) throw new Error(`Missing evidence map entry for plan ${id}`);
    return { id, file, title: heading, ...entry };
  });

  const traceability = read('docs/plans/post-v1/README.md');
  const linkedPlans = [...traceability.matchAll(/\((2026-07-20-\d{2}-.+?\.md)\)/g)].map(
    (match) => match[1],
  );
  const missingLinks = files.filter((file) => !linkedPlans.includes(file));
  const owners = new Set();
  const duplicateOwners = [];
  for (const row of plans) {
    const owner = `plan-${row.id}`;
    if (owners.has(owner)) duplicateOwners.push(owner);
    owners.add(owner);
  }
  const missingEvidence = plans
    .filter((row) => row.status === 'implemented' && row.evidence.length === 0)
    .map((row) => row.id);
  const invalidStatuses = plans
    .filter(
      (row) =>
        ![
          'implemented',
          'partial',
          'platform-evidence-pending',
          'external-gated',
          'post-v1-pending',
          'intentionally-excluded',
        ].includes(row.status),
    )
    .map((row) => row.id);

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    plans,
    checks: {
      missingLinks,
      duplicateOwners,
      missingEvidence,
      invalidStatuses,
      ok:
        missingLinks.length === 0 &&
        duplicateOwners.length === 0 &&
        missingEvidence.length === 0 &&
        invalidStatuses.length === 0,
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const report = buildTraceability();
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.checks.ok) process.exitCode = 1;
}
