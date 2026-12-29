import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function read(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

// Source checks for defects that only native Yoga or a real browser can show.
describe('native and browser layout regressions', () => {
  it('avoids the keyboard once, at the top of the mobile window', () => {
    expect(read('apps/mobile/App.tsx')).toMatch(
      /<KeyboardAvoidingView style=\{\{ flex: 1 \}\} behavior="padding" enabled=\{keyboardOpen\}>[\s\S]*<AppRoot/,
    );
    // A nested one measures from its parent and leaves the fields under the keyboard.
    expect(read('packages/app/src/screens/QueryScreen.tsx')).not.toContain('KeyboardAvoidingView');
  });

  it('gives no wrapping Query row a percentage basis', () => {
    expect(read('packages/app/src/screens/QueryScreen.tsx')).not.toMatch(/flexBasis:\s*'\d+%'/);
  });

  it('never hides the parent of a Query dialog', () => {
    const query = read('packages/app/src/screens/QueryScreen.tsx');
    // Android gives a modal inside a `display: none` parent no size: it opens unseen and blocks
    // the screen. The card hides itself, and a request shows the pane that holds its dialog.
    expect(query).toContain('hidden={!agentOpen}');
    expect(query).toContain(
      '<Card style={[bare ? styles.bareCard : styles.card, hidden ? styles.hidden : null]}>',
    );
    expect(query).toMatch(/requestProfileThen = [\s\S]{0,250}setQueryPane\('setup'\)/);
    expect(query).toContain("if (review) useAppStore.getState().setQueryPane('setup');");
  });

  it('returns a page to its top when it no longer needs to scroll', () => {
    // Android keeps the scroll position after the keyboard closes, with the top out of reach.
    expect(read('packages/app/src/components/FitScrollView.tsx')).toMatch(
      /if \(!scrolls\) view\.current\?\.scrollTo\(\{ x: 0, y: 0, animated: false \}\)/,
    );
    for (const screen of ['QueryScreen', 'LiveMibsScreen']) {
      expect(read(`packages/app/src/screens/${screen}.tsx`)).not.toContain('scrollEnabled={');
    }
  });

  it('lets a page shrink to its space after a rotation or a closed keyboard', () => {
    // Yoga keeps the size a view had before it became flex: 1, which does not shrink on native.
    const query = read('packages/app/src/screens/QueryScreen.tsx');
    expect(query).toContain('shortResults: { flex: 1, minHeight: SHORT_RESULTS_PANE + 200 }');
    expect(query).toMatch(/styles\.shortWorkspaceResults\s+: styles\.fillContent/);
    const liveMibs = read('packages/app/src/screens/LiveMibsScreen.tsx');
    for (const source of [query, liveMibs]) {
      expect(source).toContain('fillContent: { flex: 1, flexShrink: 1, minHeight: 0 }');
    }
    expect(liveMibs).toContain('workspace: { flex: 1, flexShrink: 1, minHeight: 0');
    expect(liveMibs).toContain('fillGridPane: { flex: 1, flexShrink: 1, minHeight: 160 }');
    // An open packet console takes most of a rotated phone; the page then scrolls to the panes.
    expect(liveMibs).toContain('pageHeight < SHORT_PAGE_HEIGHT');
    expect(liveMibs).toContain('shortWorkspace: { height: 260, flexShrink: 0,');
  });

  it('keeps a field in a wrapping row as tall as its input', () => {
    // As a column it grew to the height of the wrapped row and pushed Run out of the form.
    expect(read('packages/app/src/screens/QueryScreen.tsx')).toMatch(
      /oidField: \{ flexDirection: 'row', flexGrow: 1/,
    );
    const composer = read('packages/app/src/components/TrapComposerDialog.tsx');
    expect(composer).toMatch(/v1EnvelopeField: \{ flexDirection: 'row', flexGrow: 1/);
    expect(composer).toMatch(/v1EnvelopeFieldSmall: \{ flexDirection: 'row', flexGrow: 1/);
  });

  it('sizes panes that rotate between a stack and a row by width', () => {
    // Yoga keeps the old flex basis, here a height, when only the style changes.
    const workspace = read('packages/app/src/screens/MibWorkspaceScreen.tsx');
    expect(workspace).toContain("documentPane: { width: '25%', minWidth: 250, gap: 8 }");
    expect(workspace).toContain('editorPane: { flex: 1, flexShrink: 1, minWidth: 0, gap: 12 }');
    const traps = read('packages/app/src/screens/TrapsScreen.tsx');
    expect(traps).toMatch(/listToolsShort: \{ flexGrow: 1, flexBasis: 'auto', width: 300 \}/);
  });

  it('keeps one packet console responder for a whole drag', () => {
    expect(read('packages/app/src/components/PacketConsole.tsx')).toMatch(
      /onPanResponderRelease[\s\S]{0,250}\}\),\s+\[\],/,
    );
  });

  it('gives a rotated phone one trap panel at a time, in the place of the list', () => {
    const traps = read('packages/app/src/screens/TrapsScreen.tsx');
    expect(traps).toContain(
      'const filtersShown = filtersOpen && !inspecting && !(onePanel && optionsOpen);',
    );
    // The inspector of a selected trap has no toolbar, so a panel left open must not hide it.
    // The keyboard shortens the page without a change of the window height.
    // A low page includes a rotated phone, and a tablet whose console or keyboard is open.
    expect(traps).toMatch(/const cramped =\s+short \|\|/);
    expect(traps).toContain('!inspecting && cramped && (optionsOpen || filtersShown)');
    expect(traps).toMatch(/!inbox \|\| panelReplacesList\s+\? styles\.hidden/);
  });

  it('opens a menu below its trigger, not under the status bar', () => {
    const popover = read('packages/ui/src/popover.tsx');
    expect(popover).toContain('.measure?.((_x, _y, width, height, x, y)');
    expect(popover).not.toMatch(/\.measureInWindow/);
    // Upward, from the bottom of its own window: the window height can leave out the system bar.
    expect(popover).toContain('bottom: layer - area.y + 4');
  });

  it('keeps the trap table header and new rows attached on Android', () => {
    expect(read('packages/app/src/screens/TrapsScreen.tsx')).toMatch(
      /<FocusFlatList\s+style=\{styles\.captureList\}/,
    );
    expect(read('packages/ui/src/focus-scroll-view.tsx')).toContain(
      'removeClippedSubviews={false}',
    );
  });

  it('lets the select value size its trigger on native', () => {
    expect(read('packages/ui/src/select.tsx')).toMatch(
      /value:\s*\{[^}]*flexGrow:\s*1[^}]*flexShrink:\s*1[^}]*flexBasis:\s*'auto'/,
    );
  });

  it('removes the browser outline inside the search box', () => {
    const source = read('packages/ui/src/search-field.tsx');
    expect(source).toContain("outlineStyle: 'none'");
    expect(source).toContain('styles.noOutline');
  });

  it('keeps button geometry stable and clears the ring of disabled controls', () => {
    const primitives = read('packages/ui/src/primitives.tsx');
    expect(primitives).toContain('useFocusRing(isDisabled)');
    expect(primitives).toContain('focusBorder(focused, small ? 12 : 16, small ? 6 : 10)');
  });
});
