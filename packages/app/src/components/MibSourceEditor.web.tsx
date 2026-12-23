import { Component, lazy, Suspense, useId, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Field,
  Label,
  Mono,
  Pill,
  SectionTitle,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import { useTranslate, type Translate } from '../i18n/context';
import { mibEditorStateTone, type MibEditorSyncState } from '../mib-workspace/editor-types';

const CodeMirrorSource = lazy(() => import('../mib-workspace/CodeMirrorSource'));

export interface MibSourceEditorDiagnostic {
  text: string;
  severity: 'error' | 'warn' | 'info';
  line?: number;
  /** Used to locate diagnostics that carry no line number. */
  symbol?: string;
}

export interface MibSourceEditorProps {
  text: string;
  onChangeText: (text: string) => void;
  syncState: MibEditorSyncState;
  byteLength?: number;
  nativeLimitBytes?: number;
  disabled?: boolean;
  diagnostics?: MibSourceEditorDiagnostic[];
  onUndo?: () => void;
  onDiscard?: () => void;
  onExport?: () => void;
  onOpenDesktop?: () => void;
  lineWrapping?: boolean;
  tabIndents?: boolean;
  searchRequest?: number;
}

/** The line of a diagnostic, or the first one naming its symbol. */
export function diagnosticLine(
  text: string,
  diagnostic: Pick<MibSourceEditorDiagnostic, 'line' | 'symbol'>,
): number | undefined {
  if (diagnostic.line) return diagnostic.line;
  if (!diagnostic.symbol) return undefined;
  const word = new RegExp(
    `(^|[^A-Za-z0-9-])${diagnostic.symbol.replace(/[^A-Za-z0-9-]/g, '')}($|[^A-Za-z0-9-])`,
  );
  const index = text.split(/\r?\n/).findIndex((line) => word.test(line));
  return index < 0 ? undefined : index + 1;
}

const PHRASE_KEYS = {
  Find: 'mibWorkspaceUi.searchFind',
  Replace: 'mibWorkspaceUi.searchReplaceField',
  next: 'mibWorkspaceUi.searchNext',
  previous: 'mibWorkspaceUi.searchPrevious',
  all: 'mibWorkspaceUi.searchAll',
  'match case': 'mibWorkspaceUi.searchMatchCase',
  regexp: 'mibWorkspaceUi.searchRegexp',
  'by word': 'mibWorkspaceUi.searchByWord',
  replace: 'mibWorkspaceUi.searchReplace',
  'replace all': 'mibWorkspaceUi.searchReplaceAll',
  close: 'mibWorkspaceUi.searchClose',
  'current match': 'mibEditor.cmCurrentMatch',
  'on line': 'mibEditor.cmOnLine',
  'replaced match on line $': 'mibEditor.cmReplacedOnLine',
  'replaced $ matches': 'mibEditor.cmReplacedMatches',
  'Go to line': 'mibEditor.cmGoToLine',
  go: 'mibEditor.cmGo',
  Diagnostics: 'mibEditor.cmDiagnostics',
  'No diagnostics': 'mibEditor.cmNoDiagnostics',
  'Control character': 'mibEditor.cmControlCharacter',
} as const;

function phrases(t: Translate): Record<string, string> {
  return Object.fromEntries(Object.entries(PHRASE_KEYS).map(([phrase, key]) => [phrase, t(key)]));
}

/** Keeps the draft editable if the code editor cannot be downloaded or started. */
class EditorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function MibSourceEditor({
  text,
  onChangeText,
  syncState,
  byteLength,
  disabled = false,
  diagnostics = [],
  onUndo,
  onDiscard,
  lineWrapping = false,
  tabIndents = false,
  searchRequest = 0,
}: MibSourceEditorProps) {
  const theme = useTheme();
  const t = useTranslate();
  const hintId = useId();
  const [goTo, setGoTo] = useState<{ line: number } | null>(null);
  const searchPhrases = useMemo(() => phrases(t), [t]);
  const located = diagnostics.map((diagnostic) => ({
    ...diagnostic,
    line: diagnosticLine(text, diagnostic),
  }));
  // Diagnostics only change when the draft is validated again.
  const marks = useMemo(
    () => located.map(({ severity, text: message, line }) => ({ severity, message, line })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(located)],
  );
  const plain = (
    <Field
      label={t('mibWorkspaceUi.draftSource')}
      accessibilityLabel={t('mibWorkspaceUi.draftSource')}
      value={text}
      onChangeText={onChangeText}
      multiline
      editable={!disabled}
      scrollEnabled
      textAlignVertical="top"
      spellCheck={false}
      style={[styles.input, { backgroundColor: theme.workbench.inputBackground }]}
    />
  );
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <SectionTitle>{t('mibEditor.sourceEditor')}</SectionTitle>
          <Mono dim size={10}>
            {t('mibEditor.plainText')}
          </Mono>
        </View>
        <Pill
          text={t(`mibEditor.state_${syncState}`)}
          color={theme[mibEditorStateTone(syncState)]}
        />
      </View>
      <EditorBoundary fallback={plain}>
        <Suspense fallback={plain}>
          <CodeMirrorSource
            text={text}
            onChangeText={onChangeText}
            disabled={disabled}
            lineWrapping={lineWrapping}
            tabIndents={tabIndents}
            diagnostics={marks}
            searchRequest={searchRequest}
            goTo={goTo}
            label={t('mibWorkspaceUi.draftSource')}
            describedBy={hintId}
            phrases={searchPhrases}
          />
        </Suspense>
      </EditorBoundary>
      <View nativeID={hintId}>
        <Label tone="dim" size={11}>
          {t(tabIndents ? 'mibWorkspaceUi.tabHintIndent' : 'mibWorkspaceUi.tabHint')}
        </Label>
      </View>
      <View style={styles.toolbar}>
        <Label tone="dim" size={11}>
          {t('mibEditor.sizeLines', {
            bytes: byteLength ?? new TextEncoder().encode(text).byteLength,
            count: text.split(/\r?\n/).length,
          })}
        </Label>
        <View style={styles.actions}>
          {onUndo ? (
            <Button
              title={t('mibEditor.undoLocal')}
              small
              variant="ghost"
              onPress={onUndo}
              disabled={disabled}
            />
          ) : null}
          {onDiscard ? (
            <Button
              title={t('mibEditor.discardDraft')}
              small
              variant="ghost"
              onPress={onDiscard}
              disabled={disabled}
            />
          ) : null}
        </View>
      </View>
      {diagnostics.length > 0 ? (
        <ScrollView style={styles.problems} contentContainerStyle={styles.problemsContent}>
          <Text style={{ color: theme.error, fontWeight: '800' }}>{t('mibEditor.problems')}</Text>
          {located.map((diagnostic, index) => (
            <Pressable
              key={`${index}-${diagnostic.text}`}
              accessibilityRole="button"
              accessibilityHint={
                diagnostic.line
                  ? t('mibWorkspaceUi.goToLine', { line: diagnostic.line })
                  : undefined
              }
              disabled={!diagnostic.line}
              onPress={() => setGoTo({ line: diagnostic.line! })}
            >
              <Label
                tone={
                  diagnostic.severity === 'error'
                    ? 'error'
                    : diagnostic.severity === 'warn'
                      ? 'warn'
                      : 'dim'
                }
                size={11}
              >
                {diagnostic.text}
                {diagnostic.line
                  ? ` · ${t('mibWorkspaceUi.goToLine', { line: diagnostic.line })}`
                  : ''}
              </Label>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  headerText: { flex: 1, gap: 2 },
  input: { minHeight: 320, fontFamily: 'monospace', lineHeight: 18 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  problems: { maxHeight: 140 },
  problemsContent: { gap: 4 },
});
