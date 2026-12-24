/** Split a comma or whitespace separated host list, lower-cased and unique. */
export function parseHostList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/[\s,]+/)
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}
