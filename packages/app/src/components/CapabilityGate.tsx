import type { ReactNode } from 'react';
import { useTranslate } from '../i18n/context';
import { View } from 'react-native';
import { Button, Card, Label, Row, SectionTitle } from '@mibbeacon/ui';
import type { CapabilityAvailability } from '@mibbeacon/core/client';
import { capabilityGateModel, type CapabilityKey } from '../capabilities';

export function CapabilityGate({
  capability,
  availability,
  children,
  onOpenSettings,
  action,
}: {
  capability: CapabilityKey;
  availability: CapabilityAvailability;
  children?: ReactNode;
  onOpenSettings?: (settingsTarget: string) => void;
  action?: { label: string; onPress: () => void };
}) {
  const tr = useTranslate();
  const model = capabilityGateModel(capability, availability);
  if (availability.state === 'available') return <>{children}</>;
  return (
    <Card>
      <View accessibilityLiveRegion="polite">
        <SectionTitle>{model.title}</SectionTitle>
        <Label>{model.explanation}</Label>
        {model.alternative ? (
          <Label tone="dim">
            {tr('automationUi.alternative', { alternative: model.alternative })}
          </Label>
        ) : null}
        {model.settingsTarget || action ? (
          <Row style={{ flexWrap: 'wrap' }}>
            {model.settingsTarget && onOpenSettings ? (
              <Button
                title={tr('automationUi.openSettings')}
                small
                variant="ghost"
                onPress={() => onOpenSettings(model.settingsTarget!)}
              />
            ) : null}
            {action ? (
              <Button title={action.label} small variant="ghost" onPress={action.onPress} />
            ) : null}
          </Row>
        ) : null}
      </View>
    </Card>
  );
}
