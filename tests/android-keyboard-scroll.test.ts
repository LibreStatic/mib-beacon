import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PLUGIN = './plugins/with-keyboard-scroll.cjs';
const { registerPackage } = createRequire(import.meta.url)(path.resolve('apps/mobile', PLUGIN)) as {
  registerPackage: (source: string) => string;
};

describe('leaving a scroll view with Tab on Android', () => {
  it('registers its scroll views before those of React Native, once', () => {
    const generated =
      'PackageList(this).packages.apply {\n              // add(MyReactNativePackage())\n';
    const registered = registerPackage(generated);
    expect(registered).toContain('.apply {\n              add(0, KeyboardScrollPackage())\n');
    expect(registerPackage(registered)).toBe(registered);
    expect(() => registerPackage('class MainApplication')).toThrow('React package list');
  });

  it('is part of the Android build', () => {
    const app = JSON.parse(fs.readFileSync('apps/mobile/app.json', 'utf8')) as {
      expo: { android: { package: string }; plugins: string[] };
    };
    expect(app.expo.plugins).toContain(PLUGIN);
    expect(
      fs.readFileSync('apps/mobile/plugins/keyboard-scroll/KeyboardScrollPackage.kt', 'utf8'),
    ).toContain(`package ${app.expo.android.package}\n`);
  });

  it('keeps the rows of every list attached, or Tab would skip those off the screen', () => {
    const files = execFileSync('git', ['ls-files', 'packages/*.tsx', 'apps/*.tsx'], {
      encoding: 'utf8',
    });
    const lists = files
      .split('\n')
      .filter(Boolean)
      .flatMap((file) =>
        fs
          .readFileSync(file, 'utf8')
          // Also `<FlatList<Row>`, but not a type such as `useRef<FlatList<Row>>`.
          .split(/(?<!\w)<FlatList(?=[\s<])/)
          .slice(1)
          .map((after) => ({ file, props: after.slice(0, 200) })),
      );
    expect(lists.length).toBeGreaterThan(3);
    const web = '{...props} ref={list} style={style} />;';
    expect(
      lists.filter(
        ({ props }) =>
          !props.includes('removeClippedSubviews={false}') && !props.trimStart().startsWith(web),
      ),
    ).toEqual([]);
  });
});
