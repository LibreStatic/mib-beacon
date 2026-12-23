import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import type {
  EngineAPI,
  MonitoringExportArtifact,
  MonitoringExportDraft,
  MonitoringExportFormat,
  MonitoringExportPreview,
  MonitoringExportRecord,
  MonitoringExportValidation,
} from '@mibbeacon/core/client';
import { expandMonitoringNode, resolveMonitoringNode } from '@mibbeacon/core/client';
import {
  Button,
  Card,
  Chip,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  useTheme,
  directionalGlyph,
} from '@mibbeacon/ui';
import type { PacketCaptureExportReader } from '../AppRoot';
import type { AppAction } from '../action-registry';
import { useRegisteredActions } from '../action-registry-react';
import { createTypedTranslator, type I18nInstance } from '../i18n';
import type { MessageKey } from '../i18n/types';
import {
  addSelections,
  formatLabels,
  lookupCandidates,
  lookupsFor,
  parseLabels,
  versionFor,
  withOverride,
  type ExportSelection,
} from '../monitoring-export-draft';
import { useAppStore } from '../store';

const TARGET_LABELS = { prometheus: 'SNMP EXPORTER 0.30.1', zabbix: 'ZABBIX 7.4' } as const;
const OVERRIDE_TYPES = ['', 'gauge', 'counter', 'DisplayString', 'OctetString'] as const;
const EXPORTABLE = new Set(['scalar', 'column', 'table', 'entry']);

function emptyValidation(): MonitoringExportValidation {
  return { errors: [], warnings: [] };
}

