/**
 * Server account controls: tenant switcher, administration and sign-out. They live in the
 * navigation on wide layouts and in the header on phones; nothing renders without a server.
 */
import { useContext, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  a11yState,
  FocusPressable,
  Icon,
  IconButton,
  Menu,
  Text,
  useTheme,
  type MenuItem,
} from '@mibbeacon/ui';
import { ApplianceSessionContext, type ApplianceSessionContextValue } from '../appliance-context';

function tenantItems(session: ApplianceSessionContextValue): MenuItem[] {
  return [
    ...session.tenants.map((tenant, index) => ({
      key: `tenant-${tenant.id}`,
      label: tenant.name,
      icon: 'building' as const,
      selected: tenant.id === session.tenantId,
      heading: index === 0 ? session.labels.tenant : undefined,
      onPress: () => {
        if (tenant.id !== session.tenantId) session.switchTenant(tenant.id);
      },
    })),
    ...(session.newTenant
      ? [
          {
            key: 'new-tenant',
            label: session.labels.newTenant,
            icon: 'add' as const,
            onPress: session.newTenant,
          },
        ]
      : []),
  ];
}

function accountItems(session: ApplianceSessionContextValue): MenuItem[] {
  const first = session.sections[0];
  return [
    ...(first
      ? [
          {
            key: 'administration',
            label: session.labels.administration,
            icon: 'shield' as const,
            testID: 'open-administration',
            onPress: () => session.openAdmin('account'),
          },
        ]
      : []),
    {
      key: 'sign-out',
      label: session.labels.signOut,
      icon: 'sign-out' as const,
      danger: true,
      onPress: session.signOut,
    },
  ];
}

/** Outlined row used for the sidebar triggers; an icon alone in the rail. */
function Trigger({
  icon,
  text,
  label,
  expanded,
  labelled,
  onPress,
  testID,
}: {
  icon: 'building' | 'user';
  text: string;
  label: string;
  expanded: boolean;
  labelled: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  if (!labelled)
    return (
      <IconButton icon={icon} label={label} testID={testID} expanded={expanded} onPress={onPress} />
    );
  return (
    <FocusPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...a11yState({ expanded })}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.trigger,
        {
          minHeight: t.density.controlMinHeight,
          borderColor: focused ? t.focus : t.border,
          backgroundColor: pressed ? t.components.hover.background : 'transparent',
        },
      ]}
    >
      <Icon name={icon} size={16} color={t.workbench.sideBarForeground} />
      <Text numberOfLines={1} style={[styles.text, { color: t.workbench.sideBarForeground }]}>
        {text}
      </Text>
      <Icon name="chevron-down" size={14} color={t.workbench.sideBarForeground} />
    </FocusPressable>
  );
}

/** Tenant switcher shown under the logo; `labelled` is false in the icon rail. */
export function TenantSwitcher({ labelled }: { labelled: boolean }) {
  const session = useContext(ApplianceSessionContext);
  if (!session) return null;
  const current = session.tenants.find((tenant) => tenant.id === session.tenantId)?.name ?? '';
  const name = session.labels.tenant;
  return (
    <Menu
      label={`${name}: ${current}`}
      items={tenantItems(session)}
      renderTrigger={(open, expanded) => (
        <Trigger
          icon="building"
          text={current}
          label={`${name}: ${current}`}
          labelled={labelled}
          expanded={expanded}
          onPress={open}
        />
      )}
    />
  );
}

/**
 * Account button. `all` also lists the tenants, for the phone header and screens without
 * navigation.
 */
export function AccountMenu({
  variant,
  all = false,
}: {
  variant: 'sidebar' | 'icon';
  all?: boolean;
}) {
  const session = useContext(ApplianceSessionContext);
  const t = useTheme();
  if (!session) return null;
  const label = session.labels.menu;
  return (
    <Menu
      label={label}
      items={[...(all ? tenantItems(session) : []), ...accountItems(session)]}
      header={
        session.accountName ? (
          <View style={[styles.name, { borderBottomColor: t.components.divider }]}>
            <Text style={[styles.text, { color: t.textDim }]}>{session.accountName}</Text>
          </View>
        ) : null
      }
      renderTrigger={(open, expanded) => (
        <Trigger
          icon="user"
          testID="server-menu"
          text={session.accountName ?? label}
          label={label}
          labelled={variant === 'sidebar'}
          expanded={expanded}
          onPress={open}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
  },
  text: { flex: 1, minWidth: 0, fontSize: 13 },
  name: { paddingHorizontal: 15, paddingVertical: 8, borderBottomWidth: 1 },
});
