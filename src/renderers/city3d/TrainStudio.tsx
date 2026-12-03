import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { ACESFilmicToneMapping } from 'three';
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
          <boxGeometry args={[34, 0.18, 0.26]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.28} />
        </mesh>
      ))}
      {Array.from({ length: 22 }, (_, index) => (
        <mesh key={index} position={[-26 + index * 1.6, 0.09, 0]}>
          <boxGeometry args={[0.7, 0.14, 5.4]} />
          <meshStandardMaterial color="#334155" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Debug studio for the freight train: no city, neutral studio lighting and a
 * close three-quarter camera on a straight rail. Reachable via `?debug=train`.
 */
export default function TrainStudio() {
  const side = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'side';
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
        <Train3D
          placement={studioPlacement}
          selected={false}
          onSelect={() => undefined}
        />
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
