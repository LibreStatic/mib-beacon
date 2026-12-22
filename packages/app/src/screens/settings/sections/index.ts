import type { ComponentType } from 'react';
import type { SettingsSectionId } from '../../../settings-navigation';
import type { SettingsModel } from '../model';
import { AboutSettings } from './AboutSettings';
import { ActivitySettings } from './ActivitySettings';
import { AppearanceSettings } from './AppearanceSettings';
import { CacheSettings } from './CacheSettings';
import { LanguageSettings } from './LanguageSettings';
import { LayoutSettings } from './LayoutSettings';
import { LiveMibsSettings } from './LiveMibsSettings';
import { NotificationsSettings } from './NotificationsSettings';
import { PrivacySettings } from './PrivacySettings';
import { RuntimeSettings } from './RuntimeSettings';
import { SourcesSettings } from './SourcesSettings';
import { ToolsSettings } from './ToolsSettings';
import { TransferSettings } from './TransferSettings';
import { UpdatesSettings } from './UpdatesSettings';

export const SECTION_COMPONENTS: Record<
  SettingsSectionId,
  ComponentType<{ model: SettingsModel }>
> = {
  appearance: AppearanceSettings,
  language: LanguageSettings,
  runtime: RuntimeSettings,
  liveMibs: LiveMibsSettings,
  tools: ToolsSettings,
  updates: UpdatesSettings,
  notifications: NotificationsSettings,
  layout: LayoutSettings,
  privacy: PrivacySettings,
  cache: CacheSettings,
  sources: SourcesSettings,
  transfer: TransferSettings,
  activity: ActivitySettings,
  about: AboutSettings,
};
