import { describe, expect, it } from 'vitest';
import { defaultWorkflow } from '../config/defaultWorkflow';
import {
  buildRailroadLayout,
  cubicPoint,
  STATION_HEIGHT,
  STATION_WIDTH,
} from '../renderers/railroad/railroadLayout';

describe('railroad layout', () => {
  const layout = buildRailroadLayout(defaultWorkflow);

  it('routes recovery tracks without crossing station buildings', () => {
    const violations: string[] = [];

    for (const geometry of Object.values(layout.routes)) {
      for (let step = 1; step < 30; step += 1) {
        const t = step / 30;
        const point = cubicPoint(geometry, t);
        for (const station of Object.values(layout.stations)) {
          if (station.nodeId === geometry.from || station.nodeId === geometry.to) continue;
          const insideX = Math.abs(point.x - station.x) < STATION_WIDTH / 2 + 2;
          const insideY = Math.abs(point.y - station.y) < STATION_HEIGHT / 2 + 2;
          if (insideX && insideY) {
            violations.push(
              `${geometry.routeId} crosses ${station.nodeId} at t=${t.toFixed(2)} (${Math.round(point.x)},${Math.round(point.y)})`,
            );
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('keeps every station inside the viewBox', () => {
    for (const station of Object.values(layout.stations)) {
      expect(station.x).toBeGreaterThan(STATION_WIDTH / 2 + 8);
      expect(station.x).toBeLessThan(layout.width - STATION_WIDTH / 2 - 8);
      expect(station.y).toBeGreaterThan(STATION_HEIGHT / 2 + 8);
      expect(station.y).toBeLessThan(layout.height - STATION_HEIGHT / 2 - 8);
    }
  });
});
