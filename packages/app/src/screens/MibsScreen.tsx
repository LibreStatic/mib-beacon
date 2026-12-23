import { useEffect, useRef, useState } from 'react';
import { View, FlatList, Pressable, ScrollView, StyleSheet } from 'react-native';
import {
  a11yState,
  Button,
  Card,
  EmptyState,
  Field,
  Label,
  Mono,
  Pill,
  SectionTitle,
  Text,
  useTheme,
  directionalGlyph,
} from '@mibbeacon/ui';
import type { ModuleInfo } from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { focusModule, importPastedText, importUrl } from '../actions';
import {
  MibModuleDetailsModal,
  MibModuleDiagnostics,
  ParseStatusChip,
  UnloadModuleButton,
} from '../components/MibModuleDetails';
import { useTranslate } from '../i18n/context';
import { FileImportFlow } from '../components/FileImportFlow';
import { ImportProgressPanel, importStateKey } from '../components/ImportProgressPanel';
import { MibImportModal } from '../components/MibCatalogControls';
import { SplitWorkspace } from '../components/SplitWorkspace';
import { WorkspaceHeader } from '../components/WorkspaceHeader';
import { useResponsiveLayout } from '../responsive-context';
import { MibWorkspaceScreen } from './MibWorkspaceScreen';

const URL_PLACEHOLDER = 'https://…/IF-MIB.txt';

