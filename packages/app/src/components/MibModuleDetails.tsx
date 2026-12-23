import { translateNow } from '../i18n/runtime';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Button, Card, Label, Mono, Pill, SectionTitle, Text, useTheme } from '@mibbeacon/ui';
import type { ModuleInfo, ModuleView } from '@mibbeacon/core/client';
import { unloadModule } from '../actions';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useTranslate } from '../i18n/context';
import { formatDiagnostics, groupDiagnostics } from '../mib-diagnostics';
import { copyResultText } from '../query-result-actions';

export function ParseStatusChip({ module }: { module: ModuleInfo }) {
  const t = useTheme();
  const translate = useTranslate();
  if (!module.parseStatus) return null;
  return (
    <Pill
      text={translate(`mibs.status.${module.parseStatus}`)}
      color={module.parseStatus === 'ok' ? t.ok : t.warn}
    />
  );
}

/** Revision, organization, parse status and the severity-grouped diagnostics of one module. */
export function MibModuleDiagnostics({ module }: { module: ModuleInfo }) {
  const engine = useEngine();
  const t = useTheme();
  const translate = useTranslate();
  const [view, setView] = useState<ModuleView | null>(null);
  const [copyState, setCopyState] = useState<'copied' | 'copyFailed' | null>(null);

  useEffect(() => {
    let current = true;
    setView(null);
    setCopyState(null);
    void engine.mibs
      .module(module.name)
      .then((next) => {
        if (current) setView(next);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [engine, module.name, module.diagnosticCount]);

  if (module.isBase) return null;
  const diagnostics = view?.diagnostics ?? [];
  const copy = async () => {
    const report = formatDiagnostics(module, diagnostics);
    try {
      if (Platform.OS === 'web') await copyResultText(report);
      else await Share.share({ message: report });
      setCopyState('copied');
    } catch {
      setCopyState('copyFailed');
    }
  };

  return (
    <View style={styles.details}>
      <ParseStatusChip module={module} />
      {module.organization ? (
        <Label size={11}>
          {translate('mibs.organization')}: {module.organization}
        </Label>
      ) : null}
      {(module.revision ?? module.lastUpdated) ? (
        <Label size={11}>
          {translate('mibs.revision')}: {module.revision ?? module.lastUpdated}
        </Label>
      ) : null}
      <SectionTitle>{translate('mibs.diagnostics')}</SectionTitle>
      {view && diagnostics.length === 0 ? (
        <Label tone="dim" size={11}>
          {translate('mibs.noDiagnostics')}
        </Label>
      ) : null}
      {groupDiagnostics(diagnostics).map(({ severity, items }) => (
        <View key={severity} style={styles.group}>
          <Text style={[styles.groupTitle, { color: t.text }]}>
            {translate(`mibs.severity.${severity}`)} ({items.length})
          </Text>
          {items.map((item, index) => (
            <Mono key={`${index}:${item.message}`} size={11}>
              {item.line ? `${translate('mibs.line')} ${item.line}: ` : ''}
              {item.message}
            </Mono>
          ))}
        </View>
      ))}
      {diagnostics.length > 0 ? (
        <Button title={translate('mibs.copy')} small variant="ghost" onPress={() => void copy()} />
      ) : null}
      {copyState ? (
        <Label tone={copyState === 'copyFailed' ? 'error' : 'dim'} size={11}>
          {translate(`mibs.${copyState}`)}
        </Label>
      ) : null}
    </View>
  );
}

/** Unload, asking first when other loaded modules depend on this one. */
export function UnloadModuleButton({
  name,
  renderTrigger,
}: {
  name: string;
  renderTrigger?: (unload: () => void) => ReactNode;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const translate = useTranslate();
  const [dependents, setDependents] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const unload = async (withDependents: boolean) => {
    setError(null);
    try {
      if (!withDependents) {
        const found = await engine.mibs.dependents(name);
        if (found.length > 0) return setDependents(found);
      }
      await unloadModule(engine, name, ownsEngine, { withDependents });
      setDependents([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={styles.unload}>
      {renderTrigger ? (
        renderTrigger(() => void unload(false))
      ) : (
        <Button
          title={translateNow('shellUi.misc.unload')}
          accessibilityLabel={translate('mibEditor.unload', { name })}
          small
          variant="danger"
          onPress={() => void unload(false)}
        />
      )}
      {error ? (
        <Label tone="error" size={11}>
          {error}
        </Label>
      ) : null}
      <Modal transparent visible={dependents.length > 0} onRequestClose={() => setDependents([])}>
        <View style={styles.backdrop}>
          <Card style={[styles.dialog, { backgroundColor: t.surface }]}>
            <ScrollView contentContainerStyle={styles.details}>
              <Text style={{ color: t.text }}>{translate('mibs.dependentsTitle')}</Text>
              {dependents.map((module) => (
                <Mono key={module} size={12}>
                  {module}
                </Mono>
              ))}
              <Button
                title={translate('mibs.unloadAll')}
                small
                variant="danger"
                onPress={() => void unload(true)}
              />
              <Button
                title={translate('mibs.keepLoaded')}
                small
                variant="ghost"
                onPress={() => setDependents([])}
              />
            </ScrollView>
          </Card>
        </View>
      </Modal>
    </View>
  );
}

export function MibModuleDetailsModal({
  module,
  onClose,
}: {
  module: ModuleInfo | null;
  onClose: () => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  if (!module) return null;
  return (
    <Modal transparent visible onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Card style={[styles.dialog, { backgroundColor: t.surface }]}>
          <ScrollView contentContainerStyle={styles.details}>
            <Text style={[styles.groupTitle, { color: t.text }]}>{module.name}</Text>
            <MibModuleDiagnostics module={module} />
          </ScrollView>
          <Button title={translate('mibs.close')} small variant="ghost" onPress={onClose} />
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  details: { gap: 6, alignItems: 'flex-start' },
  group: { gap: 2, alignSelf: 'stretch' },
  groupTitle: { fontWeight: '800' },
  unload: { gap: 4 },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  dialog: { width: '100%', maxWidth: 560, maxHeight: '85%', gap: 8 },
});
