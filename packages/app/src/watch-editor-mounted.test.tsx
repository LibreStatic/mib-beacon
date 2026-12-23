// @vitest-environment jsdom
import type { PollWatch } from '@mibbeacon/core/client';
import { ThemeProvider } from '@mibbeacon/ui';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { useWatchEditor } from './components/useWatchEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const watch = (name: string) => ({ id: 'w', seriesId: 's', name }) as unknown as PollWatch;

/** A one-field watch editor, wired to the hook the way the screen wires it. */
function mountEditor() {
  const element = document.createElement('div');
  const root = createRoot(element);
  let draft = '';
  let editor!: ReturnType<typeof useWatchEditor>;
  function Harness({ stored }: { stored: PollWatch[] }) {
    editor = useWatchEditor({
      watches: stored,
      ready: true,
      saving: false,
      show: () => undefined,
      load: (next) => (draft = next.name),
      reset: () => (draft = ''),
    });
    return <ThemeProvider mode="dark">{editor.notice}</ThemeProvider>;
  }
  const render = (stored: PollWatch[]) => act(() => root.render(<Harness stored={stored} />));
  const press = (name: string) =>
    act(() =>
      [...element.querySelectorAll<HTMLElement>('[role="button"]')]
        .find((button) => button.textContent === name)!
        .click(),
    );
  render([watch('first')]);
  act(() => editor.begin(watch('first')));
  return {
    element,
    render,
    press,
    edit: (value: string) => (draft = value),
    draft: () => draft,
    blocked: () => editor.blocked,
  };
}

describe('watch editor conflict', () => {
  it('Reload replaces the draft with the stored watch', () => {
    const editor = mountEditor();
    editor.edit('my change');
    editor.render([watch('their change')]);
    expect(editor.blocked()).toBe(true);
    editor.press('Reload saved watch');
    expect(editor.draft()).toBe('their change');
    expect(editor.blocked()).toBe(false);
  });

  it('Reapply keeps the draft and allows saving over the stored watch', () => {
    const editor = mountEditor();
    editor.edit('my change');
    editor.render([watch('their change')]);
    editor.press('Keep my draft');
    expect(editor.draft()).toBe('my change');
    expect(editor.blocked()).toBe(false);
    expect(editor.element.textContent).toBe('');
  });
});
