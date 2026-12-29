import { useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import {
  FocusPressable,
  a11yState,
  Button,
  Dialog,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Mono,
  SectionTitle,
  Select,
  Tabs,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import type { ModuleInfo } from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { clearModuleFocus, importPastedText, importUrl, selectModuleInPlace } from '../actions';
import { FileImportFlow } from './FileImportFlow';
import { MibModuleDetailsModal, useUnloadModule } from './MibModuleDetails';
import { ImportFailureNotice, ImportProgressPanel } from './ImportProgressPanel';
import { moduleCatalogSummary } from '../node-metadata';
import { useTranslate } from '../i18n/context';

const URL_PLACEHOLDER = 'https://…/IF-MIB.txt';

export function MibCatalogPane() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const modules = useAppStore((state) => state.modules);
  const focused = useAppStore((state) => state.moduleFocus?.module.name ?? null);
  return (
    <View style={styles.pane}>
      <View style={[styles.header, { borderBottomColor: t.components.divider }]}>
        <View style={styles.headerCopy}>
          <SectionTitle>{translate('mibEditor.loadedMibs')}</SectionTitle>
          <Text style={{ color: t.textDim, fontSize: 13 }}>{modules.length}</Text>
        </View>
        <Button
          title={translate('mibEditor.import')}
          icon="import"
          small
          variant="ghost"
          onPress={() => useAppStore.getState().setBrowserImportOpen(true)}
        />
      </View>
      <ImportFailureNotice />
      <FlatList
        // Tab skips the rows that Android detaches while they are off the screen.
        removeClippedSubviews={false}
        data={modules}
        keyExtractor={(module) => module.name}
        ListHeaderComponent={
          <ModuleChoice
            name={translate('mibEditor.allLoaded')}
            count={modules.reduce((total, module) => total + module.objectCount, 0)}
            selected={!focused}
            onPress={() => void clearModuleFocus(engine, ownsEngine)}
          />
        }
        ListEmptyComponent={<EmptyState icon="module" title={translate('mibEditor.noMibs')} />}
        renderItem={({ item }) => <ModuleItem module={item} selected={focused === item.name} />}
      />
    </View>
  );
}

function ModuleItem({ module, selected }: { module: ModuleInfo; selected: boolean }) {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const [showDetails, setShowDetails] = useState(false);
  const unload = useUnloadModule();
  const warning = !module.isBase && module.parseStatus !== 'ok';
  return (
    <View
      // Keeps the controls of each row together in the Tab order on Android.
      collapsable={false}
      style={[
        styles.moduleRow,
        {
          borderBottomColor: t.components.divider,
          borderStartColor: selected ? t.components.selected.border : 'transparent',
          backgroundColor: selected ? t.components.selected.background : 'transparent',
        },
      ]}
    >
      <ModuleChoice
        name={module.name}
        count={module.objectCount}
        detail={moduleCatalogSummary(module)}
        selected={selected}
        inRow
        onPress={() => void selectModuleInPlace(engine, module.name, ownsEngine)}
      />
      {!module.isBase && (selected || warning) ? (
        <IconButton
          icon={warning ? 'warning' : 'info'}
          label={translate('mibEditor.parseDiagnostics', { name: module.name })}
          onSelection={selected}
          onPress={() => setShowDetails(true)}
        />
      ) : null}
      {!module.isBase && selected ? (
        <IconButton
          icon="delete"
          label={translate('mibEditor.unload', { name: module.name })}
          onSelection
          onPress={() => unload.request(module.name)}
        />
      ) : null}
      <MibModuleDetailsModal
        module={showDetails ? module : null}
        onClose={() => setShowDetails(false)}
      />
      {unload.element}
    </View>
  );
}

function ModuleChoice({
  name,
  count,
  detail,
  selected,
  inRow = false,
  onPress,
}: {
  name: string;
  count: number;
  detail?: string | null;
  selected: boolean;
  /** The surrounding row already draws the selection. */
  inRow?: boolean;
  onPress: () => void;
}) {
  const translate = useTranslate();
  const t = useTheme();
  const colors = t.components.selected;
  return (
    <FocusPressable
      accessibilityRole="button"
      accessibilityLabel={translate('mibEditor.focusName', { name })}
      {...a11yState({ selected })}
      onPress={onPress}
      style={[
        styles.moduleChoice,
        inRow
          ? null
          : {
              borderStartWidth: 3,
              borderStartColor: selected ? colors.border : 'transparent',
              backgroundColor: selected ? colors.background : 'transparent',
            },
      ]}
    >
      <Icon name="module" size={16} color={selected ? colors.icon : t.textDim} />
      <View style={styles.moduleCopy}>
        <Text
          style={{
            color: selected ? colors.foreground : t.text,
            fontWeight: selected ? '700' : '500',
          }}
          numberOfLines={1}
        >
          {name}
        </Text>
        {detail ? (
          <Text
            style={{ color: selected ? colors.mutedForeground : t.textDim, fontSize: 12 }}
            numberOfLines={1}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      <Mono size={12}>
        <Text style={{ color: selected ? colors.mutedForeground : t.textDim }}>{count}</Text>
      </Mono>
    </FocusPressable>
  );
}

/** One menu instead of a chip per module: the list can hold dozens. */
export function MibModuleSelect() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const modules = useAppStore((state) => state.modules);
  const focused = useAppStore((state) => state.moduleFocus?.module.name ?? null);
  return (
    <Select
      label={translate('mibEditor.moduleSelector')}
      hideLabel
      searchable={modules.length > 8}
      searchLabel={translate('mibEditor.searchModules')}
      value={focused ?? ''}
      onChange={(name: string) =>
        void (name
          ? selectModuleInPlace(engine, name, ownsEngine)
          : clearModuleFocus(engine, ownsEngine))
      }
      options={[
        { value: '', label: translate('mibEditor.allMibs') },
        ...modules.map((module) => ({
          value: module.name,
          label: module.name,
          description: translate('mibEditor.definitions', { count: module.objectCount }),
        })),
      ]}
      style={styles.select}
    />
  );
}

export function MibModuleStrip({
  catalogLabel,
  onOpenCatalog,
}: {
  catalogLabel: string;
  onOpenCatalog: () => void;
}) {
  const translate = useTranslate();
  const t = useTheme();
  return (
    <View style={[styles.strip, { borderBottomColor: t.components.divider }]}>
      <View style={styles.select}>
        <MibModuleSelect />
      </View>
      <IconButton icon="list" variant="quiet" label={catalogLabel} onPress={onOpenCatalog} />
      <Button
        title={translate('mibEditor.import')}
        icon="import"
        small
        variant="ghost"
        onPress={() => useAppStore.getState().setBrowserImportOpen(true)}
      />
    </View>
  );
}

type ImportSource = 'files' | 'url' | 'paste';

export function MibImportModal() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const open = useAppStore((state) => state.browserImportOpen);
  const busy = useAppStore((state) => state.importBusy);
  const importState = useAppStore((state) => state.importStatus?.state);
  const [source, setSource] = useState<ImportSource>('files');
  const [url, setUrl] = useState('');
  const [paste, setPaste] = useState('');
  const submittedPaste = useRef(false);
  const close = () => useAppStore.getState().setBrowserImportOpen(false);

  // Pasted text is kept until the engine confirms that it loaded.
  useEffect(() => {
    if (!submittedPaste.current || !importState) return;
    if (importState === 'done') setPaste('');
    if (['done', 'partial', 'incomplete', 'error', 'cancelled', 'expired'].includes(importState))
      submittedPaste.current = false;
  }, [importState]);

  return (
    <Dialog
      visible={open}
      onRequestClose={close}
      title={translate('mibEditor.importMib')}
      subtitle={translate('mibEditor.addFilesHint')}
      maxWidth={680}
      animationType="none"
    >
      <Tabs
        label={translate('mibEditor.importSource')}
        value={source}
        onChange={(next: string) => setSource(next as ImportSource)}
        tabs={[
          { key: 'files', label: translate('mibEditor.tabFiles'), icon: 'file' },
          { key: 'url', label: translate('mibEditor.tabUrl'), icon: 'link' },
          { key: 'paste', label: translate('mibEditor.tabPaste'), icon: 'edit' },
        ]}
      />
      {source === 'files' ? <FileImportFlow busy={busy} /> : null}
      {source === 'url' ? (
        <>
          <Field
            label={translate('mibEditor.fromUrl')}
            placeholder={URL_PLACEHOLDER}
            value={url}
            onChangeText={setUrl}
          />
          <Button
            title={busy ? translate('mibEditor.working') : translate('mibEditor.fetchImport')}
            disabled={busy || !url.trim()}
            onPress={() => void importUrl(engine, url, ownsEngine)}
          />
        </>
      ) : null}
      {source === 'paste' ? (
        <>
          <Field
            label={translate('mibEditor.pasteMib')}
            value={paste}
            onChangeText={setPaste}
            multiline
          />
          <Button
            title={busy ? translate('mibEditor.working') : translate('mibEditor.importPasted')}
            disabled={busy || !paste.trim()}
            onPress={() => {
              submittedPaste.current = true;
              void importPastedText(engine, 'pasted.mib', paste, ownsEngine);
            }}
          />
        </>
      ) : null}
      <ImportProgressPanel />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  header: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderBottomWidth: 1,
    flexDirection: 'row',
    // A narrow catalog moves Import below the title instead of breaking the title.
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  headerCopy: { flexGrow: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  moduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderStartWidth: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  moduleChoice: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  moduleCopy: { flex: 1, minWidth: 0 },
  strip: {
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  select: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
});
