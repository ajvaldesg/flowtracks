import { describe, expect, it } from 'vitest';
import { defaultWorkflow } from '../config/defaultWorkflow';
import {
  buildRailroadLayout,
  cubicPoint,
  STATION_HEIGHT,
  STATION_WIDTH,
} from '../renderers/railroad/railroadLayout';
import {
  ISO_VIEWBOX_HEIGHT,
  ISO_VIEWBOX_WIDTH,
  buildIsoScene,
  convexPolygonsOverlap,
  isoBox,
  pointInPolygon,
} from '../renderers/railroad/isometric';
import {
  CITY_FILLERS,
  CITY_PLAZA,
  actualTopHeight,
  buildingKindFor,
  buildingSpec,
  plotFor,
} from '../renderers/railroad/city';
import { toScreen } from '../renderers/railroad/isometric';

const plots = Object.fromEntries(defaultWorkflow.nodes.map((node) => [node.id, plotFor(node)]));
const layout = buildRailroadLayout(defaultWorkflow, plots);
const labels = Object.fromEntries(defaultWorkflow.nodes.map((node) => [node.id, node.label]));

function cityScene(_floors: number) {
  const heights = Object.fromEntries(
    defaultWorkflow.nodes.map((node) => {
      const kind = buildingKindFor(node);
      return [
        node.id,
        kind === 'product' ? actualTopHeight(kind, 14) + 34 : buildingSpec(kind).height,
      ];
    }),
  );
  return buildIsoScene(layout, {
    labels,
    heights,
    hideLabels: ['production'],
    plates: { production: { width: 158, height: 21 } },
  });
}

const scene = cityScene(0);

