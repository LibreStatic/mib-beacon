import { toolsScreenSource } from './tools-screen-source.test-helper';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

describe('native chart PNG sharing adapter', () => {
  it('keeps native chart export off React Native data URL share intents', () => {
    const chartSource = fs.readFileSync('packages/app/src/components/ToolLineChart.tsx', 'utf8');
    const appRootSource = fs.readFileSync('packages/app/src/AppRoot.tsx', 'utf8');
    const toolsSource = toolsScreenSource;

    expect(chartSource).toContain('sharePng?: (capture: ChartPngExport) => Promise<void>');
    expect(chartSource).toContain('sharePng?.({');
    expect(chartSource).not.toContain('import {\n  Platform,\n  Pressable,\n  Share,');
    expect(chartSource).not.toContain('Share.share({ url');
    expect(chartSource).not.toContain('data:image/png;base64');
    expect(appRootSource).toContain('shareChartPng?: (capture: ChartPngExport) => Promise<void>');
    expect(toolsSource).toContain('sharePng={shareChartPng}');
  });

  it('writes Android chart PNGs to cache with image/png metadata before sharing', () => {
    const mobileSource = fs.readFileSync('apps/mobile/App.tsx', 'utf8');
    const nativeHostSource = fs.readFileSync('apps/mobile/src/native-host.ts', 'utf8');

    expect(mobileSource).toContain('shareChartPng: shareNativeChartPng');
    expect(nativeHostSource).toContain('export async function shareNativeChartPng(capture');
    expect(nativeHostSource).toContain("Buffer.from(capture.base64, 'base64')");
    expect(nativeHostSource).toContain("capture.mimeType ?? 'image/png'");
    expect(nativeHostSource).toContain('capture.fileName');
    // The chosen app can open the file after the share sheet closes.
    expect(nativeHostSource).toContain('createSharedFile(capture.fileName)');
    expect(nativeHostSource).not.toContain('.delete()');
  });
});
