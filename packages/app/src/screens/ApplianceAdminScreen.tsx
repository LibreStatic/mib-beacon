import { ScrollView, StyleSheet, View } from 'react-native';
import { IconButton, Label, PageHeader, Tabs, useTheme } from '@mibbeacon/ui';
import { AccountMenu } from '../components/AccountMenu';
import { adminSections, type AdminSection } from '../appliance-admin-state';
import type { BackupIntent } from '../appliance-context';
import { AccountSection } from './appliance-admin/AccountSection';
import {
  AuditSection,
  SecuritySection,
  SessionsSection,
  StatusSection,
  TenantsSection,
  UsersSection,
} from './appliance-admin/ApplianceSections';
import { ProvidersSection } from './appliance-admin/ProvidersSection';
import { BackupsSection } from './appliance-admin/BackupsSection';
import { MembersSection, ServiceAccountsSection } from './appliance-admin/TenantSections';
import type { AdminContext } from './appliance-admin/kit';

/** Server administration. Sections the role may not use are absent and explained. */
export function ApplianceAdminScreen({
  context,
  section,
  origin,
  onSection,
  onClose,
  backupIntent,
}: {
  context: AdminContext;
  section: AdminSection;
  origin: string;
  onSection: (section: AdminSection) => void;
  onClose: () => void;
  backupIntent?: BackupIntent | null;
}) {
  const theme = useTheme();
  const sections = adminSections({
    applianceAdmin: context.session.identity.applianceAdmin,
    tenants: context.session.tenants,
  });
  const active = sections.includes(section) ? section : sections[0]!;
  return (
    <ScrollView
      // A new section starts at the top; the whole screen scrolls on small displays.
      key={active}
      style={[styles.screen, { backgroundColor: theme.bg }]}
      keyboardShouldPersistTaps="handled"
    >
      <PageHeader
        title={context.t('open')}
        actions={
          <>
            <AccountMenu variant="icon" all />
            <IconButton icon="close" label={context.t('close')} onPress={onClose} />
          </>
        }
      >
        <Tabs
          label={context.t('open')}
          value={active}
          tabs={sections.map((item) => ({ key: item, label: context.t(item) }))}
          onChange={onSection}
        />
      </PageHeader>
      <View style={styles.content}>
        <View style={styles.column}>
          {!context.session.identity.applianceAdmin ? (
            <Label tone="dim">{context.t('limited')}</Label>
          ) : null}
          {active === 'account' ? <AccountSection context={context} /> : null}
          {active === 'status' ? <StatusSection context={context} /> : null}
          {active === 'backups' ? <BackupsSection context={context} intent={backupIntent} /> : null}
          {active === 'tenants' ? <TenantsSection context={context} /> : null}
          {active === 'users' ? <UsersSection context={context} /> : null}
          {active === 'members' ? <MembersSection context={context} /> : null}
          {active === 'serviceAccounts' ? <ServiceAccountsSection context={context} /> : null}
          {active === 'providers' ? <ProvidersSection context={context} origin={origin} /> : null}
          {active === 'sessions' ? <SessionsSection context={context} /> : null}
          {active === 'audit' ? <AuditSection context={context} /> : null}
          {active === 'security' ? <SecuritySection context={context} /> : null}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexShrink: 1, minHeight: 0 },
  content: { alignItems: 'center', padding: 12 },
  column: { width: '100%', maxWidth: 860, gap: 12 },
});
