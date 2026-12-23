import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Text, useTheme } from '@mibbeacon/ui';
import { MibBeaconMark } from './MibBeaconMark';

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
        <View style={styles.brand}>
          <MibBeaconMark size={40} />
          <Text style={[styles.brandName, { color: t.text }]}>MIB Beacon</Text>
        </View>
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
  column: { width: '100%', maxWidth: 420, gap: 16 },
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  brandName: { fontSize: 20, fontWeight: '700' },
  card: { gap: 12, padding: 24 },
  title: { fontSize: 22, fontWeight: '700' },
});
