import { memo } from 'react';
import { theme } from '../../config/theme';
import type { WorkflowNode } from '../../domain/workflow';
import { mixHex } from './color';
import {
  PRODUCT_BASE_HEIGHT,
  PRODUCT_FLOOR_HEIGHT,
  PRODUCT_TOWER_MAX_FLOORS,
  buildingKindFor,
  buildingSpec,
  boxTone,
  facePanel,
  faceWindows,
  litWindowMask,
  plotBox,
  poly,
  screenPoint,
} from './city';
import { type IsoBox, type IsoPoint, type IsoStation } from './isometric';

export interface BuildingProps {
  node: WorkflowNode;
  geometry: IsoStation;
  statusColor: string;
  /** 0–1 visual activity: drives lit windows and accents. */
  activity: number;
  floors: number;
  activeSite: boolean;
  reducedMotion?: boolean;
}

interface VolumeProps {
  box: IsoBox;
  top: string;
  left: string;
  right: string;
  edge: string;
  faces?: React.ReactNode;
  roof?: React.ReactNode;
  strokeWidth?: number;
}

function Volume({ box, top, left, right, edge, faces, roof, strokeWidth = 0.7 }: VolumeProps) {
  return (
    <g>
      <polygon points={poly(box.leftFace)} fill={left} stroke={edge} strokeWidth={strokeWidth} />
      <polygon points={poly(box.rightFace)} fill={right} stroke={edge} strokeWidth={strokeWidth} />
      {faces}
      <polygon points={poly(box.top)} fill={top} stroke={edge} strokeWidth={strokeWidth} />
      {roof}
    </g>
  );
}

interface WindowsProps {
  face: IsoPoint[];
  rows: number;
  columns: number;
  ratio: number;
  seed: string;
  litColor: string;
  glassColor: string;
  inset?: number;
  bottomInset?: number;
}

function Windows({
  face,
  rows,
  columns,
  ratio,
  seed,
  litColor,
  glassColor,
  inset = 0.26,
  bottomInset = 0.08,
}: WindowsProps) {
  const panels = faceWindows(face, { rows, columns, inset, bottomInset });
  const mask = litWindowMask(seed, panels.length, ratio);
  return (
    <g>
      {panels.map((panel, index) => (
        <polygon
          key={index}
          points={poly(panel)}
          fill={mask[index] ? litColor : glassColor}
          fillOpacity={mask[index] ? 0.82 : 0.55}
          stroke="#050c17"
          strokeWidth={0.35}
        />
      ))}
    </g>
  );
}

function Tree({ at, scale = 1 }: { at: IsoPoint; scale?: number }) {
  return (
    <g aria-hidden="true">
      <line
        x1={at.x}
        y1={at.y}
        x2={at.x}
        y2={at.y - 2.6 * scale}
        stroke="#2a3a2c"
        strokeWidth={0.9}
      />
      <circle cx={at.x} cy={at.y - 4.2 * scale} r={2.3 * scale} fill="#1c3a2a" />
      <circle
        cx={at.x}
        cy={at.y - 4.2 * scale}
        r={2.3 * scale}
        fill="none"
        stroke="#2f5a3d"
        strokeWidth={0.5}
      />
    </g>
  );
}

function Lamp({ at }: { at: IsoPoint }) {
  return (
    <g aria-hidden="true">
      <line x1={at.x} y1={at.y} x2={at.x} y2={at.y - 9} stroke="#2a3a52" strokeWidth={1} />
      <circle cx={at.x} cy={at.y - 9.6} r={1.5} fill={theme.warning} opacity={0.75} />
      <circle cx={at.x} cy={at.y - 9.6} r={3.4} fill={theme.warning} opacity={0.1} />
    </g>
  );
}

