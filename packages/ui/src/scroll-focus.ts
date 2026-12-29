/** Whether the content has room on the scrolling axis. Unknown until both sizes are measured. */
export const contentFits = (content: number | undefined, viewport: number | undefined) =>
  content !== undefined && viewport !== undefined && viewport > 0 && content <= viewport + 1;

/** Whether a bubbling focus event comes from the view that handles it, not from a child. */
export const isOwnFocus = (event: { target: unknown; currentTarget: unknown }) =>
  event.target === event.currentTarget;
