import { Suspense, memo, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Instance, Instances, OrbitControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { ACESFilmicToneMapping, CanvasTexture, RepeatWrapping, Vector3 } from 'three';
import { theme } from '../../config/theme';
import type { WorkflowRendererProps } from '../types';
import { CITY_FILLERS, CITY_PLAZA } from '../railroad/city';
import { mixHex } from '../railroad/color';
import { District } from './Buildings';
import { Track3D } from './Track3D';
import { Train3D, YardCargo } from './Train3D';
import {
  activeConstruction,
  buildCity3DModel,
  cameraFraming,
  trainPlacements,
  towerFloors,
  type City3DModel,
  type Station3D,
} from './model';

const SKYLINE = Array.from({ length: 26 }, (_, index) => {
  const angle = (index / 26) * Math.PI * 2;
  const radius = 620 + (index % 3) * 70;
  return {
    x: Math.cos(angle) * radius,
    z: Math.sin(angle) * radius,
    width: 34 + (index % 5) * 12,
    height: 40 + ((index * 37) % 90),
  };
});

function useGridTexture(): CanvasTexture | null {
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.fillStyle = '#070d16';
    context.fillRect(0, 0, 256, 256);
    context.strokeStyle = '#101c2c';
    context.lineWidth = 2;
    context.strokeRect(0, 0, 256, 256);
    context.strokeStyle = '#0c1725';
    context.lineWidth = 1;
    for (let step = 32; step < 256; step += 32) {
      context.beginPath();
      context.moveTo(step, 0);
      context.lineTo(step, 256);
      context.moveTo(0, step);
      context.lineTo(256, step);
      context.stroke();
    }
    const next = new CanvasTexture(canvas);
    next.wrapS = RepeatWrapping;
    next.wrapT = RepeatWrapping;
    next.repeat.set(48, 48);
    next.anisotropy = 4;
    setTexture(next);
    return () => next.dispose();
  }, []);
  return texture;
}

function Lights({ reducedMotion }: { reducedMotion?: boolean }) {
  return (
    <>
      <hemisphereLight args={['#4a6f95', '#05080f', 1.6]} />
      <directionalLight
        castShadow
        position={[320, 460, 260]}
        intensity={3.1}
        color="#dceaff"
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-560}
        shadow-camera-right={560}
        shadow-camera-top={560}
        shadow-camera-bottom={-560}
        shadow-camera-near={10}
        shadow-camera-far={1400}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
      />
      <directionalLight position={[-260, 220, -300]} intensity={0.45} color="#4a6a8a" />
      {!reducedMotion && <pointLight position={[0, 180, 120]} intensity={0.35} color="#22d3ee" />}
    </>
  );
}

const Ground = memo(function Ground({ model }: { model: City3DModel }) {
  const texture = useGridTexture();
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2600, 2600]} />
        <meshStandardMaterial map={texture} color="#0a1420" roughness={1} metalness={0} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, side * 250]}>
          <planeGeometry args={[1200, 16]} />
          <meshStandardMaterial color="#0d1826" roughness={1} />
        </mesh>
      ))}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[CITY_PLAZA.x - model.offset.x, 0.08, CITY_PLAZA.y - model.offset.z]}
      >
        <planeGeometry args={[CITY_PLAZA.halfWidth * 2, CITY_PLAZA.halfDepth * 2]} />
        <meshStandardMaterial color="#0f1c2b" roughness={0.95} />
      </mesh>
      <mesh castShadow position={[CITY_PLAZA.x - model.offset.x, 9, CITY_PLAZA.y - model.offset.z]}>
        <boxGeometry args={[4, 18, 4]} />
        <meshStandardMaterial color="#2c3b50" roughness={0.8} flatShading />
      </mesh>
    </>
  );
});

const Fillers = memo(function Fillers({ model }: { model: City3DModel }) {
  return (
    <group>
      <Instances limit={40} range={CITY_FILLERS.length}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#0c1626" roughness={1} />
        {CITY_FILLERS.map((block, index) => (
          <Instance
            key={index}
            position={[block.x - model.offset.x, block.height / 2, block.y - model.offset.z]}
            scale={[block.halfWidth * 2, block.height, block.halfDepth * 2]}
          />
        ))}
      </Instances>
      <Instances limit={40} range={SKYLINE.length}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#081120" roughness={1} />
        {SKYLINE.map((block, index) => (
          <Instance
            key={index}
            position={[block.x, block.height / 2, block.z]}
            scale={[block.width, block.height, block.width * 0.7]}
          />
        ))}
      </Instances>
    </group>
  );
});

function CameraRig({
  bounds,
  fov,
  zoom,
  reducedMotion,
}: {
  bounds: City3DModel['bounds'];
  fov: number;
  zoom: number;
  reducedMotion?: boolean;
}) {
  const { camera, size } = useThree();
  const target = useMemo(() => new Vector3(0, 6, 0), []);
  const framing = useMemo(
    () =>
      cameraFraming(
        bounds.maxX - bounds.minX,
        bounds.maxZ - bounds.minZ,
        Math.max(0.55, size.width / Math.max(1, size.height)),
        fov,
      ),
    [bounds, fov, size.height, size.width],
  );

  useEffect(() => {
    const direction = camera.position.clone().sub(target);
    if (direction.lengthSq() < 1) direction.set(0, 1, 1);
    direction.normalize();
    const next = Math.max(160, framing.distance / Math.max(1, zoom));
    camera.position.copy(target).addScaledVector(direction, next);
    camera.lookAt(target);
  }, [camera, framing, target, zoom, reducedMotion]);
  return null;
}

