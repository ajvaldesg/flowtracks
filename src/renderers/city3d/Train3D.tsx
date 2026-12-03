import { memo, useMemo } from 'react';
import { executionStatusMeta, theme } from '../../config/theme';
import {
  containerColor,
  trainConsist,
  type TrainPlacement3D,
} from './model';

const DARK = '#0a1220';
const METAL = '#233044';

interface TrainProps {
  placement: TrainPlacement3D;
  selected: boolean;
  onSelect: (id: string) => void;
}

/**
 * Low-poly freight train: locomotive (body, cab, windshield, headlight, bogies,
 * pantograph) plus platform wagons carrying emissive-free containers coloured
 * per execution. Purely a function of the placement supplied by the sim clock.
 */
export const Train3D = memo(function Train3D({ placement, selected, onSelect }: TrainProps) {
  const { execution, position, heading } = placement;
  const meta = executionStatusMeta[execution.status];
  const { cars, containers } = useMemo(() => trainConsist(execution), [execution]);
  const group = useMemo(() => ({ x: position.x, y: position.y, z: position.z }), [position]);

  return (
    <group
      position={[group.x, group.y, group.z]}
      rotation={[0, heading, 0]}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(execution.id);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      {selected && (
        <mesh position={[0, 3.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[7, 8.4, 24]} />
          <meshBasicMaterial color={meta.color} transparent opacity={0.85} side={2} />
        </mesh>
      )}

      {/* locomotive: long hood + raised cab */}
      <group position={[8, 0, 0]}>
        <mesh castShadow position={[-2, 2.4, 0]}>
          <boxGeometry args={[9, 3.2, 3.6]} />
          <meshStandardMaterial color={meta.color} roughness={0.55} metalness={0.25} flatShading />
        </mesh>
        <mesh castShadow position={[3.6, 3.2, 0]}>
          <boxGeometry args={[4.2, 4.8, 3.8]} />
          <meshStandardMaterial color={meta.color} roughness={0.5} metalness={0.2} flatShading />
        </mesh>
        {/* windshield */}
        <mesh position={[5.7, 3.9, 0]}>
          <boxGeometry args={[0.35, 2.2, 3.1]} />
          <meshStandardMaterial color="#0a1626" roughness={0.15} metalness={0.4} />
        </mesh>
        {/* headlight + roof gear */}
        <mesh position={[6.9, 2.4, 0]}>
          <boxGeometry args={[0.5, 0.9, 1.4]} />
          <meshStandardMaterial color="#fff7d6" emissive="#ffe9a8" emissiveIntensity={1.6} />
        </mesh>
        <mesh position={[-1, 4.2, 0]}>
          <boxGeometry args={[5.6, 0.35, 2.4]} />
          <meshStandardMaterial color={METAL} roughness={0.7} flatShading />
        </mesh>
        {/* pantograph */}
        <mesh position={[-2.4, 5.4, 0]} rotation={[0, 0, 0.5]}>
          <boxGeometry args={[0.22, 2.6, 0.22]} />
          <meshStandardMaterial color="#8fa3bf" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-3.4, 6.5, 0]} rotation={[0, 0, -0.5]}>
          <boxGeometry args={[0.22, 2.6, 0.22]} />
          <meshStandardMaterial color="#8fa3bf" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-2.9, 7.6, 0]}>
          <boxGeometry args={[1.8, 0.16, 2.6]} />
          <meshStandardMaterial color="#b8c6d9" metalness={0.5} roughness={0.4} />
        </mesh>
      </group>

      {/* bogies + wheels */}
      {[4.4, 12.6].map((x) => (
        <group key={x} position={[x, 0.55, 0]}>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[3.4, 0.5, 2.6]} />
            <meshStandardMaterial color={DARK} roughness={0.9} />
          </mesh>
          {[-1.15, 1.15].map((z) => (
            <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.85, 0.85, 0.5, 10]} />
              <meshStandardMaterial color="#141d2a" roughness={0.85} metalness={0.2} />
            </mesh>
          ))}
        </group>
      ))}

      {/* platform wagons with containers */}
      {Array.from({ length: cars }, (_, index) => {
        const offset = -2 - index * 10.6;
        return (
          <group key={index} position={[offset, 0, 0]}>
            <mesh castShadow position={[0, 1.15, 0]}>
              <boxGeometry args={[9.2, 0.7, 3.8]} />
              <meshStandardMaterial color="#1b2738" roughness={0.8} metalness={0.2} flatShading />
            </mesh>
            <mesh castShadow position={[0, 3.6, 0]}>
              <boxGeometry args={[7.6, 4.2, 3.3]} />
              <meshStandardMaterial color={containers[index]} roughness={0.75} metalness={0.1} flatShading />
            </mesh>
            <mesh position={[0, 5.9, 0]}>
              <boxGeometry args={[7.2, 0.25, 3.1]} />
              <meshStandardMaterial color="#0c1624" roughness={0.9} />
            </mesh>
            {[-1.1, 1.1].map((z) => (
              <mesh key={z} position={[0, 0.5, z]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.55, 0.55, 0.4, 8]} />
                <meshStandardMaterial color="#141d2a" roughness={0.9} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
});

/** Parked containers + a small yard crane for empty docks. */
export const YardCargo = memo(function YardCargo({
  position,
  seed,
}: {
  position: TrainPlacement3D['position'];
  seed: string;
}) {
  const colors = [containerColor(seed, 0), containerColor(seed, 2), theme.queued];
  return (
    <group position={[position.x, 0, position.z]}>
      {colors.map((color, index) => (
        <mesh
          key={index}
          castShadow
          position={[(index - 1) * 7.2, 1.4 + (index % 2) * 2.6, (index % 2) * 2]}
        >
          <boxGeometry args={[5.6, 2.8, 3.1]} />
          <meshStandardMaterial color={color} roughness={0.8} flatShading />
        </mesh>
      ))}
      <group position={[11, 0, -2]}>
        <mesh castShadow position={[0, 5.2, 0]}>
          <boxGeometry args={[0.7, 10.4, 0.7]} />
          <meshStandardMaterial color={METAL} roughness={0.7} flatShading />
        </mesh>
        <mesh position={[0, 10.6, 0]}>
          <boxGeometry args={[9, 0.5, 0.6]} />
          <meshStandardMaterial color="#8fa3bf" metalness={0.4} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
});
