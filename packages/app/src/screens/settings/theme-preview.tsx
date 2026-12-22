import { StyleSheet, View } from 'react-native';
import { Card, SectionTitle, Text, useTheme } from '@mibbeacon/ui';

/** A miniature of the workbench drawn with the active theme tokens. */
export function ThemePreview({
  title,
  sample,
  action,
}: {
  title: string;
  sample: string;
  action: string;
}) {
  const t = useTheme();
  const selected = t.components.selected;
  return (
    <Card style={styles.card}>
      <SectionTitle>{title}</SectionTitle>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[styles.frame, { borderColor: t.border, backgroundColor: t.bg }]}
      >
        <View style={[styles.side, { borderColor: t.border, backgroundColor: t.surface }]}>
          <View style={[styles.sideRow, { backgroundColor: selected.background }]} />
          <View style={[styles.line, { backgroundColor: t.border }]} />
          <View style={[styles.line, { backgroundColor: t.border }]} />
        </View>
        <View style={styles.body}>
          <Text style={{ color: t.text, fontSize: 12, fontWeight: '700' }}>{sample}</Text>
          <Text style={{ color: t.textDim, fontSize: 11 }}>1.3.6.1.2.1.1.3.0</Text>
          <View style={[styles.button, { backgroundColor: selected.background }]}>
            <Text style={{ color: selected.foreground, fontSize: 11, fontWeight: '700' }}>
              {action}
            </Text>
          </View>
          <View style={[styles.input, { borderColor: t.border }]} />
          <View style={[styles.dot, { backgroundColor: t.error }]} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { width: 260, alignSelf: 'flex-start' },
  frame: { flexDirection: 'row', borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  side: { width: 56, borderRightWidth: 1, padding: 6, gap: 8 },
  sideRow: { height: 14, borderRadius: 4 },
  line: { height: 6, borderRadius: 3 },
  body: { flex: 1, padding: 10, gap: 8 },
  button: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 4 },
  input: { height: 22, borderWidth: 1, borderRadius: 6 },
  dot: { width: 12, height: 12, borderRadius: 6, alignSelf: 'flex-end' },
});
