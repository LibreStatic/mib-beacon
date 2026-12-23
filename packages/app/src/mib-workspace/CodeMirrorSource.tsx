/**
 * CodeMirror 6 view of the MIB draft. Web and desktop only: it needs the DOM and
 * is loaded on demand so it never weighs on the rest of the app.
 */
import { createElement, useEffect, useRef } from 'react';
import { contrastRatio, useTheme, type Theme } from '@mibbeacon/ui';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching } from '@codemirror/language';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Annotation, Compartment, EditorSelection, EditorState } from '@codemirror/state';
import { drawSelection, EditorView, keymap, lineNumbers } from '@codemirror/view';

export interface CodeMirrorSourceProps {
  text: string;
  onChangeText: (text: string) => void;
  disabled: boolean;
  lineWrapping: boolean;
  tabIndents: boolean;
  diagnostics: { severity: 'error' | 'warn' | 'info'; message: string; line?: number }[];
  /** Changing this number opens the search panel. */
  searchRequest: number;
  /** Changing this object moves the cursor to the line and focuses the editor. */
  goTo: { line: number } | null;
  label: string;
  describedBy: string;
  /** Translations for the panels CodeMirror draws itself. */
  phrases: Record<string, string>;
}

/** Marks document replacements that come from the model, so they are not echoed back. */
const external = Annotation.define<boolean>();

export default function CodeMirrorSource(props: CodeMirrorSourceProps) {
  const theme = useTheme();
  const host = useRef<HTMLDivElement | null>(null);
  const view = useRef<EditorView | null>(null);
  const compartments = useRef({
    editable: new Compartment(),
    wrapping: new Compartment(),
    keys: new Compartment(),
    appearance: new Compartment(),
  });
  const onChange = useRef(props.onChangeText);
  onChange.current = props.onChangeText;
  const initialSearchRequest = useRef(props.searchRequest);

  useEffect(() => {
    const slots = compartments.current;
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: props.text,
        extensions: [
          // Keep the line endings of the source: drafts are stored byte for byte.
          EditorState.lineSeparator.of(props.text.includes('\r\n') ? '\r\n' : '\n'),
          EditorState.phrases.of(props.phrases),
          lineNumbers(),
          lintGutter(),
          history(),
          drawSelection(),
          bracketMatching(),
          search({ top: true }),
          EditorView.contentAttributes.of({
            'aria-label': props.label,
            'aria-describedby': props.describedBy,
            spellcheck: 'false',
            autocapitalize: 'off',
          }),
          slots.keys.of(keys(props.tabIndents)),
          slots.editable.of(editability(props.disabled)),
          slots.wrapping.of(props.lineWrapping ? EditorView.lineWrapping : []),
          slots.appearance.of(appearance(theme)),
          EditorView.updateListener.of((update) => {
            if (
              update.docChanged &&
              !update.transactions.some((transaction) => transaction.annotation(external))
            )
              onChange.current(update.state.sliceDoc());
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
    // The view is created once; later prop changes are dispatched below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const editor = view.current;
    if (!editor || editor.state.sliceDoc() === props.text) return;
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: props.text },
      annotations: external.of(true),
    });
  }, [props.text]);

  useEffect(() => {
    view.current?.dispatch({
      effects: [
        compartments.current.editable.reconfigure(editability(props.disabled)),
        compartments.current.wrapping.reconfigure(
          props.lineWrapping ? EditorView.lineWrapping : [],
        ),
        compartments.current.keys.reconfigure(keys(props.tabIndents)),
        compartments.current.appearance.reconfigure(appearance(theme)),
      ],
    });
  }, [props.disabled, props.lineWrapping, props.tabIndents, theme]);

  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const marks: Diagnostic[] = props.diagnostics.flatMap((diagnostic) => {
      if (!diagnostic.line) return [];
      const line = editor.state.doc.line(Math.min(diagnostic.line, editor.state.doc.lines));
      return [
        {
          from: line.from,
          to: line.to,
          severity: diagnostic.severity === 'warn' ? 'warning' : diagnostic.severity,
          message: diagnostic.message,
        },
      ];
    });
    editor.dispatch(setDiagnostics(editor.state, marks));
  }, [props.diagnostics]);

  useEffect(() => {
    if (props.searchRequest === initialSearchRequest.current) return;
    let timer: ReturnType<typeof setTimeout>;
    // A closing dialog, such as the command palette, traps focus until it is gone.
    const open = () => {
      const editor = view.current;
      if (!editor) return;
      const covered = [...document.querySelectorAll('[aria-modal="true"]')].some(
        (dialog) => !dialog.contains(editor.dom),
      );
      if (covered) timer = setTimeout(open, 50);
      else openSearchPanel(editor);
    };
    timer = setTimeout(open, 50);
    return () => clearTimeout(timer);
  }, [props.searchRequest]);

  useEffect(() => {
    const editor = view.current;
    if (!editor || !props.goTo) return;
    const line = editor.state.doc.line(Math.min(props.goTo.line, editor.state.doc.lines));
    editor.dispatch({
      selection: EditorSelection.cursor(line.from),
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    });
    editor.focus();
  }, [props.goTo]);

  // Source code stays left to right inside a right-to-left interface.
  return createElement('div', { ref: host, dir: 'ltr', style: { minWidth: 0 } });
}

