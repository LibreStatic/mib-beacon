import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inlineEnglish } from './i18n/english-source.test-helper';
import { toolsScreenSource } from './tools-screen-source.test-helper';

const tool = (name: string) =>
  inlineEnglish(readFileSync(new URL(`./screens/tools/${name}.tsx`, import.meta.url), 'utf8'));

describe('Tools target onboarding', () => {
  it('offers target setup before graph configuration', () => {
    const graphs = tool('GraphsTool');

    expect(graphs).toContain('Start a graph');
    expect(graphs).toContain('1. Choose where to poll');
    expect(graphs.indexOf('1. Choose where to poll')).toBeLessThan(
      graphs.indexOf('2. Configure the series'),
    );
    expect(toolsScreenSource).toContain("onAddTarget={openSetup('graphs')}");
  });

  it('reuses the target setup path for agent-dependent tools', () => {
    expect(toolsScreenSource).toContain("onAddTarget={openSetup('compare')}");
    expect(toolsScreenSource).toContain("onAddTarget={openSetup('ports')}");
    expect(tool('CompareTool')).toContain('onAddTarget={onAddTarget}');
    expect(tool('PortsTool')).toContain('onAddTarget={onAddTarget}');
  });

  it('presents the target form as an overlay dialog instead of an inline card', () => {
    expect(toolsScreenSource).not.toContain('InlineAgentProfileSetup');
    const dialogs = toolsScreenSource.match(/<AgentProfileDialog/g) ?? [];
    expect(dialogs).toHaveLength(1);
    expect(toolsScreenSource).toContain('visible={targetSetupSection !== null}');
  });

  it('clears an unfinished credential draft when setup moves to another tool', () => {
    const start = toolsScreenSource.indexOf('const openTargetSetup');
    const end = toolsScreenSource.indexOf('const cancelTargetSetup', start);
    const handler = toolsScreenSource.slice(start, end);

    expect(handler).toContain('targetSetupSection !== next');
    expect(handler).toContain('setTargetEditor(EMPTY_AGENT_EDITOR)');
  });
});