const labelStyle = (color: string, strong: boolean): Partial<CSSStyleDeclaration> => ({
  position: 'absolute',
  left: '0',
  top: '0',
  padding: strong ? '3px 8px' : '2px 6px',
  borderRadius: '4px',
  font: `${strong ? 700 : 600} ${strong ? 12 : 11}px ui-sans-serif, system-ui, sans-serif`,
  letterSpacing: '0.04em',
  color,
  background: 'rgba(5,12,23,0.9)',
  border: `1px solid ${color}${strong ? '' : '66'}`,
  whiteSpace: 'nowrap',
  boxShadow: strong ? `0 0 10px ${color}55` : 'none',
  transformOrigin: 'center',
  pointerEvents: 'none',
  willChange: 'transform',
});

/**
 * Imperative DOM label layer. Projects 3D anchors to CSS pixels each frame
 * instead of mounting React portals, so labels never race React unmounts and
 * cost no reconciliation.
 */
function LabelProjector({
  model,
  placements,
  selectedId,
  plate,
  container,
}: {
  model: City3DModel;
  placements: ReturnType<typeof trainPlacements>;
  selectedId?: string;
  plate: { text: string; color: string };
  container: React.RefObject<HTMLDivElement | null>;
}) {
  const { camera, size } = useThree();
  const elements = useRef(new Map<string, HTMLDivElement>());
  const plateElement = useRef<HTMLDivElement | null>(null);
  const vector = useMemo(() => new Vector3(), []);

  useEffect(() => {
    const nodes = elements.current;
    const plateNode = plateElement;
    return () => {
      nodes.forEach((element) => element.remove());
      nodes.clear();
      plateNode.current?.remove();
    };
  }, []);

  useFrame(() => {
    const root = container.current;
    if (!root) return;
    const seen = new Set<string>();
    const width = size.width;
    const height = size.height;

    for (const placement of placements) {
      const selected = selectedId === placement.execution.id;
      const visible = selected || placement.showLabel;
      if (!visible) continue;
      seen.add(placement.execution.id);
      let element = elements.current.get(placement.execution.id);
      if (!element) {
        element = document.createElement('div');
        root.appendChild(element);
        elements.current.set(placement.execution.id, element);
      }
      const color = statusColor(placement.execution.status);
      Object.assign(element.style, labelStyle(color, selected));
      element.textContent = placement.execution.id;
      vector.set(placement.position.x, placement.position.y + 8.5, placement.position.z).project(camera);
      const x = (vector.x * 0.5 + 0.5) * width;
      const y = (-vector.y * 0.5 + 0.5) * height;
      element.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      element.style.display = vector.z > 1 ? 'none' : 'block';
    }

    for (const [id, element] of elements.current) {
      if (!seen.has(id)) {
        element.remove();
        elements.current.delete(id);
      }
    }

    // product plate anchored near the tower base
    const production = model.stations.find((station) => station.nodeId === 'production');
    if (production) {
      if (!plateElement.current) {
        plateElement.current = document.createElement('div');
        root.appendChild(plateElement.current);
      }
      const element = plateElement.current;
      Object.assign(element.style, {
        ...labelStyle(plate.color, false),
        fontSize: '10px',
        letterSpacing: '0.08em',
      });
      element.textContent = plate.text;
      vector.set(production.position.x - 28, 18, production.position.z + 20).project(camera);
      const x = (vector.x * 0.5 + 0.5) * width;
      const y = (-vector.y * 0.5 + 0.5) * height;
      element.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      element.style.display = vector.z > 1 ? 'none' : 'block';
    }
  });

  return null;
}

