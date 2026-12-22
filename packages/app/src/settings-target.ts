import { create } from 'zustand';
import { SETTINGS_SECTIONS, type SettingsSectionId } from './settings-navigation';
import { useAppStore } from './store';

/** A category another screen asked Settings to show. */
export const useSettingsTarget = create<{
  target: SettingsSectionId | null;
  clear: () => void;
}>((set) => ({ target: null, clear: () => set({ target: null }) }));

export function settingsSectionFor(target: string | undefined): SettingsSectionId {
  return SETTINGS_SECTIONS.find((section) => section.id === target)?.id ?? 'runtime';
}

/** Opens Settings on the category that resolves a capability gate. */
export function openSettings(target?: string): void {
  useSettingsTarget.setState({ target: settingsSectionFor(target) });
  useAppStore.getState().setTab('settings');
}
