import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import { FaceBox } from './shading';
import { AdditiveBlending, CanvasTexture, RepeatWrapping, Vector3, type Group } from 'three';
import { executionStatusMeta, theme } from '../../config/theme';
import { containerColor, trainConsist, type TrainPlacement3D } from './model';

const DARK = '#111827';
const METAL = '#64748b';
const EDGE = '#93a7c2';

let corrugationTexture: CanvasTexture | null = null;
function getCorrugation(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (corrugationTexture) return corrugationTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 8) {
    context.fillStyle = '#c3ccd8';
    context.fillRect(x, 0, 3, 64);
    context.fillStyle = '#e8edf4';
    context.fillRect(x + 4, 0, 1, 64);
  }
  corrugationTexture = new CanvasTexture(canvas);
  corrugationTexture.wrapS = RepeatWrapping;
  corrugationTexture.wrapT = RepeatWrapping;
  corrugationTexture.repeat.set(1, 1);
  return corrugationTexture;
}

interface TrainProps {
  placement: TrainPlacement3D;
  selected: boolean;
  onSelect: (id: string) => void;
  onHover?: (id?: string) => void;
  shadows?: boolean;
  /** Scene scale (city 2.16, studio 1.6). */
  scale?: number;
}

/**
 * Low-poly freight train (1.6×). The locomotive is a long, low 8×3×3 profile:
 * sloped nose, raised rear cab with windows, exhaust stack, twin headlights,
 * couplers, bogies and four big wheels (r = 0.7) visible under the chassis.
 * Platform wagons carry corrugated containers with door panels.
 */
