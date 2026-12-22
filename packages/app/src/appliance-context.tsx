import { createContext, useContext, useMemo } from 'react';
import { useRegisteredActions } from './action-registry-react';
import type { AppAction } from './action-registry';
import type { ApplianceTenant } from './appliance-client';

/** Present only when the app is served by the multi-user server. */
export interface ApplianceSessionContextValue {
  tenants: readonly ApplianceTenant[];
  tenantId: string;
  labels: { switchTenant: string; signOut: string };
  switchTenant(tenantId: string): void;
  signOut(): void;
}

export const ApplianceSessionContext = createContext<ApplianceSessionContextValue | null>(null);

export function applianceActions(session: ApplianceSessionContextValue): AppAction[] {
  const base = {
    group: 'Server',
    keyboard: { suitable: true },
    palette: { exposed: true },
    enabled: { value: true },
    confirmation: { kind: 'none' },
    platforms: ['web'],
  } as const;
  return [
    ...session.tenants
      .filter((tenant) => tenant.id !== session.tenantId)
      .map(
        (tenant): AppAction => ({
          ...base,
          id: `appliance.tenant.${tenant.id}`,
          label: `${session.labels.switchTenant}: ${tenant.name}`,
          glyph: '⇄',
          keywords: ['tenant', tenant.name, tenant.slug],
          execute: () => session.switchTenant(tenant.id),
        }),
      ),
    {
      ...base,
      id: 'appliance.sign-out',
      label: session.labels.signOut,
      glyph: '⏻',
      keywords: ['logout', 'session'],
      execute: () => session.signOut(),
    },
  ];
}

/** Publishes tenant switching and sign-out to the Command Palette. */
export function RegisteredApplianceActions() {
  const session = useContext(ApplianceSessionContext);
  const actions = useMemo(() => (session ? applianceActions(session) : []), [session]);
  useRegisteredActions(actions);
  return null;
}