export function MibsScreen() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const { supportsSplitView } = useResponsiveLayout();
  const modules = useAppStore((s) => s.modules);
  const busy = useAppStore((s) => s.importBusy);
  const lastImport = useAppStore((s) => s.lastImport);
  const importStatus = useAppStore((s) => s.importStatus);
  const [url, setUrl] = useState('');
  const [paste, setPaste] = useState('');
  const [selectedModule, setSelectedModule] = useState<string | null>(null);
  const workspaceOpen = useAppStore((state) => state.mibWorkspaceOpen);
  const setWorkspaceOpen = useAppStore((state) => state.setMibWorkspaceOpen);
  const submittedPaste = useRef(false);
  const userCount = modules.filter((m) => !m.isBase).length;
  const [detailsFor, setDetailsFor] = useState<string | null>(null);

  useEffect(() => {
    if (submittedPaste.current && importStatus?.state === 'done') {
      setPaste('');
      submittedPaste.current = false;
    }
    if (
      importStatus &&
      ['partial', 'incomplete', 'error', 'cancelled', 'expired'].includes(importStatus.state)
    ) {
      submittedPaste.current = false;
    }
  }, [importStatus]);

  if (workspaceOpen) return <MibWorkspaceScreen onClose={() => setWorkspaceOpen(false)} />;

  const importCard = (
    <Card style={styles.card}>
      <View style={styles.eyebrowRow}>
        <SectionTitle>{translate('mibEditor.importMib')}</SectionTitle>
        <Pill text={translate('mibEditor.handledByEngine')} color={t.ok} />
      </View>
      <FileImportFlow busy={busy} />
      <Field
        label={translate('mibEditor.fromUrl')}
        placeholder={URL_PLACEHOLDER}
        value={url}
        onChangeText={setUrl}
      />
      <Button
        title={busy ? translate('mibEditor.working') : translate('mibEditor.fetchImport')}
        small
        disabled={busy || !url.trim()}
        onPress={() => void importUrl(engine, url, ownsEngine)}
      />
      <Label tone="dim" size={11}>
        {translate('mibEditor.pastedHint')}
      </Label>
      <Field
        label={translate('mibEditor.pasteMib')}
        value={paste}
        onChangeText={setPaste}
        multiline
      />
      <Button
        title={busy ? translate('mibEditor.working') : translate('mibEditor.importPasted')}
        small
        variant="ghost"
        disabled={busy || !paste.trim()}
        onPress={() => {
          submittedPaste.current = true;
          void importPastedText(engine, 'pasted.mib', paste, ownsEngine);
        }}
      />
      <ImportProgressPanel />
    </Card>
  );

  if (supportsSplitView) {
    const selected = modules.find((module) => module.name === selectedModule) ?? null;
    return (
      <View style={styles.workspace}>
        <WorkspaceHeader
          title={translate('mibEditor.workspaceTitle')}
          subtitle={translate('mibEditor.mibsSubtitle')}
          actions={
            <Pill
              text={translate('mibEditor.loadedPill', { count: modules.length })}
              color={t.kind.module}
            />
          }
        />
        <SplitWorkspace
          workspace="mibs"
          minPrimary={300}
          minSecondary={420}
          primary={
            <View style={styles.modulePane}>
              <View
                style={[
                  styles.modulePaneHead,
                  { backgroundColor: t.surface, borderBottomColor: t.border },
                ]}
              >
                <SectionTitle>{translate('mibEditor.loadedModules')}</SectionTitle>
                <Label tone="dim" size={10}>
                  {translate('mibEditor.userBase', {
                    user: userCount,
                    base: modules.length - userCount,
                  })}
                </Label>
              </View>
              <Button
                title={translate('mibEditor.openSourceWorkspace')}
                small
                variant="ghost"
                onPress={() => setWorkspaceOpen(true)}
              />
              <FlatList
                data={modules}
                keyExtractor={(module) => module.name}
                ListEmptyComponent={<EmptyState title={translate('mibEditor.noModules')} />}
                renderItem={({ item }) => (
                  <ModuleRow
                    mod={item}
                    selected={item.name === selected?.name}
                    onSelect={() => setSelectedModule(item.name)}
                  />
                )}
              />
            </View>
          }
          secondary={
            <ScrollView style={styles.importPane} contentContainerStyle={styles.importPaneContent}>
              {selected ? (
                <Card style={styles.selectedModuleCard}>
                  <View style={styles.eyebrowRow}>
                    <SectionTitle>{translate('mibEditor.selectedModule')}</SectionTitle>
                    <Pill
                      text={translate(selected.isBase ? 'mibEditor.base' : 'mibEditor.user')}
                      color={selected.isBase ? t.textDim : t.kind.module}
                    />
                  </View>
                  <Text style={[styles.selectedModuleName, { color: t.text }]}>
                    {selected.name}
                  </Text>
                  <Mono dim size={11}>
                    {translate('mibEditor.indexedDefinitions', { count: selected.objectCount })}
                  </Mono>
                  <View style={styles.moduleActions}>
                    <Button
                      title={translate('mibEditor.openFocusedTree')}
                      small
                      onPress={() =>
                        void focusModule(engine, selected.name, ownsEngine).catch(() => undefined)
                      }
                    />
                    {!selected.isBase ? (
                      <UnloadModuleButton key={selected.name} name={selected.name} />
                    ) : null}
                  </View>
                  <MibModuleDiagnostics module={selected} />
                </Card>
              ) : null}
              {importCard}
            </ScrollView>
          }
        />
      </View>
    );
  }

  const compactStatus = busy
    ? translate('mibEditor.importRunning', {
        state: importStatus
          ? translate(`shellUi.importPanel.state.${importStateKey(importStatus.state)}`)
          : translate('mibEditor.running'),
      })
    : importStatus
      ? translate('mibEditor.lastState', {
          state: translate(`shellUi.importPanel.state.${importStateKey(importStatus.state)}`),
        })
      : lastImport
        ? [
            translate('mibEditor.lastLoaded', { loaded: lastImport.loaded.length }),
            ...(lastImport.errors.length
              ? [translate('mibEditor.lastFailed', { failed: lastImport.errors.length })]
              : []),
          ].join(' · ')
        : null;
  return (
    <View style={styles.list}>
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.content}
        data={modules}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(m) => m.name}
        ListEmptyComponent={<EmptyState title={translate('mibEditor.noModules')} />}
        ListHeaderComponent={
          <>
            <Card style={styles.card}>
              <View style={styles.eyebrowRow}>
                <SectionTitle>{translate('mibEditor.importMib')}</SectionTitle>
                <Pill text={translate('mibEditor.handledByEngine')} color={t.ok} />
              </View>
              <Label tone="dim" size={11}>
                {translate('mibEditor.importDialogHint')}
              </Label>
              <Button
                title={
                  busy ? translate('mibEditor.viewProgress') : translate('mibEditor.importMibs')
                }
                small
                onPress={() => useAppStore.getState().setBrowserImportOpen(true)}
              />
              <Button
                title={translate('mibEditor.openSourceWorkspace')}
                small
                variant="ghost"
                onPress={() => setWorkspaceOpen(true)}
              />
              {compactStatus ? (
                <Label tone={importStatus?.state === 'error' ? 'error' : 'dim'} size={11}>
                  {compactStatus}
                </Label>
              ) : null}
            </Card>
            <View style={styles.listHead}>
              <View>
                <SectionTitle>{translate('mibEditor.loadedModules')}</SectionTitle>
                <Text style={{ color: t.textDim, fontSize: 12 }}>
                  {translate('mibEditor.totalUser', { total: modules.length, user: userCount })}
                </Text>
              </View>
              <Label tone="dim" size={11}>
                {translate('mibEditor.tapModule')}
              </Label>
            </View>
          </>
        }
        renderItem={({ item }) => (
          <ModuleRow mod={item} onDetails={() => setDetailsFor(item.name)} />
        )}
        ListFooterComponent={<View style={{ height: 20 }} />}
      />
      <MibImportModal />
      <MibModuleDetailsModal
        module={modules.find((module) => module.name === detailsFor) ?? null}
        onClose={() => setDetailsFor(null)}
      />
    </View>
  );
}