describe('railroad layout', () => {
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

describe('isometric layout', () => {
  it('fits the projected scene, labels and yards inside the 900×620 frame', () => {
    for (const station of Object.values(scene.stations)) {
      for (const point of [...station.footprint, ...station.topFace, ...station.yard.polygon]) {
        expect(point.x).toBeGreaterThan(0);
        expect(point.x).toBeLessThan(ISO_VIEWBOX_WIDTH);
        expect(point.y).toBeGreaterThan(0);
        expect(point.y).toBeLessThan(ISO_VIEWBOX_HEIGHT);
      }
      expect(station.labelBox.x).toBeGreaterThan(0);
      expect(station.labelBox.y).toBeGreaterThan(0);
      expect(station.labelBox.x + station.labelBox.width).toBeLessThan(ISO_VIEWBOX_WIDTH);
      expect(station.labelBox.y + station.labelBox.height).toBeLessThan(ISO_VIEWBOX_HEIGHT);
    }

    for (const route of Object.values(scene.routes)) {
      for (const point of route.samples) {
        expect(point.x).toBeGreaterThan(0);
        expect(point.x).toBeLessThan(ISO_VIEWBOX_WIDTH);
        expect(point.y).toBeGreaterThan(0);
        expect(point.y).toBeLessThan(ISO_VIEWBOX_HEIGHT);
      }
    }
  });

  it('projects station footprints as non-overlapping rhombi', () => {
    const stations = Object.values(scene.stations);
    const overlaps: string[] = [];

    for (let i = 0; i < stations.length; i += 1) {
      for (let j = i + 1; j < stations.length; j += 1) {
        if (convexPolygonsOverlap(stations[i]!.footprint, stations[j]!.footprint)) {
          overlaps.push(`${stations[i]!.nodeId} ↔ ${stations[j]!.nodeId}`);
        }
      }
    }

    expect(overlaps).toEqual([]);
  });

  it('keeps projected routes clear of uninvolved station footprints', () => {
    const violations: string[] = [];

    for (const route of Object.values(scene.routes)) {
      for (const sample of route.samples) {
        for (const station of Object.values(scene.stations)) {
          if (station.nodeId === route.from || station.nodeId === route.to) continue;
          if (pointInPolygon(sample, station.footprint)) {
            violations.push(
              `${route.routeId} crosses ${station.nodeId} at (${Math.round(sample.x)},${Math.round(sample.y)})`,
            );
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('keeps rails clear of the sidewalk plinth, not just the footprint', () => {
    const violations: string[] = [];
    const plinths = Object.values(layout.stations).map((station) => ({
      nodeId: station.nodeId,
      polygon: isoBox(
        station,
        station.halfWidth + 5,
        station.halfDepth + 5,
        0,
        0,
        scene.viewport,
        station.rotation,
      ).top,
    }));

    for (const route of Object.values(scene.routes)) {
      for (const sample of route.samples) {
        for (const plinth of plinths) {
          if (plinth.nodeId === route.from || plinth.nodeId === route.to) continue;
          if (pointInPolygon(sample, plinth.polygon)) {
            violations.push(`${route.routeId} clips the plinth of ${plinth.nodeId}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps floating station labels clear of other blocks and dock platforms', () => {
    const stations = Object.values(scene.stations);
    const violations: string[] = [];

    for (const station of stations) {
      const { x, y, width, height } = station.labelBox;
      const label = [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
      ];
      for (const other of stations) {
        if (other.nodeId === station.nodeId) continue;
        if (convexPolygonsOverlap(label, other.footprint, 0)) {
          violations.push(`label ${station.nodeId} overlaps block ${other.nodeId}`);
        }
        if (convexPolygonsOverlap(label, other.yard.polygon, 0)) {
          violations.push(`label ${station.nodeId} overlaps yard ${other.nodeId}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('reserves vertical space for the tallest city volumes', () => {
    for (const station of Object.values(scene.stations)) {
      const node = defaultWorkflow.nodes.find((item) => item.id === station.nodeId)!;
      const spec = buildingSpec(buildingKindFor(node));
      expect(station.labelBox.y + station.labelBox.height).toBeLessThan(station.center.y);
      expect(spec.height).toBeGreaterThan(20);
    }
    // The product tower keeps a sign above its ground plane (the placement pass
    // may move it sideways to dodge neighbours, never below the plot).
    const tower = scene.stations.production!;
    expect(tower.labelBox.y).toBeLessThan(tower.center.y - 20);
  });

  it('keeps the city readable with a fully built product tower', () => {
    const tall = cityScene(14);
    const tower = tall.stations.production!;
    const depot = tall.stations.depot!;
    expect(tower.labelBox.y).toBeLessThan(tower.center.y);
    // The landmark label is shifted left so a 14-floor tower does not collide with
    // the depot block behind it.
    expect(
      convexPolygonsOverlap(
        [
          { x: tower.labelBox.x, y: tower.labelBox.y },
          { x: tower.labelBox.x + tower.labelBox.width, y: tower.labelBox.y },
          {
            x: tower.labelBox.x + tower.labelBox.width,
            y: tower.labelBox.y + tower.labelBox.height,
          },
          { x: tower.labelBox.x, y: tower.labelBox.y + tower.labelBox.height },
        ],
        depot.footprint,
        0,
      ),
    ).toBe(false);
    for (const point of tower.footprint) {
      expect(point.x).toBeGreaterThan(0);
      expect(point.y).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(ISO_VIEWBOX_WIDTH);
      expect(point.y).toBeLessThan(ISO_VIEWBOX_HEIGHT);
    }
  });

  it('keeps background blocks and the plaza monument off plots and rails', () => {
    const violations: string[] = [];
    const viewport = scene.viewport;
    const project = (x: number, y: number, hw: number, hd: number) =>
      [
        { x: x - hw, y: y - hd },
        { x: x + hw, y: y - hd },
        { x: x + hw, y: y + hd },
        { x: x - hw, y: y + hd },
      ].map((point) => toScreen(point, viewport));

    for (const block of CITY_FILLERS) {
      const polygon = project(block.x, block.y, block.halfWidth, block.halfDepth);
      for (const station of Object.values(scene.stations)) {
        if (convexPolygonsOverlap(polygon, station.footprint, 0)) {
          violations.push(`filler ${block.x},${block.y} overlaps ${station.nodeId}`);
        }
        if (convexPolygonsOverlap(polygon, station.yard.polygon, 0)) {
          violations.push(`filler ${block.x},${block.y} overlaps yard of ${station.nodeId}`);
        }
      }
      for (const route of Object.values(scene.routes)) {
        if (route.samples.some((sample) => pointInPolygon(sample, polygon))) {
          violations.push(`route ${route.routeId} crosses filler ${block.x},${block.y}`);
        }
      }
    }

    const monument = project(
      CITY_PLAZA.x,
      CITY_PLAZA.y,
      CITY_PLAZA.monumentHalfWidth,
      CITY_PLAZA.monumentHalfWidth,
    );
    for (const route of Object.values(scene.routes)) {
      if (route.samples.some((sample) => pointInPolygon(sample, monument))) {
        violations.push(`route ${route.routeId} crosses the plaza monument`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('makes the product tower the dominant landmark', () => {
    const kinds = defaultWorkflow.nodes
      .filter((node) => node.id !== 'production')
      .map((node) => buildingSpec(buildingKindFor(node)).height);
    const average = kinds.reduce((sum, height) => sum + height, 0) / kinds.length;
    const tallest = Math.max(...kinds);
    const towerAtFive = actualTopHeight('product', 5) + 14; // + roof cap and antenna

    expect(towerAtFive).toBeGreaterThanOrEqual(average * 2.5);
    expect(towerAtFive).toBeGreaterThanOrEqual(tallest * 2.2);
    expect(actualTopHeight('product', 14)).toBeGreaterThan(actualTopHeight('product', 5) * 2.5);
  });

  it('keeps a fully built tower inside the frame', () => {
    const full = cityScene(14);
    const station = full.stations.production!;
    const top = toScreen(
      {
        x: station.world.x - station.halfWidth,
        y: station.world.y - station.halfDepth,
        z: actualTopHeight('product', 14) + 34,
      },
      full.viewport,
    );
    expect(top.y).toBeGreaterThan(4);
    expect(top.x).toBeGreaterThan(4);
    expect(top.x).toBeLessThan(ISO_VIEWBOX_WIDTH - 4);
    for (const point of station.footprint) {
      expect(point.x).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(ISO_VIEWBOX_WIDTH);
      expect(point.y).toBeGreaterThan(0);
      expect(point.y).toBeLessThan(ISO_VIEWBOX_HEIGHT);
    }
  });

  it('places the product plate clear of signs, plots and yards', () => {
    const tall = cityScene(5);
    const plate = tall.stations.production!.plate;
    expect(plate).toBeDefined();
    if (!plate) return;
    const rect = [
      { x: plate.x, y: plate.y },
      { x: plate.x + plate.width, y: plate.y },
      { x: plate.x + plate.width, y: plate.y + plate.height },
      { x: plate.x, y: plate.y + plate.height },
    ];
    for (const station of Object.values(tall.stations)) {
      for (const [name, box] of Object.entries({ label: station.labelBox, yard: station.yard.polygonBox })) {
        if (station.nodeId === 'production' && name === 'label') continue;
        const overlaps =
          plate.x < box.x + box.width &&
          plate.x + plate.width > box.x &&
          plate.y < box.y + box.height &&
          plate.y + plate.height > box.y;
        expect(overlaps).toBe(false);
      }
      expect(convexPolygonsOverlap(rect, station.footprint, 0)).toBe(false);
    }
  });

  it('places the dock platform in front of the station block, not on its roof', () => {
    for (const station of Object.values(scene.stations)) {
      const blockBottom = Math.max(...station.footprint.map((point) => point.y));
      const yardTop = Math.min(...station.yard.polygon.map((point) => point.y));
      expect(yardTop).toBeGreaterThanOrEqual(blockBottom - 6);
    }
  });
});
