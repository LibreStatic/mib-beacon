import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Text, useTheme } from '@mibbeacon/ui';

/** Centered, scrollable card used by the server screens that precede the workbench. */
export function AppliancePanel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  const t = useTheme();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.column}>
        <Card style={styles.card}>
          <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
            {title}
          </Text>
          {hint ? <Text style={{ color: t.textDim, fontSize: 13 }}>{hint}</Text> : null}
          {children}
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  column: { width: '100%', maxWidth: 420 },
  card: { gap: 12, padding: 20 },
  title: { fontSize: 20, fontWeight: '700' },
});
