import { inlineEnglish } from './i18n/english-source.test-helper';
import { toolsScreenSource as toolsSource } from './tools-screen-source.test-helper';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const component = inlineEnglish(
  readFileSync(new URL('./components/CiscoSnapshot.tsx', import.meta.url), 'utf8'),
);
const screen = toolsSource;
const catalog = readFileSync(new URL('./keyboard-action-catalog.ts', import.meta.url), 'utf8');

describe('Cisco snapshot UI contracts', () => {
  it('gates missing targets and non-Cisco devices with in-context alternatives', () => {
    expect(component).toContain('No SNMP target is configured');
    expect(component).toContain('onAddTarget');
    expect(component).toContain('Open Switch mapper');
    expect(component).toContain('Missing MIB action');
    expect(component).toContain('Import MIB');
    expect(component).toContain('Resolve dependency');
    expect(component).toContain('Find signed MIB pack (unavailable)');
    expect(component).toContain('resolver pack service is not connected');
    expect(component).toMatch(/title="Find signed MIB pack \(unavailable\)"[\s\S]{0,160}disabled/);
    expect(component).not.toContain('onOpenMibPacks');
    expect(screen).not.toContain('onOpenMibPacks');
  });

  it('keeps snapshot detail and history reachable on compact screens', () => {
    expect(component).toContain('nestedScrollEnabled');
    expect(component).toContain('History');
    expect(component).toContain('raw OID');
    expect(screen).toContain('<CiscoSnapshot');
  });

  it('registers probe, run/cancel, compare, export, and filter commands', () => {
    for (const id of [
      'tools:show-cisco',
      'tools:probe-cisco-snapshot',
      'tools:start-cisco-snapshot',
      'tools:cancel-cisco-snapshot',
      'tools:compare-cisco-snapshot',
      'tools:export-cisco-snapshot',
      'tools:focus-cisco-snapshot-filter',
    ]) {
      expect(catalog).toContain(`'${id}'`);
    }
  });
});
