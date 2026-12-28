import { ENGLISH_CATALOG } from '../i18n/types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Share, StyleSheet, View } from 'react-native';
import type {
  DiagnosticSectionId,
  DiagnosticsArtifact,
  DiagnosticsPreview,
  EngineAPI,
  EngineInfo,
  RedactionOptions,
} from '@mibbeacon/core/client';
import {
  Button,
  Chip,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  useTheme,
  FocusScrollView,
} from '@mibbeacon/ui';
import type { PacketCaptureExportReader } from '../AppRoot';
import type { AppAction } from '../action-registry';
import { useRegisteredActions } from '../action-registry-react';
import {
  contentPages,
  DIAGNOSTIC_SECTION_MESSAGES,
  issueContext,
  REDACTION_CATEGORIES,
  toggleDiagnosticSection,
} from '../diagnostics-export';
import { createTypedTranslator, type I18nInstance } from '../i18n';
import type { MessageKey } from '../i18n/types';
import { createIssueTemplate, issueGuideUrl } from '../issue-guide';
import { copyResultText } from '../query-result-actions';
import { useAppStore } from '../store';
export { diagnosticSectionLabel, toggleDiagnosticSection } from '../diagnostics-export';

type Phase = 'idle' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain';

export function DiagnosticsExport({
  engine,
  ownsEngine,
  info,
  i18n,
  saveFile,
}: {
  engine: EngineAPI;
  ownsEngine: () => boolean;
  info?: EngineInfo | null;
  i18n?: I18nInstance;
  /** Native hosts share the ZIP through this adapter; browsers download it directly. */
  saveFile?: (reader: PacketCaptureExportReader) => Promise<void>;
}) {
  const t = useTheme();
  const tr = useMemo(() => createTypedTranslator(i18n), [i18n]);
  const [preview, setPreview] = useState<DiagnosticsPreview | null>(null);
  const [selected, setSelected] = useState<DiagnosticSectionId[]>([]);
  const [preserve, setPreserve] = useState<NonNullable<RedactionOptions['preserve']>>({});
  const [userNote, setUserNote] = useState('');
  const [artifact, setArtifact] = useState<DiagnosticsArtifact | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [viewed, setViewed] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const sequence = useRef(0);
  const busy = phase === 'queued' || phase === 'updating';

  useEffect(
    () => () => {
      if (artifact) void engine.diagnostics.dispose(artifact.id).catch(() => undefined);
    },
    [artifact, engine],
  );

  const fail = (cause: unknown, next: Phase = 'error') => {
    setPhase(next);
    setMessage(cause instanceof Error ? cause.message : String(cause));
  };

  /** Any change to what would be exported invalidates the approved preview. */
  const invalidate = () => {
    sequence.current++;
    setPreview(null);
    setArtifact(null);
    setPhase('idle');
    setMessage(null);
  };

  const previewBundle = async () => {
    if (!ownsEngine()) return;
    const requestId = ++sequence.current;
    setPhase('updating');
    setMessage(null);
    const state = useAppStore.getState();
    try {
      const next = await engine.diagnostics.preview({
        redaction: { preserve },
        timeoutMs: 2_000,
        ...(userNote.trim() ? { userNote: userNote.trim() } : {}),
        appSettings: {
          locale: state.localePreference,
          themeMode: state.themeMode,
          densityMode: state.densityMode,
          motionPreference: state.motionPreference,
          openVsxThemeCatalog: state.openVsxThemeCatalogEnabled,
          notificationPreferences: state.notificationPreferences,
        },
      });
      if (requestId !== sequence.current || !ownsEngine()) return;
      setPreview(next);
      setSelected(next.sections.map(({ id }) => id));
      setViewed(next.userNote ? 'user-note.txt' : (next.sections[0]?.fileName ?? null));
      setPage(0);
      setArtifact(null);
      setPhase('success');
    } catch (cause) {
      if (requestId !== sequence.current || !ownsEngine()) return;
      fail(cause);
    }
  };

  const createBundle = async () => {
    if (!preview || !selected.length || !ownsEngine()) return;
    const requestId = ++sequence.current;
    setPhase('queued');
    setMessage(null);
    try {
      setPhase('updating');
      const next = await engine.diagnostics.create({
        previewRevision: preview.revision,
        include: selected,
      });
      if (requestId !== sequence.current || !ownsEngine()) {
        void engine.diagnostics.dispose(next.id).catch(() => undefined);
        return;
      }
      setArtifact(next);
      setPhase('success');
    } catch (cause) {
      if (requestId !== sequence.current || !ownsEngine()) return;
      fail(cause);
    }
  };

  const downloadBundle = async () => {
    if (!artifact) return;
    const readChunk = (offset: number) => engine.diagnostics.readChunk(artifact.id, offset);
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
        if (!saveFile) throw new Error(tr('diagnostics.shareUnavailable'));
        await saveFile({
          fileName: artifact.fileName,
          byteLength: artifact.byteLength,
          mimeType: 'application/zip',
          dialogTitle: artifact.fileName,
          readChunk,
        });
      }
      setPhase('success');
      setMessage(null);
    } catch (cause) {
      fail(cause, 'uncertain');
    }
  };

  const copyTemplate = async () => {
    const template = createIssueTemplate({
      ...issueContext(preview, {
        engineVersion: info?.engineVersion ?? 'unknown',
        host: info?.host ?? 'unknown',
        platform: info?.platform ?? Platform.OS,
      }),
      ...(artifact ? { bundleFileName: artifact.fileName, bundleSha256: artifact.sha256 } : {}),
    });
    try {
      if (Platform.OS === 'web') {
        await copyResultText(template);
        setMessage(tr('diagnostics.copied'));
      } else await Share.share({ message: template });
    } catch (cause) {
      fail(cause);
    }
  };

  const openGuide = () => void Linking.openURL(issueGuideUrl()).catch((cause) => fail(cause));

  const handlers = useRef({ previewBundle, createBundle, copyTemplate, openGuide });
  handlers.current = { previewBundle, createBundle, copyTemplate, openGuide };
  const canCreate = Boolean(preview && selected.length && !busy);
  const actions = useMemo(() => {
    const action = (
      id: string,
      key: MessageKey,
      execute: () => void,
      enabled: AppAction['enabled'] = { value: true },
    ): AppAction => ({
      id,
      label: tr(key),
      group: tr('diagnostics.title'),
      glyph: '›',
      keywords: [
        ...tr('settingsPages.kwDiagnostics').split(/[,،] */),
        ...ENGLISH_CATALOG.settingsPages.kwDiagnostics.split(', '),
        tr(key).toLowerCase(),
      ],
      keyboard: { suitable: true },
      palette: { exposed: true },
      enabled,
      confirmation: { kind: 'none' },
      platforms: ['web', 'desktop', 'native'],
      execute,
    });
    return [
      action(
        'diagnostics:preview',
        'diagnostics.preview',
        () => void handlers.current.previewBundle(),
      ),
      action(
        'diagnostics:export',
        'diagnostics.create',
        () => void handlers.current.createBundle(),
        canCreate ? { value: true } : { value: false, reason: tr('diagnostics.noPreview') },
      ),
      action(
        'diagnostics:copy-issue-template',
        Platform.OS === 'web' ? 'diagnostics.copyTemplate' : 'diagnostics.shareTemplate',
        () => void handlers.current.copyTemplate(),
      ),
      action('diagnostics:open-issue-guide', 'diagnostics.openGuide', () =>
        handlers.current.openGuide(),
      ),
    ];
  }, [canCreate, tr]);
  useRegisteredActions(actions);

  const files = preview
    ? [
        ...(preview.userNote
          ? [{ fileName: 'user-note.txt', content: preview.userNote, counts: undefined }]
          : []),
        ...preview.sections.map(({ fileName, content, redactionCounts, error }) => ({
          fileName,
          content: error ?? content,
          counts: redactionCounts,
        })),
      ]
    : [];
  const current = files.find(({ fileName }) => fileName === viewed);
  const pages = contentPages(current?.content ?? '');
  const counts = Object.entries(current?.counts ?? {}).filter(([, count]) => count > 0);

  return (
    <View style={{ gap: 8 }}>
      <View accessibilityLiveRegion="polite" style={styles.stack}>
        <Row style={[styles.wrap, styles.between]}>
          <SectionTitle>{tr('diagnostics.title')}</SectionTitle>
          <Pill text={tr('diagnostics.noUpload')} color={t.ok} />
        </Row>
        <Label tone="dim" size={11}>
          {tr('diagnostics.description')}
        </Label>
        <Label size={11}>{tr('diagnostics.identifiers')}</Label>
        <Row style={styles.wrap}>
          {REDACTION_CATEGORIES.map((category) => (
            <Chip
              key={category}
              label={`${tr(preserve[category] ? 'diagnostics.preserve' : 'diagnostics.redact')} ${tr(`diagnostics.${category}`)}`}
              active={preserve[category] === true}
              onPress={() => {
                setPreserve((value) => ({ ...value, [category]: value[category] !== true }));
                invalidate();
              }}
            />
          ))}
        </Row>
        <Field
          label={tr('diagnostics.note')}
          value={userNote}
          onChangeText={(value: string) => {
            setUserNote(value);
            if (preview) invalidate();
          }}
          multiline
        />
        <Row style={styles.wrap}>
          <Button
            variant="ghost"
            title={tr('diagnostics.preview')}
            small
            onPress={() => void previewBundle()}
            disabled={busy}
            loading={busy && !preview}
          />
          {preview ? (
            <Button
              title={tr('diagnostics.create')}
              small
              onPress={() => void createBundle()}
              disabled={!canCreate}
              loading={busy}
            />
          ) : null}
          {artifact ? (
            <>
              <Button
                title={tr('diagnostics.download')}
                small
                variant="ghost"
                onPress={() => void downloadBundle()}
              />
              <Button
                title={tr('diagnostics.discard')}
                small
                variant="ghost"
                onPress={() => {
                  setArtifact(null);
                  setPhase('success');
                }}
              />
            </>
          ) : null}
        </Row>
        {preview ? (
          <>
            <Label size={11}>{tr('diagnostics.include')}</Label>
            <Row style={styles.wrap}>
              {preview.sections.map((section) => (
                <Chip
                  key={section.id}
                  label={`${tr(DIAGNOSTIC_SECTION_MESSAGES[section.id])} · ${section.byteLength} B`}
                  active={selected.includes(section.id)}
                  onPress={() => {
                    setSelected((value) => toggleDiagnosticSection(value, section.id));
                    setArtifact(null);
                  }}
                />
              ))}
            </Row>
            <Label size={11}>{tr('diagnostics.inspect')}</Label>
            <Row style={styles.wrap}>
              {files.map(({ fileName }) => (
                <Chip
                  key={fileName}
                  label={fileName}
                  active={viewed === fileName}
                  onPress={() => {
                    setViewed(fileName);
                    setPage(0);
                  }}
                />
              ))}
            </Row>
            {current ? (
              <>
                {counts.length ? (
                  <Label tone="dim" size={11}>
                    {`${tr('diagnostics.redactions')}: ${counts
                      .map(
                        ([category, count]) =>
                          `${tr(`diagnostics.${category}` as MessageKey)} ${count}`,
                      )
                      .join(' · ')}`}
                  </Label>
                ) : null}
                <FocusScrollView
                  key={`${current.fileName}:${page}`}
                  nestedScrollEnabled
                  style={[styles.viewer, { borderColor: t.border }]}
                  contentContainerStyle={styles.viewerContent}
                  accessibilityLabel={current.fileName}
                >
                  <Mono size={11}>{pages[page] ?? ''}</Mono>
                </FocusScrollView>
                {pages.length > 1 ? (
                  <Row style={styles.wrap}>
                    <Button
                      title={tr('diagnostics.previousPage')}
                      small
                      variant="ghost"
                      disabled={page === 0}
                      onPress={() => setPage((value) => value - 1)}
                    />
                    <Label size={11}>{`${page + 1} / ${pages.length}`}</Label>
                    <Button
                      title={tr('diagnostics.nextPage')}
                      small
                      variant="ghost"
                      disabled={page >= pages.length - 1}
                      onPress={() => setPage((value) => value + 1)}
                    />
                  </Row>
                ) : null}
              </>
            ) : null}
            {preview.warnings.map((warning) => (
              <Label key={warning} tone="warn" size={11}>
                {warning}
              </Label>
            ))}
          </>
        ) : null}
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
          {message ??
            (busy
              ? tr(phase === 'queued' ? 'diagnostics.queued' : 'diagnostics.updating')
              : artifact
                ? `${tr('diagnostics.zipReady')}: ${artifact.fileName}`
                : tr(preview ? 'diagnostics.previewReady' : 'diagnostics.noPreview'))}
        </Label>
        {artifact ? (
          <Label tone="dim" size={11}>
            {tr('diagnostics.retention')}
          </Label>
        ) : null}
        {phase === 'uncertain' ? (
          <Label tone="warn" size={11}>
            {tr('diagnostics.uncertain')}
          </Label>
        ) : null}
        <Label tone="warn" size={11}>
          {tr('diagnostics.publicWarning')}
        </Label>
        <Row style={styles.wrap}>
          <Button
            title={tr(
              Platform.OS === 'web' ? 'diagnostics.copyTemplate' : 'diagnostics.shareTemplate',
            )}
            small
            variant="ghost"
            onPress={() => void copyTemplate()}
          />
          <Button title={tr('diagnostics.openGuide')} small variant="ghost" onPress={openGuide} />
        </Row>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  between: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  wrap: { flexWrap: 'wrap', alignItems: 'center' },
  viewer: { maxHeight: 320, borderWidth: 1, borderRadius: 8 },
  viewerContent: { padding: 8 },
});
