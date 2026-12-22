import { StyleSheet, View } from 'react-native';
import { Button, Chip, Field, Label, Row } from '@mibbeacon/ui';
import { useTranslate } from '../i18n/context';
import { parseHostList } from '../resolver-hosts';

/** The hosts a JSON catalog may send downloads to, beyond its own. */
export function CatalogDownloadHosts({
  value,
  onChange,
  allowPrivate,
  onAllowPrivateChange,
  unapproved = [],
}: {
  value: string;
  onChange: (value: string) => void;
  allowPrivate: boolean;
  onAllowPrivateChange: (value: boolean) => void;
  /** Hosts the last preview found that are not allowed yet. */
  unapproved?: readonly string[];
}) {
  const translate = useTranslate();
  const listed = parseHostList(value);
  const pending = unapproved.filter((host) => !listed.includes(host));
  return (
    <View style={styles.container}>
      <Field
        label={translate('resolverUi.additionalHosts')}
        value={value}
        onChangeText={onChange}
        autoCapitalize="none"
        placeholder="files.example.com, mirror.example.com:8443"
      />
      <Label tone="dim" size={11}>
        {translate('resolverUi.additionalHostsHelp')}
      </Label>
      {pending.length ? (
        <View style={styles.container}>
          <Label tone="warn" size={11}>
            {translate('resolverUi.unapprovedHosts')}
          </Label>
          <Row style={styles.actions}>
            {pending.map((host) => (
              <Button
                key={host}
                title={translate('resolverUi.allowHost', { host })}
                small
                variant="ghost"
                onPress={() => onChange([...listed, host].join(', '))}
              />
            ))}
          </Row>
        </View>
      ) : null}
      {listed.length ? (
        <Row style={styles.actions}>
          <Chip
            label={translate('resolverUi.allowPrivate')}
            active={allowPrivate}
            onPress={() => onAllowPrivateChange(!allowPrivate)}
          />
        </Row>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  actions: { flexWrap: 'wrap', gap: 8 },
});
