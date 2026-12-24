import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton } from './icon-button';
import type { IconName } from './icon-paths';
import { ListRow } from './list-row';
import { Popover } from './popover';
import { Text } from './text';
import { useTheme } from './theme';

export interface MenuItem {
  key: string;
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** Second line. */
  description?: string;
  /** Current choice, such as the active tenant. */
  selected?: boolean;
  disabled?: boolean;
  /** Destructive: drawn in the error color and separated from the others. */
  danger?: boolean;
  /** Heading printed above this item, for grouped menus. */
  heading?: string;
  testID?: string;
}

/**
 * Overflow menu. By default the trigger is a "more" icon button; `renderTrigger` draws another.
 * Register the same actions in the Command Palette when they suit the keyboard.
 */
export function Menu({
  label,
  items,
  icon = 'more',
  testID,
  header,
  renderTrigger,
}: {
  /** Accessible name of the trigger and title of the menu. */
  label: string;
  items: readonly MenuItem[];
  icon?: IconName;
  testID?: string;
  header?: ReactNode;
  renderTrigger?: (open: () => void, expanded: boolean) => ReactNode;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const show = () => setOpen(true);
  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      title={label}
      trigger={
        renderTrigger ? (
          renderTrigger(show, open)
        ) : (
          <IconButton icon={icon} label={label} testID={testID} expanded={open} onPress={show} />
        )
      }
    >
      {header}
      {items.map((item) => (
        <View
          key={item.key}
          style={
            item.danger ? [styles.danger, { borderTopColor: t.components.divider }] : undefined
          }
        >
          {item.heading ? (
            <Text style={[styles.heading, { color: t.textDim }]}>{item.heading}</Text>
          ) : null}
          <ListRow
            testID={item.testID}
            title={item.label}
            subtitle={item.description}
            selected={item.selected}
            disabled={item.disabled}
            divider={false}
            icon={item.icon}
            danger={item.danger}
            onPress={() => {
              setOpen(false);
              item.onPress();
            }}
          />
        </View>
      ))}
    </Popover>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 12, fontWeight: '600', paddingHorizontal: 15, paddingVertical: 6 },
  danger: { borderTopWidth: 1, marginTop: 4, paddingTop: 4 },
});
