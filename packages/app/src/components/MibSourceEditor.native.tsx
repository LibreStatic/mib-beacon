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
import {
  canEditNatively,
  mibEditorStateTone,
  NATIVE_MIB_EDITOR_MAX_BYTES,
} from '../mib-workspace/editor-types';
import type { MibSourceEditorProps } from './MibSourceEditor.web';

export interface NativeMibSourceEditorProps extends MibSourceEditorProps {
  nativeLimitBytes?: number;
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
  nativeLimitBytes = NATIVE_MIB_EDITOR_MAX_BYTES,
  onExport,
  onOpenDesktop,
}: NativeMibSourceEditorProps) {
  const theme = useTheme();
  const gate = canEditNatively(text, nativeLimitBytes);
  if (!gate.allowed) {
    return (
      <Card style={styles.card}>
        <SectionTitle>Large MIB source</SectionTitle>
        <Label tone="warn" size={12}>
          This document is {gate.byteLength.toLocaleString()} bytes, above the native editing limit
          of {gate.limitBytes.toLocaleString()} bytes. Keep it safe by exporting it or opening it on
          desktop/appliance.
        </Label>
        <View style={styles.actions}>
          {onExport ? <Button title="Export source" small onPress={onExport} /> : null}
          {onOpenDesktop ? (
            <Button
              title="Open in desktop/appliance"
              small
              variant="ghost"
              onPress={onOpenDesktop}
            />
          ) : null}
        </View>
      </Card>
    );
  }
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <SectionTitle>MIB source editor</SectionTitle>
          <Mono dim size={10}>
            Native bounded editor · server revisions remain separate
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
          {byteLength ?? gate.byteLength} bytes · {text.split(/\r?\n/).length} lines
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
  input: { minHeight: 260, fontFamily: 'monospace', lineHeight: 18 },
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
