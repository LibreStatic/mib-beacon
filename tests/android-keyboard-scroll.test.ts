import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PLUGIN = './plugins/with-keyboard-scroll.cjs';
const { registerPackage } = createRequire(import.meta.url)(path.resolve('apps/mobile', PLUGIN)) as {
  registerPackage: (source: string) => string;
};

/** The start of the props of each list. A type such as `useRef<FlatList<Row>>` is not a list. */
const lists = (source: string) =>
  source
    .split(/(?<!\w)<FlatList(?=[\s<])/)
    .slice(1)
    .map((after) => after.slice(0, 200));

/** The branch of `FocusFlatList` for the web and iOS, which do not detach rows. */
const OTHER_PLATFORMS = '{...props} ref={list} style={style} />;';

const detachingLists = (source: string) =>
  lists(source).filter(
    (props) =>
      !props.includes('removeClippedSubviews={false}') &&
      !props.trimStart().startsWith(OTHER_PLATFORMS),
  );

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
    const sources = files
      .split('\n')
      .filter(Boolean)
      .map((file) => ({ file, source: fs.readFileSync(file, 'utf8') }));
    expect(sources.flatMap(({ source }) => lists(source)).length).toBeGreaterThan(3);
    expect(
      sources.filter(({ source }) => detachingLists(source).length).map(({ file }) => file),
    ).toEqual([]);
  });

  it('keeps the controls of a row together when rounding makes two rows overlap', () => {
    for (const [file, row] of [
      ['packages/app/src/screens/BrowseScreen.tsx', 'styles.treeRow'],
      ['packages/app/src/components/MibCatalogControls.tsx', 'styles.moduleRow'],
    ]) {
      const source = fs.readFileSync(file!, 'utf8');
      const start = source.lastIndexOf('<View', source.indexOf(`${row},`));
      expect(source.slice(start, source.indexOf(row!, start)), file).toContain(
        'collapsable={false}',
      );
    }
  });

  it('finds a list that detaches its rows, also a generic one', () => {
    expect(detachingLists('<FlatList data={rows} />')).toHaveLength(1);
    expect(detachingLists('<FlatList<Row> data={rows} />')).toHaveLength(1);
    expect(detachingLists('<FlatList<Row> removeClippedSubviews={false} />')).toEqual([]);
    expect(detachingLists('const list = useRef<FlatList<Row>>(null);')).toEqual([]);
  });
});
