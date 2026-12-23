import { createContext, useContext, useMemo } from 'react';
import type { I18nInstance } from '.';
import { formatMessage, type MessageValues } from './runtime';
import type { TranslationKey } from './types';

export const I18nContext = createContext<I18nInstance | undefined>(undefined);

export type Translate = (key: TranslationKey, values?: MessageValues) => string;

/** Translator for the active locale, with `{{name}}` placeholders filled in. */
export function useTranslate(): Translate {
  const instance = useContext(I18nContext);
  return useMemo(() => (key, values) => formatMessage(instance, key, values), [instance]);
}
