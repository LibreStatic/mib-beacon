import { createContext, useContext, useMemo } from 'react';
import { createTypedTranslator, type I18nInstance } from '.';
import type { MessageKey } from './types';

export const I18nContext = createContext<I18nInstance | undefined>(undefined);

export type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

/** Translator for the active locale, with `{{name}}` placeholders filled in. */
export function useTranslate(): Translate {
  const instance = useContext(I18nContext);
  return useMemo(() => {
    const translate = createTypedTranslator(instance);
    return (key, values) =>
      Object.entries(values ?? {}).reduce(
        (text, [name, value]) => text.split(`{{${name}}}`).join(String(value)),
        // Interpolate here: React already escapes what it renders.
        instance ? String(instance.t(key, { skipInterpolation: true })) : translate(key),
      );
  }, [instance]);
}