function containers(
  geometry: IsoStation,
  items: { dx: number; dy: number; stack: number; color: string }[],
) {
  return items.map((item, index) => {
    const layers = [];
    for (let layer = 0; layer < item.stack; layer += 1) {
      const box = plotBox(geometry, item.dx, item.dy, 5.4, 3.4, layer * 4.4, layer * 4.4 + 4);
      layers.push(
        <Volume
          key={layer}
          box={box}
          top={mixHex(item.color, '#ffffff', 0.16)}
          left={mixHex(item.color, '#000000', 0.26)}
          right={mixHex(item.color, '#000000', 0.46)}
          edge="#050c17"
          strokeWidth={0.5}
          faces={
            <line
              x1={box.rightFace[2]!.x}
              y1={box.rightFace[2]!.y - 1.4}
              x2={box.rightFace[3]!.x}
              y2={box.rightFace[3]!.y - 1.4}
              stroke="#050c17"
              strokeWidth={0.5}
              opacity={0.6}
            />
          }
        />,
      );
    }
    return <g key={index}>{layers}</g>;
  });
}

/** Static city architecture for one workflow node. */
function BuildingComponent({
  node,
  geometry,
  statusColor,
  activity,
  floors,
  activeSite,
  reducedMotion,
}: BuildingProps) {
  const kind = buildingKindFor(node);
  const spec = buildingSpec(kind);
  const tone = boxTone(spec.accent, activity > 0.05 ? 0.2 : 0.1);
  const glass = '#0a1728';
  const lit = mixHex(statusColor, '#ffffff', 0.22);
  const ratio = Math.max(0.12, Math.min(1, activity));
  const detail = mixHex(spec.accent, '#000000', 0.15);
  const roofDeck = mixHex(tone.top, spec.accent, 0.13);

  const common = { top: tone.top, left: tone.left, right: tone.right, edge: tone.edge };

  const renderKind = (): React.ReactNode => {
    switch (kind) {
      case 'warehouse': {
        const main = plotBox(geometry, 4, 2, 30, 19, 0, 17);
        const parapet = plotBox(geometry, 4, 2, 31, 20, 17, 20);
        return (
          <>
            <Volume
              {...common}
              box={main}
              faces={
                <>
                  <Windows
                    face={main.rightFace}
                    rows={1}
                    columns={3}
                    ratio={ratio}
                    seed={`${node.id}-wh`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.16}
                    bottomInset={0.04}
                  />
                  <Windows
                    face={main.leftFace}
                    rows={1}
                    columns={2}
                    ratio={ratio}
                    seed={`${node.id}-wh2`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.2}
                    bottomInset={0.05}
                  />
                </>
              }
            />
            <Volume
              box={parapet}
              top={roofDeck}
              left={mixHex(tone.left, '#000000', 0.12)}
              right={mixHex(tone.right, '#000000', 0.12)}
              edge={tone.edge}
              roof={
                <>
                  <polygon
                    points={poly(facePanel(parapet.top, 0.2, 0.5, 0.2, 0.55))}
                    fill={mixHex(spec.accent, '#000000', 0.35)}
                    opacity={0.8}
                  />
                  <circle
                    cx={parapet.top[0]!.x + 8}
                    cy={parapet.top[0]!.y + 5}
                    r={1.6}
                    fill={theme.warning}
                    opacity={0.7}
                  />
                </>
              }
            />
            {containers(geometry, [
              { dx: -30, dy: 4, stack: 2, color: mixHex(theme.warning, '#000000', 0.1) },
              { dx: -20, dy: 12, stack: 1, color: mixHex(theme.accent, '#000000', 0.15) },
              { dx: -30, dy: 14, stack: 1, color: mixHex(theme.queued, '#000000', 0.2) },
            ])}
          </>
        );
      }
      case 'studio': {
        const main = plotBox(geometry, 0, 0, 26, 17, 0, 14);
        const upper = plotBox(geometry, -3, -2, 17, 12, 14, 22);
        return (
          <>
            <Volume
              {...common}
              box={main}
              faces={
                <>
                  <Windows
                    face={main.rightFace}
                    rows={1}
                    columns={4}
                    ratio={ratio}
                    seed={`${node.id}-st`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.12}
                    bottomInset={0.22}
                  />
                  <Windows
                    face={main.leftFace}
                    rows={1}
                    columns={3}
                    ratio={ratio}
                    seed={`${node.id}-st2`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.16}
                    bottomInset={0.24}
                  />
                </>
              }
            />
            <Volume
              box={upper}
              top={roofDeck}
              left={tone.left}
              right={tone.right}
              edge={tone.edge}
              faces={
                <Windows
                  face={upper.rightFace}
                  rows={1}
                  columns={3}
                  ratio={ratio}
                  seed={`${node.id}-st3`}
                  litColor={lit}
                  glassColor={glass}
                  inset={0.2}
                  bottomInset={0.24}
                />
              }
              roof={
                <>
                  <line
                    x1={upper.top[0]!.x + 6}
                    y1={upper.top[0]!.y + 2}
                    x2={upper.top[0]!.x + 6}
                    y2={upper.top[0]!.y - 9}
                    stroke={detail}
                    strokeWidth={1}
                  />
                  <circle
                    cx={upper.top[0]!.x + 6}
                    cy={upper.top[0]!.y - 9}
                    r={1.4}
                    fill={statusColor}
                    opacity={0.8}
                  />
                  <rect
                    x={upper.top[2]!.x - 9}
                    y={upper.top[2]!.y - 5}
                    width={7}
                    height={3.4}
                    rx={0.8}
                    fill={mixHex(spec.accent, '#000000', 0.3)}
                  />
                </>
              }
            />
          </>
        );
      }
      case 'factory': {
        const main = plotBox(geometry, 0, 2, 32, 21, 0, 21);
        const chimneyA = plotBox(geometry, -16, -9, 3.2, 3.2, 0, 46);
        const chimneyB = plotBox(geometry, -7, -13, 2.6, 2.6, 0, 38);
        return (
          <>
            <Volume
              {...common}
              box={main}
              faces={
                <>
                  <Windows
                    face={main.rightFace}
                    rows={1}
                    columns={4}
                    ratio={ratio}
                    seed={`${node.id}-fa`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.2}
                    bottomInset={0.34}
                  />
                  <Windows
                    face={main.leftFace}
                    rows={1}
                    columns={3}
                    ratio={ratio}
                    seed={`${node.id}-fa2`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.22}
                    bottomInset={0.32}
                  />
                  <polygon
                    points={poly(facePanel(main.rightFace, 0.3, 0.7, 0.02, 0.38))}
                    fill="#050c17"
                    fillOpacity={0.75}
                  />
                </>
              }
            />
            {[-22, -8, 6].map((dx) => {
              const saw = plotBox(geometry, dx, 2, 7, 20, 21, 27);
              return (
                <Volume
                  key={dx}
                  box={saw}
                  top={mixHex(spec.accent, '#000000', 0.1)}
                  left={mixHex(tone.left, '#ffffff', 0.04)}
                  right={mixHex(tone.right, '#000000', 0.05)}
                  edge={tone.edge}
                  roof={
                    <line
                      x1={saw.top[0]!.x}
                      y1={saw.top[0]!.y}
                      x2={saw.top[2]!.x}
                      y2={saw.top[2]!.y}
                      stroke={mixHex(spec.accent, '#ffffff', 0.25)}
                      strokeWidth={0.6}
                      opacity={0.5}
                    />
                  }
                />
              );
            })}
            {[chimneyA, chimneyB].map((chimney, index) => (
              <Volume
                key={index}
                box={chimney}
                top={index === 0 ? '#7d8b9e' : '#68758a'}
                left={mixHex('#5d6b7d', '#000000', 0.3)}
                right={mixHex('#5d6b7d', '#000000', 0.5)}
                edge="#25324a"
                roof={
                  <ellipse
                    cx={chimney.top[0]!.x + 4}
                    cy={chimney.top[0]!.y + 5}
                    rx={2}
                    ry={1.2}
                    fill="#050c17"
                  />
                }
              />
            ))}
          </>
        );
      }
      case 'lab': {
        const main = plotBox(geometry, 2, 0, 24, 17, 0, 31);
        const annex = plotBox(geometry, -24, 12, 11, 8, 0, 12);
        return (
          <>
            <Volume
              {...common}
              box={main}
              faces={
                <>
                  <Windows
                    face={main.rightFace}
                    rows={4}
                    columns={3}
                    ratio={ratio}
                    seed={`${node.id}-lab`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.12}
                    bottomInset={0.08}
                  />
                  <Windows
                    face={main.leftFace}
                    rows={4}
                    columns={2}
                    ratio={ratio}
                    seed={`${node.id}-lab2`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.14}
                    bottomInset={0.1}
                  />
                </>
              }
              roof={
                <>
                  {[0, 1].map((index) => (
                    <rect
                      key={index}
                      x={main.top[2]!.x - 14 + index * 8}
                      y={main.top[2]!.y - 6}
                      width={6}
                      height={3.4}
                      rx={0.8}
                      fill="#3c4c63"
                    />
                  ))}
                </>
              }
            />
            <Volume
              box={annex}
              top={roofDeck}
              left={tone.left}
              right={tone.right}
              edge={tone.edge}
              faces={
                <Windows
                  face={annex.rightFace}
                  rows={1}
                  columns={2}
                  ratio={ratio}
                  seed={`${node.id}-lab3`}
                  litColor={lit}
                  glassColor={glass}
                  inset={0.2}
                  bottomInset={0.3}
                />
              }
            />
          </>
        );
      }
      case 'vault': {
        const base = plotBox(geometry, 0, -2, 27, 18, 0, 15);
        const wallFront = plotBox(geometry, 0, 22, 31, 2.4, 0, 9);
        const wallLeft = plotBox(geometry, -31, 0, 2.4, 22, 0, 9);
        const wallRight = plotBox(geometry, 31, 0, 2.4, 22, 0, 9);
        const tower = plotBox(geometry, 30, -14, 4.4, 4.4, 0, 38);
        const cab = plotBox(geometry, 30, -14, 6.6, 6.6, 38, 44);
        return (
          <>
            <Volume
              {...common}
              box={base}
              faces={
                <>
                  <Windows
                    face={base.rightFace}
                    rows={1}
                    columns={2}
                    ratio={ratio * 0.6}
                    seed={`${node.id}-v`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.28}
                    bottomInset={0.3}
                  />
                  <polygon
                    points={poly(facePanel(base.rightFace, 0.32, 0.68, 0.02, 0.52))}
                    fill="#050c17"
                    fillOpacity={0.8}
                  />
                </>
              }
              roof={
                <line
                  x1={base.top[1]!.x}
                  y1={base.top[1]!.y}
                  x2={base.top[2]!.x}
                  y2={base.top[2]!.y}
                  stroke={theme.danger}
                  strokeWidth={1.4}
                  opacity={0.5}
                />
              }
            />
            {[wallFront, wallLeft, wallRight].map((wall, index) => (
              <Volume
                key={index}
                box={wall}
                top={mixHex('#2a3444', spec.accent, 0.16)}
                left={mixHex('#202a38', '#000000', 0.2)}
                right={mixHex('#18212d', '#000000', 0.25)}
                edge="#101a28"
              />
            ))}
            {[tower, cab].map((box, index) => (
              <Volume
                key={index}
                box={box}
                top={index === 0 ? '#3a4759' : '#4b5a70'}
                left={mixHex('#2f3b4c', '#000000', 0.2)}
                right={mixHex('#222c3a', '#000000', 0.28)}
                edge="#101a28"
                roof={
                  index === 1 ? (
                    <circle
                      cx={box.top[0]!.x + 6}
                      cy={box.top[0]!.y + 6}
                      r={1.8}
                      fill={theme.danger}
                      opacity={0.8}
                    />
                  ) : undefined
                }
              />
            ))}
          </>
        );
      }
      case 'office': {
        const podium = plotBox(geometry, 0, 2, 24, 16, 0, 12);
        const towerBlock = plotBox(geometry, -2, -2, 16, 12, 12, 58);
        return (
          <>
            <Volume
              {...common}
              box={podium}
              faces={
                <Windows
                  face={podium.rightFace}
                  rows={2}
                  columns={4}
                  ratio={ratio}
                  seed={`${node.id}-off`}
                  litColor={lit}
                  glassColor={glass}
                  inset={0.2}
                />
              }
            />
            <Volume
              box={towerBlock}
              top={mixHex(tone.top, '#ffffff', 0.04)}
              left={tone.left}
              right={tone.right}
              edge={tone.edge}
              faces={
                <>
                  <Windows
                    face={towerBlock.rightFace}
                    rows={6}
                    columns={3}
                    ratio={ratio}
                    seed={`${node.id}-tower`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.18}
                    bottomInset={0.04}
                  />
                  <Windows
                    face={towerBlock.leftFace}
                    rows={6}
                    columns={2}
                    ratio={ratio * 0.8}
                    seed={`${node.id}-tower2`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.2}
                    bottomInset={0.04}
                  />
                </>
              }
              roof={
                <>
                  <line
                    x1={towerBlock.top[0]!.x + 10}
                    y1={towerBlock.top[0]!.y + 6}
                    x2={towerBlock.top[0]!.x + 10}
                    y2={towerBlock.top[0]!.y - 12}
                    stroke="#4a5c74"
                    strokeWidth={1}
                  />
                  <circle
                    cx={towerBlock.top[0]!.x + 10}
                    cy={towerBlock.top[0]!.y - 12}
                    r={1.6}
                    fill={theme.danger}
                    opacity={0.8}
                  />
                </>
              }
            />
          </>
        );
      }
      case 'civic': {
        const main = plotBox(geometry, 0, -4, 27, 17, 0, 18);
        const roof = plotBox(geometry, 0, -4, 29, 18, 18, 23);
        const plaza = plotBox(geometry, 0, 24, 30, 12, 0, 0.6);
        return (
          <>
            <polygon
              points={poly(plaza.top)}
              fill={mixHex('#101c2c', spec.accent, 0.12)}
              stroke={mixHex('#1b2a3e', spec.accent, 0.2)}
              strokeWidth={0.6}
            />
            <Volume
              {...common}
              box={main}
              faces={
                <>
                  <Windows
                    face={main.rightFace}
                    rows={2}
                    columns={3}
                    ratio={ratio}
                    seed={`${node.id}-civ`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.24}
                    bottomInset={0.14}
                  />
                </>
              }
            />
            {[0, 1, 2, 3].map((index) => {
              const column = plotBox(geometry, -19 + index * 12.5, 17, 2.1, 2.1, 0, 14);
              return (
                <Volume
                  key={`col-${index}`}
                  box={column}
                  top={mixHex('#e6edf7', '#000000', 0.3)}
                  left="#7c8ba0"
                  right="#63718a"
                  edge="#1a2636"
                  strokeWidth={0.4}
                />
              );
            })}
            <Volume
              box={roof}
              top={mixHex(spec.accent, '#000000', 0.32)}
              left={mixHex(spec.accent, '#000000', 0.55)}
              right={mixHex(spec.accent, '#000000', 0.68)}
              edge="#0f2230"
              roof={
                <circle
                  cx={roof.top[0]!.x + 14}
                  cy={roof.top[0]!.y + 9}
                  r={2}
                  fill={theme.success}
                  opacity={0.55}
                />
              }
            />
            <g aria-hidden="true">
              <line
                x1={screenPoint(geometry, 18, -22, 20).x}
                y1={screenPoint(geometry, 18, -22, 20).y}
                x2={screenPoint(geometry, 18, -22, 40).x}
                y2={screenPoint(geometry, 18, -22, 40).y}
                stroke="#54657e"
                strokeWidth={1}
              />
              <polygon
                points={poly([
                  screenPoint(geometry, 18, -22, 40),
                  screenPoint(geometry, 18, -22, 37),
                  screenPoint(geometry, 24, -22, 38.5),
                ])}
                fill={theme.success}
                opacity={0.85}
              />
            </g>
          </>
        );
      }
      case 'logistics': {
        const main = plotBox(geometry, 0, -2, 32, 20, 0, 18);
        const canopy = plotBox(geometry, 0, 15, 33, 7, 14, 16);
        const craneMast = plotBox(geometry, 30, 14, 2.6, 2.6, 0, 30);
        return (
          <>
            <Volume
              {...common}
              box={main}
              faces={
                <>
                  <Windows
                    face={main.rightFace}
                    rows={1}
                    columns={3}
                    ratio={ratio}
                    seed={`${node.id}-log`}
                    litColor={lit}
                    glassColor={glass}
                    inset={0.12}
                    bottomInset={0.36}
                  />
                  <polygon
                    points={poly(facePanel(main.rightFace, 0.3, 0.66, 0.03, 0.62))}
                    fill="#050c17"
                    fillOpacity={0.8}
                  />
                </>
              }
              roof={
                <>
                  {[0, 1, 2].map((index) => (
                    <rect
                      key={index}
                      x={main.top[2]!.x - 20 + index * 12}
                      y={main.top[2]!.y - 7}
                      width={7}
                      height={3.6}
                      rx={0.9}
                      fill="#3a4a61"
                    />
                  ))}
                </>
              }
            />
            <Volume
              box={canopy}
              top={mixHex(tone.top, spec.accent, 0.3)}
              left={mixHex(tone.left, '#000000', 0.1)}
              right={mixHex(tone.right, '#000000', 0.15)}
              edge={tone.edge}
            />
            <Volume
              box={craneMast}
              top="#3f4d62"
              left="#2b3748"
              right="#222c3a"
              edge="#101a28"
              roof={
                <g aria-hidden="true">
                  <line
                    x1={craneMast.top[0]!.x + 5}
                    y1={craneMast.top[0]!.y + 6}
                    x2={craneMast.top[0]!.x - 22}
                    y2={craneMast.top[0]!.y - 12}
                    stroke="#6b7d96"
                    strokeWidth={1.4}
                  />
                  <line
                    x1={craneMast.top[0]!.x + 5}
                    y1={craneMast.top[0]!.y + 6}
                    x2={craneMast.top[0]!.x - 14}
                    y2={craneMast.top[0]!.y - 20}
                    stroke="#3b4a60"
                    strokeWidth={1}
                    strokeDasharray="2 2"
                  />
                </g>
              }
            />
          </>
        );
      }
      case 'product':
        return null;
    }
  };

  const kindNode =
    kind === 'product'
      ? renderProductTower(geometry, floors, activeSite, reducedMotion, statusColor)
      : renderKind();

  return (
    <g aria-hidden="true">
      <GroundPlate geometry={geometry} accent={spec.accent} />
      {kindNode}
    </g>
  );
}

