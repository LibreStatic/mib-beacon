import { useEffect, useRef, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import type {
  DiagnosticSectionId,
  DiagnosticsArtifact,
  DiagnosticsPreview,
  EngineAPI,
  RedactionOptions,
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
import {
  diagnosticSectionLabel,
  REDACTION_CATEGORIES,
  toggleDiagnosticSection,
} from '../diagnostics-export';
export { diagnosticSectionLabel, toggleDiagnosticSection } from '../diagnostics-export';

export function DiagnosticsExport({
  engine,
  ownsEngine,
}: {
  engine: EngineAPI;
  ownsEngine: () => boolean;
}) {
  const t = useTheme();
  const [preview, setPreview] = useState<DiagnosticsPreview | null>(null);
  const [selected, setSelected] = useState<DiagnosticSectionId[]>([]);
  const [preserve, setPreserve] = useState<NonNullable<RedactionOptions['preserve']>>({});
  const [userNote, setUserNote] = useState('');
  const [artifact, setArtifact] = useState<DiagnosticsArtifact | null>(null);
  const [phase, setPhase] = useState<
    'idle' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain'
  >('idle');
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  const busy = phase === 'queued' || phase === 'updating';

  useEffect(
    () => () => {
      const current = artifact;
      if (current) void engine.diagnostics.dispose(current.id).catch(() => undefined);
    },
    [artifact, engine],
  );

  const previewBundle = async () => {
    if (!ownsEngine()) return;
    const requestId = ++sequence.current;
    setPhase('updating');
    setError(null);
    try {
      const next = await engine.diagnostics.preview({ redaction: { preserve }, timeoutMs: 2_000 });
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPreview(next);
      setSelected(next.sections.map(({ id }) => id));
      setArtifact(null);
      setPhase('success');
    } catch (cause) {
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPhase('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const createBundle = async () => {
    if (!preview || !selected.length || !ownsEngine()) return;
    const requestId = ++sequence.current;
    setPhase('queued');
    setError(null);
    try {
      setPhase('updating');
      const next = await engine.diagnostics.create({
        previewRevision: preview.revision,
        include: selected,
        ...(userNote.trim() ? { userNote: userNote.trim() } : {}),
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

  const downloadBundle = async () => {
    if (!artifact) return;
    try {
      if (Platform.OS === 'web') {
        const chunks: Uint8Array[] = [];
        let offset = 0;
        let done = false;
        while (!done) {
          const chunk = await engine.diagnostics.readChunk(artifact.id, offset);
          const bytes = Uint8Array.from(atob(chunk.base64), (character) => character.charCodeAt(0));
          chunks.push(bytes);
          offset = chunk.nextOffset;
          done = chunk.done;
        }
        const bytes = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
        let cursor = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, cursor);
          cursor += chunk.length;
        }
        const buffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(buffer).set(bytes);
        const anchor = document.createElement('a');
        anchor.href = URL.createObjectURL(new Blob([buffer], { type: 'application/zip' }));
        anchor.download = artifact.fileName;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(anchor.href), 0);
      } else {
        await Share.share({
          title: artifact.fileName,
          message: `Diagnostic bundle saved locally: ${artifact.fileName} (${artifact.byteLength} bytes).`,
        });
      }
      setPhase('success');
    } catch (cause) {
      setPhase('uncertain');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <Card>
      <View accessibilityLiveRegion="polite">
        <Row style={styles.between}>
          <SectionTitle>Local diagnostics</SectionTitle>
          <Pill text="NO AUTO-UPLOAD" color={t.ok} />
        </Row>
        <Label tone="dim" size={11}>
          Preview and review redacted sections before creating a local ZIP. MIB Beacon never sends
          this bundle automatically.
        </Label>
        <Row style={styles.wrap}>
          <Button
            title="Preview bundle"
            small
            onPress={() => void previewBundle()}
            disabled={busy}
            loading={phase === 'updating' && !preview}
          />
          {preview ? (
            <Button
              title="Create local ZIP"
              small
              onPress={() => void createBundle()}
              disabled={!selected.length || busy}
              loading={phase === 'updating' && Boolean(preview)}
            />
          ) : null}
          {artifact ? (
            <Button
              title="Download / share"
              small
              variant="ghost"
              onPress={() => void downloadBundle()}
            />
          ) : null}
        </Row>
        {preview ? (
          <>
            <Label size={11}>Include sections</Label>
            <Row style={styles.wrap}>
              {preview.sections.map((section) => (
                <Chip
                  key={section.id}
                  label={`${diagnosticSectionLabel(section.id)} · ${section.byteLength} B`}
                  active={selected.includes(section.id)}
                  onPress={() =>
                    setSelected((current) => toggleDiagnosticSection(current, section.id))
                  }
                />
              ))}
            </Row>
            <Label size={11}>Optional identifier preservation</Label>
            <Row style={styles.wrap}>
              {REDACTION_CATEGORIES.map((category) => (
                <Chip
                  key={category}
                  label={preserve[category] ? `Preserve ${category}` : `Redact ${category}`}
                  active={preserve[category] === true}
                  onPress={() => {
                    setPreserve((current) => ({
                      ...current,
                      [category]: current[category] !== true,
                    }));
                    setPreview(null);
                    setArtifact(null);
                    setPhase('idle');
                  }}
                />
              ))}
            </Row>
            <Field
              label="Optional note (redacted before export)"
              value={userNote}
              onChangeText={setUserNote}
              multiline
            />
            {preview.warnings.map((warning) => (
              <Label key={warning} tone="warn" size={10}>
                {warning}
              </Label>
            ))}
            <Label
              tone={
                phase === 'error' || phase === 'uncertain'
                  ? 'error'
                  : phase === 'success'
                    ? 'ok'
                    : 'dim'
              }
              size={11}
            >
              {error ??
                (artifact
                  ? `${artifact.fileName} ready locally.`
                  : `Preview ${preview.revision} · ${phase}`)}
            </Label>
            {artifact ? (
              <Mono dim size={10}>
                {artifact.files.map(({ name }) => name).join(' · ')}
              </Mono>
            ) : null}
          </>
        ) : null}
        {!preview && phase === 'idle' ? (
          <Label tone="dim" size={11}>
            No preview yet. Create one to inspect every selected output file.
          </Label>
        ) : null}
        {phase === 'uncertain' ? (
          <Label tone="warn" size={11}>
            The bundle was not regenerated. Reuse the existing artifact or retry download/share.
          </Label>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  wrap: { flexWrap: 'wrap' },
});
