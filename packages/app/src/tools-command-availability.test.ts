import { describe, expect, it } from 'vitest';
import toolsScreenSource from './screens/ToolsScreen.tsx?raw';

const commandOrder = [
  'tools:start-switch-map',
  'tools:save-switch-map',
  'tools:compare-switch-map',
  'tools:export-switch-map',
  'tools:focus-switch-map-filter',
  'tools:cancel-switch-map',
  'tools:probe-cisco-snapshot',
  'tools:start-cisco-snapshot',
  'tools:compare-cisco-snapshot',
  'tools:export-cisco-snapshot',
  'tools:focus-cisco-snapshot-filter',
  'tools:cancel-cisco-snapshot',
  'tools:start-reachability',
] as const;

function registration(commandId: (typeof commandOrder)[number]): string {
  const index = commandOrder.indexOf(commandId);
  const start = toolsScreenSource.indexOf(`'${commandId}'`);
  const nextId = commandOrder[index + 1];
  const end = nextId ? toolsScreenSource.indexOf(`'${nextId}'`, start + 1) : -1;
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return toolsScreenSource.slice(start, end);
}

describe('Tools workflow command availability', () => {
  it('registers every Switch Map and Cisco command with named execution and availability guards', () => {
    const expected = {
      'tools:start-switch-map': ['startSwitchMapFromCommand', 'switchMapStartAvailability'],
      'tools:save-switch-map': ['startSwitchMapFromCommand', 'switchMapStartAvailability'],
      'tools:compare-switch-map': ['compareSwitchMapFromCommand', 'switchMapCompareAvailability'],
      'tools:export-switch-map': ['exportSwitchMapFromCommand', 'switchMapExportAvailability'],
      'tools:focus-switch-map-filter': [
        'focusSwitchMapFilterFromCommand',
        'switchMapFilterAvailability',
      ],
      'tools:cancel-switch-map': ['cancelSwitchMapFromCommand', 'switchMapCancelAvailability'],
      'tools:probe-cisco-snapshot': [
        'probeCiscoSnapshotFromCommand',
        'ciscoSnapshotProbeAvailability',
      ],
      'tools:start-cisco-snapshot': [
        'startCiscoSnapshotFromCommand',
        'ciscoSnapshotStartAvailability',
      ],
      'tools:compare-cisco-snapshot': [
        'compareCiscoSnapshotFromCommand',
        'ciscoSnapshotCompareAvailability',
      ],
      'tools:export-cisco-snapshot': [
        'exportCiscoSnapshotFromCommand',
        'ciscoSnapshotExportAvailability',
      ],
      'tools:focus-cisco-snapshot-filter': [
        'focusCiscoSnapshotFilterFromCommand',
        'ciscoSnapshotFilterAvailability',
      ],
      'tools:cancel-cisco-snapshot': [
        'cancelCiscoSnapshotFromCommand',
        'ciscoSnapshotCancelAvailability',
      ],
    } as const;

    for (const [commandId, [handler, availability]] of Object.entries(expected)) {
      const source = registration(commandId as keyof typeof expected);
      expect(source).toContain(handler);
      expect(source).toContain(`enabled: ${availability}`);
      expect(source).not.toContain('.current?.');
      expect(source).not.toContain('enabled: { value: true }');
    }
  });

  it('derives availability from mounted workflows, targets, operations, probes, and history', () => {
    expect(toolsScreenSource).toContain('setSwitchMapMounted(handle !== null)');
    expect(toolsScreenSource).toContain('setCiscoSnapshotMounted(handle !== null)');
    expect(toolsScreenSource).toContain("'Open the Switch map section first.'");
    expect(toolsScreenSource).toContain("'Open the Cisco snapshot section first.'");
    expect(toolsScreenSource).toContain("'Choose a saved agent first.'");
    expect(toolsScreenSource).toContain('operationIsActive(switchMapOperation)');
    expect(toolsScreenSource).toContain('operationIsActive(ciscoSnapshotOperation)');
    expect(toolsScreenSource).toContain('switchMapHistory.snapshots.length < 2');
    expect(toolsScreenSource).toContain('ciscoSnapshotHistory.snapshots.length < 2');
    expect(toolsScreenSource).toContain('ciscoSnapshotProbe.result?.detection.isCiscoEnterprise');
    expect(toolsScreenSource).toContain('A saved switch map snapshot is required for export.');
    expect(toolsScreenSource).toContain('A saved Cisco snapshot is required for export.');
  });

  it('instruments mounted workflows and gives every enabled command an observable outcome', () => {
    expect(toolsScreenSource).toContain('ref={captureSwitchMapRef}');
    expect(toolsScreenSource).toContain('ref={captureCiscoSnapshotRef}');
    expect(toolsScreenSource.match(/engine={workflowEngine}/g)).toHaveLength(2);
    expect(toolsScreenSource).toContain('await requireSwitchMapWorkflow().start()');
    expect(toolsScreenSource).toContain('await requireCiscoSnapshotWorkflow().probe()');
    expect(toolsScreenSource).toContain('await requireCiscoSnapshotWorkflow().start()');
    expect(toolsScreenSource).toContain(
      'await engine.tools.switchMap.cancel(operation.handleId)',
    );
    expect(toolsScreenSource).toContain(
      'await engine.tools.cisco.cancel(operation.handleId)',
    );
    expect(toolsScreenSource).toContain('engine.tools.switchMap.diff');
    expect(toolsScreenSource).toContain('engine.tools.cisco.diff');
    expect(toolsScreenSource).toContain("Share.share({ title: 'switch-map.csv', message })");
    expect(toolsScreenSource).toContain("Share.share({ title: 'cisco-snapshot.json', message })");
    expect(toolsScreenSource).toContain('{workflowCommandNotice}');
  });
});
