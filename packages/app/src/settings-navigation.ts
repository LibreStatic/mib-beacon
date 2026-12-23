export const SETTINGS_SECTIONS = [
  { id: 'appearance', name: 'Appearance & access' },
  { id: 'language', name: 'Language & region' },
  { id: 'runtime', name: 'Runtime & capabilities' },
  { id: 'liveMibs', name: 'Live MIBs' },
  { id: 'tools', name: 'Tools & exports' },
  { id: 'updates', name: 'Updates' },
  { id: 'notifications', name: 'Notifications' },
  { id: 'layout', name: 'Layout' },
  { id: 'privacy', name: 'Privacy & automation' },
  { id: 'cache', name: 'Dependency cache' },
  { id: 'sources', name: 'Source priority' },
  { id: 'transfer', name: 'Import / export' },
  { id: 'activity', name: 'Recent activity' },
  { id: 'about', name: 'About' },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];
export type SettingsSectionOffsets = Partial<Record<SettingsSectionId, number>>;

export function getActiveSettingsSection(
  offsets: SettingsSectionOffsets,
  scrollY: number,
  threshold = 48,
  atEnd = false,
): SettingsSectionId {
  if (atEnd) return SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1]!.id;
  let active: SettingsSectionId = 'appearance';
  const viewportPosition = scrollY + threshold;
  for (const section of SETTINGS_SECTIONS) {
    const offset = offsets[section.id];
    if (offset !== undefined && offset <= viewportPosition) active = section.id;
  }
  return active;
}
