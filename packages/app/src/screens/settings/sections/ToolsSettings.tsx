import { SettingRow } from '../setting-row';
import { View } from 'react-native';
import { Card, Field, Label, Pill, Row, SectionTitle, SegmentedControl } from '@mibbeacon/ui';
import { GRAPH_RANGE_LABELS, GRAPH_RANGES, useAppStore, type GraphRange } from '../../../store';
import { useTranslate } from '../../../i18n/context';
import {
  CISCO_SNAPSHOT_SECTIONS,
  normalizeMonitoringInterval,
  normalizeMibWorkspaceNumber,
  styles,
  SettingToggle,
} from '../shared';
import type { SettingsModel } from '../model';

export function ToolsSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const graphRange = useAppStore((state) => state.graphRange);
  const setGraphRange = useAppStore((state) => state.setGraphRange);
  const {
    t,
    monitoringExportPreferences,
    switchMapPreferences,
    setSwitchMapPreferences,
    ciscoSnapshotPreferences,
    setCiscoSnapshotPreferences,
    mibWorkspacePreferences,
    setMibWorkspacePreferences,
    monitoringPrefixDraft,
    setMonitoringPrefixDraft,
    monitoringIntervalDraft,
    setMonitoringIntervalDraft,
    switchMapMaxRowsDraft,
    setSwitchMapMaxRowsDraft,
    switchMapStaleThresholdDraft,
    setSwitchMapStaleThresholdDraft,
    switchMapRetentionDraft,
    setSwitchMapRetentionDraft,
    ciscoMaxRowsDraft,
    setCiscoMaxRowsDraft,
    ciscoTimeoutDraft,
    setCiscoTimeoutDraft,
    ciscoRetentionDraft,
    setCiscoRetentionDraft,
    ciscoVolatileThresholdDraft,
    setCiscoVolatileThresholdDraft,
    mibAutosaveDraft,
    setMibAutosaveDraft,
    mibRetentionDraft,
    setMibRetentionDraft,
    mibNativeLimitDraft,
    setMibNativeLimitDraft,
  } = model;
  const translate = useTranslate();
  return (
    <>
      <Card>
        <SectionTitle>{tr('settingsPages.graphsHeading')}</SectionTitle>
        <SettingRow label={tr('settingsPages.graphRange')}>
          <SegmentedControl
            label={tr('settingsPages.graphRange')}
            value={graphRange}
            options={(Object.keys(GRAPH_RANGES) as GraphRange[]).map((value) => ({
              value,
              label: tr(GRAPH_RANGE_LABELS[value]),
            }))}
            onChange={setGraphRange}
          />
        </SettingRow>
      </Card>
      <Card>
        <SectionTitle>{tr('settingsPages.toolsExportsHeading')}</SectionTitle>
        <Label tone="dim" size={11}>
          {tr('settingsPages.toolsDefaultsNote')}
        </Label>
        <Label size={11}>{tr('settingsPages.exportFormat')}</Label>
        <SegmentedControl
          label={tr('settingsPages.exportFormat')}
          value={monitoringExportPreferences.defaultFormat}
          options={[
            { value: 'prometheus', label: 'Prometheus' },
            { value: 'zabbix', label: 'Zabbix' },
          ]}
          onChange={(defaultFormat) =>
            useAppStore.getState().setMonitoringExportPreferences({ defaultFormat })
          }
        />
        <Row style={styles.wrap}>
          <Field
            label={tr('settingsPages.exportName')}
            value={monitoringPrefixDraft}
            onChangeText={setMonitoringPrefixDraft}
            onBlur={() => {
              const next = monitoringPrefixDraft.trim();
              if (next) {
                useAppStore.getState().setMonitoringExportPreferences({ namingPrefix: next });
              } else {
                setMonitoringPrefixDraft(monitoringExportPreferences.namingPrefix);
              }
            }}
            autoCapitalize="sentences"
          />
          <Field
            label={tr('settingsPages.exportPoll')}
            value={monitoringIntervalDraft}
            onChangeText={setMonitoringIntervalDraft}
            onBlur={() => {
              const next = normalizeMonitoringInterval(monitoringIntervalDraft);
              if (next == null) {
                setMonitoringIntervalDraft(
                  String(monitoringExportPreferences.defaultIntervalSeconds),
                );
                return;
              }
              setMonitoringIntervalDraft(String(next));
              useAppStore.getState().setMonitoringExportPreferences({
                defaultIntervalSeconds: next,
              });
            }}
            keyboardType="numeric"
          />
        </Row>
        <SettingToggle
          label={tr('settingsPages.exportDescriptions')}
          hint={''}
          value={monitoringExportPreferences.includeDescriptions}
          onChange={(includeDescriptions) =>
            useAppStore.getState().setMonitoringExportPreferences({ includeDescriptions })
          }
        />
        <Row style={styles.wrap}>
          <Pill text="Prometheus 0.30.1 · Zabbix 7.4" color={t.textDim} />
        </Row>
        <Label tone="ok" size={10}>
          {tr('settingsPages.exportDefaultsSaved')}
        </Label>
        <View style={styles.mibWorkspaceSettings}>
          <SectionTitle>{tr('settingsPages.portMapper')}</SectionTitle>
          <Label tone="dim" size={11}>
            {tr('settingsPages.portMapperNote')}
          </Label>
          <Row style={styles.wrap}>
            <Field
              label={tr('settingsPages.rowCap')}
              value={switchMapMaxRowsDraft}
              onChangeText={setSwitchMapMaxRowsDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(switchMapMaxRowsDraft, 1_000, 100_000);
                if (next == null) {
                  setSwitchMapMaxRowsDraft(String(switchMapPreferences.maxRows));
                  return;
                }
                setSwitchMapMaxRowsDraft(String(next));
                setSwitchMapPreferences({ maxRows: next });
              }}
              keyboardType="numeric"
            />
            <Field
              label={tr('settingsPages.staleThreshold')}
              value={switchMapStaleThresholdDraft}
              onChangeText={setSwitchMapStaleThresholdDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(
                  switchMapStaleThresholdDraft,
                  0,
                  86_400_000,
                );
                if (next == null) {
                  setSwitchMapStaleThresholdDraft(
                    String(switchMapPreferences.staleEvidenceThresholdMs),
                  );
                  return;
                }
                setSwitchMapStaleThresholdDraft(String(next));
                setSwitchMapPreferences({ staleEvidenceThresholdMs: next });
              }}
              keyboardType="numeric"
            />
            <Field
              label={tr('settingsPages.snapshotRetention')}
              value={switchMapRetentionDraft}
              onChangeText={setSwitchMapRetentionDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(switchMapRetentionDraft, 1, 100);
                if (next == null) {
                  setSwitchMapRetentionDraft(String(switchMapPreferences.snapshotRetention));
                  return;
                }
                setSwitchMapRetentionDraft(String(next));
                setSwitchMapPreferences({ snapshotRetention: next });
              }}
              keyboardType="numeric"
            />
          </Row>
          <SettingToggle
            label={tr('settingsPages.includeLowConfidence')}
            hint={''}
            value={switchMapPreferences.includeLowConfidence}
            onChange={(includeLowConfidence) => setSwitchMapPreferences({ includeLowConfidence })}
          />
        </View>
        <View style={styles.mibWorkspaceSettings}>
          <SectionTitle>{tr('settingsPages.ciscoSnapshot')}</SectionTitle>
          <Label tone="dim" size={11}>
            {tr('settingsPages.ciscoNote')}
          </Label>
          {CISCO_SNAPSHOT_SECTIONS.map((value) => (
            <SettingToggle
              key={value}
              label={tr(`settingsPages.cisco_${value}`)}
              hint=""
              value={ciscoSnapshotPreferences.enabledSections.includes(value)}
              onChange={(enabled) =>
                setCiscoSnapshotPreferences({
                  enabledSections: enabled
                    ? [...ciscoSnapshotPreferences.enabledSections, value]
                    : ciscoSnapshotPreferences.enabledSections.filter(
                        (section) => section !== value,
                      ),
                })
              }
            />
          ))}
          <Row style={styles.wrap}>
            <Field
              label={tr('settingsPages.rowsPerSection')}
              value={ciscoMaxRowsDraft}
              onChangeText={setCiscoMaxRowsDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(ciscoMaxRowsDraft, 100, 100_000);
                if (next == null) {
                  setCiscoMaxRowsDraft(String(ciscoSnapshotPreferences.maxRows));
                  return;
                }
                setCiscoMaxRowsDraft(String(next));
                setCiscoSnapshotPreferences({ maxRows: next });
              }}
              keyboardType="numeric"
            />
            <Field
              label={tr('settingsPages.sectionTimeout')}
              value={ciscoTimeoutDraft}
              onChangeText={setCiscoTimeoutDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(ciscoTimeoutDraft, 1_000, 120_000);
                if (next == null) {
                  setCiscoTimeoutDraft(String(ciscoSnapshotPreferences.sectionTimeoutMs));
                  return;
                }
                setCiscoTimeoutDraft(String(next));
                setCiscoSnapshotPreferences({ sectionTimeoutMs: next });
              }}
              keyboardType="numeric"
            />
            <Field
              label={tr('settingsPages.snapshotRetention')}
              value={ciscoRetentionDraft}
              onChangeText={setCiscoRetentionDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(ciscoRetentionDraft, 1, 100);
                if (next == null) {
                  setCiscoRetentionDraft(String(ciscoSnapshotPreferences.snapshotRetention));
                  return;
                }
                setCiscoRetentionDraft(String(next));
                setCiscoSnapshotPreferences({ snapshotRetention: next });
              }}
              keyboardType="numeric"
            />
            <Field
              label={tr('settingsPages.diffThreshold')}
              value={ciscoVolatileThresholdDraft}
              onChangeText={setCiscoVolatileThresholdDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(ciscoVolatileThresholdDraft, 0, 100);
                if (next == null) {
                  setCiscoVolatileThresholdDraft(
                    String(ciscoSnapshotPreferences.volatileDiffThreshold),
                  );
                  return;
                }
                setCiscoVolatileThresholdDraft(String(next));
                setCiscoSnapshotPreferences({ volatileDiffThreshold: next });
              }}
              keyboardType="numeric"
            />
          </Row>
          <SettingToggle
            label={tr('settingsPages.rawOids')}
            hint={''}
            value={ciscoSnapshotPreferences.includeRawOids}
            onChange={(includeRawOids) => setCiscoSnapshotPreferences({ includeRawOids })}
          />
        </View>
        <View style={styles.mibWorkspaceSettings}>
          <SectionTitle>{tr('settingsPages.mibWorkspace')}</SectionTitle>
          <Label tone="dim" size={11}>
            {tr('settingsPages.mibWorkspaceNote')}
          </Label>
          <Row style={styles.wrap}>
            <Field
              label={tr('settingsPages.autosaveDelay')}
              value={mibAutosaveDraft}
              onChangeText={setMibAutosaveDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(mibAutosaveDraft, 0, 5_000);
                if (next == null) {
                  setMibAutosaveDraft(String(mibWorkspacePreferences.autosaveDelayMs));
                  return;
                }
                setMibAutosaveDraft(String(next));
                setMibWorkspacePreferences({ autosaveDelayMs: next });
              }}
              keyboardType="numeric"
            />
            <Field
              label={tr('settingsPages.revisionRetention')}
              value={mibRetentionDraft}
              onChangeText={setMibRetentionDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(mibRetentionDraft, 5, 30);
                if (next == null) {
                  setMibRetentionDraft(String(mibWorkspacePreferences.revisionRetention));
                  return;
                }
                setMibRetentionDraft(String(next));
                setMibWorkspacePreferences({ revisionRetention: next });
              }}
              keyboardType="numeric"
            />
            <Field
              label={tr('settingsPages.nativeLimit')}
              value={mibNativeLimitDraft}
              onChangeText={setMibNativeLimitDraft}
              onBlur={() => {
                const next = normalizeMibWorkspaceNumber(
                  mibNativeLimitDraft,
                  16 * 1024,
                  256 * 1024,
                );
                if (next == null) {
                  setMibNativeLimitDraft(String(mibWorkspacePreferences.nativeEditorLimitBytes));
                  return;
                }
                setMibNativeLimitDraft(String(next));
                setMibWorkspacePreferences({ nativeEditorLimitBytes: next });
              }}
              keyboardType="numeric"
            />
          </Row>
          <SettingToggle
            label={tr('settingsPages.diffDescriptions')}
            hint={''}
            value={mibWorkspacePreferences.includeDescriptions}
            onChange={(includeDescriptions) => setMibWorkspacePreferences({ includeDescriptions })}
          />
          <SettingToggle
            label={translate('mibWorkspaceUi.settingWrap')}
            hint={''}
            value={mibWorkspacePreferences.lineWrapping}
            onChange={(lineWrapping) => setMibWorkspacePreferences({ lineWrapping })}
          />
          <SettingToggle
            label={translate('mibWorkspaceUi.settingTab')}
            hint={translate('mibWorkspaceUi.tabHintIndent')}
            value={mibWorkspacePreferences.tabIndents}
            onChange={(tabIndents) => setMibWorkspacePreferences({ tabIndents })}
          />
          <Row style={styles.wrap}>
            <Pill
              text={tr('settingsPages.nativeCap', {
                nativeEditorLimitBytes: Math.round(
                  mibWorkspacePreferences.nativeEditorLimitBytes / 1024,
                ),
              })}
              color={t.textDim}
            />
          </Row>
        </View>
      </Card>
    </>
  );
}
