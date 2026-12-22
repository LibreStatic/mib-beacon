import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AutomationAction, AutomationPreviewResult, EngineAPI } from '@mibbeacon/core/client';
import { Button, Card, Label, Mono, SectionTitle, Text } from '@mibbeacon/ui';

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
      name: 'Preview trap',
      sourceAddress: '192.0.2.10',
      sourcePort: 162,
      version: 2,
      receivedAt: 0,
      severity: 'warning',
      sysUpTime: '0:00:42',
    },
    watch: {
      id: 'preview-watch',
      name: 'Preview watch',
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

function mergeContext(
  trigger: AutomationPreviewTrigger,
  context: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const fixture = syntheticAutomationContext(trigger);
  const supplied = context ?? {};
  return {
    ...fixture,
    ...supplied,
    trap: {
      ...(fixture.trap as Record<string, unknown>),
      ...(supplied.trap as Record<string, unknown> | undefined),
    },
    watch: {
      ...(fixture.watch as Record<string, unknown>),
      ...(supplied.watch as Record<string, unknown> | undefined),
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
  const [output, setOutput] = useState<AutomationTemplatePreviewOutput | null>(null);
  const [status, setStatus] = useState<'idle' | 'updating' | 'success' | 'error'>('idle');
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
      setStatus('error');
      setError('Disabled actions cannot be previewed.');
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
      setStatus('error');
      setError('Preview requires an authoritative engine renderer.');
      return;
    }
    const requestId = ++requestSequence.current;
    setStatus('updating');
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
      setStatus('success');
      onResult?.(next);
    } catch (cause) {
      if (requestId !== requestSequence.current) return;
      setStatus('error');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const staticSummary =
    action.kind === 'sound'
      ? `Sound ${action.soundId || '(not configured)'} · repeat ${action.repeat}`
      : action.kind === 'forward-trap'
        ? `Forward ${action.mode} through ${action.agentId || '(no agent)'}`
        : null;

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <SectionTitle>Template preview</SectionTitle>
          <Text>{`${action.kind} · synthetic ${trigger} trigger`}</Text>
        </View>
        <Button
          title="Preview action"
          small
          loading={status === 'updating'}
          loadingTitle="Previewing…"
          onPress={() => void preview()}
        />
      </View>
      {staticSummary ? <Mono dim>{staticSummary}</Mono> : null}
      {status === 'error' && error ? <Label tone="error">{error}</Label> : null}
      {output ? (
        <View
          style={styles.output}
          accessibilityLiveRegion="polite"
          accessibilityLabel="Automation preview output"
        >
          {Object.entries(output.values).map(([field, value]) => (
            <View key={field} style={styles.value}>
              <Label tone="dim" size={11}>
                {field}
              </Label>
              <Mono>{value || '(empty)'}</Mono>
            </View>
          ))}
          <Label tone="dim" size={11}>
            {output.fields.length ? `Fields: ${output.fields.join(', ')}` : 'No template fields'}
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
