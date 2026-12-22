import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Label, Row } from '@mibbeacon/ui';
import { useTranslate } from '../i18n/context';

/** In-context consent for a one-off request: names the hosts, then allow or deny. */
export function useHostConsent() {
  const translate = useTranslate();
  const [hosts, setHosts] = useState<string[] | null>(null);
  const answerRef = useRef<((allow: boolean) => void) | null>(null);
  const answer = useCallback((allow: boolean) => {
    setHosts(null);
    answerRef.current?.(allow);
    answerRef.current = null;
  }, []);
  useEffect(() => () => answerRef.current?.(false), []);
  const confirmHosts = useCallback(
    (requested: string[]) =>
      new Promise<boolean>((resolve) => {
        answerRef.current = resolve;
        setHosts(requested);
      }),
    [],
  );
  const prompt = hosts ? (
    <View accessibilityRole="alert" style={styles.prompt}>
      <Label tone="warn">{translate('resolverUi.contactHosts', { hosts: hosts.join(', ') })}</Label>
      <Row style={styles.actions}>
        <Button title={translate('resolverUi.allow')} small onPress={() => answer(true)} />
        <Button
          title={translate('resolverUi.deny')}
          small
          variant="ghost"
          onPress={() => answer(false)}
        />
      </Row>
    </View>
  ) : null;
  return { confirmHosts, prompt };
}

const styles = StyleSheet.create({
  prompt: { gap: 6 },
  actions: { flexWrap: 'wrap', gap: 8 },
});