function Scene({
  model,
  props,
  placements,
  floors,
  active,
}: {
  model: City3DModel;
  props: WorkflowRendererProps;
  placements: ReturnType<typeof trainPlacements>;
  floors: number;
  active: boolean;
}) {
  const { workflow, executions, selectedExecutionId, onExecutionSelect, onNodeSelect, reducedMotion } = props;

  const statusFor = (station: Station3D) => {
    const node = workflow.nodes.find((item) => item.id === station.nodeId);
    if (!node) return theme.inactive;
    const states = executions.map((execution) => execution.stageStates[node.id]?.status);
    if (states.includes('running')) return theme.accent;
    if (states.includes('waiting')) return theme.warning;
    if (states.includes('failed')) return theme.danger;
    if (states.includes('passed')) return theme.success;
    return theme.inactive;
  };

  const activityFor = (station: Station3D) => {
    let activity = 0;
    for (const execution of executions) {
      const state = execution.stageStates[station.nodeId];
      if (state?.status === 'running') activity += 1;
      else if (state?.status === 'waiting') activity += 0.6;
      else if (state?.status === 'passed') activity += 0.25;
    }
    return Math.min(1, activity);
  };

  // Static city: rebuilt only when the workflow or execution states change,
  // never on the simulation clock tick.
  const staticScene = useMemo(() => {
    return (
      <>
        <Ground model={model} />
        <Fillers model={model} />
        {model.routes.map((route) => {
          const activeRoute = executions.some(
            (execution) => execution.transition?.routeId === route.routeId,
          );
          return <Track3D key={route.routeId} route={route} active={activeRoute} />;
        })}
        {model.stations.map((station) => {
          const node = workflow.nodes.find((item) => item.id === station.nodeId);
          if (!node) return null;
          const statusColor = statusFor(station);
          const isProduction = station.nodeId === 'production';
          const parked = placements.filter(
            (placement) =>
              placement.docked && placement.execution.currentStageId === station.nodeId,
          );
          return (
            <group key={station.nodeId}>
              <District
                node={node}
                station={station}
                statusColor={statusColor}
                activity={activityFor(station)}
                floors={isProduction ? floors : 0}
                activeSite={isProduction && active}
                selected={false}
                onSelect={onNodeSelect}
              />
              {parked.length === 0 && <YardCargo position={station.yard} seed={`${station.nodeId}-cargo`} />}
            </group>
          );
        })}
      </>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, workflow, executions, floors, active, onNodeSelect]);

  return (
    <>
      <Lights reducedMotion={reducedMotion} />
      {staticScene}
      {placements.map((placement) => {
        const selected = selectedExecutionId === placement.execution.id;
        return (
          <group key={placement.execution.id}>
            <Train3D placement={placement} selected={selected} onSelect={onExecutionSelect} />
          </group>
        );
      })}
    </>
  );
}

function statusColor(status: string): string {
  switch (status) {
    case 'completed':
      return theme.success;
    case 'failed':
      return theme.danger;
    case 'waiting':
    case 'retrying':
      return theme.warning;
    case 'queued':
      return theme.queued;
    case 'blocked':
    case 'cancelled':
      return theme.inactive;
    default:
      return theme.accent;
  }
}

export default function City3D(props: WorkflowRendererProps & { isActive?: boolean }) {
  const {
    workflow,
    executions,
    viewScale = 1,
    reducedMotion,
    onExecutionSelect,
    onNodeSelect,
    selectedExecutionId,
    isActive = true,
  } = props;
  const model = useMemo(() => buildCity3DModel(workflow), [workflow]);
  const floors = useMemo(() => towerFloors(executions), [executions]);
  const active = useMemo(() => activeConstruction(executions), [executions]);
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const placements = useMemo(
    () => trainPlacements(model, executions, props.simTime),
    [model, executions, props.simTime],
  );

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <div
        className="h-full w-full"
        role="img"
        aria-label={`${workflow.name} 3D city map with ${executions.length} visible executions`}
      >
        <Canvas
          shadows
          frameloop={isActive ? 'always' : 'never'}
          dpr={[1, 1.75]}
          camera={{
            fov: model.camera.fov,
            near: 1,
            far: 4000,
            position: [model.camera.position.x, model.camera.position.y, model.camera.position.z],
          }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => {
            gl.toneMapping = ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.25;
          }}
        >
          <color attach="background" args={['#05080f']} />
          <fog attach="fog" args={['#05080f', 1100, 2200]} />
          <ambientLight intensity={0.35} />
          <Suspense fallback={null}>
            <Scene model={model} props={props} placements={placements} floors={floors} active={active} />
            <LabelProjector
              model={model}
              placements={placements}
              selectedId={selectedExecutionId}
              plate={{
                text: floors === 0 ? 'SITE CLEARED' : `PRODUCT · ${floors} RELEASES`,
                color: mixHex(theme.success, '#ffffff', 0.25),
              }}
              container={overlayRef}
            />
          </Suspense>
          <OrbitControls
            makeDefault
            target={[0, 6, 0]}
            enableDamping={!reducedMotion}
            dampingFactor={0.08}
            minDistance={180}
            maxDistance={1500}
            minPolarAngle={0.45}
            maxPolarAngle={1.32}
            enablePan
            panSpeed={0.6}
          />
          <CameraRig
            bounds={model.bounds}
            fov={model.camera.fov}
            zoom={viewScale}
            reducedMotion={reducedMotion}
          />
        </Canvas>
        <div ref={overlayRef} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" />
      </div>

      {/* keyboard / screen-reader twin of the canvas scene */}
      <div className="sr-only">
        <h3>City districts</h3>
        <ul>
          {workflow.nodes.map((node) => (
            <li key={node.id}>
              <button type="button" onClick={() => onNodeSelect(node.id)}>
                {node.label}
              </button>
            </li>
          ))}
        </ul>
        <h3>Freight trains</h3>
        <ul>
          {executions.map((execution) => (
            <li key={execution.id}>
              <button
                type="button"
                aria-pressed={selectedExecutionId === execution.id}
                onClick={() => onExecutionSelect(execution.id)}
              >
                {`${execution.id}, ${execution.status}`}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
