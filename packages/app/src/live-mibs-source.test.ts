// Test-only source inspection; application code still uses the EngineAPI seam.
import { inlineEnglish } from './i18n/english-source.test-helper';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Live MIB source guards', () => {
  it('keeps the Live MIB entry reachable in the compact Browse branch', () => {
    const browse = readFileSync(join(__dirname, 'screens', 'BrowseScreen.tsx'), 'utf-8');
    const compactBranch = browse.split('if (stacked) {')[1]?.split('const inspector =')[0];
    expect(compactBranch).toContain('{browseHeader}');
  });

  it('keeps the FlatList viewability callback stable across refresh renders', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toContain('onViewableItemsChanged={onViewableItemsChanged}');
    expect(liveMibs).not.toContain('onViewableItemsChanged={({ viewableItems }) =>');
  });

  it('reconciles terminal scan status when an event races a reconnect', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toContain('engine.liveMibs.scan.status(handleId)');
    expect(liveMibs).toContain("['started', 'running'].includes(scan.state)");
  });

  it('keeps compact tree and document panes independently reachable', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    // One tree on every size: remounting the panes would drop the drafts of a write.
    expect(liveMibs.match(/\{targetStep\}/g)).toHaveLength(1);
    expect(liveMibs).toMatch(
      /mode === 'compact'\s+\? styles\.compactWorkspace\s+: scrolls\s+\? styles\.shortWorkspace\s+: styles\.workspace/,
    );
    // The page scrolls through the three steps, so the panes keep a usable height.
    expect(liveMibs).toContain('scrolls ? styles.compactContent : styles.fillContent');
    expect(liveMibs).toMatch(/const scrolls = mode === 'compact' \|\|/);
    expect(liveMibs).toContain('scrolls={scrolls}');
    expect(liveMibs).toContain('nestedScrollEnabled={scrolls}');
    expect(liveMibs).toContain('compactGridPane: { height: 420, flexShrink: 0 }');
  });

  it('renders live values as an editable grouped table instead of a pivot grid', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toContain('function LiveMibDocumentTree');
    expect(liveMibs).toContain('.${propertyKey}');
    expect(liveMibs).not.toContain('function LiveMibPivot');
  });

  it('keeps transactional cell state above collapsible virtualized rows', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    const tree = liveMibs.split('function LiveMibDocumentTree')[1]?.split('function LiveMibRow')[0];
    const row = liveMibs.split('function LiveMibRow')[1];
    expect(tree).toContain('const [cellStates, setCellStates]');
    expect(tree).toContain('requestSequences');
    expect(row).not.toContain('useState<LiveMibCellState>');
    expect(row).toContain("visible={cell.phase === 'awaiting-confirmation'}");
  });

  it('keeps agent prerequisites actionable when no saved profiles exist', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toContain("adHocHost ? [{ value: '', label: 'Ad hoc' }] : []");
    expect(liveMibs).toContain(
      'No target configured. Create a saved agent here to start scanning.',
    );
    expect(liveMibs).toContain('title="New profile"');
    expect(liveMibs).toContain('<AgentProfileDialog');
    expect(liveMibs).toContain('<View style={styles.agentBar}>');
  });

  it('auto-selects newly created profiles without exposing saved credentials', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toMatch(
      /saveAgentProfile\(\s*engine,\s*null,\s*agentDraftFromEditor\(profileEditor\)/,
    );
    expect(liveMibs).toContain('selectAgentProfile(created)');
    expect(liveMibs).toContain('info={info}');
  });

  it('detaches the previous scan before switching live targets', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    const targetReset = liveMibs
      .split('const previousHandle = handleRef.current;')[1]
      ?.split('}, [engine, scope?.oid, selectedAgentId]);')[0];
    expect(targetReset).toContain('handleRef.current = null');
    expect(targetReset).toContain('scanRequestSequence.current += 1');
    expect(targetReset).toContain('engine.liveMibs.scan.cancel(previousHandle)');
    expect(targetReset).toContain('setRows(new Map())');
    expect(targetReset).toContain('setScan(null)');
    expect(liveMibs).toContain('}, [engine, scope?.oid, selectedAgentId]);');
  });

  it('waits for the selected profile settings before restarting a scan', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toContain('settingsAgentId !== selectedAgentId');
    expect(liveMibs).toContain('setSettingsAgentId(selectedAgentId)');
    expect(liveMibs).toContain("setError('Loading settings for the selected agent.');");
    expect(liveMibs).toContain(
      '(!ready || (!autoRefreshPaused && settingsAgentId !== selectedAgentId))',
    );
  });

  it('routes asynchronous scan starts through the latest-request guard', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toContain('runLatestLiveMibScanRequest');
    expect(liveMibs).toContain('currentHandle: () => handleRef.current');
    expect(liveMibs).toContain('startingRequestRef.current');
  });

  it('searches the full MIB catalog instead of filtering only expanded tree rows', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toContain('.search(query, 60)');
    expect(liveMibs).toContain('treeSearchHits');
    expect(liveMibs).toContain('openTreeSearchHit');
    expect(liveMibs).not.toContain('node.name.toLowerCase().includes(query)');
  });

  it('lets Stop invalidate pending starts and pauses automatic refreshes', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    const stopScan = liveMibs
      .split('const stopScan = useCallback')[1]
      ?.split('useEffect(() => {')[0];
    expect(stopScan).toContain('scanRequestSequence.current += 1');
    expect(stopScan).toContain('handleRef.current = null');
    expect(stopScan).toContain('setAutoRefreshPaused(true)');
    expect(liveMibs).toMatch(
      /autoRefreshPaused\s*\?\s*'Resume'\s*:\s*scanActive\s*\?\s*'Stop'\s*:\s*'Refresh'/,
    );
    expect(liveMibs).toContain("scanStateRef.current ?? 'done'");
    expect(liveMibs).not.toContain('scan?.state,\n  ]);');
  });

  it('consumes palette create requests so navigation does not reopen a dismissed dialog', () => {
    const liveMibs = inlineEnglish(
      readFileSync(join(__dirname, 'screens', 'LiveMibsScreen.tsx'), 'utf-8'),
    );
    expect(liveMibs).toContain('onCreateProfileRequestHandled();');
  });
});
