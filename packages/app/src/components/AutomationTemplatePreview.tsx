import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AutomationAction, AutomationPreviewResult, EngineAPI } from '@mibbeacon/core/client';
import { Button, Card, Label, Mono, SectionTitle, Text } from '@mibbeacon/ui';
import { useTranslate } from '../i18n/context';
import { translateNow } from '../i18n/runtime';

export type AutomationPreviewTrigger = 'trap' | 'watch';

export interface AutomationTemplatePreviewOutput {
  actionId: string;
  kind: AutomationAction['kind'];
  trigger: AutomationPreviewTrigger;
  values: Record<string, string>;
  fields: string[];
}

export function previewTriggerForActionKind(
  kind: AutomationAction['kind'],
): AutomationPreviewTrigger {
  return kind === 'command' || kind === 'shell' ? 'watch' : 'trap';
}

/** Safe fixture data used only for a user-requested preview; it contains no live trap values. */
export function syntheticAutomationContext(
  trigger: AutomationPreviewTrigger,
): Record<string, unknown> {
  return {
    trap: {
      id: 'preview-trap',
      oid: '1.3.6.1.6.3.1.1.5.1',
      name: translateNow('automationUi.previewTrapName'),
      sourceAddress: '192.0.2.10',
      sourcePort: 162,
      version: 'v2c',
      receivedAt: 0,
      severity: 'warning',
      sysUpTime: '0:00:42',
    },
    watch: {
      id: 'preview-watch',
      name: translateNow('automationUi.previewWatchName'),
      seriesId: 'preview-series',
      operator: '>',
      threshold: 80,
      transition: trigger === 'watch' ? 'entered' : 'cleared',
      sampledAt: 0,
      rawValue: '88',
      value: 88,
    },
  };
}

function templatesForAction(action: AutomationAction): Record<string, string> {
  switch (action.kind) {
    case 'notify':
      return { title: action.titleTemplate, body: action.bodyTemplate };
    case 'email':
      return {
        ...Object.fromEntries(
          action.to.map((recipient, index) => [`recipient.${index + 1}`, recipient]),
        ),
        subject: action.subjectTemplate,
        body: action.bodyTemplate,
      };
    case 'command':
    case 'shell':
      return Object.fromEntries(Object.entries(action.arguments));
    case 'sound':
    case 'forward-trap':
      return {};
  }
}

/** Only the root that the real trigger provides, so a wrong field fails like it would live. */
function mergeContext(
  trigger: AutomationPreviewTrigger,
  context: Record<string, unknown> | undefined,
): Record<string, unknown> {
  return {
    [trigger]: {
      ...(syntheticAutomationContext(trigger)[trigger] as Record<string, unknown>),
      ...(context?.[trigger] as Record<string, unknown> | undefined),
    },
  };
}

export interface AutomationTemplatePreviewProps {
  action: AutomationAction;
  engine?: Pick<EngineAPI, 'automation'>;
  context?: Record<string, unknown>;
  trigger?: AutomationPreviewTrigger;
  /** Injectable authoritative renderer for hosts/tests that proxy a preview endpoint. */
  previewTemplate?: (
    template: string,
    context: Record<string, unknown>,
  ) => Promise<AutomationPreviewResult>;
  onResult?: (result: AutomationTemplatePreviewOutput) => void;
}

export function AutomationTemplatePreview({
  action,
  engine,
  context,
  trigger = previewTriggerForActionKind(action.kind),
  previewTemplate,
  onResult,
}: AutomationTemplatePreviewProps) {
  const tr = useTranslate();
  const [output, setOutput] = useState<AutomationTemplatePreviewOutput | null>(null);
  const [phase, setPhase] = useState<'idle' | 'updating' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const templates = useMemo(() => templatesForAction(action), [action]);

  useEffect(
    () => () => {
      requestSequence.current += 1;
    },
    [],
  );

  const preview = async () => {
    if (action.enabled === false) {
      setPhase('error');
      setError(tr('automationUi.disabledNoPreview'));
      return;
    }
    const render = previewTemplate
      ? (template: string, previewContext: Record<string, unknown>) =>
          previewTemplate(template, previewContext)
      : engine
        ? (template: string, previewContext: Record<string, unknown>) =>
            engine.automation.preview({ template, context: previewContext })
        : undefined;
    if (!render) {
      setPhase('error');
      setError(tr('automationUi.previewNeedsRenderer'));
      return;
    }
    const requestId = ++requestSequence.current;
    setPhase('updating');
    setError(null);
    try {
      const previewContext = mergeContext(trigger, context);
      const results = await Promise.all(
        Object.entries(templates).map(async ([field, template]) => ({
          field,
          result: await render(template, previewContext),
        })),
      );
      if (requestId !== requestSequence.current) return;
      const next: AutomationTemplatePreviewOutput = {
        actionId: action.id,
        kind: action.kind,
        trigger,
        values: Object.fromEntries(results.map(({ field, result }) => [field, result.rendered])),
        fields: [...new Set(results.flatMap(({ result }) => result.fields))],
      };
      setOutput(next);
      setPhase('success');
      onResult?.(next);
    } catch (cause) {
      if (requestId !== requestSequence.current) return;
      setPhase('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const staticSummary =
    action.kind === 'sound'
      ? tr('automationUi.soundSummary', {
          soundId: action.soundId || tr('automationUi.notConfigured'),
          repeat: action.repeat,
        })
      : action.kind === 'forward-trap'
        ? tr('automationUi.forwardSummary', {
            mode: action.mode,
            agentId: action.agentId || tr('automationUi.noAgentParen'),
          })
        : null;

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <SectionTitle>{tr('automationUi.templatePreview')}</SectionTitle>
          <Text>
            {tr('automationUi.syntheticTrigger', {
              kind: tr(`automationUi.kind_${action.kind}`),
              trigger: tr(`automationUi.trigger_${trigger}`),
            })}
          </Text>
        </View>
        <Button
          title={tr('automationUi.previewAction')}
          small
          loading={phase === 'updating'}
          loadingTitle={tr('automationUi.previewing')}
          onPress={() => void preview()}
        />
      </View>
      {staticSummary ? <Mono dim>{staticSummary}</Mono> : null}
      {phase === 'error' && error ? <Label tone="error">{error}</Label> : null}
      {output ? (
        <View
          style={styles.output}
          accessibilityLiveRegion="polite"
          accessibilityLabel={tr('automationUi.previewOutput')}
        >
          {Object.entries(output.values).map(([field, value]) => (
            <View key={field} style={styles.value}>
              <Label tone="dim" size={11}>
                {field}
              </Label>
              <Mono>{value || tr('automationUi.emptyParen')}</Mono>
            </View>
          ))}
          <Label tone="dim" size={11}>
            {output.fields.length
              ? tr('automationUi.fieldsList', { value: output.fields.join(', ') })
              : tr('automationUi.noFields')}
          </Label>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' },
  headerText: { flex: 1, minWidth: 180, gap: 3 },
  output: { gap: 6 },
  value: { gap: 2 },
});
