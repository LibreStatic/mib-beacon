import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { a11yState, Button, Dialog, Label, Text, useTheme } from '@mibbeacon/ui';

export interface SelectOption {
  key: string;
  label: string;
}

/** A labelled dropdown that opens its choices in a dialog on every platform. */
export function SelectField({
  label,
  value,
  options,
  selectedKey,
  onSelect,
  closeLabel,
}: {
  label: string;
  value: string;
  options: readonly SelectOption[];
  selectedKey: string;
  onSelect: (key: string) => void;
  closeLabel: string;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.field}>
      <Label tone="dim" size={11}>
        {label}
      </Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        {...a11yState({ expanded: open })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.control,
          { borderColor: t.border, backgroundColor: pressed ? t.accentSoft : t.surface },
        ]}
      >
        <Text numberOfLines={1} style={[styles.value, { color: t.text }]}>
          {value}
        </Text>
        <Text style={{ color: t.textDim }}>▾</Text>
      </Pressable>
      <Dialog
        visible={open}
        onRequestClose={() => setOpen(false)}
        title={label}
        maxWidth={420}
        footer={<Button title={closeLabel} small variant="ghost" onPress={() => setOpen(false)} />}
      >
        <View style={styles.options}>
          {options.map((option) => (
            <Button
              key={option.key}
              title={option.label}
              small
              variant={option.key === selectedKey ? 'primary' : 'ghost'}
              onPress={() => {
                setOpen(false);
                onSelect(option.key);
              }}
            />
          ))}
        </View>
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 2, minWidth: 0 },
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    minHeight: 40,
  },
  value: { flexShrink: 1, fontSize: 13 },
  options: { gap: 6 },
});
