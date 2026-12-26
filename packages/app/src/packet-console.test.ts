import { describe, expect, it } from 'vitest';
import type { PacketTraceEvent } from '@mibbeacon/core/client';
import {
  formatPacketHexDump,
  getPacketActivityLights,
  getPacketConsoleLayout,
  isPacketConsoleBeside,
  packetConsoleSideWidth,
  packetDockHeight,
  upsertPacketTrace,
} from './packet-console';
import { getPageLayoutWidth, getResponsiveMode } from './responsive-layout';

function packet(id: string, patch: Partial<PacketTraceEvent> = {}): PacketTraceEvent {
  return {
    id,
    timestamp: 1_000,
    direction: 'rx',
    status: 'valid',
    transport: 'udp4',
    operation: 'get',
    byteLength: 4,
    rawHex: '41 42 00 ff',
    ...patch,
  };
}

describe('packet hex viewer', () => {
  it('renders offsets, sixteen-byte columns, and printable ASCII', () => {
    expect(formatPacketHexDump('41 42 00 ff')).toBe(
      '00000000  41 42 00 ff                                      |AB..|',
    );
  });
});

describe('packet console layout', () => {
  it('gives the collapsed dock a 44 px target on the web, where there is no hit slop', () => {
    expect(packetDockHeight('web')).toBe(44);
    expect(packetDockHeight('web', 'expanded')).toBe(32);
    expect(packetDockHeight('web', 'medium')).toBe(44);
    expect(packetDockHeight('android')).toBe(24);
    expect(getPacketConsoleLayout('compact', 800, 0.5, packetDockHeight('web')).collapsedSize).toBe(
      44,
    );
  });

  it('floats a bottom pull-up overlay above the navigation on compact screens', () => {
    expect(getPacketConsoleLayout('compact', 800, 0.5)).toEqual({
      edge: 'bottom',
      overlay: true,
      collapsedSize: 24,
      minSize: 280,
      maxSize: 576,
      size: 400,
    });
  });

  it('stays inside a short compact window', () => {
    expect(getPacketConsoleLayout('compact', 320, 0.5)).toMatchObject({
      minSize: 230,
      maxSize: 230,
      size: 230,
    });
    expect(getPacketConsoleLayout('medium', 300, 0.5)).toMatchObject({
      minSize: 165,
      maxSize: 165,
      size: 165,
    });
  });

  it('goes beside the page only while it is open in a low, wide window', () => {
    expect(isPacketConsoleBeside('medium', 411, true)).toBe(true);
    expect(isPacketConsoleBeside('expanded', 430, true)).toBe(true);
    expect(isPacketConsoleBeside('medium', 411, false)).toBe(false);
    expect(isPacketConsoleBeside('medium', 800, true)).toBe(false);
    expect(isPacketConsoleBeside('compact', 360, true)).toBe(false);
    expect(isPacketConsoleBeside('medium', 411, true, 'bottom')).toBe(false);
  });

  it('leaves the larger part of a low window to the page', () => {
    for (const width of [640, 740, 891, 1100])
      expect(packetConsoleSideWidth(width)).toBeLessThan(width / 2);
    expect(packetConsoleSideWidth(640)).toBe(260);
    expect(packetConsoleSideWidth(2000)).toBe(420);
  });

  it('counts the full sidebar of a wide window as taken from the page', () => {
    expect(getResponsiveMode(getPageLayoutWidth(1024, packetConsoleSideWidth(1024)))).toBe(
      'compact',
    );
    expect(getPageLayoutWidth(891, 321)).toBe(570);
    expect(getPageLayoutWidth(1600, 420)).toBe(1180);
    expect(getPageLayoutWidth(1024, 0)).toBe(1024);
  });

  it('never takes more than its share of a very low window', () => {
    expect(getPacketConsoleLayout('compact', 240, 0.68).size).toBe(172);
    expect(getPacketConsoleLayout('medium', 200, 0.42).size).toBe(110);
  });

  it('uses a bottom resizing dock on desktop without clipping the 24px trigger', () => {
    expect(getPacketConsoleLayout('expanded', 800, 0.5)).toMatchObject({
      edge: 'bottom',
      overlay: false,
      collapsedSize: 24,
      maxSize: 440,
      size: 400,
    });
  });
});

describe('packet activity', () => {
  it('keeps TX/RX green and malformed traffic red for 1.8 seconds', () => {
    const packets = [
      packet('tx', { direction: 'tx', timestamp: 1_000 }),
      packet('rx', { direction: 'rx', timestamp: 1_200 }),
      packet('bad', { direction: 'rx', status: 'invalid', timestamp: 1_400 }),
    ];
    expect(getPacketActivityLights(packets, 2_000)).toEqual({ tx: true, rx: true, error: true });
    expect(getPacketActivityLights(packets, 3_500)).toEqual({ tx: false, rx: false, error: false });
  });

  it('upserts packet status and bounds the live feed', () => {
    let packets: PacketTraceEvent[] = [];
    packets = upsertPacketTrace(packets, packet('one', { status: 'pending' }), 2);
    packets = upsertPacketTrace(packets, packet('one', { status: 'valid' }), 2);
    packets = upsertPacketTrace(packets, packet('two'), 2);
    packets = upsertPacketTrace(packets, packet('three'), 2);
    expect(packets.map(({ id }) => id)).toEqual(['two', 'three']);
  });
});
