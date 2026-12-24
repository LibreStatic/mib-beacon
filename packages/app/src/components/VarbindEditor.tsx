import { View, StyleSheet } from 'react-native';
import {
  Chip,
  Field,
  IconButton,
  Label,
  Row,
  Segmented,
  Select,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import { isBitsSyntax } from '@mibbeacon/core/client';
import type { MibNodeDetail, SnmpVarbindInput, SnmpWireType } from '@mibbeacon/core/client';
import { bitIsSelected, mibRangeError, toggleBitHex, varbindInputError } from '../mib-set-editor';
import { useTranslate } from '../i18n/context';

const TYPES: SnmpWireType[] = [
  'Integer',
  'OctetString',
  'ObjectIdentifier',
  'IpAddress',
  'Counter',
  'Gauge',
  'TimeTicks',
  'Opaque',
  'Counter64',
];

export function VarbindEditor({
  value,
  onChange,
  onRemove,
  compact,
  metadata,
}: {
  value: SnmpVarbindInput;
  onChange: (patch: Partial<SnmpVarbindInput>) => void;
  onRemove?: () => void;
  compact?: boolean;
  metadata?: MibNodeDetail | null;
}) {
  const translate = useTranslate();
  const t = useTheme();
  const binary = value.type === 'OctetString' || value.type === 'Opaque';
  const validationError = varbindInputError(value) ?? mibRangeError(metadata, value.value);
  const isBits = isBitsSyntax(metadata);
  return (
    <View style={[styles.editor, { borderColor: t.components.divider }]}>
      <Row style={styles.head}>
        <Text style={[styles.title, { color: t.text }]}>{translate('queryUi.typedVarbind')}</Text>
        {onRemove ? (
          <IconButton icon="delete" label={translate('queryUi.remove')} onPress={onRemove} />
        ) : null}
      </Row>
      <Field
        label="OID"
        value={value.oid}
        placeholder="1.3.6.1…"
        onChangeText={(oid) => onChange({ oid })}
      />
      <Select
        label={translate('queryUi.wireType')}
        value={value.type}
        options={TYPES.map((type) => ({
          value: type,
          label: type === 'ObjectIdentifier' ? 'OID' : type,
        }))}
        onChange={(type) => onChange({ type })}
      />
      {metadata?.enumValues && !isBits ? (
        <>
          <Label tone="dim" size={11}>
            {translate('queryUi.enumValues')}
          </Label>
          <Row style={styles.types}>
            {Object.entries(metadata.enumValues).map(([label, number]) => (
              <Chip
                key={label}
                label={`${label} (${number})`}
                active={value.value === String(number)}
                onPress={() => onChange({ type: 'Integer', value: String(number) })}
              />
            ))}
          </Row>
        </>
      ) : null}
      {isBits && metadata?.enumValues ? (
        <>
          <Label tone="dim" size={11}>
            {translate('queryUi.bitsValues')}
          </Label>
          <Row style={styles.types}>
            {Object.entries(metadata.enumValues).map(([label, position]) => (
              <Chip
                key={label}
                label={label}
                active={bitIsSelected(value.value, position)}
                onPress={() =>
                  onChange({
                    type: 'OctetString',
                    encoding: 'hex',
                    value: toggleBitHex(value.value, position),
                  })
                }
              />
            ))}
          </Row>
        </>
      ) : null}
      {metadata?.displayHint ? (
        <Label tone="dim" size={11}>
          {translate('queryUi.displayHint', { hint: metadata.displayHint })}
        </Label>
      ) : null}
      {binary ? (
        <Segmented
          label={translate('queryUi.valueEncoding')}
          value={value.encoding ?? 'text'}
          options={[
            { value: 'text' as const, label: translate('queryUi.text') },
            { value: 'hex' as const, label: translate('queryUi.hexBytes') },
          ]}
          onChange={(encoding) => onChange({ encoding })}
        />
      ) : null}
      <Field
        label={translate('queryUi.value')}
        value={value.value}
        multiline={!compact && (value.type === 'OctetString' || value.type === 'Opaque')}
        placeholder={
          value.encoding === 'hex'
            ? '0a 1b 2c 3d'
            : value.type === 'IpAddress'
              ? '192.0.2.1'
              : translate('queryUi.value')
        }
        onChangeText={(next) => onChange({ value: next })}
      />
      {validationError ? (
        <Label tone="error" size={12}>
          {validationError}
        </Label>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  editor: { borderWidth: 1, borderRadius: 8, padding: 8, gap: 8 },
  head: { justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 14, fontWeight: '600' },
  types: { flexWrap: 'wrap' },
});
