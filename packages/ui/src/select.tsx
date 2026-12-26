import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { a11yState } from './a11y';
import { focusBorder, useFocusRing } from './focus-ring';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { ListRow } from './list-row';
import { Popover } from './popover';
import { SearchField } from './search-field';
import { useUiStrings } from './strings';
import { Text } from './text';
import { useTheme } from './theme';

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  description?: string;
  icon?: IconName;
  disabled?: boolean;
}

/** Dropdown for lists that grow (agents, themes, severities). */
export function Select<T extends string | number>({
  label,
  options,
  value,
  onChange,
  hideLabel = false,
  placeholder,
  disabled = false,
  searchable = false,
  searchLabel,
  testID,
  style,
}: {
  /** Visible label above the control, and its accessible name. */
  label: string;
  options: readonly SelectOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  /** Toolbar use: keep the accessible name, drop the visible label. */
  hideLabel?: boolean;
  placeholder?: string;
  disabled?: boolean;
  /** Adds a filter box above long lists; needs `searchLabel`. */
  searchable?: boolean;
  searchLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const strings = useUiStrings();
  const [open, setOpen] = useState(false);
  const { focused, onFocus, onBlur } = useFocusRing(disabled);
  const [query, setQuery] = useState('');
  const current = options.find((option) => option.value === value);
  const text = current?.label ?? placeholder ?? '';
  const needle = query.trim().toLocaleLowerCase();
  const shown = needle
    ? options.filter((option) => option.label.toLocaleLowerCase().includes(needle))
    : options;
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  return (
    <View style={[styles.field, style]}>
      {hideLabel ? null : <Text style={[styles.label, { color: t.text }]}>{label}</Text>}
      <Popover
        open={open}
        onClose={close}
        title={label}
        trigger={
          <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${text}`}
            {...a11yState({ expanded: open, disabled })}
            disabled={disabled}
            onPress={() => setOpen(true)}
            onFocus={onFocus}
            onBlur={onBlur}
            style={({ pressed }) => [
              styles.control,
              {
                minHeight: t.density.controlMinHeight,
                borderColor: focused ? t.focus : t.border,
                backgroundColor: disabled
                  ? t.components.disabled.background
                  : pressed
                    ? t.components.hover.background
                    : t.workbench.inputBackground,
              },
              focusBorder(focused, 10),
            ]}
          >
            {current?.icon ? (
              <Icon name={current.icon} size={16} color={t.workbench.inputForeground} />
            ) : null}
            <Text numberOfLines={1} style={[styles.value, { color: t.workbench.inputForeground }]}>
              {text}
            </Text>
            <Icon name="chevron-down" size={16} color={t.workbench.inputForeground} />
          </Pressable>
        }
      >
        {searchable ? (
          <View style={styles.search}>
            <SearchField
              label={searchLabel ?? label}
              placeholder={searchLabel}
              value={query}
              onChangeText={setQuery}
            />
          </View>
        ) : null}
        {shown.length ? null : (
          <Text style={[styles.empty, { color: t.textDim }]}>{strings.noOptions}</Text>
        )}
        {shown.map((option) => (
          <ListRow
            key={option.value}
            title={option.label}
            subtitle={option.description}
            icon={option.icon}
            selected={option.value === value}
            disabled={option.disabled}
            divider={false}
            onPress={() => {
              close();
              onChange(option.value);
            }}
          />
        ))}
      </Popover>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4, minWidth: 0 },
  label: { fontSize: 12, fontWeight: '600' },
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 6,
  },
  // Not `flex: 1`: its zero basis adds no width to a content-sized trigger on native.
  value: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, fontSize: 13 },
  search: { paddingHorizontal: 8, paddingBottom: 4 },
  empty: { paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
});
