import { Linking, ScrollView, View } from 'react-native';
import { Button, Card, Label, Mono, Row, SectionTitle } from '@mibbeacon/ui';
import { RELEASE_INFO } from '../../../generated/release-info';
import licenseInventory from '../../../generated/third-party-licenses.json';
import { styles } from '../shared';
import type { SettingsModel } from '../model';

export function AboutSettings({ model }: { model: SettingsModel }) {
  const { t, showLicenses, setShowLicenses } = model;
  return (
    <>
      <Card>
        <SectionTitle>About MIB Beacon</SectionTitle>
        <Label size={12}>Version {RELEASE_INFO.version}</Label>
        <Label tone="dim" size={11}>
          Copyright LibreStatic contributors. Licensed under {RELEASE_INFO.license}. This software
          comes with no warranty.
        </Label>
        <Row style={styles.wrap}>
          <Button
            title="Source for this exact version"
            small
            variant="ghost"
            onPress={() => void Linking.openURL(RELEASE_INFO.exactSourceUrl)}
          />
          <Button
            title={
              showLicenses
                ? 'Hide dependency licenses'
                : `Dependency licenses (${licenseInventory.packages.length})`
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
            Build-only exclusions are recorded in the generated inventory and are not linked into
            release applications.
          </Label>
        ) : null}
      </Card>
    </>
  );
}
