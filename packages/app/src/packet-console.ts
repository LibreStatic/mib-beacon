import type { PacketTraceEvent } from '@mibbeacon/core/client';
import type { ResponsiveMode } from './responsive-layout';

export const MOBILE_PACKET_CONSOLE_COLLAPSED_SIZE = 24;
/** The web has no hit slop, so the dock tab itself has to be a 44 px target. */
export const WEB_PACKET_CONSOLE_COLLAPSED_SIZE = 44;

/** Pointer-driven wide layouts get a slimmer bar; web touch layouts need the full target. */
export const DESKTOP_PACKET_CONSOLE_COLLAPSED_SIZE = 32;

export function packetDockHeight(platform: string, mode?: ResponsiveMode): number {
  if (platform !== 'web') return MOBILE_PACKET_CONSOLE_COLLAPSED_SIZE;
  return mode === 'expanded'
    ? DESKTOP_PACKET_CONSOLE_COLLAPSED_SIZE
    : WEB_PACKET_CONSOLE_COLLAPSED_SIZE;
}

export interface PacketConsoleLayout {
  /** Every layout docks at the bottom; phones float it over the content. */
  edge: 'bottom';
  overlay: boolean;
  collapsedSize: number;
  minSize: number;
  maxSize: number;
  size: number;
}

export function getPacketConsoleLayout(
  mode: ResponsiveMode,
  viewportHeight: number,
  ratio: number,
  collapsedSize: number = MOBILE_PACKET_CONSOLE_COLLAPSED_SIZE,
): PacketConsoleLayout {
  const compact = mode === 'compact';
  // Phones wrap the toolbar onto two lines; the packet list needs room below it and the filters.
  // A short window gives less, or the tab that closes the console goes above the top edge.
  const cap = Math.floor(viewportHeight * (compact ? 0.72 : 0.55));
  const minSize = Math.min(compact ? 280 : 200, cap);
  const maxSize = cap;
  return {
    edge: 'bottom',
    overlay: compact,
    collapsedSize,
    minSize,
    maxSize,
    size: Math.max(minSize, Math.min(maxSize, Math.round(viewportHeight * ratio))),
  };
}

/** Where the console opens in a low, wide window. */
export type PacketConsolePlacement = 'auto' | 'bottom';
export const PACKET_CONSOLE_PLACEMENTS = ['auto', 'bottom'] as const;
export const PACKET_CONSOLE_PLACEMENT_KEY = 'mibbeacon:packet-console-placement';

/** A window lower than this has no room for a page and a console under it. */
export const SHORT_WINDOW_HEIGHT = 480;

/**
 * On a phone in landscape the open console goes beside the page, so both keep the full height.
 * Compact windows are too narrow to share; there the console floats over the page.
 */
export function isPacketConsoleBeside(
  mode: ResponsiveMode,
  viewportHeight: number,
  open: boolean,
  placement: PacketConsolePlacement = 'auto',
): boolean {
  return open && placement === 'auto' && mode !== 'compact' && viewportHeight < SHORT_WINDOW_HEIGHT;
}

/** An open console lower than this has no room for the packet list and the inspector together. */
export const LOW_PACKET_CONSOLE_HEIGHT = 300;
/** The panes of a wide console share a row, so it can be lower. */
export const LOW_WIDE_PACKET_CONSOLE_HEIGHT = 240;

export function packetConsoleSideWidth(viewportWidth: number): number {
  return Math.max(260, Math.min(420, Math.round(viewportWidth * 0.36)));
}

export function formatPacketHexDump(rawHex: string, columns = 16): string {
  const bytes = (rawHex.match(/[0-9a-f]{2}/gi) ?? []).map((value) => Number.parseInt(value, 16));
  const lines: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += columns) {
    const row = bytes.slice(offset, offset + columns);
    const hex = row.map((byte) => byte.toString(16).padStart(2, '0')).join(' ');
    const ascii = row
      .map((byte) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : '.'))
      .join('');
    lines.push(
      `${offset.toString(16).padStart(8, '0')}  ${hex.padEnd(columns * 3 - 1)}  |${ascii}|`,
    );
  }
  return lines.join('\n');
}

export function getPacketActivityLights(
  packets: readonly PacketTraceEvent[],
  now = Date.now(),
  holdMs = 1_800,
): { tx: boolean; rx: boolean; error: boolean } {
  const recent = packets.filter(({ timestamp }) => now - timestamp <= holdMs);
  return {
    tx: recent.some(({ direction }) => direction === 'tx'),
    rx: recent.some(({ direction }) => direction === 'rx'),
    error: recent.some(({ status }) => status === 'invalid'),
  };
}

export function upsertPacketTrace(
  packets: readonly PacketTraceEvent[],
  event: PacketTraceEvent,
  cap = 500,
): PacketTraceEvent[] {
  const next = [...packets];
  const index = next.findIndex(({ id }) => id === event.id);
  if (index >= 0) next[index] = event;
  else next.push(event);
  return next.slice(-Math.max(1, cap));
}
