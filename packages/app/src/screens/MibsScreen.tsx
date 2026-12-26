import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  SearchField,
  Section,
  Segmented,
  StatusPill,
  Text,
  useTheme,
  type DataColumn,
  type MenuItem,
} from '@mibbeacon/ui';
import type { ModuleInfo } from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { focusModule } from '../actions';
import {
  MibModuleDetailsModal,
  MibModuleDiagnostics,
  ParseStatusChip,
  UnloadModuleButton,
  useUnloadModule,
} from '../components/MibModuleDetails';
import { useTranslate } from '../i18n/context';
import { ImportFailureNotice, importStateKey } from '../components/ImportProgressPanel';
import { MibImportModal } from '../components/MibCatalogControls';
import { SplitWorkspace } from '../components/SplitWorkspace';
import { useResponsiveLayout } from '../responsive-context';
import { MibWorkspaceScreen } from './MibWorkspaceScreen';

type OriginFilter = 'all' | 'user' | 'base';

export function MibsScreen() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const { supportsSplitView, width, height } = useResponsiveLayout();
  // A short landscape window cannot hold side by side panes.
  const split = supportsSplitView && height >= 500;
  const modules = useAppStore((s) => s.modules);
  const busy = useAppStore((s) => s.importBusy);
  const importStatus = useAppStore((s) => s.importStatus);
  const workspaceOpen = useAppStore((state) => state.mibWorkspaceOpen);
  const setWorkspaceOpen = useAppStore((state) => state.setMibWorkspaceOpen);
  const [query, setQuery] = useState('');
  const [origin, setOrigin] = useState<OriginFilter>('all');
  const [selectedModule, setSelectedModule] = useState<string | null>(null);
  const [detailsFor, setDetailsFor] = useState<string | null>(null);
  const unload = useUnloadModule();

  if (workspaceOpen) return <MibWorkspaceScreen onClose={() => setWorkspaceOpen(false)} />;

  const userCount = modules.filter((m) => !m.isBase).length;
  const needle = query.trim().toLowerCase();
  const shown = modules.filter(
    (module) =>
      (origin === 'all' || module.isBase === (origin === 'base')) &&
      module.name.toLowerCase().includes(needle),
  );
  const selected = split
    ? (shown.find((module) => module.name === selectedModule) ??
      shown.find((module) => !module.isBase) ??
      shown[0] ??
      null)
    : null;
  const openTree = (name: string) =>
    void focusModule(engine, name, ownsEngine).catch(() => undefined);
  const openImport = () => useAppStore.getState().setBrowserImportOpen(true);
  const originLabel = (module: ModuleInfo) =>
    translate(module.isBase ? 'mibEditor.base' : 'mibEditor.user');

  const columns: DataColumn<ModuleInfo>[] = [
    {
      key: 'name',
      title: translate('mibEditor.columnModule'),
      flex: 2,
      compact: 'title',
      text: (m) => m.name,
    },
    {
      key: 'definitions',
      title: translate('mibEditor.columnDefinitions'),
      width: 90,
      align: 'end',
      compact: 'meta',
      text: (m) => translate('mibEditor.definitions', { count: m.objectCount }),
      render: (m, { compact }) => (
        <Text style={{ color: compact ? t.textDim : t.text, fontSize: 13 }}>
          {compact ? translate('mibEditor.definitions', { count: m.objectCount }) : m.objectCount}
        </Text>
      ),
    },
    {
      key: 'revision',
      title: translate('mibEditor.columnRevision'),
      width: 130,
      hideBelow: 520,
      text: (m) => m.revision ?? m.lastUpdated ?? '',
    },
    {
      key: 'origin',
      title: translate('mibEditor.columnOrigin'),
      width: 96,
      compact: 'trailing',
      text: originLabel,
      render: (m) =>
        m.parseStatus && m.parseStatus !== 'ok' ? (
          <ParseStatusChip module={m} />
        ) : (
          <StatusPill tone={m.isBase ? 'neutral' : 'info'} label={originLabel(m)} />
        ),
    },
  ];

  const menu = (module: ModuleInfo): MenuItem[] => [
    {
      key: 'tree',
      label: translate('mibEditor.openFocusedTree'),
      icon: 'tree',
      onPress: () => openTree(module.name),
    },
    ...(module.isBase
      ? []
      : [
          {
            key: 'details',
            label: translate('mibs.details'),
            icon: 'info' as const,
            onPress: () => setDetailsFor(module.name),
          },
          {
            key: 'unload',
            label: translate('mibEditor.unload', { name: module.name }),
            icon: 'delete' as const,
            danger: true,
            onPress: () => unload.request(module.name),
          },
        ]),
  ];

  const table = (
    <DataTable
      label={translate('mibEditor.loadedModules')}
      rows={shown}
      rowKey={(module) => module.name}
      selectedKey={selected?.name}
      onSelect={(name) => (split ? setSelectedModule(name) : openTree(name))}
      rowLabel={(module) => translate('mibEditor.openTree', { name: module.name })}
      rowActions={split ? undefined : menu}
      rowActionsLabel={(module) => translate('mibEditor.actionsFor', { name: module.name })}
      columns={columns}
      compactBelow={420}
      style={styles.table}
      empty={
        modules.length ? (
          <EmptyState icon="search" title={translate('mibEditor.noModuleMatches')} />
        ) : (
          <EmptyState
            icon="module"
            title={translate('mibEditor.noModules')}
            action={{
              label: translate('mibEditor.importMibs'),
              onPress: openImport,
              icon: 'import',
            }}
          />
        )
      }
    />
  );

  return (
    <View style={styles.workspace}>
      <PageHeader
        title={translate('mibEditor.workspaceTitle')}
        subtitle={translate('mibEditor.userBase', {
          user: userCount,
          base: modules.length - userCount,
        })}
        actions={
          <View style={styles.actions}>
            <Button
              title={translate(busy ? 'mibEditor.viewProgress' : 'mibEditor.importMibs')}
              icon="import"
              small
              onPress={openImport}
            />
            <Button
              title={translate('mibEditor.openSourceWorkspace')}
              icon="edit"
              small
              variant="ghost"
              onPress={() => setWorkspaceOpen(true)}
            />
          </View>
        }
      />
      <View style={[styles.toolbar, { borderBottomColor: t.components.divider }]}>
        <SearchField
          label={translate('mibEditor.searchModules')}
          placeholder={translate('mibEditor.searchModules')}
          value={query}
          onChangeText={setQuery}
          style={styles.search}
        />
        <Segmented
          label={translate('mibEditor.originFilter')}
          value={origin}
          onChange={(value: string) => setOrigin(value as OriginFilter)}
          options={[
            { value: 'all', label: translate('mibEditor.filterAll') },
            { value: 'user', label: translate('mibEditor.filterUser') },
            { value: 'base', label: translate('mibEditor.filterBase') },
          ]}
        />
      </View>
      {busy && importStatus ? (
        <Text style={[styles.status, { color: t.textDim }]}>
          {translate('mibEditor.importRunning', {
            state: translate(`shellUi.importPanel.state.${importStateKey(importStatus.state)}`),
          })}
        </Text>
      ) : null}
      <ImportFailureNotice />
      {split ? (
        <SplitWorkspace
          workspace="mibs"
          minPrimary={width >= 1200 ? 560 : 300}
          minSecondary={320}
          primary={table}
          secondary={
            selected ? (
              <ScrollView contentContainerStyle={styles.detail}>
                <Section
                  title={selected.name}
                  description={translate('mibEditor.indexedDefinitions', {
                    count: selected.objectCount,
                  })}
                >
                  <View style={styles.actions}>
                    <Button
                      title={translate('mibEditor.openFocusedTree')}
                      icon="tree"
                      small
                      onPress={() => openTree(selected.name)}
                    />
                    {!selected.isBase ? (
                      <UnloadModuleButton key={selected.name} name={selected.name} />
                    ) : null}
                  </View>
                  <MibModuleDiagnostics module={selected} />
                </Section>
              </ScrollView>
            ) : (
              <EmptyState icon="module" title={translate('mibEditor.selectModule')} />
            )
          }
        />
      ) : (
        table
      )}
      <MibImportModal />
      <MibModuleDetailsModal
        module={modules.find((module) => module.name === detailsFor) ?? null}
        onClose={() => setDetailsFor(null)}
      />
      {unload.element}
    </View>
  );
}

const styles = StyleSheet.create({
  workspace: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    // Long translations wrap onto a second line instead of leaving the screen.
    flexShrink: 1,
    maxWidth: '100%',
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  search: { flexGrow: 1, flexBasis: 200 },
  status: { paddingHorizontal: 12, paddingTop: 8, fontSize: 13 },
  table: { flex: 1, flexShrink: 1, minHeight: 0 },
  detail: { padding: 16, paddingBottom: 32 },
});