function GroundPlate({ geometry, accent }: { geometry: IsoStation; accent: string }) {
  const hw = geometry.halfWidth;
  const hd = geometry.halfDepth;
  const walk = plotBox(geometry, 0, 0, hw + 3, hd + 3, 0, 0.45);
  const street = plotBox(geometry, 0, hd + 13, hw + 10, 5, 0, 0.35);
  const south = screenPoint(geometry, 0, hd + 6, 0);

  return (
    <g>
      <ellipse
        cx={geometry.center.x + 4}
        cy={geometry.center.y + 6}
        rx={geometry.baseRx * 0.96}
        ry={geometry.baseRy * 0.8}
        fill="#000000"
        opacity={0.32}
      />
      <polygon
        points={poly(street.top)}
        fill="#0a1320"
        stroke="#16233a"
        strokeWidth={0.6}
        opacity={0.9}
      />
      <polygon
        points={poly(walk.top)}
        fill={mixHex('#101b2c', accent, 0.08)}
        stroke={mixHex('#1c2a42', accent, 0.22)}
        strokeWidth={0.8}
      />
      <Tree at={screenPoint(geometry, hw - 4, -hd + 4, 0)} />
      <Tree at={screenPoint(geometry, -hw + 6, -hd + 6, 0)} scale={0.85} />
      <Lamp at={screenPoint(geometry, hw - 5, hd + 5, 0)} />
      <line
        x1={south.x - 9}
        y1={south.y}
        x2={south.x + 9}
        y2={south.y}
        stroke="#1b2940"
        strokeWidth={1}
        opacity={0.6}
      />
    </g>
  );
}

