/** Engine enum values shown as labels: first letter upper case, never all caps. */
export function sentenceCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}
