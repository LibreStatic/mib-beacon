import type { EngineInfoStatus } from '../capabilities';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Label, PageHeader, Pill, SearchField, Text, useTheme } from '@mibbeacon/ui';
import type { EngineInfo } from '@mibbeacon/core/client';
import type { AppHostAdapter } from '../AppRoot';
import type { I18nInstance } from '../i18n';
import { useTranslate } from '../i18n/context';
import { useAutomationUiCommands } from '../automation-ui-commands';
import { useResolverUiCommands } from '../resolver-ui-commands';
import type { SettingsSectionId } from '../settings-navigation';
import { useResponsiveLayout } from '../responsive-context';
import { settingsSectionFor, useSettingsTarget } from '../settings-target';
import { useAppStore } from '../store';
import { CategoryList } from './settings/category-list';
import { useSettingsModel, type SettingsModel } from './settings/model';
import { SECTION_COMPONENTS } from './settings/sections';
import { SourceEditor } from './settings/shared';
import { useCategorySummaries } from './settings/summaries';

/** Settings shows one category at a time; phones start from a list of categories. */
export function SettingsScreen(props: {
  host?: AppHostAdapter;
  info?: EngineInfo | null;
  infoStatus?: EngineInfoStatus;
  onRetryInfo?: () => void;
  i18n?: I18nInstance;
  onBrowseThemes: () => void;
  executeAction: (actionId: string) => Promise<void | boolean>;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const { mode, supportsSplitView } = useResponsiveLayout();
  const compact = mode === 'compact';
  const [section, setSection] = useState<SettingsSectionId>('appearance');
  const [detailOpen, setDetailOpen] = useState(false);
  const [query, setQuery] = useState('');
  const detailScroll = useRef<ScrollView>(null);
  const automationOffset = useRef(0);

  const scrollToSection = useCallback((next: SettingsSectionId) => {
    setSection(next);
    setDetailOpen(true);
    setQuery('');
    detailScroll.current?.scrollTo({ y: 0, animated: false });
  }, []);
  const model: SettingsModel = useSettingsModel({ ...props, scrollToSection, automationOffset });
  const summaries = useCategorySummaries(model);

  const requested = useSettingsTarget((state) => state.target);
  useEffect(() => {
    if (!requested) return;
    scrollToSection(requested);
    useSettingsTarget.getState().clear();
  }, [requested, scrollToSection]);
  const revealResolver = useResolverUiCommands((state) => state.reveal);
  useEffect(() => {
    if (!revealResolver) return;
    scrollToSection(revealResolver);
    useResolverUiCommands.getState().revealed();
  }, [revealResolver, scrollToSection]);
  const automationRequest = useAutomationUiCommands((state) => state.pending);
  useEffect(() => {
    if (!automationRequest) return;
    scrollToSection('privacy');
    // Wait one frame so the freshly mounted category has measured its cards.
    const frame = requestAnimationFrame(() => {
      detailScroll.current?.scrollTo({ y: automationOffset.current, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [automationRequest, scrollToSection]);

  const saveError = useAppStore((state) => state.preferenceSaveError);
  // The category beside the list stays open when a rotation or the packet console takes the width.
  useEffect(() => {
    if (!compact) setDetailOpen(true);
  }, [compact]);
  const showDetail = !compact || (detailOpen && !query);
  useEffect(() => {
    if (Platform.OS !== 'android' || !compact || !detailOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setDetailOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [compact, detailOpen]);

  const search = (
    <View style={[styles.search, { borderBottomColor: t.components.divider }]}>
      <SearchField
        label={translate('settingsUi.search')}
        placeholder={translate('settingsUi.search')}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        style={styles.searchField}
      />
    </View>
  );
  // On a phone an open category is a page of its own, titled by the header.
  const phoneDetail = compact && showDetail;
  const Section: ComponentType<{ model: SettingsModel }> = SECTION_COMPONENTS[section];
  const { editing, closeEditor, error, resolverAvailability } = model;

  return (
    <View style={styles.workspace}>
      <PageHeader
        title={translate(phoneDetail ? `settingsUi.${section}Title` : 'settingsUi.title')}
        back={
          phoneDetail
            ? { label: translate('settingsUi.back'), onPress: () => setDetailOpen(false) }
            : undefined
        }
        actions={
          showDetail && (section === 'sources' || section === 'cache') ? (
            <Pill text={resolverAvailability.text} color={resolverAvailability.color} />
          ) : null
        }
      />
      {!phoneDetail ? search : null}
      <View style={styles.body}>
        {!compact || !showDetail ? (
          // Android does not draw an end border on a scroll view, so the frame carries it.
          <View
            style={
              compact
                ? styles.phoneList
                : [
                    styles.index,
                    mode === 'expanded' ? styles.indexWide : null,
                    { borderEndColor: t.components.divider },
                  ]
            }
          >
            <ScrollView keyboardShouldPersistTaps="handled">
              <CategoryList
                query={query}
                selected={compact ? undefined : section}
                summaries={compact ? summaries : undefined}
                onSelect={scrollToSection}
              />
            </ScrollView>
          </View>
        ) : null}
        {showDetail ? (
          <ScrollView
            ref={detailScroll}
            testID="settings-detail"
            style={styles.detail}
            contentContainerStyle={[styles.content, supportsSplitView ? styles.wide : null]}
            keyboardShouldPersistTaps="handled"
            contentInsetAdjustmentBehavior="automatic"
          >
            {compact ? null : (
              <Text
                accessibilityRole="header"
                aria-level={2}
                style={[styles.heading, { color: t.text, borderBottomColor: t.components.divider }]}
              >
                {translate(`settingsUi.${section}Title`)}
              </Text>
            )}
            <View style={[styles.section, section === 'appearance' ? null : styles.reading]}>
              <Section key={section} model={model} />
            </View>
            {error ? <Label tone="error">{error}</Label> : null}
            {saveError ? (
              <View accessibilityRole="alert">
                <Label tone="error">
                  {translate('settingsUi.saveFailed', { reason: saveError })}
                </Label>
              </View>
            ) : null}
          </ScrollView>
        ) : null}
      </View>
      <SourceEditor
        source={editing === 'new' ? undefined : (editing ?? undefined)}
        visible={editing !== null}
        onClose={closeEditor}
        capabilities={props.info?.capabilities}
        onOpenSettings={(target) => {
          closeEditor();
          scrollToSection(settingsSectionFor(target));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  workspace: { flex: 1, flexShrink: 1, minHeight: 0 },
  search: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1 },
  searchField: { width: '100%' },
  body: { flex: 1, flexShrink: 1, flexDirection: 'row', minHeight: 0 },
  phoneList: { flex: 1 },
  index: { width: 220, flexGrow: 0, flexShrink: 0, borderEndWidth: 1 },
  indexWide: { width: 260 },
  detail: { flex: 1, minWidth: 0 },
  content: { padding: 12, paddingBottom: 40, gap: 12 },
  wide: { paddingHorizontal: 24, paddingTop: 16 },
  heading: { fontSize: 22, fontWeight: '700', paddingBottom: 10, borderBottomWidth: 1 },
  section: { gap: 24 },
  reading: { maxWidth: 760, width: '100%' },
});
