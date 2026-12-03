import { useLayoutEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { ACESFilmicToneMapping, Box3, Vector3, type Group, type OrthographicCamera } from 'three';
import type { WorkflowExecution } from '../../domain/execution';
import { StudioEnvironment } from './Environment';
import { Train3D } from './Train3D';
import type { TrainPlacement3D } from './model';

const studioExecution: WorkflowExecution = {
  id: 'RUN-3001',
  workflowId: 'software-delivery',
  status: 'running',
  createdAt: 0,
  currentStageId: 'deploy',
  stageStates: {},
  retries: 0,
  metadata: {},
};

const studioPlacement: TrainPlacement3D = {
  execution: studioExecution,
  position: { x: 0, y: 1.5, z: 0 },
  heading: 0,
  docked: false,
  progress: 0.4,
  showLabel: false,
};

function StraightRail() {
  return (
    <group>
      {[-2.05, 2.05].map((z) => (
        <mesh key={z} position={[-10, 0.2, z]} receiveShadow>
          <boxGeometry args={[56, 0.18, 0.26]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.28} />
        </mesh>
      ))}
      {Array.from({ length: 32 }, (_, index) => (
        <mesh key={index} position={[-32 + index * 1.6, 0.09, 0]}>
          <boxGeometry args={[0.7, 0.14, 5.4]} />
          <meshStandardMaterial color="#334155" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/** Fits the camera to the train's world bounding box with a 15% margin. */
function FitCamera({ contentRef, margin = 0.85 }: { contentRef: React.RefObject<Group | null>; margin?: number }) {
  const { camera, size } = useThree();
  useLayoutEffect(() => {
    const group = contentRef.current;
    if (!group) return;
    group.updateWorldMatrix(true, true);
    const box = new Box3().setFromObject(group);
    const center = box.getCenter(new Vector3());
    const corners = [
      [box.min.x, box.min.y, box.min.z],
      [box.min.x, box.min.y, box.max.z],
      [box.min.x, box.max.y, box.min.z],
      [box.min.x, box.max.y, box.max.z],
      [box.max.x, box.min.y, box.min.z],
      [box.max.x, box.min.y, box.max.z],
      [box.max.x, box.max.y, box.min.z],
      [box.max.x, box.max.y, box.max.z],
    ].map(([x, y, z]) => new Vector3(x, y, z));

    const ortho = camera as OrthographicCamera;
    if (ortho.isOrthographicCamera) {
      const width = box.max.x - box.min.x;
      const height = box.max.y - box.min.y;
      ortho.zoom = Math.min(size.width / (width / margin), size.height / (height / margin));
      ortho.position.set(center.x, center.y, center.z + Math.max(width, height) * 2 + 20);
      ortho.lookAt(center);
      ortho.updateProjectionMatrix();
    } else {
      const direction = camera.position.clone().sub(center).normalize();
      let distance = (box.max.x - box.min.x) * 0.6 + 20;
      for (let index = 0; index < 7; index += 1) {
        camera.position.copy(center).addScaledVector(direction, distance);
        camera.lookAt(center);
        camera.updateMatrixWorld();
        let maxAbs = 0;
        for (const corner of corners) {
          const projected = corner.clone().project(camera);
          maxAbs = Math.max(maxAbs, Math.abs(projected.x), Math.abs(projected.y));
        }
        distance *= maxAbs / margin;
      }
      camera.updateProjectionMatrix();
    }

    camera.updateMatrixWorld();
    let minX = 1;
    let maxX = -1;
    let minY = 1;
    let maxY = -1;
    for (const corner of corners) {
      const projected = corner.clone().project(camera);
      minX = Math.min(minX, projected.x);
      maxX = Math.max(maxX, projected.x);
      minY = Math.min(minY, projected.y);
      maxY = Math.max(maxY, projected.y);
    }
    (window as unknown as { __ft3dStudio?: unknown }).__ft3dStudio = {
      left: (minX * 0.5 + 0.5) * 100,
      right: (maxX * 0.5 + 0.5) * 100,
      top: (1 - (maxY * 0.5 + 0.5)) * 100,
      bottom: (1 - (minY * 0.5 + 0.5)) * 100,
    };
  }, [camera, contentRef, margin, size]);

  return null;
}

/**
 * Debug studio for the freight train: no city, neutral studio lighting and a
 * close three-quarter camera on a straight rail. Reachable via `?debug=train`.
 */
export default function TrainStudio() {
  const side = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'side';
  const contentRef = useRef<Group>(null);
  return (
    <div className="h-screen w-screen bg-[#0b1220]">
      <Canvas
        shadows
        orthographic={side}
        dpr={[1, 2]}
        camera={
          side
            ? { zoom: 39, near: 0.5, far: 200, position: [-8.5, 3.4, 42] }
            : { fov: 30, near: 0.5, far: 200, position: [18.5, 9.2, 26.5] }
        }
        gl={{ antialias: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.25;
        }}
      >
        <color attach="background" args={['#0b1220']} />
        <StudioEnvironment intensity={0.25} />
        <hemisphereLight args={['#9db8d4', '#1b2a41', 0.35]} />
        <directionalLight
          castShadow
          position={[12, 20, 14]}
          intensity={3.5}
          color="#eaf2ff"
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-60}
          shadow-camera-right={60}
          shadow-camera-top={60}
          shadow-camera-bottom={-60}
          shadow-camera-near={0.5}
          shadow-camera-far={120}
          shadow-bias={-0.0001}
          shadow-normalBias={0.5}
        />
        <directionalLight position={[-16, 10, 10]} intensity={1.2} color="#b7c8e0" />
        <directionalLight position={[0, 8, -20]} intensity={1.5} color="#7fa6d4" />
        <mesh receiveShadow position={[-10, -0.05, 0]}>
          <boxGeometry args={[60, 0.1, 24]} />
          <meshStandardMaterial color="#1b2a41" roughness={0.9} />
        </mesh>
        <StraightRail />
        <group ref={contentRef}>
          <Train3D placement={studioPlacement} selected={false} onSelect={() => undefined} />
        </group>
        <FitCamera contentRef={contentRef} />
        <ContactShadows position={[-10, 0.01, 0]} opacity={0.55} blur={2.2} far={8} scale={60} resolution={512} />
        <OrbitControls
          makeDefault
          target={[-8.5, 3, 0]}
          enableDamping
          dampingFactor={0.08}
          minDistance={12}
          maxDistance={70}
        />
      </Canvas>
    </div>
  );
}
