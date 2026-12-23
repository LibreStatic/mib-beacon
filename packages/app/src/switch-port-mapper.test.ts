import { inlineEnglish } from './i18n/english-source.test-helper';
import { toolsScreenSource as toolsSource } from './tools-screen-source.test-helper';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const component = inlineEnglish(
  readFileSync(new URL('./components/SwitchPortMapper.tsx', import.meta.url), 'utf8'),
);
const screen = toolsSource;
const catalog = readFileSync(new URL('./keyboard-action-catalog.ts', import.meta.url), 'utf8');

describe('switch port mapper UI contracts', () => {
  it('gates the feature with an actionable agent prerequisite and keeps compact results scrollable', () => {
    expect(component).toContain('No SNMP agent is configured yet');
    expect(component).toContain('onAddTarget');
    expect(component).toContain('nestedScrollEnabled');
    expect(component).toContain('Filter MAC, IP, interface or neighbor');
  });

  it('exposes probe, run/cancel, compare, export, and filter commands', () => {
    for (const id of [
      'tools:show-switch-map',
      'tools:start-switch-map',
      'tools:save-switch-map',
      'tools:cancel-switch-map',
      'tools:compare-switch-map',
      'tools:export-switch-map',
      'tools:focus-switch-map-filter',
    ]) {
      expect(catalog).toContain(`'${id}'`);
    }
    expect(screen).toContain('<SwitchPortMapper');
    expect(screen).toContain("'tools:start-switch-map'");
  });

  it('renders confidence, evidence, ambiguity, and partial-operation copy', () => {
    expect(component).toContain('endpoint.confidence');
    expect(component).toContain('Evidence:');
    expect(component).toContain('vlanCandidates');
    expect(component).toContain('partial tables');
  });
});
