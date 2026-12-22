import type { MessageCatalog } from '../types';

const catalog: MessageCatalog = {
  common: {
    greeting: 'Hello, {{name}}!',
    item_one: '{{count}} item',
    item_other: '{{count}} items',
    item_zero: 'No items',
    item_two: '{{count}} items',
    item_few: '{{count}} items',
    item_many: '{{count}} items',
    escapedValue: 'Value: {{value}}',
  },
  settings: {
    language: 'Language & region',
    system: 'System default',
    languageDescription:
      'Choose an app language. System mode follows the host locale. Native right-to-left direction changes require a confirmed restart.',
    languageReady: 'Language preference saved and layout direction applied.',
    languageLoading: 'Loading saved language preference…',
    layoutDirectionRestartRequired:
      'The language is saved, but its layout direction needs an app restart before it is applied.',
    layoutDirectionRestartAction: 'Restart and apply direction',
    layoutDirectionRestartTitle: 'Restart MIB Beacon?',
    layoutDirectionRestartDescription:
      'The app will restart now to apply the selected language direction. Unsaved drafts may be lost.',
    layoutDirectionRestartError: 'MIB Beacon could not restart automatically.',
  },
};

export default catalog;