function keys(tabIndents: boolean) {
  // Tab moves focus by default. When it indents, Escape then Tab still leaves.
  return keymap.of([
    ...searchKeymap,
    ...historyKeymap,
    ...defaultKeymap,
    ...(tabIndents ? [indentWithTab] : []),
  ]);
}

function editability(disabled: boolean) {
  return [EditorState.readOnly.of(disabled), EditorView.editable.of(!disabled)];
}

/** The first colour that reaches the contrast ratio on `background`, else the body text. */
function readable(theme: Theme, background: string, minimum: number, ...colors: string[]) {
  return colors.find((color) => contrastRatio(color, background) >= minimum) ?? theme.text;
}

function appearance(theme: Theme) {
  const background = theme.workbench.inputBackground;
  const text = readable(theme, background, 4.5, theme.workbench.inputForeground, theme.text);
  const dim = readable(theme, background, 4.5, theme.textDim);
  const focus = readable(theme, background, 3, theme.focus);
  const error = readable(theme, background, 3, theme.error);
  const warn = readable(theme, background, 3, theme.warn);
  const boundary = readable(theme, background, 3, theme.border, dim);
  const field = {
    background,
    color: text,
    border: `1px solid ${boundary}`,
    backgroundImage: 'none',
    borderRadius: '6px',
    minHeight: '32px',
  };
  const marker = { content: '""', display: 'block', width: '10px', height: '10px' };
  return EditorView.theme(
    {
      '&': {
        height: 'clamp(280px, 55vh, 640px)',
        background,
        color: text,
        border: `1px solid ${boundary}`,
        borderRadius: '8px',
        overflow: 'hidden',
        fontSize: '13px',
      },
      '&.cm-focused': { outline: `2px solid ${focus}`, outlineOffset: '1px' },
      '.cm-scroller': { fontFamily: 'monospace', lineHeight: '1.5' },
      '.cm-content': { caretColor: text },
      '.cm-cursor': { borderLeftColor: text },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
        { background: theme.accentSoft },
      '.cm-gutters': { background, color: dim, borderInlineEnd: `1px solid ${theme.border}` },
      // Outlines, not fills, so the text keeps its own contrast over matches.
      '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
        background: 'transparent',
        outline: `1px solid ${focus}`,
      },
      '.cm-nonmatchingBracket, &.cm-focused .cm-nonmatchingBracket': {
        background: 'transparent',
        outline: `1px dashed ${error}`,
      },
      '.cm-searchMatch': { background: 'transparent', outline: `1px solid ${warn}` },
      '.cm-searchMatch-selected': { background: 'transparent', outline: `2px solid ${focus}` },
      '.cm-panels': { background, color: text },
      '.cm-panels-top': { borderBottom: `1px solid ${theme.border}` },
      '.cm-textfield': field,
      '.cm-textfield::placeholder': { color: dim },
      '.cm-button': { ...field, padding: '2px 10px' },
      '.cm-panel.cm-search [name=close]': { color: text, fontSize: '18px', minWidth: '24px' },
      '.cm-panel.cm-search label': { display: 'inline-flex', alignItems: 'center', gap: '4px' },
      '.cm-tooltip': { background, color: text, border: `1px solid ${boundary}` },
      '.cm-lintRange': { backgroundImage: 'none', textDecoration: `underline wavy ${error}` },
      '.cm-lintRange-warning': { textDecorationColor: warn },
      '.cm-lint-marker-error': { ...marker, borderRadius: '50%', background: error },
      '.cm-lint-marker-warning': { ...marker, background: warn, transform: 'rotate(45deg)' },
      '.cm-lint-marker-info': { ...marker, border: `2px solid ${focus}` },
      '.cm-diagnostic-error': { borderLeftColor: error },
      '.cm-diagnostic-warning': { borderLeftColor: warn },
    },
    { dark: theme.scheme === 'dark' },
  );
}
