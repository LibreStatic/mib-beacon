import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./screens/AgentsScreen.tsx', import.meta.url), 'utf8');

describe('compact agent profile management', () => {
  it('separates profiles and groups into reachable compact sections', () => {
    expect(source).toContain('useResponsiveLayout()');
    expect(source).toContain("useState<AgentManagementSection>('profiles')");
    // The shared control provides the radio group semantics.
    expect(source).toContain('<SegmentedControl');
    expect(source).toContain("label={translate('agentsUi.section')}");
    expect(source).toContain("managementSection === 'profiles'");
    expect(source).toContain("managementSection === 'groups'");
  });

  it('keeps profile actions explicit and independently busy', () => {
    expect(source).toContain("title={translate('agentsUi.edit')}");
    expect(source).toContain("title={translate('agentsUi.test')}");
    expect(source).toContain("title={translate('agentsUi.delete')}");
    expect(source).toContain('testingId');
    expect(source).toContain('deletingId');
    expect(source).toContain('editorBusy');
  });

  it('uses the shared cross-platform dialog for destructive confirmation', () => {
    expect(source).toContain('deleteCandidate');
    expect(source).toContain("title={translate('agentsUi.deleteTitle')}");
    expect(source).not.toContain('Alert.alert');
  });
});
