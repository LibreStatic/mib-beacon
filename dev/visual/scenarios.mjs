// The screenshot matrix. Both the fixture recorder and the comparison run these cases, so
// every engine call a case makes is present in the committed fixtures.

export const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  square: { width: 800, height: 840 },
  rect: { width: 960, height: 680 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1366, height: 850 },
};

/** Every workspace and Administration. */
export const SCREENS = [
  { id: 'browse', route: 'browse' },
  { id: 'live-mibs', route: 'live-mibs' },
  { id: 'query', route: 'results' },
  { id: 'agents', route: 'agents' },
  { id: 'traps', route: 'traps' },
  { id: 'tools', route: 'tools' },
  { id: 'mibs', route: 'mibs' },
  { id: 'settings', route: 'settings' },
  { id: 'administration', route: 'browse', admin: true },
];

const SELECTION = ['browse', 'query', 'traps', 'settings', 'administration'];

export const CASES = [
  ...SCREENS.flatMap((screen) =>
    Object.keys(VIEWPORTS).map((viewport) => ({
      name: `${screen.id}-${viewport}-light`,
      screen,
      viewport,
      theme: 'light',
      locale: 'en',
    })),
  ),
  ...SELECTION.flatMap((id) =>
    ['phone', 'desktop'].flatMap((viewport) =>
      [
        { theme: 'dark', locale: 'en', suffix: 'dark' },
        { theme: 'light', locale: 'ar', suffix: 'arabic' },
      ].map(({ suffix, ...variant }) => ({
        name: `${id}-${viewport}-${suffix}`,
        screen: SCREENS.find((screen) => screen.id === id),
        viewport,
        ...variant,
      })),
    ),
  ).map((testCase) =>
    // Chromium rasterises the fractionally positioned columns of this right-to-left table
    // with one of two glyph offsets. Only anti-aliased edges differ, so this case alone
    // uses Playwright's default per-pixel tolerance instead of the stricter global one.
    testCase.name === 'traps-desktop-arabic' ? { ...testCase, threshold: 0.2 } : testCase,
  ),
  { name: 'login-phone-light', viewport: 'phone', theme: 'light', locale: 'en', signedOut: true },
  {
    name: 'login-desktop-light',
    viewport: 'desktop',
    theme: 'light',
    locale: 'en',
    signedOut: true,
  },
];