export function MonitoringExportWizard({
  engine,
  ownsEngine,
  saveFile,
  i18n,
}: {
  engine: EngineAPI;
  ownsEngine: () => boolean;
  /** Native hosts share the ZIP through this adapter; browsers download it directly. */
  saveFile?: (reader: PacketCaptureExportReader) => Promise<void>;
  i18n?: I18nInstance;
}) {
  const t = useTheme();
  const tr = useMemo(() => createTypedTranslator(i18n), [i18n]);
  const defaults = useAppStore((state) => state.monitoringExportPreferences);
  const [format, setFormat] = useState<MonitoringExportFormat>(() => defaults.defaultFormat);
  const [name, setName] = useState(() => defaults.namingPrefix);
  const [oid, setOid] = useState('1.3.6.1.2.1.1.3.0');
  const [intervalSeconds, setIntervalSeconds] = useState(() =>
    String(defaults.defaultIntervalSeconds),
  );
  const [includeDescriptions, setIncludeDescriptions] = useState(
    () => defaults.includeDescriptions,
  );
  const [selection, setSelection] = useState<ExportSelection[]>([]);
  const [lookupTargets, setLookupTargets] = useState<string[]>([]);
  const [labelText, setLabelText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [records, setRecords] = useState<MonitoringExportRecord[]>([]);
  const [current, setCurrent] = useState<MonitoringExportRecord | null>(null);
  const [validation, setValidation] = useState<MonitoringExportValidation>(emptyValidation());
  const [preview, setPreview] = useState<MonitoringExportPreview | null>(null);
  const [artifact, setArtifact] = useState<MonitoringExportArtifact | null>(null);
  const [phase, setPhase] = useState<
    'idle' | 'loading' | 'updating' | 'success' | 'error' | 'uncertain'
  >('idle');
  const [error, setError] = useState<string | null>(null);
  const [acknowledgeWarnings, setAcknowledgeWarnings] = useState(false);
  const sequence = useRef(0);
  const busy = phase === 'loading' || phase === 'updating';

  const labels = useMemo(() => parseLabels(labelText), [labelText]);
  const draft = useMemo<MonitoringExportDraft | null>(() => {
    if (!selection.length) return null;
    const lookups = lookupsFor(selection, lookupTargets);
    return {
      name,
      format,
      version: versionFor(format),
      selectedNodes: selection,
      intervalSeconds: Number(intervalSeconds),
      includeDescriptions,
      ...(Object.keys(labels.labels).length ? { labels: labels.labels } : {}),
      ...(lookups.length ? { lookups } : {}),
    };
  }, [format, includeDescriptions, intervalSeconds, labels, lookupTargets, name, selection]);
  const serialized = draft ? JSON.stringify(draft) : '';
  const dirty = Boolean(current && draft && JSON.stringify(current.draft) !== serialized);

  // Validation and preview describe one exact draft; any edit retires them.
  useEffect(() => {
    sequence.current++;
    setValidation(emptyValidation());
    setPreview(null);
    setAcknowledgeWarnings(false);
    setPhase((value) => (value === 'loading' || value === 'updating' ? 'idle' : value));
  }, [serialized]);

  useEffect(() => {
    let active = true;
    void engine.exports.monitoring
      .list()
      .then((next) => {
        if (active && ownsEngine()) setRecords(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [engine, ownsEngine]);

  useEffect(
    () => () => {
      if (artifact) void engine.exports.monitoring.dispose(artifact.id).catch(() => undefined);
    },
    [artifact, engine],
  );

  /** Runs one remote step, ignoring its result if a newer edit or step replaced it. */
  const step = async <T,>(work: () => Promise<T>, apply: (value: T) => void) => {
    if (!ownsEngine()) return;
    const requestId = ++sequence.current;
    setPhase('updating');
    setError(null);
    try {
      const value = await work();
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPhase('success');
      apply(value);
    } catch (cause) {
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPhase('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const addObject = () =>
    step(
      async () => {
        const node = await resolveMonitoringNode(engine.mibs, oid);
        if (!node) throw new Error(tr('monitoring.notFound'));
        if (!EXPORTABLE.has(node.kind)) throw new Error(tr('monitoring.unsupported'));
        return expandMonitoringNode(engine.mibs, node);
      },
      (nodes) => {
        setSelection((value) => addSelections(value, nodes));
        setArtifact(null);
      },
    );

  const validate = () =>
    draft &&
    step(
      () => engine.exports.monitoring.validate(draft),
      (next) => {
        setValidation(next);
        setPhase(next.errors.length ? 'error' : 'success');
      },
    );

  const showPreview = () =>
    draft &&
    step(
      () => engine.exports.monitoring.preview(draft),
      (next) => {
        setPreview(next);
        setValidation(next.validation);
        setPhase(next.validation.errors.length ? 'error' : 'success');
      },
    );

  const save = () =>
    draft &&
    step(
      async () => {
        const saved = await engine.exports.monitoring.save({
          id: current?.id,
          expectedRevision: current?.revision,
          draft,
        });
        return { saved, list: await engine.exports.monitoring.list() };
      },
      ({ saved, list }) => {
        setCurrent(saved);
        setValidation(saved.validation);
        setRecords(list);
      },
    );

  const renderable =
    Boolean(current) &&
    !dirty &&
    !busy &&
    !validation.errors.length &&
    (acknowledgeWarnings || !(current?.validation.warnings.length ?? 0));
  const render = () =>
    renderable &&
    current &&
    step(
      () =>
        engine.exports.monitoring.render({
          id: current.id,
          revision: current.revision,
          acknowledgeWarnings: acknowledgeWarnings || !current.validation.warnings.length,
        }),
      setArtifact,
    );

  const download = async () => {
    if (!artifact) return;
    const readChunk = (offset: number) => engine.exports.monitoring.readChunk(artifact.id, offset);
    try {
      if (Platform.OS === 'web') {
        const parts: ArrayBuffer[] = [];
        let offset = 0;
        let done = false;
        while (!done) {
          const chunk = await readChunk(offset);
          const bytes = Uint8Array.from(atob(chunk.base64), (character) => character.charCodeAt(0));
          parts.push(bytes.buffer as ArrayBuffer);
          offset = chunk.nextOffset;
          done = chunk.done;
        }
        const anchor = document.createElement('a');
        anchor.href = URL.createObjectURL(new Blob(parts, { type: 'application/zip' }));
        anchor.download = artifact.fileName;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(anchor.href), 0);
      } else {
        if (!saveFile) throw new Error(tr('monitoring.shareUnavailable'));
        await saveFile({
          fileName: artifact.fileName,
          byteLength: artifact.byteLength,
          mimeType: 'application/zip',
          dialogTitle: artifact.fileName,
          readChunk,
        });
      }
      setPhase('success');
    } catch (cause) {
      setPhase('uncertain');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const reset = () => {
    setSelection([]);
    setLookupTargets([]);
    setCurrent(null);
    setArtifact(null);
    setEditing(null);
  };

  const loadRecord = (record: MonitoringExportRecord) => {
    setCurrent(record);
    setName(record.draft.name);
    setFormat(record.draft.format);
    setIntervalSeconds(String(record.draft.intervalSeconds ?? 60));
    setIncludeDescriptions(record.draft.includeDescriptions ?? false);
    setSelection(record.draft.selectedNodes);
    setLookupTargets([...new Set(record.draft.lookups?.map(({ target }) => target) ?? [])]);
    setLabelText(formatLabels(record.draft.labels));
    setArtifact(null);
    setError(null);
    setPhase('success');
  };

  const remove = () =>
    current &&
    step(
      async () => {
        await engine.exports.monitoring.remove(current.id);
        return engine.exports.monitoring.list();
      },
      (list) => {
        setRecords(list);
        reset();
      },
    );

  const handlers = useRef({ addObject, showPreview, validate, save, render, download });
  handlers.current = { addObject, showPreview, validate, save, render, download };
  const hasDraft = Boolean(draft) && !busy;
  const actions = useMemo(() => {
    const action = (
      id: string,
      key: MessageKey,
      enabled: boolean,
      execute: () => unknown,
    ): AppAction => ({
      id,
      label: tr(key),
      group: tr('monitoring.title'),
      glyph: directionalGlyph('›'),
      keywords: [...tr('toolExports.monitoringKeywords').split(' '), tr(key).toLowerCase()],
      keyboard: { suitable: true },
      palette: { exposed: true },
      enabled: enabled ? { value: true } : { value: false, reason: tr('monitoring.empty') },
      confirmation: { kind: 'none' },
      platforms: ['web', 'desktop', 'native'],
      execute: () => void execute(),
    });
    return [
      action('monitoring:add', 'monitoring.add', !busy, () => handlers.current.addObject()),
      action('monitoring:preview', 'monitoring.preview', hasDraft, () =>
        handlers.current.showPreview(),
      ),
      action('monitoring:validate', 'monitoring.validate', hasDraft, () =>
        handlers.current.validate(),
      ),
      action('monitoring:save', 'monitoring.save', hasDraft, () => handlers.current.save()),
      action('monitoring:render', 'monitoring.render', renderable, () => handlers.current.render()),
      action('monitoring:download', 'monitoring.download', Boolean(artifact), () =>
        handlers.current.download(),
      ),
    ];
  }, [artifact, busy, hasDraft, renderable, tr]);
  useRegisteredActions(actions);

  const candidates = lookupCandidates(selection);

  return (
    <View style={styles.root}>
      <Card>
        <View style={styles.stack}>
          <Row style={[styles.wrap, styles.between]}>
            <SectionTitle>{tr('monitoring.title')}</SectionTitle>
            <Pill
              text={TARGET_LABELS[format === 'prometheus' ? 'prometheus' : 'zabbix']}
              color={t.accent}
            />
          </Row>
          <Label tone="dim" size={11}>
            {tr('monitoring.description')}
          </Label>
          <Row style={styles.wrap}>
            {(['prometheus', 'zabbix'] as const).map((value) => (
              <Chip
                key={value}
                label={value}
                active={format === value}
                onPress={() => setFormat(value)}
                disabled={busy}
              />
            ))}
            <Chip
              label={tr('monitoring.includeDescriptions')}
              active={includeDescriptions}
              onPress={() => setIncludeDescriptions((value) => !value)}
              disabled={busy}
            />
          </Row>
          <Field label={tr('monitoring.exportName')} value={name} onChangeText={setName} />
          <Field
            label={tr('monitoring.interval')}
            value={intervalSeconds}
            onChangeText={setIntervalSeconds}
            keyboardType="numeric"
          />
          <Field label={tr('monitoring.labels')} value={labelText} onChangeText={setLabelText} />
          {labels.invalid.length ? (
            <Label tone="error" size={11}>
              {`${tr('monitoring.invalidLabels')}: ${labels.invalid.join(', ')}`}
            </Label>
          ) : null}
          <Field
            label={tr('monitoring.oid')}
            value={oid}
            onChangeText={setOid}
            onSubmitEditing={() => void addObject()}
            autoCapitalize="none"
          />
          <Row style={styles.wrap}>
            <Button
              title={tr('monitoring.add')}
              small
              onPress={() => void addObject()}
              disabled={busy}
            />
            <Button
              title={tr('monitoring.import')}
              small
              variant="ghost"
              onPress={() => useAppStore.getState().setTab('browse')}
            />
            {selection.length ? (
              <Button title={tr('monitoring.clear')} small variant="ghost" onPress={reset} />
            ) : null}
          </Row>
          {selection.length ? (
            <>
              <Label size={11}>{`${tr('monitoring.selected')} (${selection.length})`}</Label>
              <ScrollView nestedScrollEnabled style={styles.list}>
                {selection.map((item) => (
                  <View key={item.node.oid} style={[styles.item, { borderColor: t.border }]}>
                    <Label tone="ok" size={11}>
                      {item.node.name} · {item.node.kind}
                    </Label>
                    <Mono dim size={10}>
                      {item.node.oid}
                      {item.node.indexes?.length ? ` · [${item.node.indexes.join(', ')}]` : ''}
                    </Mono>
                    <Row style={styles.wrap}>
                      <Chip
                        label={tr('monitoring.override')}
                        active={editing === item.node.oid || Boolean(item.override)}
                        onPress={() =>
                          setEditing((value) => (value === item.node.oid ? null : item.node.oid))
                        }
                      />
                      <Chip
                        label={tr('monitoring.remove')}
                        onPress={() =>
                          setSelection((value) => value.filter((other) => other !== item))
                        }
                      />
                    </Row>
                    {editing === item.node.oid ? (
                      <>
                        <Row style={styles.wrap}>
                          {OVERRIDE_TYPES.map((type) => (
                            <Chip
                              key={type}
                              label={type || tr('monitoring.typeAuto')}
                              active={(item.override?.type ?? '') === type}
                              onPress={() =>
                                setSelection((value) =>
                                  value.map((other) =>
                                    other === item ? withOverride(other, { type }) : other,
                                  ),
                                )
                              }
                            />
                          ))}
                        </Row>
                        {(['scale', 'help'] as const).map((key) => (
                          <Field
                            key={key}
                            label={tr(`monitoring.${key}`)}
                            value={String(item.override?.[key] ?? '')}
                            onChangeText={(text: string) =>
                              setSelection((value) =>
                                value.map((other) => {
                                  if (other.node.oid !== item.node.oid) return other;
                                  return withOverride(other, { [key]: text });
                                }),
                              )
                            }
                            {...(key === 'scale' ? { keyboardType: 'numeric' as const } : {})}
                          />
                        ))}
                      </>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
            </>
          ) : (
            <Label tone="warn" size={11}>
              {tr('monitoring.empty')}
            </Label>
          )}
          {candidates.length ? (
            <>
              <Label size={11}>{tr('monitoring.lookups')}</Label>
              <Row style={styles.wrap}>
                {candidates.map(({ node }) => (
                  <Chip
                    key={node.oid}
                    label={node.name}
                    active={lookupTargets.includes(node.oid)}
                    onPress={() =>
                      setLookupTargets((value) =>
                        value.includes(node.oid)
                          ? value.filter((target) => target !== node.oid)
                          : [...value, node.oid],
                      )
                    }
                  />
                ))}
              </Row>
            </>
          ) : null}
          <Row style={styles.wrap}>
            <Button
              title={tr('monitoring.preview')}
              small
              variant="ghost"
              onPress={() => void showPreview()}
              disabled={!hasDraft}
            />
            <Button
              title={tr('monitoring.validate')}
              small
              variant="ghost"
              onPress={() => void validate()}
              disabled={!hasDraft}
            />
            <Button
              title={tr('monitoring.save')}
              small
              onPress={() => void save()}
              disabled={!hasDraft || validation.errors.length > 0}
            />
            <Button
              title={tr('monitoring.render')}
              small
              onPress={() => void render()}
              disabled={!renderable}
              loading={phase === 'updating' && Boolean(current)}
            />
            {artifact ? (
              <Button
                title={tr('monitoring.download')}
                small
                variant="ghost"
                onPress={() => void download()}
              />
            ) : null}
            {current ? (
              <Button
                title={tr('monitoring.delete')}
                small
                variant="danger"
                onPress={() => void remove()}
                disabled={busy}
              />
            ) : null}
          </Row>
          {current && dirty ? (
            <Label tone="warn" size={11}>
              {tr('monitoring.unsaved')}
            </Label>
          ) : null}
          {validation.errors.map((item) => (
            <Label key={item} tone="error" size={11}>
              {item}
            </Label>
          ))}
          {(validation.warnings.length
            ? validation.warnings
            : dirty
              ? []
              : (current?.validation.warnings ?? [])
          ).map((item) => (
            <Label key={item} tone="warn" size={11}>
              {item}
            </Label>
          ))}
          {!dirty && current?.validation.warnings.length ? (
            <Chip
              label={tr('monitoring.acknowledge')}
              active={acknowledgeWarnings}
              onPress={() => setAcknowledgeWarnings((value) => !value)}
              disabled={busy}
            />
          ) : null}
          {preview?.files.map((file) => (
            <View key={file.name} style={styles.stack}>
              <Label size={11}>{file.name}</Label>
              <ScrollView
                nestedScrollEnabled
                style={[styles.viewer, { borderColor: t.border }]}
                contentContainerStyle={styles.viewerContent}
                accessibilityLabel={file.name}
              >
                <Mono size={11}>{file.content}</Mono>
              </ScrollView>
            </View>
          ))}
          <Label
            tone={
              phase === 'error'
                ? 'error'
                : phase === 'uncertain'
                  ? 'warn'
                  : phase === 'success'
                    ? 'ok'
                    : 'dim'
            }
            size={11}
          >
            {error ??
              (busy
                ? tr('monitoring.working')
                : artifact
                  ? `${tr('monitoring.ready')}: ${artifact.fileName}`
                  : current
                    ? `${tr('monitoring.revision')} ${current.revision}`
                    : '')}
          </Label>
          {artifact ? (
            <Mono dim size={10}>
              {artifact.files.map(({ name: fileName }) => fileName).join(' · ')}
            </Mono>
          ) : null}
        </View>
      </Card>
      {records.length ? (
        <Card>
          <SectionTitle>{tr('monitoring.saved')}</SectionTitle>
          <Row style={styles.wrap}>
            {records.map((record) => (
              <Chip
                key={record.id}
                label={`${record.name} · r${record.revision}`}
                active={current?.id === record.id}
                onPress={() => loadRecord(record)}
                disabled={busy}
              />
            ))}
          </Row>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  stack: { gap: 8 },
  wrap: { flexWrap: 'wrap', alignItems: 'center' },
  between: { justifyContent: 'space-between', gap: 8 },
  list: { maxHeight: 360 },
  item: { borderWidth: 1, borderRadius: 8, padding: 8, gap: 4, marginBottom: 6 },
  viewer: { maxHeight: 280, borderWidth: 1, borderRadius: 8 },
  viewerContent: { padding: 8 },
});
