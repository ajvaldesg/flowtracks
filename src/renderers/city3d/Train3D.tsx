import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import type { Group } from 'three';
import { Vector3 } from 'three';
import { executionStatusMeta, theme } from '../../config/theme';
import { containerColor, trainConsist, type TrainPlacement3D } from './model';

const DARK = '#0b1420';
const METAL = '#334155';
const EDGE = '#93a7c2';

interface TrainProps {
  placement: TrainPlacement3D;
  selected: boolean;
  onSelect: (id: string) => void;
  onHover?: (id?: string) => void;
}

/**
 * Low-poly freight train at 1.6× scene scale. The locomotive has a cab,
 * chimney, headlight, bogies and four visible wheels that spin with travel;
 * wagons carry containers coloured per execution.
 */
export const Train3D = memo(function Train3D({ placement, selected, onSelect, onHover }: TrainProps) {
  const { execution, position, heading } = placement;
  const meta = executionStatusMeta[execution.status];
  const { cars, containers } = useMemo(() => trainConsist(execution), [execution]);
  const groupRef = useRef<Group>(null);
  const wheelRefs = useRef<(Group | null)[]>([]);
  const last = useRef(new Vector3());
  const spin = useRef(0);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const current = group.position;
    const lastPoint = last.current;
    if (lastPoint.lengthSq() > 0) {
      const distance = Math.hypot(current.x - lastPoint.x, current.z - lastPoint.z);
      // Ignore dock/respawn jumps.
      if (distance > 0.0001 && distance < 6) {
        spin.current += distance / (0.55 * 1.6);
        for (const wheel of wheelRefs.current) {
          if (wheel) wheel.rotation.z = spin.current;
        }
      }
    }
    lastPoint.copy(current);
  });

  return (
    <group
      ref={groupRef}
      position={[position.x, position.y, position.z]}
      rotation={[0, heading, 0]}
      scale={1.6}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(execution.id);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHover?.(execution.id);
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
        onHover?.(undefined);
      }}
    >
      {selected && (
        <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[4.4, 5.2, 24]} />
          <meshBasicMaterial color={meta.color} transparent opacity={0.9} side={2} />
        </mesh>
      )}

      {/* locomotive: body 6 × 2.4 × 2.2 with cab, chimney and headlight */}
      <group position={[0, 0, 0]}>
        <mesh castShadow position={[0, 1.75, 0]}>
          <boxGeometry args={[6, 2.2, 2.4]} />
          <meshStandardMaterial color={meta.color} roughness={0.5} metalness={0.25} flatShading />
          <Edges scale={1.002} color={EDGE} threshold={20} />
        </mesh>
        <mesh castShadow position={[1.7, 3.1, 0]}>
          <boxGeometry args={[2.2, 1.6, 2.3]} />
          <meshStandardMaterial color={meta.color} roughness={0.45} metalness={0.2} flatShading />
          <Edges scale={1.002} color={EDGE} threshold={20} />
        </mesh>
        {/* windshield + side glass */}
        <mesh position={[2.82, 3.2, 0]}>
          <boxGeometry args={[0.12, 1, 1.9]} />
          <meshStandardMaterial color="#0b1626" roughness={0.12} metalness={0.5} emissive="#1b3550" emissiveIntensity={0.35} />
        </mesh>
        <mesh position={[1.7, 3.15, 1.18]}>
          <boxGeometry args={[1.5, 0.7, 0.08]} />
          <meshStandardMaterial color="#0b1626" roughness={0.15} metalness={0.4} />
        </mesh>
        {/* headlight */}
        <mesh position={[3.06, 1.8, 0]}>
          <boxGeometry args={[0.16, 0.5, 0.7]} />
          <meshStandardMaterial color="#fff6d8" emissive="#ffe9a8" emissiveIntensity={2.2} />
        </mesh>
        {/* chimney + roof gear */}
        <mesh position={[-1.5, 3.1, 0]}>
          <cylinderGeometry args={[0.22, 0.28, 0.9, 8]} />
          <meshStandardMaterial color="#1f2937" roughness={0.8} />
        </mesh>
        <mesh position={[-2.2, 3, 0]}>
          <boxGeometry args={[1.6, 0.3, 1.9]} />
          <meshStandardMaterial color={METAL} roughness={0.7} flatShading />
        </mesh>
        {/* pantograph */}
        <mesh position={[-0.6, 4.1, 0]} rotation={[0, 0, 0.5]}>
          <boxGeometry args={[0.12, 1.4, 0.12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-1.2, 4.7, 0]} rotation={[0, 0, -0.5]}>
          <boxGeometry args={[0.12, 1.4, 0.12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-0.9, 5.35, 0]}>
          <boxGeometry args={[1.4, 0.1, 1.8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.4} />
        </mesh>
      </group>

      {/* bogies + four wheels (r = 0.55) */}
      {[
        [-1.55, -1.05],
        [-1.55, 1.05],
        [1.55, -1.05],
        [1.55, 1.05],
      ].map(([x, z], index) => (
        <group key={index} position={[x!, 0.62, z!]}>
          {index < 2 && (
            <mesh position={[0, 0.1, 1.05]}>
              <boxGeometry args={[1.9, 0.42, 1.9]} />
              <meshStandardMaterial color={DARK} roughness={0.9} />
            </mesh>
          )}
          <group
            ref={(node) => {
              wheelRefs.current[index] = node;
            }}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.55, 0.55, 0.28, 12]} />
              <meshStandardMaterial color="#1f2937" roughness={0.7} metalness={0.35} />
            </mesh>
            <mesh position={[0, 0, z! > 0 ? 0.16 : -0.16]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.24, 0.24, 0.06, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.35} />
            </mesh>
          </group>
        </group>
      ))}

      {/* platform wagons with containers */}
      {Array.from({ length: cars }, (_, index) => {
        const offset = -5.4 - index * 5.6;
        return (
          <group key={index} position={[offset, 0, 0]}>
            <mesh castShadow position={[0, 0.85, 0]}>
              <boxGeometry args={[5, 0.5, 2.2]} />
              <meshStandardMaterial color="#334155" roughness={0.8} metalness={0.2} flatShading />
              <Edges scale={1.002} color={EDGE} threshold={20} />
            </mesh>
            <mesh castShadow position={[0, 2.15, 0]}>
              <boxGeometry args={[4.2, 1.9, 1.9]} />
              <meshStandardMaterial color={containers[index]} roughness={0.72} metalness={0.08} flatShading />
              <Edges scale={1.002} color={EDGE} threshold={20} />
            </mesh>
            <mesh position={[0, 3.15, 0]}>
              <boxGeometry args={[4, 0.12, 1.7]} />
              <meshStandardMaterial color="#1f2937" roughness={0.9} />
            </mesh>
            {[-0.8, 0.8].map((z) => (
              <mesh key={z} position={[0, 0.5, z]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.38, 0.38, 0.22, 8]} />
                <meshStandardMaterial color="#1f2937" roughness={0.9} />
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
        <mesh key={index} castShadow position={[(index - 1) * 7.2, 1.4 + (index % 2) * 2.6, (index % 2) * 2]}>
          <boxGeometry args={[5.6, 2.8, 3.1]} />
          <meshStandardMaterial color={color} roughness={0.8} flatShading />
          <Edges scale={1.002} color={EDGE} threshold={20} />
        </mesh>
      ))}
      <group position={[11, 0, -2]}>
        <mesh castShadow position={[0, 5.2, 0]}>
          <boxGeometry args={[0.7, 10.4, 0.7]} />
          <meshStandardMaterial color={METAL} roughness={0.7} flatShading />
        </mesh>
        <mesh position={[0, 10.6, 0]}>
          <boxGeometry args={[9, 0.5, 0.6]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.4} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
});
