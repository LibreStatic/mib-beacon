import { Linking, ScrollView, View } from 'react-native';
import { Button, Card, Label, Mono, Row, SectionTitle } from '@mibbeacon/ui';
import { RELEASE_INFO } from '../../../generated/release-info';
import licenseInventory from '../../../generated/third-party-licenses.json';
import { styles } from '../shared';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function AboutSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const { t, showLicenses, setShowLicenses } = model;
  return (
    <>
      <Card>
        <SectionTitle>{tr('settingsPages.aboutHeading')}</SectionTitle>
        <Label size={12}>{tr('settingsPages.version', { version: RELEASE_INFO.version })}</Label>
        <Label tone="dim" size={11}>
          {tr('settingsPages.copyright', { license: RELEASE_INFO.license })}
        </Label>
        <Row style={styles.wrap}>
          <Button
            title={tr('settingsPages.sourceForVersion')}
            small
            variant="ghost"
            onPress={() => void Linking.openURL(RELEASE_INFO.exactSourceUrl)}
          />
          <Button
            title={
              showLicenses
                ? tr('settingsPages.hideLicenses')
                : tr('settingsPages.showLicenses', { length: licenseInventory.packages.length })
            }
            small
            variant="ghost"
            onPress={() => setShowLicenses((shown) => !shown)}
          />
        </Row>
        {showLicenses ? (
          <ScrollView style={styles.licenseList} nestedScrollEnabled>
            {licenseInventory.packages.map((dependency) => (
              <View
                key={`${dependency.name}@${dependency.version}`}
                style={[styles.licenseRow, { borderBottomColor: t.border }]}
              >
                <Mono size={10}>
                  {dependency.name}@{dependency.version}
                </Mono>
                <Label tone="dim" size={10}>
                  {dependency.license}
                </Label>
              </View>
            ))}
          </ScrollView>
        ) : null}
        {licenseInventory.buildOnlyExceptions.length ? (
          <Label tone="dim" size={9}>
            {tr('settingsPages.buildExclusions')}
          </Label>
        ) : null}
      </Card>
    </>
  );
}