function ModuleRow({
  mod,
  selected,
  onSelect,
  onDetails,
}: {
  mod: ModuleInfo;
  selected?: boolean;
  onSelect?: () => void;
  onDetails?: () => void;
}) {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  return (
    <View style={[styles.modRow, { borderBottomColor: t.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={translate('mibEditor.openTree', { name: mod.name })}
        {...a11yState({ selected: Boolean(selected) })}
        onPress={
          onSelect ?? (() => void focusModule(engine, mod.name, ownsEngine).catch(() => undefined))
        }
        style={({ pressed }) => [
          styles.openArea,
          { backgroundColor: selected || pressed ? t.accentSoft : 'transparent' },
        ]}
      >
        <View style={[styles.moduleMark, { borderColor: mod.isBase ? t.textDim : t.kind.module }]}>
          <Text
            style={{
              color: mod.isBase ? t.textDim : t.kind.module,
              fontWeight: '900',
              fontSize: 11,
            }}
          >
            M
          </Text>
        </View>
        <View style={styles.moduleText}>
          <Text style={{ color: t.text, fontWeight: '700' }}>{mod.name}</Text>
          <Mono dim size={10}>
            {translate('mibEditor.objectsOpen', { count: mod.objectCount })}
          </Mono>
          <ParseStatusChip module={mod} />
        </View>
        <Text style={{ color: t.accent, fontSize: 18 }}>{directionalGlyph('›')}</Text>
      </Pressable>
      {mod.isBase ? (
        <Pill text={translate('mibEditor.base')} />
      ) : (
        <View style={styles.rowActions}>
          {onDetails ? (
            <Button title={translate('mibs.details')} small variant="ghost" onPress={onDetails} />
          ) : null}
          <UnloadModuleButton name={mod.name} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  workspace: { flex: 1, minWidth: 0, minHeight: 0 },
  modulePane: { flex: 1, minWidth: 0, minHeight: 0 },
  modulePaneHead: { paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, gap: 3 },
  importPane: { flex: 1 },
  importPaneContent: { padding: 14, paddingBottom: 30 },
  selectedModuleCard: { marginBottom: 12 },
  selectedModuleName: { fontSize: 19, fontWeight: '800' },
  moduleActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  list: { flex: 1 },
  content: { padding: 12 },
  card: { marginBottom: 18 },
  eyebrowRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  importResult: { marginTop: 4, gap: 2 },
  progressPanel: { borderWidth: 1, borderRadius: 9, padding: 9, gap: 6 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  listHead: { gap: 3, marginBottom: 8 },
  modRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 58,
    paddingEnd: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  openArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  moduleMark: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleText: { flex: 1, gap: 3, alignItems: 'flex-start' },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
