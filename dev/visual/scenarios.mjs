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

const SELECTION = ['browse', 'query', 'traps', 'tools', 'settings', 'administration'];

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
    // At 1366 pixels the columns of this right-to-left table start at fractional positions,
    // which Chromium rounds either way from run to run. One pixel less puts them on whole
    // pixels. Recheck the width when the table's columns or the shell's fixed widths change.
    testCase.name === 'traps-desktop-arabic'
      ? { ...testCase, size: { ...VIEWPORTS.desktop, width: 1365 } }
      : testCase,
  ),
  // Layers over a phone screen.
  ...[
    { open: 'palette', id: 'traps' },
    { open: 'operation-sheet', id: 'browse' },
  ].map(({ open, id }) => ({
    name: `${open}-phone-light`,
    screen: SCREENS.find((screen) => screen.id === id),
    viewport: 'phone',
    theme: 'light',
    locale: 'en',
    open,
  })),
  // On a phone in landscape the open packet console goes beside the page.
  ...['en', 'ar'].map((locale) => ({
    name: `packet-console-landscape-${locale === 'ar' ? 'arabic' : 'light'}`,
    screen: SCREENS.find((screen) => screen.id === 'mibs'),
    viewport: 'phone',
    size: { width: 891, height: 411 },
    theme: 'light',
    locale,
    open: 'packet-console',
  })),
  // The full sidebar and the console leave this page the width of a phone.
  {
    name: 'packet-console-wide-light',
    screen: SCREENS.find((screen) => screen.id === 'settings'),
    viewport: 'desktop',
    size: { width: 1024, height: 411 },
    theme: 'light',
    locale: 'en',
    open: 'packet-console',
  },
  // Too low for two panes: the inspector scrolls with the packets.
  {
    name: 'packet-console-low-light',
    screen: SCREENS.find((screen) => screen.id === 'mibs'),
    viewport: 'phone',
    size: { width: 891, height: 180 },
    theme: 'light',
    locale: 'en',
    open: 'packet-console',
  },
  // The placement preference keeps the console below the page.
  {
    name: 'packet-console-bottom-light',
    screen: SCREENS.find((screen) => screen.id === 'mibs'),
    viewport: 'phone',
    size: { width: 891, height: 411 },
    theme: 'light',
    locale: 'en',
    open: 'packet-console',
    storage: { 'mibbeacon:packet-console-placement': 'bottom' },
  },
  { name: 'login-phone-light', viewport: 'phone', theme: 'light', locale: 'en', signedOut: true },
  {
    name: 'login-desktop-light',
    viewport: 'desktop',
    theme: 'light',
    locale: 'en',
    signedOut: true,
  },
];
