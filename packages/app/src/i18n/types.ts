export interface MessageCatalog {
  common: {
    greeting: string;
    item_one: string;
    item_other: string;
    item_zero: string;
    item_two: string;
    item_few: string;
    item_many: string;
    escapedValue: string;
  };
  settings: {
    language: string;
    system: string;
    languageDescription: string;
    languageReady: string;
    languageLoading: string;
    layoutDirectionRestartRequired: string;
    layoutDirectionRestartAction: string;
    layoutDirectionRestartTitle: string;
    layoutDirectionRestartDescription: string;
    layoutDirectionRestartError: string;
  };
}

export const ENGLISH_CATALOG: MessageCatalog = {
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

type LeafKeys<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : LeafKeys<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = LeafKeys<MessageCatalog>;

export type SupportedLocale = 'en' | 'es' | 'pt' | 'fr' | 'ar';
export type PseudoLocale = 'en-XA' | 'ar-XB';
export type RuntimeLocale = SupportedLocale | PseudoLocale;

export interface LocalePreference {
  mode: 'system' | 'explicit';
  locale?: SupportedLocale;
}
