import { Select } from '@mibbeacon/ui';

export interface SelectOption {
  key: string;
  label: string;
}

/** The shared dropdown with the key-based options the settings and dialogs use. */
export function SelectField({
  label,
  value,
  options,
  selectedKey,
  onSelect,
}: {
  label: string;
  /** Shown when the selected key is not one of the options. */
  value: string;
  options: readonly SelectOption[];
  selectedKey: string;
  onSelect: (key: string) => void;
}) {
  return (
    <Select
      label={label}
      placeholder={value}
      value={selectedKey}
      options={options.map((option) => ({ value: option.key, label: option.label }))}
      onChange={onSelect}
    />
  );
}
