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
