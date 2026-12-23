import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  a11yState,
  Button,
  Dialog,
  EmptyState,
  Field,
  Label,
  Mono,
  SectionTitle,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import type { ModuleInfo } from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { clearModuleFocus, importPastedText, importUrl, selectModuleInPlace } from '../actions';
import { FileImportFlow } from './FileImportFlow';
import { MibModuleDetailsModal, UnloadModuleButton } from './MibModuleDetails';
import { ImportProgressPanel } from './ImportProgressPanel';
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
  const userCount = modules.filter((module) => !module.isBase).length;
  return (
    <View style={styles.pane}>
      <View style={[styles.header, { backgroundColor: t.surface, borderBottomColor: t.border }]}>
        <View style={styles.headerCopy}>
          <SectionTitle>{translate('mibEditor.loadedMibs')}</SectionTitle>
          <Label tone="dim" size={10}>
            {translate('mibEditor.userBase', { user: userCount, base: modules.length - userCount })}
          </Label>
        </View>
        <Button
          title={translate('mibEditor.import')}
          small
          onPress={() => useAppStore.getState().setBrowserImportOpen(true)}
        />
      </View>
      <FlatList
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
        ListEmptyComponent={<EmptyState title={translate('mibEditor.noMibs')} />}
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
  return (
    <View style={[styles.moduleRow, { borderBottomColor: t.border }]}>
      <ModuleChoice
        name={module.name}
        count={module.objectCount}
        detail={moduleCatalogSummary(module)}
        selected={selected}
        onPress={() => void selectModuleInPlace(engine, module.name, ownsEngine)}
      />
      {!module.isBase ? (
        <View style={styles.moduleActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={translate('mibEditor.parseDiagnostics', { name: module.name })}
            onPress={() => setShowDetails(true)}
            style={styles.unload}
          >
            <Text
              style={{
                color: module.parseStatus === 'ok' ? t.textDim : t.warn,
                fontWeight: '800',
              }}
            >
              {module.parseStatus === 'ok' ? 'ⓘ' : '⚠'}
            </Text>
          </Pressable>
          <UnloadModuleButton
            name={module.name}
            renderTrigger={(unload) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate('mibEditor.unload', { name: module.name })}
                onPress={unload}
                style={styles.unload}
              >
                <Text style={{ color: t.error, fontWeight: '800' }}>×</Text>
              </Pressable>
            )}
          />
          <MibModuleDetailsModal
            module={showDetails ? module : null}
            onClose={() => setShowDetails(false)}
          />
        </View>
      ) : null}
    </View>
  );
}

function ModuleChoice({
  name,
  count,
  detail,
  selected,
  onPress,
}: {
  name: string;
  count: number;
  detail?: string | null;
  selected: boolean;
  onPress: () => void;
}) {
  const translate = useTranslate();
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={translate('mibEditor.focusName', { name })}
      {...a11yState({ selected })}
      onPress={onPress}
      style={({ pressed }) => [
        styles.moduleChoice,
        { backgroundColor: selected || pressed ? t.accentSoft : 'transparent' },
      ]}
    >
      <View style={[styles.moduleMark, { borderColor: selected ? t.accent : t.kind.module }]}>
        <Text style={{ color: selected ? t.accent : t.kind.module, fontWeight: '900' }}>M</Text>
      </View>
      <View style={styles.moduleCopy}>
        <Text style={{ color: t.text, fontWeight: '700' }} numberOfLines={1}>
          {name}
        </Text>
        <Mono dim size={9}>
          {translate('mibEditor.definitions', { count })}
        </Mono>
        {detail ? (
          <Label tone="dim" size={9}>
            {detail}
          </Label>
        ) : null}
      </View>
    </Pressable>
  );
}

export function MibModuleStrip() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const modules = useAppStore((state) => state.modules);
  const focused = useAppStore((state) => state.moduleFocus?.module.name ?? null);
  return (
    <View style={[styles.strip, { backgroundColor: t.surface, borderBottomColor: t.border }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.stripContent}
      >
        <ModuleFilterButton
          label={translate('mibEditor.allMibs')}
          active={!focused}
          onPress={() => void clearModuleFocus(engine, ownsEngine)}
        />
        {modules.map((module) => (
          <ModuleFilterButton
            key={module.name}
            label={module.name}
            active={focused === module.name}
            onPress={() => void selectModuleInPlace(engine, module.name, ownsEngine)}
          />
        ))}
      </ScrollView>
      <Button
        title={translate('mibEditor.import')}
        small
        onPress={() => useAppStore.getState().setBrowserImportOpen(true)}
      />
    </View>
  );
}

function ModuleFilterButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...a11yState({ selected: active })}
      onPress={onPress}
      style={[
        styles.moduleFilterButton,
        {
          borderColor: active ? t.accent : t.border,
          backgroundColor: active ? t.accentSoft : t.bg,
        },
      ]}
    >
      <Text style={{ color: active ? t.accent : t.textDim, fontSize: 11, fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function MibImportModal() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const open = useAppStore((state) => state.browserImportOpen);
  const busy = useAppStore((state) => state.importBusy);
  const [url, setUrl] = useState('');
  const [paste, setPaste] = useState('');
  const close = () => useAppStore.getState().setBrowserImportOpen(false);
  return (
    <Dialog
      visible={open}
      onRequestClose={close}
      title={translate('mibEditor.importMib')}
      subtitle={translate('mibEditor.addFilesHint')}
      maxWidth={680}
      animationType="none"
    >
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
        onPress={() => void importPastedText(engine, 'pasted.mib', paste, ownsEngine)}
      />
      <ImportProgressPanel />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, minWidth: 0, minHeight: 0 },
  header: {
    minHeight: 64,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerCopy: { flex: 1, gap: 2 },
  moduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  moduleChoice: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  moduleMark: {
    width: 28,
    height: 28,
    borderWidth: 1,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleCopy: { flex: 1, minWidth: 0, gap: 2 },
  moduleActions: { alignItems: 'center' },
  unload: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center' },
  strip: {
    minHeight: 52,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 9,
  },
  stripContent: { alignItems: 'center', gap: 6, paddingVertical: 7 },
  moduleFilterButton: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