export const Train3D = memo(function Train3D({ placement, selected, onSelect, onHover, shadows = true, scale = 1.6 }: TrainProps) {
  const { execution, position, heading } = placement;
  const meta = executionStatusMeta[execution.status];
  const { cars, containers } = useMemo(() => trainConsist(execution), [execution]);
  const groupRef = useRef<Group>(null);
  const wheelRefs = useRef<(Group | null)[]>([]);
  const last = useRef(new Vector3());
  const spin = useRef(0);
  const corrugation = getCorrugation();

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const current = group.position;
    const lastPoint = last.current;
    if (lastPoint.lengthSq() > 0) {
      const distance = Math.hypot(current.x - lastPoint.x, current.z - lastPoint.z);
      if (distance > 0.0001 && distance < 6) {
        spin.current += distance / (0.55 * scale);
        for (const wheel of wheelRefs.current) {
          if (wheel) wheel.rotation.z = spin.current;
        }
      }
    }
    lastPoint.copy(current);
  });

  const bodyColor = mixTone(meta.color, '#6b7a8f');
  const wheel = (x: number, z: number, radius: number, key: string, index: number) => (
    <group
      key={key}
      position={[x, radius, z]}
      ref={(node) => {
        wheelRefs.current[index] = node;
      }}
    >
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[radius, radius, 0.34, 14]} />
        <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.35} />
      </mesh>
      <mesh position={[0, 0, z > 0 ? 0.19 : -0.19]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[radius * 0.42, radius * 0.42, 0.06, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );

  return (
    <group
      ref={groupRef}
      position={[position.x, position.y, position.z]}
      rotation={[0, heading, 0]}
      scale={scale}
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
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[4.6, 5.4, 24]} />
          <meshBasicMaterial color={meta.color} transparent opacity={0.9} side={2} />
        </mesh>
      )}

      {/* fake contact shadow, offset away from the key light */}
      {shadows && (
        <mesh position={[-2.4, 0.02, -1.4]} rotation={[-Math.PI / 2, 0, 0]} scale={[5.2, 2.2, 1]}>
          <circleGeometry args={[1, 20]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.35} />
        </mesh>
      )}
      {/* ---------------- locomotive: 8 long, 3 tall, 3 wide ---------------- */}
      <group>
        <FaceBox position={[0, 3, 0]} size={[8, 3, 3]} color={bodyColor} />
        {/* sloped nose */}
        <FaceBox position={[3.5, 4.2, 0]} rotation={[0, 0, -0.32]} size={[2.4, 1.1, 2.9]} color={bodyColor} />
        {/* raised cab at the rear with windows */}
        <FaceBox position={[-2.9, 5.4, 0]} size={[2.6, 2.1, 2.9]} color={bodyColor} />
        {[-0.6, 0.6].map((z) => (
          <mesh key={z} position={[-1.58, 5.6, z]}>
            <boxGeometry args={[0.1, 0.9, 1.05]} />
            <meshStandardMaterial color="#0b1626" roughness={0.15} metalness={0.5} emissive="#2a5a86" emissiveIntensity={0.9} />
          </mesh>
        ))}
        {/* exhaust stack + roof gear */}
        <mesh position={[1.3, 5.2, 0]}>
          <cylinderGeometry args={[0.34, 0.46, 1.9, 8]} />
          <meshStandardMaterial color="#1f2937" roughness={0.8} />
        </mesh>
        <mesh position={[0.4, 4.62, 0]}>
          <boxGeometry args={[2.6, 0.30, 1.8]} />
          <meshStandardMaterial color={METAL} roughness={0.6} metalness={0.2} flatShading />
        </mesh>
        {/* soft headlight glow */}
        <mesh position={[4.6, 2.35, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[1.2, 18]} />
          <meshBasicMaterial color="#ffe9a8" transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} />
        </mesh>
        {/* twin headlights */}
        {[-0.85, 0.85].map((z) => (
          <mesh key={z} position={[4.05, 2.35, z]}>
            <boxGeometry args={[0.18, 0.42, 0.42]} />
            <meshStandardMaterial color="#fff8dc" emissive="#ffe9a8" emissiveIntensity={2.4} />
          </mesh>
        ))}
        {/* side skirts partially covering the wheels */}
        {[-1.52, 1.52].map((z) => (
          <mesh key={z} position={[0, 1.15, z]}>
            <boxGeometry args={[7.2, 0.75, 0.12]} />
            <meshStandardMaterial color={bodyColor} roughness={0.6} metalness={0.12} flatShading />
          </mesh>
        ))}
        {/* couplers */}
        {[-4.35, 4.35].map((x) => (
          <mesh key={x} position={[x, 1.9, 0]}>
            <boxGeometry args={[0.7, 0.35, 0.6]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.4} />
          </mesh>
        ))}
        {/* bogies */}
        {[-2.4, 2.4].map((x) => (
          <mesh key={x} position={[x, 1.32, 0]}>
            <boxGeometry args={[2.7, 0.45, 2.2]} />
            <meshStandardMaterial color={DARK} roughness={0.9} />
          </mesh>
        ))}
        {[0, 1].map((index) =>
          wheel(index === 0 ? -2.4 : 2.4, -1.28, 0.55, `lw-${index}-a`, index * 2),
        )}
        {[0, 1].map((index) =>
          wheel(index === 0 ? -2.4 : 2.4, 1.28, 0.55, `lw-${index}-b`, index * 2 + 1),
        )}
      </group>

      {/* ---------------- wagons ---------------- */}
      {Array.from({ length: cars }, (_, index) => {
        const offset = -5.6 - index * 6.6;
        return (
          <group key={index} position={[offset, 0, 0]}>
            {shadows && (
              <mesh position={[-2.2, 0.02, -1.2]} rotation={[-Math.PI / 2, 0, 0]} scale={[3.6, 1.7, 1]}>
                <circleGeometry args={[1, 20]} />
                <meshBasicMaterial color="#000000" transparent opacity={0.35} />
              </mesh>
            )}
            <FaceBox position={[0, 1.8, 0]} size={[6, 0.5, 2.6]} color="#475569" roughness={0.7} metalness={0.15} />
            {/* corrugated container */}
            <FaceBox
              position={[0, 3.2, 0]}
              size={[5.2, 2.4, 2.2]}
              color={containers[index] ?? '#94a3b8'}
              map={corrugation}
            />
            {/* door panel with latches */}
            <mesh position={[2.62, 3.2, 0]}>
              <boxGeometry args={[0.07, 2.1, 1.9]} />
              <meshStandardMaterial color={mixTone(containers[index] ?? '#94a3b8', '#ffffff')} roughness={0.5} metalness={0.15} />
            </mesh>
            {[-0.55, 0.55].map((z) => (
              <mesh key={z} position={[2.67, 3.2, z]}>
                <boxGeometry args={[0.05, 1.7, 0.07]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.4} />
              </mesh>
            ))}
            {/* wagon wheels */}
            {[0, 1].map((wheelIndex) =>
              wheel(
                wheelIndex === 0 ? -1.9 : 1.9,
                -1.28,
                0.55,
                `ww-${index}-${wheelIndex}`,
                4 + index * 2 + wheelIndex,
              ),
            )}
            {[0, 1].map((wheelIndex) =>
              wheel(
                wheelIndex === 0 ? -1.9 : 1.9,
                1.28,
                0.55,
                `ww2-${index}-${wheelIndex}`,
                40 + index * 2 + wheelIndex,
              ),
            )}
            {index > 0 && (
              <mesh position={[3.35, 1.9, 0]}>
                <boxGeometry args={[0.7, 0.3, 0.55]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.4} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
});

function mixTone(color: string, tint: string): string {
  const parse = (hex: string) => {
    const value = hex.replace('#', '');
    return [
      Number.parseInt(value.slice(0, 2), 16),
      Number.parseInt(value.slice(2, 4), 16),
      Number.parseInt(value.slice(4, 6), 16),
    ];
  };
  const [r, g, b] = parse(color);
  const [r2, g2, b2] = parse(tint);
  const mix = (a: number, c: number) => Math.round(a * 0.65 + c * 0.35).toString(16).padStart(2, '0');
  return `#${mix(r, r2)}${mix(g, g2)}${mix(b, b2)}`;
}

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
          <meshStandardMaterial color={color} roughness={0.7} metalness={0.1} flatShading />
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
