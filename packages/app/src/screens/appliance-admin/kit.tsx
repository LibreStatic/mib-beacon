import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Label, Text, useTheme } from '@mibbeacon/ui';
import type { ApplianceApi } from '@mibbeacon/appliance-client';
import {
  createMutationQueue,
  createResource,
  type MutationQueue,
  type Resource,
} from '../../appliance-admin-state';
import type { ApplianceSession } from '../../appliance-client';
import type { MessageKey } from '../../i18n';
import type { ApplianceAdminMessages } from '../../i18n/locales/appliance-admin';

export type AdminMessage = keyof ApplianceAdminMessages;

export interface AdminContext {
  readonly api: ApplianceApi;
  readonly session: ApplianceSession;
  readonly tenantId: string | null;
  readonly t: (key: AdminMessage) => string;
  readonly translate: (key: MessageKey) => string;
  readonly onSessionExpired: () => void;
  /** Reloads the signed-in person and tenant list after a change that affects them. */
  readonly refreshSession: () => Promise<void>;
  readonly openSection: (section: 'tenants') => void;
  readonly navigate: (url: string) => void;
}

export function useResource<T>(load: () => Promise<T>, deps: readonly unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const resource: Resource<T> = useMemo(() => createResource(load), deps);
  const state = useSyncExternalStore(resource.subscribe, resource.state, resource.state);
  useEffect(() => {
    void resource.reload();
  }, [resource]);
  return { ...state, reload: resource.reload };
}

export function useMutations(context: AdminContext, reconcile: () => Promise<unknown>) {
  const [holder] = useState(() => ({ reconcile }));
  holder.reconcile = reconcile;
  const [queue] = useState<MutationQueue>(() =>
    createMutationQueue({
      reconcile: () => holder.reconcile(),
      onSessionExpired: context.onSessionExpired,
    }),
  );
  const state = useSyncExternalStore(queue.subscribe, queue.state, queue.state);
  const busy = state.phase === 'updating' || state.phase === 'queued';
  return { state, busy, run: queue.run };
}

export function MutationStatus({
  context,
  state,
}: {
  context: AdminContext;
  state: ReturnType<typeof useMutations>['state'];
}) {
  if (!state.message) return null;
  const tone =
    state.phase === 'error'
      ? 'error'
      : state.phase === 'uncertain'
        ? 'warn'
        : state.phase === 'success'
          ? 'ok'
          : 'dim';
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={tone === 'error' || tone === 'warn' ? 'alert' : undefined}
    >
      <Label tone={tone}>{context.translate(state.message)}</Label>
    </View>
  );
}

/** Never blank: loading, failure with retry, and empty states are all explicit. */
export function Loaded<T>({
  context,
  resource,
  isEmpty,
  children,
}: {
  context: AdminContext;
  resource: ReturnType<typeof useResource<T>>;
  isEmpty?: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  const { onSessionExpired } = context;
  useEffect(() => {
    if (resource.expired) onSessionExpired();
  }, [resource.expired, onSessionExpired]);
  return (
    <>
      {resource.status === 'error' ? (
        <View style={styles.row} accessibilityRole="alert">
          <Label tone="error">{context.translate(resource.error!)}</Label>
          <Button small title={context.t('retry')} onPress={() => void resource.reload()} />
        </View>
      ) : null}
      {resource.data === undefined ? (
        resource.status === 'loading' ? (
          <Label tone="dim">{context.t('loading')}</Label>
        ) : null
      ) : isEmpty?.(resource.data) ? (
        <Label tone="dim">{context.t('empty')}</Label>
      ) : (
        children(resource.data)
      )}
    </>
  );
}

export function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.panel}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        {title}
      </Text>
      {hint ? <Label tone="dim">{hint}</Label> : null}
      {children}
    </Card>
  );
}

/** One record with its details and actions; actions wrap under the text when narrow. */
export function Item({
  title,
  details,
  actions,
  children,
}: {
  title: string;
  details?: readonly (string | null | undefined | false)[];
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.item, { borderColor: theme.components.divider }]}>
      <View style={styles.row}>
        <View style={styles.itemText}>
          <Text style={[styles.itemTitle, { color: theme.text }]}>{title}</Text>
          {details?.filter(Boolean).map((detail, index) => (
            <Label key={index} tone="dim" size={12}>
              {detail as string}
            </Label>
          ))}
        </View>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {children}
    </View>
  );
}

export function Choices<T extends string>({
  label,
  options,
  selected,
  onSelect,
  disabled,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  selected: readonly T[];
  onSelect: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Label tone="dim" size={12}>
        {label}
      </Label>
      <View style={styles.actions} accessibilityLabel={label}>
        {options.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            active={selected.includes(option.value)}
            disabled={disabled}
            onPress={() => onSelect(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

/** Destructive actions take a second, explicit press. */
export function ConfirmButton({
  context,
  title,
  onConfirm,
  disabled,
}: {
  context: AdminContext;
  title: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  if (!armed)
    return (
      <Button
        small
        variant="ghost"
        title={title}
        disabled={disabled}
        onPress={() => setArmed(true)}
      />
    );
  return (
    <View style={styles.actions}>
      <Button
        small
        variant="danger"
        title={`${context.t('confirm')}: ${title}`}
        disabled={disabled}
        onPress={() => {
          setArmed(false);
          onConfirm();
        }}
      />
      <Button small variant="ghost" title={context.t('cancel')} onPress={() => setArmed(false)} />
    </View>
  );
}

/** A value shown once; selectable so it can be copied. */
export function OneTimeValue({
  context,
  hint,
  values,
  onDone,
}: {
  context: AdminContext;
  hint: string;
  values: readonly string[];
  onDone: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.item, { borderColor: theme.warn }]} accessibilityRole="alert">
      <Label tone="warn">{hint}</Label>
      {values.map((value) => (
        <Text key={value} selectable style={[styles.secret, { color: theme.text }]}>
          {value}
        </Text>
      ))}
      <View style={styles.actions}>
        <Button small title={context.t('done')} onPress={onDone} />
      </View>
    </View>
  );
}

export const formatTime = (value: number | null | undefined) =>
  value ? new Date(value).toLocaleString() : '';

export const styles = StyleSheet.create({
  panel: { gap: 12, padding: 16 },
  title: { fontSize: 16, fontWeight: '700' },
  item: { gap: 8, borderTopWidth: 1, paddingTop: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8 },
  itemText: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  itemTitle: { fontSize: 14, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  field: { gap: 4 },
  form: { gap: 8 },
  secret: { fontFamily: 'monospace', fontSize: 13 },
});
