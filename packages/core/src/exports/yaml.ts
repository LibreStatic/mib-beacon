/** Small deterministic YAML emitter for the export ASTs; values are quoted so
 * labels, descriptions, and macro placeholders cannot alter the document. */
export function renderYaml(value: unknown, indent = 0): string {
  const pad = ' '.repeat(indent);
  if (value === null) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item && typeof item === 'object') return `${pad}-\n${renderYaml(item, indent + 2)}`;
        return `${pad}- ${renderYaml(item, 0)}`;
      })
      .join('\n');
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => {
        // Quote keys that are not plain identifiers so they cannot change the structure.
        const name = /^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) ? key : JSON.stringify(key);
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          if (Object.keys(item).length === 0) return `${pad}${name}: {}`;
          return `${pad}${name}:\n${renderYaml(item, indent + 2)}`;
        }
        if (Array.isArray(item) && item.length > 0) {
          return `${pad}${name}:\n${renderYaml(item, indent + 2)}`;
        }
        return `${pad}${name}: ${renderYaml(item, 0)}`;
      })
      .join('\n');
  }
  return JSON.stringify(String(value));
}
