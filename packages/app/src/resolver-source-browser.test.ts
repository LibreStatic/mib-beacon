import { englishSource } from './settings-source.testkit';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: { create: <T>(styles: T) => styles },
  View: 'View',
}));

vi.mock('@mibbeacon/ui', () => ({
  a11yState: (state: object) => ({ accessibilityState: state }),
  rovingProps: () => ({}),
  useMotionResolution: () => 'full',
  useModalAnimation: (animation: string) => animation,
  Button: 'Button',
  Card: 'Card',
  EmptyState: 'EmptyState',
  Label: 'Label',
  Mono: 'Mono',
  Pill: 'Pill',
  SectionTitle: 'SectionTitle',
  Text: 'Text',
  useTheme: () => ({}),
}));
import {
  isRemoteSourceKind,
  normalizeRemotePath,
  remoteSourceKindLabel,
  resolveRemotePath,
} from './components/RemoteSourceBrowser';

describe('RemoteSourceBrowser contracts', () => {
  it('only exposes configured remote source kinds and labels future transports without inventing a backend', () => {
    expect(['webdav', 'ssh', 'sftp', 'scp', 'ftp'].every(isRemoteSourceKind)).toBe(true);
    expect(isRemoteSourceKind('cache')).toBe(false);
    expect(isRemoteSourceKind('HTTP-TEMPLATE')).toBe(false);
    expect(remoteSourceKindLabel('webdav')).toBe('WebDAV');
    expect(remoteSourceKindLabel('sftp')).toBe('SFTP');
    expect(remoteSourceKindLabel('ssh')).toBe('SSH');
  });

  it('canonicalizes paths and rejects URL or traversal navigation', () => {
    expect(normalizeRemotePath('/dav/a/../mibs')).toBe('/dav/mibs');
    expect(resolveRemotePath('/dav', 'vendor/IF-MIB')).toBe('/dav/vendor/IF-MIB');
    expect(resolveRemotePath('/dav', '/dav/vendor')).toBe('/dav/vendor');
    expect(() => normalizeRemotePath('../outside')).toThrow(/escapes/i);
    expect(() => normalizeRemotePath('https://example.test/file')).toThrow(/safe/i);
    expect(() => resolveRemotePath('/dav', '../outside')).toThrow(/safe/i);
  });

  it('keeps the component gate and accessible state contracts visible in source', async () => {
    const source = await import('node:fs').then(({ readFileSync }) =>
      readFileSync(new URL('./components/RemoteSourceBrowser.tsx', import.meta.url), 'utf8'),
    );
    expect(source).toContain('onConfigureSources');
    expect(englishSource(source)).toContain('Browsing is not available yet');
    expect(source).toContain('accessibilityRole="radiogroup"');
    expect(source).toContain('accessibilityRole="radio"');
    expect(source).toContain('accessibilityRole="alert"');
    expect(source).toContain('contentContainerStyle={styles.entriesContent}');
    // Files are selectable and can be imported or have their path copied.
    expect(source).toContain('onImportFile');
    expect(source).toContain('onCopyPath');
    expect(source).toContain('a11yState({ checked: entry.path === selectedPath }');
  });
});
