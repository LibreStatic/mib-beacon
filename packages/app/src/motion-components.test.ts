import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../../..');
const dialog = readFileSync(join(root, 'packages/ui/src/dialog.tsx'), 'utf8');
const primitives = readFileSync(join(root, 'packages/ui/src/primitives.tsx'), 'utf8');
const toast = readFileSync(join(__dirname, 'components/ToastHost.tsx'), 'utf8');

describe('shared motion safety contracts', () => {
  it('uses semantic tokens, instant reduced motion, and cleanup/reversal', () => {
    expect(primitives).toContain('getMotionTransition');
    expect(primitives).toContain('token.duration === 0');
    expect(primitives).toContain('progress.stopAnimation()');
  });

  it('keeps dialog focus immediate and content mounted while motion runs', () => {
    expect(dialog).toContain('onShow={focusHeading}');
    expect(dialog).toContain('transition="dialog"');
    expect(dialog).toContain("animationType={animationType ?? 'none'}");
  });

  it('keeps toasts pointer-transparent outside the interactive cards', () => {
    expect(toast).toContain('transition="toast"');
    expect(toast.match(/pointerEvents="box-none"/g)).toHaveLength(2);
    expect(toast).not.toContain('<Modal');
  });
});
