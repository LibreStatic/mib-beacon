import { translateNow } from '../i18n/runtime';
import { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  Label,
  Mono,
  SectionTitle,
  StatusPill,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import type { ModuleInfo, ModuleView } from '@mibbeacon/core/client';
import { unloadModule } from '../actions';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useTranslate } from '../i18n/context';
import { formatDiagnostics, groupDiagnostics } from '../mib-diagnostics';
import { copyResultText } from '../query-result-actions';

export function ParseStatusChip({ module }: { module: ModuleInfo }) {
  const translate = useTranslate();
  if (!module.parseStatus) return null;
  return (
    <StatusPill
      tone={module.parseStatus === 'ok' ? 'success' : 'warning'}
      label={translate(`mibs.status.${module.parseStatus}`)}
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

/** Unload with a confirmation that names what else leaves the catalog. */
export function useUnloadModule() {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const translate = useTranslate();
  const [pending, setPending] = useState<{ name: string; dependents: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setPending(null);
    setError(null);
  };
  const request = async (name: string) => {
    setError(null);
    try {
      const dependents = await engine.mibs.dependents(name);
      setPending({ name, dependents: dependents ?? [] });
    } catch (e) {
      setPending({ name, dependents: [] });
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const confirm = async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      await unloadModule(engine, pending.name, ownsEngine, {
        withDependents: pending.dependents.length > 0,
      });
      setPending(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const element = pending ? (
    <Dialog
      visible
      onRequestClose={close}
      title={translate('mibEditor.unloadQuestion', { name: pending.name })}
      subtitle={translate(
        pending.dependents.length ? 'mibs.dependentsTitle' : 'mibEditor.unloadHint',
      )}
      maxWidth={520}
    >
      {pending.dependents.map((module) => (
        <Mono key={module} size={12}>
          {module}
        </Mono>
      ))}
      {error ? (
        <Label tone="error" size={12}>
          {error}
        </Label>
      ) : null}
      <View style={styles.dialogActions}>
        <Button title={translate('mibs.keepLoaded')} variant="ghost" onPress={close} />
        <Button
          title={translate(pending.dependents.length ? 'mibs.unloadAll' : 'mibEditor.unloadModule')}
          variant="danger"
          loading={busy}
          onPress={() => void confirm()}
        />
      </View>
    </Dialog>
  ) : null;
  return { request: (name: string) => void request(name), element };
}

export function UnloadModuleButton({ name }: { name: string }) {
  const translate = useTranslate();
  const { request, element } = useUnloadModule();
  return (
    <View>
      <Button
        title={translateNow('shellUi.misc.unload')}
        accessibilityLabel={translate('mibEditor.unload', { name })}
        icon="delete"
        small
        variant="danger"
        onPress={() => request(name)}
      />
      {element}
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
  const translate = useTranslate();
  if (!module) return null;
  return (
    <Dialog visible onRequestClose={onClose} title={module.name} maxWidth={560}>
      <MibModuleDiagnostics module={module} />
      <Button title={translate('mibs.close')} small variant="ghost" onPress={onClose} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  details: { gap: 8, alignItems: 'flex-start' },
  group: { gap: 4, alignSelf: 'stretch' },
  groupTitle: { fontWeight: '700' },
  dialogActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
});
