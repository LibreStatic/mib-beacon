import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const mobileAppSource = readFileSync(new URL('../apps/mobile/App.tsx', import.meta.url), 'utf8');
const appRootSource = readFileSync(
  new URL('../packages/app/src/AppRoot.tsx', import.meta.url),
  'utf8',
);
const dialogSource = readFileSync(
  new URL('../packages/ui/src/dialog.tsx', import.meta.url),
  'utf8',
);
const paletteSource = readFileSync(
  new URL('../packages/app/src/components/CommandPalette.tsx', import.meta.url),
  'utf8',
);

describe('native bottom safe-area handling', () => {
  it('passes the device bottom inset into the compact navigation bar', () => {
    expect(mobileAppSource).toContain('SafeAreaProvider');
    expect(mobileAppSource).toContain('useSafeAreaInsets');
    expect(mobileAppSource).toContain("edges={['top', 'left', 'right']}");
    expect(mobileAppSource).toContain('safeAreaBottomInset={keyboardOpen ? 0 : insets.bottom}');
    expect(appRootSource).toContain('safeAreaBottomInset?: number');
    expect(appRootSource).toContain('paddingBottom: TABBAR_BASE_PADDING + safeAreaBottomInset');
    expect(appRootSource).toMatch(
      /<SafeAreaInsetsProvider\s+topInset=\{safeAreaTopInset\}\s+bottomInset=\{safeAreaBottomInset\}/,
    );
  });

  it('keeps the sidebar and the packet console above the gesture area on wide layouts', () => {
    const read = (name: string) =>
      readFileSync(new URL(`../packages/app/src/components/${name}.tsx`, import.meta.url), 'utf8');
    expect(read('AppNavigation')).toContain('paddingBottom: SIDEBAR_PADDING + bottomInset');
    expect(read('PacketConsole')).toMatch(
      /collapsedSize \+ 1\) \+ bottomInset,\s+paddingBottom: bottomInset/,
    );
  });

  it('keeps full-window layers beside the navigation buttons of a rotated phone', () => {
    expect(mobileAppSource).toContain('safeAreaRightInset={insets.right}');
    expect(dialogSource).toContain('useSafeAreaSidePadding(sheet ? 0 : 16)');
    expect(paletteSource).toContain('useSafeAreaSidePadding(12)');
    // Native swaps left and right in Arabic, and the insets are physical.
    const safeArea = readFileSync(
      new URL('../packages/ui/src/safe-area.tsx', import.meta.url),
      'utf8',
    );
    expect(safeArea).toContain('paddingLeft: (swapped ? right : left) + extra');
    expect(safeArea).toContain('paddingRight: (swapped ? left : right) + extra');
  });

  it('keeps full-window layers below the status bar', () => {
    expect(mobileAppSource).toContain('safeAreaTopInset={insets.top}');
    expect(dialogSource).toContain('paddingTop: safeAreaTopInset + SHEET_TOP_GAP');
    expect(paletteSource).toContain('const topInset = useSafeAreaTopInset()');
    expect(paletteSource).toContain('paddingTop: topInset +');
  });

  it('lets native bottom sheets cover the Android system navigation area', () => {
    expect(dialogSource).toContain('navigationBarTranslucent');
    expect(dialogSource).toContain('statusBarTranslucent');
    expect(dialogSource).toContain('const safeAreaBottomInset = useSafeAreaBottomInset()');
    expect(dialogSource).toContain('paddingBottom: DIALOG_CARD_PADDING + safeAreaBottomInset');
  });
});
