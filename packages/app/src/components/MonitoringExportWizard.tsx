import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import type {
  EngineAPI,
  MonitoringExportArtifact,
  MonitoringExportDraft,
  MonitoringExportFormat,
  MonitoringExportRecord,
  MonitoringExportValidation,
} from '@mibbeacon/core/client';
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
} from '@mibbeacon/ui';
import { useAppStore } from '../store';

function emptyValidation(): MonitoringExportValidation {
  return { errors: [], warnings: [] };
}

function versionFor(format: MonitoringExportFormat): MonitoringExportDraft['version'] {
  return format === 'prometheus' ? '0.30.1' : '7.4';
}

function browserDownload(bytes: Uint8Array, fileName: string): void {
  const anchor = document.createElement('a');
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  anchor.href = URL.createObjectURL(new Blob([buffer], { type: 'application/zip' }));
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 0);
}

export function MonitoringExportWizard({
  engine,
  ownsEngine,
}: {
  engine: EngineAPI;
  ownsEngine: () => boolean;
}) {
  const t = useTheme();
  const monitoringDefaults = useAppStore((state) => state.monitoringExportPreferences);
  const [format, setFormat] = useState<MonitoringExportFormat>(
    () => monitoringDefaults.defaultFormat,
  );
  const [name, setName] = useState(() => monitoringDefaults.namingPrefix);
  const [oid, setOid] = useState('1.3.6.1.2.1.1.3.0');
  const [intervalSeconds, setIntervalSeconds] = useState(() =>
    String(monitoringDefaults.defaultIntervalSeconds),
  );
  const [includeDescriptions, setIncludeDescriptions] = useState(
    () => monitoringDefaults.includeDescriptions,
  );
  const [node, setNode] = useState<MonitoringExportDraft['selectedNodes'][number]['node'] | null>(
    null,
  );
  const [records, setRecords] = useState<MonitoringExportRecord[]>([]);
  const [current, setCurrent] = useState<MonitoringExportRecord | null>(null);
  const [validation, setValidation] = useState<MonitoringExportValidation>(emptyValidation());
  const [artifact, setArtifact] = useState<MonitoringExportArtifact | null>(null);
  const [phase, setPhase] = useState<
    'idle' | 'loading' | 'updating' | 'success' | 'error' | 'uncertain'
  >('idle');
  const [error, setError] = useState<string | null>(null);
  const [acknowledgeWarnings, setAcknowledgeWarnings] = useState(false);
  const sequence = useRef(0);

  const draft = useMemo<MonitoringExportDraft | null>(() => {
    if (!node) return null;
    return {
      name,
      format,
      version: versionFor(format),
      selectedNodes: [{ node, walk: node.kind === 'column' || node.kind === 'table' }],
      intervalSeconds: Number(intervalSeconds),
      includeDescriptions,
    };
  }, [format, includeDescriptions, intervalSeconds, name, node]);
  const dirty = Boolean(
    current && draft && JSON.stringify(current.draft) !== JSON.stringify(draft),
  );
  const busy = phase === 'loading' || phase === 'updating';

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
      const saved = artifact;
      if (saved) void engine.exports.monitoring.dispose(saved.id).catch(() => undefined);
    },
    [artifact, engine],
  );

  const loadRecord = (record: MonitoringExportRecord) => {
    setCurrent(record);
    setName(record.draft.name);
    setFormat(record.draft.format);
    setIntervalSeconds(String(record.draft.intervalSeconds ?? 60));
    setIncludeDescriptions(record.draft.includeDescriptions ?? false);
    setNode(record.draft.selectedNodes[0]?.node ?? null);
    setValidation(record.validation);
    setArtifact(null);
    setAcknowledgeWarnings(false);
    setError(null);
    setPhase('success');
  };

  const resolveNode = async () => {
    if (!ownsEngine()) return;
    const requestId = ++sequence.current;
    setPhase('loading');
    setError(null);
    try {
      const resolved = await engine.mibs.node(oid.trim());
      if (requestId !== sequence.current || !ownsEngine()) return;
      if (!resolved)
        throw new Error('No loaded MIB node matches this OID. Import or resolve a MIB first.');
      setNode(resolved);
      setValidation(emptyValidation());
      setPhase('success');
    } catch (cause) {
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPhase('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const validate = async () => {
    if (!draft || !ownsEngine()) return;
    const requestId = ++sequence.current;
    setPhase('updating');
    setError(null);
    try {
      const next = await engine.exports.monitoring.validate(draft);
      if (requestId !== sequence.current || !ownsEngine()) return;
      setValidation(next);
      setAcknowledgeWarnings(false);
      setPhase(next.errors.length ? 'error' : 'success');
    } catch (cause) {
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPhase('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const save = async () => {
    if (!draft || !ownsEngine()) return;
    const requestId = ++sequence.current;
    setPhase('updating');
    setError(null);
    try {
      const saved = await engine.exports.monitoring.save({
        id: current?.id,
        expectedRevision: current?.revision,
        draft,
      });
      if (requestId !== sequence.current || !ownsEngine()) return;
      setCurrent(saved);
      setValidation(saved.validation);
      setRecords(await engine.exports.monitoring.list());
      setAcknowledgeWarnings(false);
      setPhase('success');
    } catch (cause) {
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPhase('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const render = async () => {
    if (
      !current ||
      dirty ||
      validation.errors.length ||
      (!acknowledgeWarnings && validation.warnings.length) ||
      !ownsEngine()
    )
      return;
    const requestId = ++sequence.current;
    setPhase('updating');
    setError(null);
    try {
      const next = await engine.exports.monitoring.render({
        id: current.id,
        revision: current.revision,
        acknowledgeWarnings: acknowledgeWarnings || validation.warnings.length === 0,
      });
      if (requestId !== sequence.current || !ownsEngine()) return;
      setArtifact(next);
      setPhase('success');
    } catch (cause) {
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPhase('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const download = async () => {
    if (!artifact) return;
    try {
      const chunks: Uint8Array[] = [];
      let offset = 0;
      let done = false;
      while (!done) {
        const chunk = await engine.exports.monitoring.readChunk(artifact.id, offset);
        chunks.push(Uint8Array.from(atob(chunk.base64), (character) => character.charCodeAt(0)));
        offset = chunk.nextOffset;
        done = chunk.done;
      }
      const bytes = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
      let cursor = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, cursor);
        cursor += chunk.length;
      }
      if (Platform.OS === 'web') browserDownload(bytes, artifact.fileName);
      else
        await Share.share({
          title: artifact.fileName,
          message: `Monitoring export saved locally: ${artifact.fileName}`,
        });
      setPhase('success');
    } catch (cause) {
      setPhase('uncertain');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const remove = async () => {
    if (!current || !ownsEngine()) return;
    try {
      await engine.exports.monitoring.remove(current.id);
      setRecords(await engine.exports.monitoring.list());
      setCurrent(null);
      setNode(null);
      setArtifact(null);
      setValidation(emptyValidation());
      setPhase('success');
    } catch (cause) {
      setPhase('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <View style={styles.root}>
      <Card>
        <Row style={styles.between}>
          <SectionTitle>Monitoring exports</SectionTitle>
          <Pill
            text={format === 'prometheus' ? 'SNMP EXPORTER 0.30.1' : 'ZABBIX 7.4'}
            color={t.accent}
          />
        </Row>
        <Label tone="dim" size={11}>
          Generate secret-free Prometheus generator input or Zabbix YAML from loaded MIB metadata.
          Credentials and target addresses never belong in the export.
        </Label>
        <Row style={styles.wrap}>
          {(['prometheus', 'zabbix'] as const).map((value) => (
            <Chip
              key={value}
              label={value}
              active={format === value}
              onPress={() => {
                setFormat(value);
                setValidation(emptyValidation());
              }}
              disabled={busy}
            />
          ))}
          <Chip
            label="Include descriptions"
            active={includeDescriptions}
            onPress={() => setIncludeDescriptions((value) => !value)}
            disabled={busy}
          />
        </Row>
        <Row style={styles.wrap}>
          <Field label="Export name" value={name} onChangeText={setName} editable={!busy} />
          <Field
            label="Polling seconds (5–86400)"
            value={intervalSeconds}
            onChangeText={setIntervalSeconds}
            keyboardType="numeric"
            editable={!busy}
          />
        </Row>
        <Row style={styles.wrap}>
          <Field label="Loaded MIB OID" value={oid} onChangeText={setOid} editable={!busy} />
          <Button
            title="Load metadata"
            small
            variant="ghost"
            onPress={() => void resolveNode()}
            disabled={busy}
          />
          <Button
            title="Import / resolve MIB"
            small
            variant="ghost"
            onPress={() => useAppStore.getState().setTab('browse')}
          />
        </Row>
        {node ? (
          <Card>
            <Label tone="ok" size={11}>
              Selected: {node.name} · {node.kind}
            </Label>
            <Mono dim size={10}>
              {node.oid}
              {node.indexes?.length ? ` · indexes: ${node.indexes.join(', ')}` : ''}
            </Mono>
          </Card>
        ) : (
          <Label tone="warn" size={11}>
            No loaded node selected. Import or resolve a MIB, then load an OID here.
          </Label>
        )}
        <Row style={styles.wrap}>
          <Button
            title="Validate"
            small
            variant="ghost"
            onPress={() => void validate()}
            disabled={!draft || busy}
            loading={phase === 'updating' && !current}
          />
          <Button
            title="Save confirmed draft"
            small
            onPress={() => void save()}
            disabled={!draft || busy || validation.errors.length > 0}
            loading={phase === 'updating' && Boolean(draft && current)}
          />
          <Button
            title="Render files"
            small
            onPress={() => void render()}
            disabled={
              !current ||
              dirty ||
              busy ||
              validation.errors.length > 0 ||
              (validation.warnings.length > 0 && !acknowledgeWarnings)
            }
            loading={phase === 'updating' && Boolean(current)}
          />
          {artifact ? (
            <Button
              title="Download / share"
              small
              variant="ghost"
              onPress={() => void download()}
            />
          ) : null}
          {current ? (
            <Button
              title="Delete draft"
              small
              variant="danger"
              onPress={() => void remove()}
              disabled={busy}
            />
          ) : null}
        </Row>
        {current && dirty ? (
          <Label tone="warn" size={11}>
            Unsaved changes: render is disabled until this draft is saved and confirmed.
          </Label>
        ) : null}
        {validation.errors.map((item) => (
          <Label key={item} tone="error" size={10}>
            {item}
          </Label>
        ))}
        {validation.warnings.map((item) => (
          <Label key={item} tone="warn" size={10}>
            {item}
          </Label>
        ))}
        {validation.warnings.length ? (
          <Chip
            label="I acknowledge export warnings"
            active={acknowledgeWarnings}
            onPress={() => setAcknowledgeWarnings((value) => !value)}
            disabled={busy}
          />
        ) : null}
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
            (artifact
              ? `${artifact.fileName} ready.`
              : `${phase}${current ? ` · revision ${current.revision}` : ''}`)}
        </Label>
        {artifact ? (
          <Mono dim size={10}>
            {artifact.files.map(({ name: fileName }) => fileName).join(' · ')}
          </Mono>
        ) : null}
      </Card>
      {records.length ? (
        <Card>
          <SectionTitle>Saved confirmed drafts</SectionTitle>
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
  wrap: { flexWrap: 'wrap' },
  between: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
