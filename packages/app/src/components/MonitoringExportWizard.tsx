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
  DataTable,
  Field,
  Label,
  ListRow,
  Mono,
  Row,
  Section,
  StatusPill,
  Text,
  Toolbar,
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
  const edited = selection.find((item) => item.node.oid === editing) ?? null;
  const heading = (text: string) => (
    <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
      {text}
    </Text>
  );

  return (
    <View style={styles.root}>
      <Card style={styles.surface}>
        <Row style={[styles.wrap, styles.between]}>
          {heading(tr('monitoring.title'))}
          <StatusPill tone="info" label={TARGET_LABELS[format]} />
        </Row>
        <Text style={[styles.hint, { color: t.textDim }]}>{tr('monitoring.description')}</Text>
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
        <Row style={styles.fields}>
          <Field label={tr('monitoring.exportName')} value={name} onChangeText={setName} />
          <Field
            label={tr('monitoring.interval')}
            value={intervalSeconds}
            onChangeText={setIntervalSeconds}
            keyboardType="numeric"
          />
          <Field label={tr('monitoring.labels')} value={labelText} onChangeText={setLabelText} />
        </Row>
        {labels.invalid.length ? (
          <Label tone="error" size={12}>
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
        <Toolbar>
          <Button
            icon="add"
            title={tr('monitoring.add')}
            variant={selection.length ? 'quiet' : 'primary'}
            onPress={() => void addObject()}
            disabled={busy}
          />
          <Button
            icon="browse"
            title={tr('monitoring.import')}
            variant="quiet"
            onPress={() => useAppStore.getState().setTab('browse')}
          />
          {selection.length ? (
            <Button title={tr('monitoring.clear')} variant="text" onPress={reset} />
          ) : null}
        </Toolbar>
        {selection.length ? null : (
          <Label tone="warn" size={12}>
            {tr('monitoring.empty')}
          </Label>
        )}
      </Card>

      {selection.length ? (
        <Section framed title={`${tr('monitoring.selected')} (${selection.length})`}>
          <DataTable
            label={tr('monitoring.selected')}
            rows={selection}
            rowKey={(item) => item.node.oid}
            virtualized={false}
            style={styles.flush}
            rowActions={(item) => [
              {
                key: 'override',
                icon: 'edit',
                label: tr('monitoring.override'),
                onPress: () =>
                  setEditing((value) => (value === item.node.oid ? null : item.node.oid)),
              },
              {
                key: 'remove',
                icon: 'delete',
                danger: true,
                label: tr('monitoring.remove'),
                onPress: () => setSelection((value) => value.filter((other) => other !== item)),
              },
            ]}
            columns={[
              {
                key: 'name',
                title: tr('toolScreens.name'),
                flex: 1.5,
                compact: 'title',
                text: (item) => item.node.name,
              },
              {
                key: 'kind',
                title: tr('toolsUi.kind'),
                width: 90,
                compact: 'trailing',
                text: (item) => item.node.kind,
              },
              {
                key: 'oid',
                title: tr('toolsUi.oid'),
                flex: 2,
                mono: true,
                compact: 'meta',
                text: (item) =>
                  `${item.node.oid}${item.node.indexes?.length ? ` · [${item.node.indexes.join(', ')}]` : ''}`,
              },
            ]}
          />
          {edited ? (
            <View style={styles.override}>
              {heading(`${tr('monitoring.override')}: ${edited.node.name}`)}
              <Row style={styles.wrap}>
                {OVERRIDE_TYPES.map((type) => (
                  <Chip
                    key={type}
                    label={type || tr('monitoring.typeAuto')}
                    active={(edited.override?.type ?? '') === type}
                    onPress={() =>
                      setSelection((value) =>
                        value.map((other) =>
                          other === edited ? withOverride(other, { type }) : other,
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
                  value={String(edited.override?.[key] ?? '')}
                  onChangeText={(text: string) =>
                    setSelection((value) =>
                      value.map((other) => {
                        if (other.node.oid !== edited.node.oid) return other;
                        return withOverride(other, { [key]: text });
                      }),
                    )
                  }
                  {...(key === 'scale' ? { keyboardType: 'numeric' as const } : {})}
                />
              ))}
            </View>
          ) : null}
        </Section>
      ) : null}

      <Card style={styles.surface}>
        {candidates.length ? (
          <>
            <Label size={13}>{tr('monitoring.lookups')}</Label>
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
        <Toolbar>
          <Button
            icon="eye"
            title={tr('monitoring.preview')}
            variant="quiet"
            onPress={() => void showPreview()}
            disabled={!hasDraft}
          />
          <Button
            icon="check"
            title={tr('monitoring.validate')}
            variant="quiet"
            onPress={() => void validate()}
            disabled={!hasDraft}
          />
          <Button
            icon="save"
            title={tr('monitoring.save')}
            variant={renderable ? 'quiet' : 'primary'}
            onPress={() => void save()}
            disabled={!hasDraft || validation.errors.length > 0}
          />
          <Button
            icon="file"
            title={tr('monitoring.render')}
            variant={renderable && !artifact ? 'primary' : 'quiet'}
            onPress={() => void render()}
            disabled={!renderable}
            loading={phase === 'updating' && Boolean(current)}
          />
          {artifact ? (
            <Button
              icon="download"
              title={tr('monitoring.download')}
              onPress={() => void download()}
            />
          ) : null}
          {current ? (
            <Button
              icon="delete"
              title={tr('monitoring.delete')}
              variant="danger"
              onPress={() => void remove()}
              disabled={busy}
            />
          ) : null}
        </Toolbar>
        {current && dirty ? (
          <Label tone="warn" size={12}>
            {tr('monitoring.unsaved')}
          </Label>
        ) : null}
        {validation.errors.map((item) => (
          <Label key={item} tone="error" size={12}>
            {item}
          </Label>
        ))}
        {(validation.warnings.length
          ? validation.warnings
          : dirty
            ? []
            : (current?.validation.warnings ?? [])
        ).map((item) => (
          <Label key={item} tone="warn" size={12}>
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
          <View key={file.name} style={styles.file}>
            <Label size={12}>{file.name}</Label>
            <ScrollView
              nestedScrollEnabled
              style={[styles.viewer, { borderColor: t.components.divider }]}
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
          size={12}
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
          <Mono dim size={11}>
            {artifact.files.map(({ name: fileName }) => fileName).join(' · ')}
          </Mono>
        ) : null}
      </Card>

      {records.length ? (
        <Section framed title={tr('monitoring.saved')}>
          {records.map((record) => (
            <ListRow
              key={record.id}
              icon="file"
              title={`${record.name} · r${record.revision}`}
              selected={current?.id === record.id}
              disabled={busy}
              onPress={() => loadRecord(record)}
            />
          ))}
        </Section>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  surface: { gap: 12 },
  heading: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13 },
  wrap: { flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  // Native misplaces the items of a wrapped row that is aligned to its end, so labels line up there.
  fields: {
    flexWrap: 'wrap',
    alignItems: Platform.OS === 'web' ? 'flex-end' : 'flex-start',
    gap: 12,
  },
  between: { justifyContent: 'space-between', gap: 8 },
  flush: { borderWidth: 0, borderRadius: 0 },
  override: { gap: 8, paddingVertical: 8 },
  file: { gap: 8 },
  viewer: { maxHeight: 280, borderWidth: 1, borderRadius: 8 },
  viewerContent: { padding: 8 },
});
