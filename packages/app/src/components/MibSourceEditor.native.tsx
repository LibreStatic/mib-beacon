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
import { useTranslate } from '../i18n/context';
import { activeLocale } from '../i18n/runtime';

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
  const t = useTranslate();
  const gate = canEditNatively(text, nativeLimitBytes);
  if (!gate.allowed) {
    return (
      <Card style={styles.card}>
        <SectionTitle>{t('mibEditor.largeSource')}</SectionTitle>
        <Label tone="warn" size={12}>
          {t('mibEditor.nativeTooLarge', {
            bytes: gate.byteLength.toLocaleString(activeLocale()),
            limit: gate.limitBytes.toLocaleString(activeLocale()),
          })}
        </Label>
        <View style={styles.actions}>
          {onExport ? (
            <Button title={t('mibEditor.exportSource')} small onPress={onExport} />
          ) : null}
          {onOpenDesktop ? (
            <Button
              title={t('mibEditor.openInDesktop')}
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
          <SectionTitle>{t('mibEditor.sourceEditor')}</SectionTitle>
          <Mono dim size={10}>
            {t('mibEditor.nativeEditorHint')}
          </Mono>
        </View>
        <Pill
          text={t(`mibEditor.state_${syncState}`)}
          color={theme[mibEditorStateTone(syncState)]}
        />
      </View>
      <Field
        label={t('mibEditor.draftSource')}
        accessibilityLabel={t('mibEditor.draftSourceLabel')}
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
          {t('mibEditor.sizeLines', {
            bytes: byteLength ?? gate.byteLength,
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
