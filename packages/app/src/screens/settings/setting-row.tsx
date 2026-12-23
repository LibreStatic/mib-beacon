import type { ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Field, Text, useTheme } from '@mibbeacon/ui';

/** A titled group of settings. It draws no box: the rows separate themselves. */
export function SettingsBlock({
  title,
  description,
  actions,
  children,
  testID,
}: {
  title?: string;
  description?: string;
  /** State or the one page-level action of the group. */
  actions?: ReactNode;
  children?: ReactNode;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <View testID={testID} style={styles.block}>
      {title || description || actions ? (
        <View style={styles.head}>
          <View style={styles.headCopy}>
            {title ? (
              <Text
                accessibilityRole="header"
                aria-level={3}
                style={[styles.title, { color: t.text }]}
              >
                {title}
              </Text>
            ) : null}
            {description ? (
              <Text style={[styles.hint, { color: t.textDim }]}>{description}</Text>
            ) : null}
          </View>
          {actions}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/**
 * A labelled control: label on the leading side, control in a trailing column, stacked when
 * narrow. `inline` keeps a small control (a switch or a pill) beside its label at every width.
 */
export function SettingRow({
  label,
  hint,
  children,
  inline = false,
  style,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  inline?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.row,
        inline ? styles.inlineRow : null,
        { borderBottomColor: t.components.divider },
        style,
      ]}
    >
      <View style={styles.copy}>
        <Text style={[styles.label, { color: t.text }]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: t.textDim }]}>{hint}</Text> : null}
      </View>
      <View style={inline ? styles.inlineControl : styles.control}>{children}</View>
    </View>
  );
}

/** A text value whose visible label is also the accessible name of the input. */
export function SettingField({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & Omit<TextInputProps, 'accessibilityLabel'>) {
  return (
    <SettingRow label={label} hint={hint}>
      <View style={styles.input}>
        <Field accessibilityLabel={label} {...input} />
      </View>
    </SettingRow>
  );
}

/** The buttons that act on the rows above them. */
export function SettingActions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>;
}

const styles = StyleSheet.create({
  block: { gap: 4, minWidth: 0 },
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 4,
  },
  headCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  title: { fontSize: 16, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 16,
    rowGap: 8,
    minHeight: 52,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  inlineRow: { flexWrap: 'nowrap' },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0 },
  label: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 12, lineHeight: 17 },
  control: { flexBasis: 320, flexShrink: 1, maxWidth: '100%', minWidth: 0 },
  inlineControl: { flexShrink: 0 },
  input: { flexDirection: 'row' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 8 },
});
