import { createContext, useContext, useMemo } from 'react';
import { useRegisteredActions } from './action-registry-react';
import type { AppAction } from './action-registry';
import type { AdminSection } from './appliance-admin-state';
import type { ApplianceTenant } from './appliance-client';

export type BackupCommand = 'create' | 'verify' | 'refresh';
export interface BackupIntent {
  readonly kind: BackupCommand;
  readonly sequence: number;
}

/** Present only when the app is served by the multi-user server. */
export interface ApplianceSessionContextValue {
  tenants: readonly ApplianceTenant[];
  tenantId: string;
  /** Signed-in person, shown at the top of the account menu. */
  accountName?: string;
  labels: {
    switchTenant: string;
    signOut: string;
    /** Accessible name of the account button. */
    menu: string;
    tenant: string;
    newTenant: string;
    administration: string;
  };
  /** Administration sections this person may open. */
  sections: readonly { id: AdminSection; label: string }[];
  openAdmin(section: AdminSection): void;
  /** Opens the tenant form; absent unless this person may create tenants. */
  newTenant?(): void;
  /** Opens the backup screen and runs one of its actions; absent without that section. */
  backup?: {
    run(command: BackupCommand): void;
    labels: Record<BackupCommand, string>;
  };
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
      .map((tenant): AppAction => ({
        ...base,
        id: `appliance.tenant.${tenant.id}`,
        label: `${session.labels.switchTenant}: ${tenant.name}`,
        glyph: '⇄',
        keywords: ['tenant', tenant.name, tenant.slug],
        execute: () => session.switchTenant(tenant.id),
      })),
    ...(session.backup
      ? (['create', 'verify', 'refresh'] as const).map((command): AppAction => ({
          ...base,
          id: `appliance.backup.${command}`,
          label: session.backup!.labels[command],
          glyph: '⤓',
          keywords: ['backup', 'archive', command],
          execute: () => session.backup!.run(command),
        }))
      : []),
    ...(session.newTenant
      ? [
          {
            ...base,
            id: 'appliance.tenant.new',
            label: session.labels.newTenant,
            glyph: '＋',
            keywords: [session.labels.tenant],
            execute: () => session.newTenant!(),
          } satisfies AppAction,
        ]
      : []),
    ...session.sections.map((section): AppAction => ({
      ...base,
      id: `appliance.admin.${section.id}`,
      label: section.label,
      glyph: '⚙',
      keywords: ['server', 'administration', section.id],
      execute: () => session.openAdmin(section.id),
    })),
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
