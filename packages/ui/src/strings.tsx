import { createContext, useContext, type ReactNode } from 'react';

/** The few words the shared primitives write themselves. The app supplies translations. */
export interface UiStrings {
  close: string;
  closeNamed: (name: string) => string;
}

const ENGLISH: UiStrings = {
  close: 'Close',
  closeNamed: (name) => `Close ${name}`,
};

const UiStringsContext = createContext<UiStrings>(ENGLISH);

export function UiStringsProvider({
  strings,
  children,
}: {
  strings: UiStrings;
  children: ReactNode;
}) {
  return <UiStringsContext.Provider value={strings}>{children}</UiStringsContext.Provider>;
}

export function useUiStrings(): UiStrings {
  return useContext(UiStringsContext);
}
