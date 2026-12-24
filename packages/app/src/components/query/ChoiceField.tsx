import { StyleSheet, View } from 'react-native';
import { Label, SegmentedControl, ThemedSwitch, type SegmentedOption } from '@mibbeacon/ui';

/** A visibly labelled exclusive choice between a handful of options. */
export function ChoiceField<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Label tone="dim" size={11}>
        {label}
      </Label>
      <SegmentedControl
        label={label}
        options={options}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    </View>
  );
}

/** A labelled on/off setting, so the control says which way it is set. */
export function ToggleField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.toggle}>
      <ThemedSwitch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
      />
      <Label size={12}>{label}</Label>
    </View>
  );
}

/** Options for protocol identifiers, shown in the capitals SNMP documentation uses. */
export function protocolOptions<T extends string>(values: readonly T[]): SegmentedOption<T>[] {
  return values.map((value) => ({ value, label: value.toUpperCase() }));
}

const styles = StyleSheet.create({
  field: { gap: 2, minWidth: 0 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
});
