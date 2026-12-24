import { openSettings } from '../settings-target';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import type { AutomationAction, EngineAPI, EngineCapabilities } from '@mibbeacon/core/client';
import { Button, Card, Label, Row, SectionTitle, useTheme, useModalAnimation } from '@mibbeacon/ui';
import { useEngine } from '../engine-context';
import { useAppStore } from '../store';
import { useTranslate } from '../i18n/context';
import type { AutomationProfileOption } from './AutomationActionCard';
import type { AutomationActionEditorProps } from './AutomationActionEditor';
import { AutomationSmtpProfileForm } from './AutomationSmtpProfileForm';

export type AutomationSurfaceProps = Pick<
  AutomationActionEditorProps,
  | 'trigger'
  | 'profiles'
  | 'agents'
  | 'capabilities'
  | 'previewEngine'
  | 'onCreateProfile'
  | 'onOpenSettings'
  | 'onTestAction'
  | 'confirmTestAction'
>;

const option = (
  profile: Awaited<ReturnType<EngineAPI['automation']['profiles']['list']>>[number],
): AutomationProfileOption => ({
  id: profile.id,
  name: profile.name,
  kind: profile.kind,
  enabled: profile.enabled,
  credentialRequired: profile.credentialRequired,
});

/**
 * Everything an action editor needs from the engine: profiles, live capabilities,
 * agents, preview, manual test and in-context SMTP profile creation.
 */
export function useAutomationSurface(trigger: 'trap' | 'watch'): {
  editorProps: AutomationSurfaceProps;
  dialogs: ReactNode;
} {
  const engine = useEngine();
  const fadeAnimation = useModalAnimation('fade');
  const t = useTheme();
  const translate = useTranslate();
  const agents = useAppStore((state) => state.agentProfiles);
  const [profiles, setProfiles] = useState<AutomationProfileOption[]>([]);
  const [capabilities, setCapabilities] = useState<Partial<EngineCapabilities>>({});
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const creation = useRef<((profile: AutomationProfileOption | null) => void) | null>(null);
  const confirmation = useRef<((confirmed: boolean) => void) | null>(null);

  const reload = useCallback(async () => {
    const [list, info] = await Promise.all([
      engine.automation.profiles.list(),
      engine.system.info(),
    ]);
    setProfiles(list.map(option));
    setCapabilities(info.capabilities);
  }, [engine]);
  useEffect(() => {
    void reload().catch(() => undefined);
  }, [reload]);
  useEffect(
    () => () => {
      creation.current?.(null);
      confirmation.current?.(false);
    },
    [],
  );

  const finishCreation = (profile: AutomationProfileOption | null) => {
    creation.current?.(profile);
    creation.current = null;
    setCreating(false);
  };
  const finishConfirmation = (confirmed: boolean) => {
    confirmation.current?.(confirmed);
    confirmation.current = null;
    setConfirming(false);
  };

  const dialog = (title: string, onClose: () => void, children: ReactNode) => (
    <Modal transparent visible animationType={fadeAnimation} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Card style={[styles.dialog, { backgroundColor: t.surface }]}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <SectionTitle>{title}</SectionTitle>
            {children}
          </ScrollView>
        </Card>
      </View>
    </Modal>
  );

  return {
    editorProps: {
      trigger,
      profiles,
      agents,
      capabilities,
      previewEngine: engine,
      onOpenSettings: openSettings,
      onCreateProfile: () =>
        new Promise<AutomationProfileOption | null>((resolve) => {
          creation.current = resolve;
          setCreating(true);
        }),
      confirmTestAction: () =>
        new Promise<boolean>((resolve) => {
          confirmation.current = resolve;
          setConfirming(true);
        }),
      onTestAction: async (action: AutomationAction) => {
        await engine.automation.test(action, trigger);
        useAppStore
          .getState()
          .pushToast({ tone: 'success', message: translate('trapsUi.testQueued') });
      },
    },
    dialogs: (
      <>
        {creating
          ? dialog(
              translate('trapsUi.createSmtp'),
              () => finishCreation(null),
              <AutomationSmtpProfileForm
                engine={engine}
                onCancel={() => finishCreation(null)}
                onSaved={(saved) => {
                  setProfiles((current) => [...current, option(saved)]);
                  finishCreation(option(saved));
                }}
              />,
            )
          : null}
        {confirming
          ? dialog(
              translate('trapsUi.confirm'),
              () => finishConfirmation(false),
              <>
                <Label>{translate('trapsUi.confirmTest')}</Label>
                <Row style={styles.wrap}>
                  <Button
                    title={translate('trapsUi.confirm')}
                    small
                    onPress={() => finishConfirmation(true)}
                  />
                  <Button
                    title={translate('trapsUi.cancelRun')}
                    small
                    variant="ghost"
                    onPress={() => finishConfirmation(false)}
                  />
                </Row>
              </>,
            )
          : null}
      </>
    ),
  };
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  dialog: { width: '100%', maxWidth: 480, maxHeight: '90%' },
  content: { gap: 10 },
  wrap: { flexWrap: 'wrap' },
});
