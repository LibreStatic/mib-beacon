import { describe, expect, it } from 'vitest';
import chartSource from './components/ToolLineChart.tsx?raw';

describe('ToolLineChart plot bounds', () => {
  it('positions and clips data polylines inside the plot area', () => {
    expect(chartSource).toContain('<ClipPath id={plotClipId}>');
    expect(chartSource).toContain('transform={`translate(${PLOT_LEFT} ${PLOT_TOP})`}');
    expect(chartSource).toContain('clipPath={`url(#${plotClipId})`}');

    const clippedPlot = chartSource.slice(
      chartSource.indexOf('<G transform={`translate(${PLOT_LEFT} ${PLOT_TOP})`}'),
      chartSource.indexOf('</G>', chartSource.indexOf('clipPath={`url(#')) + '</G>'.length,
    );
    expect(clippedPlot).toContain('points={polylinePoints(points)}');
    expect(clippedPlot).toContain('points={polylinePoints(latencyPoints)}');
  });
});