/**
 * The product tower: one floor per completed release, capped at 14. Scaffolding
 * and crane intensity follow real activity (`deploy`/`production` in flight).
 */
function renderProductTower(
  geometry: IsoStation,
  floors: number,
  activeSite: boolean,
  reducedMotion: boolean | undefined,
  statusColor: string,
): React.ReactNode {
  const clamped = Math.min(PRODUCT_TOWER_MAX_FLOORS, Math.max(0, floors));
  const foundation = plotBox(geometry, 0, 0, 21, 16, 0, PRODUCT_BASE_HEIGHT);
  const builtTop = PRODUCT_BASE_HEIGHT + clamped * PRODUCT_FLOOR_HEIGHT;
  const constructing = activeSite || clamped < PRODUCT_TOWER_MAX_FLOORS;
  const mastTop = builtTop + (constructing ? 22 : 0);
  const scaffoldColor = activeSite ? theme.warning : '#54657e';
  const floorSize = (index: number) => {
    const step = Math.floor(index / 4);
    return { halfWidth: 14 - step * 1.7, halfDepth: 10.5 - step * 1.2 };
  };

  return (
    <>
      <Volume
        box={foundation}
        top={mixHex('#2a3547', '#ffffff', 0.06)}
        left="#1d2735"
        right="#161f2b"
        edge="#0b1421"
      />

      {Array.from({ length: clamped }, (_, index) => {
        const z0 = PRODUCT_BASE_HEIGHT + index * PRODUCT_FLOOR_HEIGHT;
        const { halfWidth, halfDepth } = floorSize(index);
        const box = plotBox(geometry, 0, 0, halfWidth, halfDepth, z0, z0 + PRODUCT_FLOOR_HEIGHT - 1.4);
        const slab = plotBox(
          geometry,
          0,
          0,
          halfWidth + 0.8,
          halfDepth + 0.8,
          z0 + PRODUCT_FLOOR_HEIGHT - 1.9,
          z0 + PRODUCT_FLOOR_HEIGHT - 0.7,
        );
        const isNewest = index === clamped - 1 && !reducedMotion;
        const floorTop = mixHex('#243349', '#ffffff', isNewest ? 0.14 : 0.06);
        return (
          <g key={index} className={isNewest ? 'ft-floor-rise' : undefined}>
            <Volume
              box={box}
              top={floorTop}
              left="#18222f"
              right="#121a26"
              edge="#0a1220"
              strokeWidth={0.55}
              faces={
                <>
                  <Windows
                    face={box.rightFace}
                    rows={1}
                    columns={3}
                    ratio={0.8}
                    seed={`floor-${index}`}
                    litColor={mixHex(statusColor, '#ffffff', 0.28)}
                    glassColor="#08111d"
                    inset={0.18}
                    bottomInset={0.2}
                  />
                  <Windows
                    face={box.leftFace}
                    rows={1}
                    columns={2}
                    ratio={0.55}
                    seed={`floor-l-${index}`}
                    litColor={mixHex(statusColor, '#ffffff', 0.2)}
                    glassColor="#08111d"
                    inset={0.2}
                    bottomInset={0.2}
                  />
                </>
              }
            />
            {/* cornice band: makes the floor count legible */}
            <Volume
              box={slab}
              top="#2b3a50"
              left="#0e1725"
              right="#0a121d"
              edge="#060d18"
              strokeWidth={0.4}
            />
          </g>
        );
      })}

      {clamped > 0 && (
        <Volume
          box={plotBox(geometry, 0, 0, floorSize(clamped - 1).halfWidth + 1.2, floorSize(clamped - 1).halfDepth + 1.2, builtTop, builtTop + 1.8)}
          top={mixHex('#4a5c74', statusColor, 0.25)}
          left="#1b2634"
          right="#141d29"
          edge="#080f1a"
          strokeWidth={0.5}
          roof={
            <line
              x1={screenPoint(geometry, -6, -4, builtTop + 1.8).x}
              y1={screenPoint(geometry, -6, -4, builtTop + 1.8).y}
              x2={screenPoint(geometry, -6, -4, builtTop + 8).x}
              y2={screenPoint(geometry, -6, -4, builtTop + 8).y}
              stroke="#8094ae"
              strokeWidth={0.9}
            />
          }
        />
      )}

      {constructing && (
        <>
          {/* scaffolding on the exposed face */}
          <g stroke={scaffoldColor} strokeWidth={0.8} opacity={activeSite ? 0.8 : 0.4}>
            {[0, 1, 2, 3].map((row) => {
              const z = PRODUCT_BASE_HEIGHT + row * PRODUCT_FLOOR_HEIGHT * 1.5;
              if (z > builtTop + 2) return null;
              const left = screenPoint(geometry, 14.5, 11, z);
              const right = screenPoint(geometry, 14.5, -11, z);
              return <line key={`h-${row}`} x1={left.x} y1={left.y} x2={right.x} y2={right.y} />;
            })}
            {[-11, 0, 11].map((dy) => {
              const bottom = screenPoint(geometry, 14.5, dy, PRODUCT_BASE_HEIGHT);
              const top = screenPoint(geometry, 14.5, dy, builtTop + 4);
              return <line key={`v-${dy}`} x1={bottom.x} y1={bottom.y} x2={top.x} y2={top.y} />;
            })}
          </g>
          <Volume
            box={plotBox(geometry, -27, 10, 2.4, 2.4, 0, mastTop)}
            top="#3f4d62"
            left="#2b3748"
            right="#222c3a"
            edge="#101a28"
            roof={
              <g aria-hidden="true">
                <line
                  x1={screenPoint(geometry, -27, 10, mastTop).x}
                  y1={screenPoint(geometry, -27, 10, mastTop).y}
                  x2={screenPoint(geometry, -27, 10, mastTop).x + 34}
                  y2={screenPoint(geometry, -27, 10, mastTop).y - 10}
                  stroke="#7b8da6"
                  strokeWidth={1.6}
                />
                <line
                  x1={screenPoint(geometry, -27, 10, mastTop).x}
                  y1={screenPoint(geometry, -27, 10, mastTop).y}
                  x2={screenPoint(geometry, -27, 10, mastTop).x - 12}
                  y2={screenPoint(geometry, -27, 10, mastTop).y + 10}
                  stroke="#5b6c84"
                  strokeWidth={1.4}
                />
                <line
                  x1={screenPoint(geometry, -27, 10, mastTop).x + 30}
                  y1={screenPoint(geometry, -27, 10, mastTop).y - 8}
                  x2={screenPoint(geometry, -27, 10, mastTop).x + 30}
                  y2={
                    screenPoint(geometry, -27, 10, mastTop).y + (activeSite ? 18 : 6)
                  }
                  stroke={activeSite ? theme.warning : '#5b6c84'}
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                <rect
                  x={screenPoint(geometry, -27, 10, mastTop).x + 27}
                  y={screenPoint(geometry, -27, 10, mastTop).y + (activeSite ? 18 : 6)}
                  width={6}
                  height={3}
                  rx={0.8}
                  fill={activeSite ? theme.warning : '#6b7d96'}
                />
              </g>
            }
          />
        </>
      )}

      {clamped === 0 && (
        <g>
          <polygon
            points={poly([
              screenPoint(geometry, -13, -10, PRODUCT_BASE_HEIGHT),
              screenPoint(geometry, 13, -10, PRODUCT_BASE_HEIGHT),
              screenPoint(geometry, 13, 10, PRODUCT_BASE_HEIGHT),
              screenPoint(geometry, -13, 10, PRODUCT_BASE_HEIGHT),
            ])}
            fill="none"
            stroke={activeSite ? theme.warning : '#4a5c74'}
            strokeWidth={0.9}
            strokeDasharray="3 3"
            opacity={0.8}
          />
          <text
            x={geometry.center.x}
            y={geometry.center.y - 16}
            textAnchor="middle"
            fontSize={6.6}
            fill={theme.textMuted}
            style={{ letterSpacing: '0.12em' }}
          >
            SITE CLEARED
          </text>
        </g>
      )}

      {/* plate anchored to the foundation base, not floating */}
      <g>
        <polygon
          points={poly([
            { x: foundation.rightFace[2]!.x - 30, y: foundation.rightFace[2]!.y + 2 },
            { x: foundation.rightFace[2]!.x + 26, y: foundation.rightFace[2]!.y + 2 },
            { x: foundation.rightFace[2]!.x + 26, y: foundation.rightFace[2]!.y + 12 },
            { x: foundation.rightFace[2]!.x - 30, y: foundation.rightFace[2]!.y + 12 },
          ])}
          fill="#050c17"
          opacity={0.92}
          stroke={mixHex(theme.border, statusColor, 0.45)}
          strokeWidth={0.6}
        />
        <text
          x={foundation.rightFace[2]!.x - 2}
          y={foundation.rightFace[2]!.y + 9}
          textAnchor="middle"
          fontSize={6.2}
          fontWeight={700}
          fill={mixHex(statusColor, '#ffffff', 0.3)}
          style={{ letterSpacing: '0.12em' }}
        >
          PRODUCT · {clamped} {clamped === 1 ? 'RELEASE' : 'RELEASES'}
        </text>
      </g>
    </>
  );
}

export const Building = memo(BuildingComponent);
