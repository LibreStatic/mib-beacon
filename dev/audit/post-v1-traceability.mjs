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
    status: 'post-v1-pending',
    evidence: [],
    next: 'Implement WebDAV, pinned SSH, safe FTP browsing, then resolver browse API and responsive source browser.',
  },
  '07': {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Add bounded persisted health records/classification, opt-in probes/scheduler, and a remediation-focused Settings dashboard.',
  },
  '08': {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Implement signed-manifest vendor packs with explicit license/size consent and isolated cache activation.',
  },
  '09': {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Measure parser thresholds first; only then add worker offload with cancellation and deterministic fallback.',
  },
  10: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Build standards-based switch discovery and port mapping after resolver/agent prerequisites are explicit.',
  },
  11: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Add read-only Cisco snapshot collection on top of the switch mapper with bounded capability gates.',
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
    ],
    next: 'Add pinned official snmp_exporter/Zabbix validator fixtures, then retain browser/native acceptance and record validator versions.',
  },
  13: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Implement control-plane identity, password/TOTP bootstrap, optional OIDC, RBAC, and tenant-bound sessions before workers.',
  },
  14: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Build one isolated tenant engine process/data directory/key with lifecycle, quotas, and reconciliation tests.',
  },
  15: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Expose only versioned authenticated /api/v1 routes and an admin UI after tenant/auth contracts are green.',
  },
  16: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Add hardened deployment, backup/restore validation, upgrade/rollback, and operational health checks.',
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
    ],
    next: 'Run native/browser acceptance and preserve the local-only/no-upload boundary; record redaction and issue-guide evidence.',
  },
  22: {
    status: 'post-v1-pending',
    evidence: [],
    next: 'Add semantic motion preference/tokens, shared primitive application, deterministic visual matrix, then Android sweep.',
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
