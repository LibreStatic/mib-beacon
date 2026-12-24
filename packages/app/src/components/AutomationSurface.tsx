import { openSettings } from '../settings-target';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import type { AutomationAction, EngineAPI, EngineCapabilities } from '@mibbeacon/core/client';
import { Button, Dialog, Label, Row } from '@mibbeacon/ui';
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
  const translate = useTranslate();
  const agents = useAppStore((state) => state.agentProfiles);
  const [profiles, setProfiles] = useState<AutomationProfileOption[]>([]);
  const [capabilities, setCapabilities] = useState<Partial<EngineCapabilities>>({});
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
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

  const dialog = (title: string, onClose: () => void, children: ReactNode, dismissable = true) => (
    <Dialog
      visible
      title={title}
      maxWidth={480}
      dismissable={dismissable}
      onRequestClose={onClose}
    >
      {children}
    </Dialog>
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
                onBusyChange={setSaving}
                onCancel={() => finishCreation(null)}
                onSaved={(saved) => {
                  setProfiles((current) => [...current, option(saved)]);
                  finishCreation(option(saved));
                }}
              />,
              !saving,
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
  wrap: { flexWrap: 'wrap' },
});
