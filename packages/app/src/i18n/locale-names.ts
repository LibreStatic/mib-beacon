import type { SupportedLocale } from './types';

/** Each language is listed under its own name, so these are never translated. */
export const LOCALE_OPTIONS: { value: SupportedLocale | 'system'; label: string }[] = [
  { value: 'system', label: 'System default' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'pt', label: 'Português' },
  { value: 'fr', label: 'Français' },
  { value: 'ar', label: 'العربية' },
];
