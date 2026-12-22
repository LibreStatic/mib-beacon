import { View } from 'react-native';
import { Card, Field, Label, Pill, Row, SectionTitle, SegmentedControl } from '@mibbeacon/ui';
import { useAppStore } from '../../../store';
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
        <SectionTitle>Tools & exports</SectionTitle>
        <Label tone="dim" size={11}>
          Defaults are used when opening a new monitoring export. They never add credentials, target
          addresses, or secret references to generated files.
        </Label>
        <Label size={11}>Default monitoring export format</Label>
        <SegmentedControl
          label="Default monitoring export format"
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
            label="Default export name"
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
            label="Default polling seconds (5–86400)"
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
          label="Include descriptions by default"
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
          Defaults are saved locally and can be changed without affecting confirmed drafts.
        </Label>
        <View style={styles.mibWorkspaceSettings}>
          <SectionTitle>Switch port mapper</SectionTitle>
          <Label tone="dim" size={11}>
            Bound discovery work and snapshot history locally. Low-confidence rows stay visible by
            default but are always marked as non-authoritative.
          </Label>
          <Row style={styles.wrap}>
            <Field
              label="Raw row cap (1,000–100,000)"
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
              label="Stale evidence threshold ms (0–86400000)"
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
              label="Snapshot retention (1–100)"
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
            label="Include low-confidence rows by default"
            hint={''}
            value={switchMapPreferences.includeLowConfidence}
            onChange={(includeLowConfidence) => setSwitchMapPreferences({ includeLowConfidence })}
          />
        </View>
        <View style={styles.mibWorkspaceSettings}>
          <SectionTitle>Cisco device snapshot</SectionTitle>
          <Label tone="dim" size={11}>
            Choose independent read-only sections and keep collection limits explicit. Missing
            proprietary MIB text never disables standard identity or inventory data.
          </Label>
          {CISCO_SNAPSHOT_SECTIONS.map(({ value, label }) => (
            <SettingToggle
              key={value}
              label={label}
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
              label="Rows per section (100–100000)"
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
              label="Section timeout ms (1000–120000)"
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
              label="Snapshot retention (1–100)"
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
              label="Volatile diff threshold % (0–100)"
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
            label="Show raw OIDs in snapshot detail"
            hint={''}
            value={ciscoSnapshotPreferences.includeRawOids}
            onChange={(includeRawOids) => setCiscoSnapshotPreferences({ includeRawOids })}
          />
        </View>
        <View style={styles.mibWorkspaceSettings}>
          <SectionTitle>MIB source workspace</SectionTitle>
          <Label tone="dim" size={11}>
            Tune draft editing without changing the active catalog. Values are clamped to safe local
            limits.
          </Label>
          <Row style={styles.wrap}>
            <Field
              label="Autosave delay ms (0–5000)"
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
              label="Visible revision retention (5–30)"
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
              label="Native editor limit bytes (16 KiB–256 KiB)"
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
            label="Include descriptions in default diff"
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
              text={`Native cap ${Math.round(mibWorkspacePreferences.nativeEditorLimitBytes / 1024)} KiB`}
              color={t.textDim}
            />
          </Row>
        </View>
      </Card>
    </>
  );
}
