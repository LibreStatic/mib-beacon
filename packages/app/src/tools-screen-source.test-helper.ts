import { inlineEnglish } from './i18n/english-source.test-helper';
// eslint-disable-next-line no-restricted-imports -- test-only helper, never bundled
import { readFileSync } from 'node:fs';

/** The Tools screen and the per-tool modules it is split into, as one source text. */
export const toolsScreenSource = inlineEnglish(
  [
    'ToolsScreen.tsx',
    'tools/GraphsTool.tsx',
    'tools/PatternTracer.tsx',
    'tools/WatchesTool.tsx',
    'tools/DiscoveryTool.tsx',
    'tools/CompareTool.tsx',
    'tools/PortsTool.tsx',
    'tools/ReachabilityTool.tsx',
    'tools/workflows.ts',
    'tools/shared.tsx',
  ]
    .map((file) => readFileSync(new URL(`./screens/${file}`, import.meta.url), 'utf8'))
    .join('\n'),
);
