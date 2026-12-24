import { describe, expect, it, vi } from 'vitest';
import { ActionRegistry } from './action-registry';
import type { NavigationTab } from './navigation';
import {
  PALETTE_UNAVAILABLE_REASONS,
  STATIC_PALETTE_COMMANDS,
  applyPaletteCommandEffect,
  createPaletteAppAction,
  getPaletteCommands,
  type PaletteCommand,
  type PaletteCommandContext,
  type PaletteCommandId,
} from './command-palette';

const settingsTab: NavigationTab = { key: 'settings', glyph: '⚙', label: 'Settings' };

function commandContext(): PaletteCommandContext & { navigate: ReturnType<typeof vi.fn> } {
  return {
    navigate: vi.fn(),
    focusBrowseSearch: vi.fn(),
    importMib: vi.fn(),
    openThemePicker: vi.fn(),
    openThemeCatalog: vi.fn(),
    importTheme: vi.fn(),
    createAgentProfile: vi.fn(),
    showShortcuts: vi.fn(),
    newWindow: vi.fn(),
    prepareQuery: vi.fn(),
    openTraps: vi.fn(),
  };
}

describe('command palette operation wiring', () => {
  it('keeps unwired automation and resolver operations visible but truthfully disabled', () => {
    const commands = new Map(STATIC_PALETTE_COMMANDS.map((command) => [command.id, command]));

    for (const [id, reason] of Object.entries(PALETTE_UNAVAILABLE_REASONS)) {
      const command = commands.get(id as PaletteCommandId);
      expect(command, id).toBeDefined();
      expect(command?.enabled).toEqual({ value: false, reason });
      expect(reason.trim().length, id).toBeGreaterThan(0);
      expect(command?.effect).toEqual({ kind: 'unavailable', reason });
    }
  });

  it('preserves genuine route navigation as an enabled registry action', async () => {
    const navigation = getPaletteCommands([settingsTab], false).find(
      ({ id }) => id === 'navigate:settings',
    );
    expect(navigation?.enabled).toEqual({ value: true });
    expect(navigation?.effect).toEqual({ kind: 'navigate', tab: 'settings' });

    const execute = vi.fn();
    const registry = new ActionRegistry();
    registry.register(createPaletteAppAction(navigation!, execute));

    await expect(registry.execute('navigate:settings', 'web')).resolves.toBeUndefined();
    expect(execute).toHaveBeenCalledOnce();
    expect(execute).toHaveBeenCalledWith(navigation);
  });

  it('blocks unavailable operations in the action registry before any fallback effect runs', async () => {
    const command = STATIC_PALETTE_COMMANDS.find(({ id }) => id === 'resolver:browse-source')!;
    const context = commandContext();
    const execute = vi.fn((selected: PaletteCommand) =>
      applyPaletteCommandEffect(selected.effect, context),
    );
    const registry = new ActionRegistry();
    registry.register(createPaletteAppAction(command, execute));

    await expect(registry.execute(command.id, 'web')).rejects.toMatchObject({
      name: 'ActionUnavailableError',
      actionId: command.id,
      reason: PALETTE_UNAVAILABLE_REASONS['resolver:browse-source'],
    });
    expect(execute).not.toHaveBeenCalled();
    expect(context.navigate).not.toHaveBeenCalled();
  });

  it('fails closed with the same visible reason if an unavailable legacy effect is called directly', () => {
    const command = STATIC_PALETTE_COMMANDS.find(({ id }) => id === 'resolver:refresh-listing')!;
    const context = commandContext();

    expect(() => applyPaletteCommandEffect(command.effect, context)).toThrow(
      PALETTE_UNAVAILABLE_REASONS['resolver:refresh-listing'],
    );
    expect(context.navigate).not.toHaveBeenCalled();
  });
});
