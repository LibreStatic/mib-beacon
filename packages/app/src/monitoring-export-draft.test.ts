import { describe, expect, it } from 'vitest';
import {
  addSelections,
  formatLabels,
  lookupCandidates,
  lookupsFor,
  parseLabels,
  withOverride,
} from './monitoring-export-draft';

const column = (oid: string, name: string) => ({
  oid,
  name,
  kind: 'column' as const,
  indexes: ['ifIndex'],
  hasChildren: false,
  childCount: 0,
});

describe('monitoring export draft editing', () => {
  const selection = addSelections(
    [],
    [column('1.2.1', 'ifDescr'), column('1.2.2', 'ifOperStatus'), column('1.2.1', 'ifDescr')],
  );

  it('selects several objects once and derives lookups between sibling columns', () => {
    expect(selection).toHaveLength(2);
    expect(lookupCandidates(selection)).toHaveLength(2);
    expect(lookupsFor(selection, ['1.2.1'])).toEqual([{ source: '1.2.2', target: '1.2.1' }]);
  });

  it('adds and clears metric overrides', () => {
    const changed = withOverride(selection[0]!, { type: 'counter', scale: '8' });
    expect(changed.override).toEqual({ type: 'counter', scale: 8 });
    expect(withOverride(changed, { type: '', scale: '' })).not.toHaveProperty('override');
  });

  it('parses static labels and reports malformed ones', () => {
    expect(parseLabels('site=lab, role = edge, broken')).toEqual({
      labels: { site: 'lab', role: 'edge' },
      invalid: ['broken'],
    });
    expect(formatLabels({ site: 'lab' })).toBe('site=lab');
  });
});
