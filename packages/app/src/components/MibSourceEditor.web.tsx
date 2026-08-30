import { ScrollView, StyleSheet, View } from 'react-native';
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
import { mibEditorStateTone, type MibEditorSyncState } from '../mib-workspace/editor-types';

export interface MibSourceEditorDiagnostic {
  text: string;
  severity: 'error' | 'warn' | 'info';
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
}: MibSourceEditorProps) {
  const theme = useTheme();
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <SectionTitle>MIB source editor</SectionTitle>
          <Mono dim size={10}>
            Plain text only · no source is executed in the editor
          </Mono>
        </View>
        <Pill text={syncState.replace('-', ' ')} color={theme[mibEditorStateTone(syncState)]} />
      </View>
      <Field
        label="Draft source"
        accessibilityLabel="MIB draft source"
        value={text}
        onChangeText={onChangeText}
        multiline
        editable={!disabled}
        scrollEnabled
        textAlignVertical="top"
        spellCheck={false}
        style={[styles.input, { backgroundColor: theme.workbench.inputBackground }]}
      />
      <View style={styles.toolbar}>
        <Label tone="dim" size={11}>
          {byteLength ?? new TextEncoder().encode(text).byteLength} bytes ·{' '}
          {text.split(/\r?\n/).length} lines
        </Label>
        <View style={styles.actions}>
          {onUndo ? (
            <Button
              title="Undo local edit"
              small
              variant="ghost"
              onPress={onUndo}
              disabled={disabled}
            />
          ) : null}
          {onDiscard ? (
            <Button
              title="Discard draft"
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
          <Text style={{ color: theme.error, fontWeight: '800' }}>Problems</Text>
          {diagnostics.map((diagnostic, index) => (
            <Label
              key={`${index}-${diagnostic.text}`}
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
            </Label>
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
