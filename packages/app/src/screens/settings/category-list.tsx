import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FocusPressable, a11yState, Icon, Label, Text, useTheme } from '@mibbeacon/ui';
import { useTranslate } from '../../i18n/context';
import { ENGLISH_CATALOG } from '../../i18n/types';
import type { SettingsSectionId } from '../../settings-navigation';
import { matchesSettingsQuery, SETTINGS_GROUPS } from './categories';

export function CategoryList({
  query,
  selected,
  summaries,
  onSelect,
}: {
  query: string;
  /** Highlighted category in the sidebar; absent in the phone list. */
  selected?: SettingsSectionId;
  /** Current values, shown in the phone list. */
  summaries?: Partial<Record<SettingsSectionId, string>>;
  onSelect: (section: SettingsSectionId) => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const groups = SETTINGS_GROUPS.map((group) => ({
    ...group,
    sections: group.sections.filter((id) =>
      matchesSettingsQuery(
        query,
        translate(`settingsUi.${id}Title`),
        translate(`settingsUi.${id}Keywords`),
        // English words keep working whatever the display language is.
        ENGLISH_CATALOG.settingsUi[`${id}Title`],
        ENGLISH_CATALOG.settingsUi[`${id}Keywords`],
      ),
    ),
  })).filter((group) => group.sections.length);

  if (!groups.length) {
    return (
      <View style={styles.empty} accessibilityLiveRegion="polite">
        <Label tone="dim">{translate('settingsUi.noResults')}</Label>
      </View>
    );
  }
  return (
    <View role="navigation" aria-label={translate('settingsUi.categories')}>
      {groups.map((group) => (
        <View key={group.title}>
          <View style={[styles.group, { backgroundColor: t.components.table.headerBackground }]}>
            <Text
              accessibilityRole="header"
              style={[styles.groupTitle, { color: t.components.table.headerAccent }]}
            >
              {translate(`settingsUi.${group.title}`)}
            </Text>
          </View>
          {group.sections.map((id) => (
            <CategoryRow
              key={id}
              title={translate(`settingsUi.${id}Title`)}
              summary={summaries?.[id]}
              active={selected === id}
              onPress={() => onSelect(id)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function CategoryRow({
  title,
  summary,
  active,
  onPress,
}: {
  title: string;
  summary?: string;
  active: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const colors = active ? t.components.selected : null;
  return (
    <FocusPressable
      accessibilityRole="button"
      accessibilityLabel={summary ? `${title}, ${summary}` : title}
      {...a11yState({ selected: active })}
      aria-current={active ? 'page' : undefined}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        styles.row,
        {
          minHeight: t.density.controlMinHeight,
          backgroundColor: colors?.background ?? 'transparent',
          borderBottomColor: t.components.divider,
          borderStartColor: focused
            ? (colors?.focusInner ?? t.focus)
            : (colors?.border ?? 'transparent'),
        },
      ]}
    >
      <Text
        style={[
          styles.title,
          { color: colors?.foreground ?? t.text, fontWeight: active ? '800' : '600' },
        ]}
      >
        {title}
      </Text>
      {summary ? (
        <Text numberOfLines={1} style={[styles.summary, { color: t.textDim }]}>
          {summary}
        </Text>
      ) : null}
      <Icon name="chevron-right" size={16} color={colors?.foreground ?? t.textDim} />
    </FocusPressable>
  );
}

const styles = StyleSheet.create({
  group: { paddingHorizontal: 15, paddingVertical: 10, marginTop: 4 },
  groupTitle: { fontSize: 15, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStartWidth: 3,
  },
  title: { flexGrow: 1, flexShrink: 1, fontSize: 14 },
  summary: { flexShrink: 1, maxWidth: '55%', fontSize: 13 },
  empty: { padding: 16 },
});
