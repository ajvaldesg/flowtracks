import { memo } from 'react';
import { Edges } from '@react-three/drei';
import { theme } from '../../config/theme';
import type { WorkflowNode } from '../../domain/workflow';
import { buildingSpec, PRODUCT_TOWER_MAX_FLOORS } from '../railroad/city';
import { mixHex } from '../railroad/color';
import type { Station3D } from './model';

interface DistrictProps {
  node: WorkflowNode;
  station: Station3D;
  statusColor: string;
  activity: number;
  floors: number;
  activeSite: boolean;
  selected: boolean;
  onSelect: (nodeId: string) => void;
}

/** Mid-tone base colours per district (no navy silhouettes on black). */
const KIND_BASE: Record<string, string> = {
  warehouse: '#7c6f5a',
  studio: '#64748b',
  factory: '#475569',
  lab: '#64748b',
  vault: '#475569',
  office: '#64748b',
  civic: '#94a3b8',
  logistics: '#475569',
  product: '#64748b',
};

const STEEL = '#475569';
const EDGE = '#93a7c2';

interface BlockProps {
  position: [number, number, number];
  args: [number, number, number];
  color: string;
  rotation?: [number, number, number];
  edges?: boolean;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  shadow?: boolean;
}

/** A low-poly volume with flat shading and a subtle outline. */
function Block({
  position,
  args,
  color,
  rotation,
  edges = true,
  roughness = 0.55,
  metalness = 0.1,
  emissive,
  emissiveIntensity = 0,
  shadow = true,
}: BlockProps) {
  return (
    <mesh castShadow={shadow} receiveShadow position={position} rotation={rotation}>
      <boxGeometry args={args} />
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
        flatShading
      />
      {edges && <Edges scale={1.002} color={EDGE} threshold={20} />}
    </mesh>
  );
}

function WindowBand({
  position,
  size,
  color,
  intensity,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  intensity: number;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color="#10202f"
        emissive={color}
        emissiveIntensity={intensity}
        roughness={0.35}
        metalness={0.15}
      />
    </mesh>
  );
}

export const District = memo(function District({
  node,
  station,
  statusColor,
  activity,
  floors,
  activeSite,
  selected,
  onSelect,
}: DistrictProps) {
  const spec = buildingSpec(station.kind);
  const base = mixHex(KIND_BASE[station.kind] ?? '#64748b', spec.accent, 0.12);
  const shell = activity > 0.1 ? mixHex(base, '#ffffff', 0.06) : base;
  const roof = mixHex(shell, '#ffffff', 0.14);
  const lit = mixHex(statusColor, '#ffffff', 0.3);
  const intensity = 0.25 + activity * 1.5;
  const { halfWidth: hw, halfDepth: hd } = station;

  const over = {
    onPointerOver: (event: { stopPropagation: () => void }) => {
      event.stopPropagation();
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = '';
    },
  };

  const renderKind = () => {
    switch (station.kind) {
      case 'warehouse':
        return (
          <>
            <Block position={[4, 8, 2]} args={[64, 16, 40]} color={shell} />
            <mesh castShadow position={[4, 18.5, 2]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[36, 8, 4]} />
              <meshStandardMaterial color={roof} roughness={0.9} flatShading />
            </mesh>
            {[0, 1, 2].map((index) => (
              <WindowBand
                key={index}
                position={[-12 + index * 15, 8, 22.2]}
                size={[8, 5, 0.4]}
                color={lit}
                intensity={intensity}
              />
            ))}
            {[
              [-34, 2, -8],
              [-34, 2, 2],
              [-34, 6.4, -8],
            ].map(([x, y, z], index) => (
              <Block
                key={index}
                position={[x, y + 1.4, z]}
                args={[10, 2.8, 4.4]}
                color={[theme.warning, theme.accent, theme.queued][index] ?? theme.accent}
                edges={false}
                roughness={0.75}
              />
            ))}
          </>
        );
      case 'studio':
        return (
          <>
            <Block position={[0, 7, 0]} args={[46, 14, 34]} color={shell} />
            <Block position={[-2, 16, -2]} args={[30, 6, 24]} color={roof} />
            <WindowBand position={[0, 7, 17.3]} size={[36, 8, 0.4]} color={lit} intensity={intensity * 1.2} />
            <WindowBand position={[23.3, 7, 0]} size={[0.4, 8, 24]} color={lit} intensity={intensity} />
          </>
        );
      case 'factory':
        return (
          <>
            <Block position={[0, 10, 0]} args={[64, 20, 40]} color={shell} />
            {[-18, 0, 18].map((x) => (
              <mesh key={x} castShadow position={[x, 23, 0]} rotation={[0, 0, -0.35]}>
                <boxGeometry args={[16, 2.2, 40]} />
                <meshStandardMaterial color={roof} roughness={0.85} flatShading />
              </mesh>
            ))}
            {[-20, -8].map((x, index) => (
              <group key={x} position={[x, 0, -12]}>
                <mesh castShadow position={[0, 23 + index * 3, 0]}>
                  <cylinderGeometry args={[2.6, 3, 46 + index * 6, 8]} />
                  <meshStandardMaterial color="#64748b" roughness={0.9} flatShading />
                </mesh>
                <mesh position={[0, 46 + index * 3, 0]}>
                  <cylinderGeometry args={[3.1, 3.1, 1.2, 8]} />
                  <meshStandardMaterial color="#475569" roughness={0.9} />
                </mesh>
              </group>
            ))}
            <WindowBand position={[0, 9, 21.3]} size={[44, 7, 0.4]} color={lit} intensity={intensity} />
            <WindowBand position={[33.3, 9, 0]} size={[0.4, 7, 28]} color={lit} intensity={intensity} />
          </>
        );
      case 'lab':
        return (
          <>
            <Block position={[0, 15, 0]} args={[44, 30, 36]} color={shell} roughness={0.45} metalness={0.15} />
            {[5, 12, 19, 26].map((y) => (
              <group key={y}>
                <WindowBand position={[0, y, 19.2]} size={[38, 3.4, 0.4]} color={lit} intensity={intensity * 1.7} />
                <WindowBand position={[23.2, y, 0]} size={[0.4, 3.4, 30]} color={lit} intensity={intensity * 1.3} />
              </group>
            ))}
            <Block position={[12, 31.5, 0]} args={[10, 3, 12]} color="#475569" edges={false} />
          </>
        );
      case 'vault':
        return (
          <>
            <Block position={[0, 9, 0]} args={[52, 18, 40]} color={shell} roughness={0.95} />
            {[
              [0, 2, 27, 58, 4, 4],
              [0, 2, -27, 58, 4, 4],
              [-30, 2, 0, 4, 4, 50],
              [30, 2, 0, 4, 4, 50],
            ].map(([x, y, z, w, h, d], index) => (
              <Block key={index} position={[x, y + 2, z]} args={[w, h, d]} color="#3f4a58" edges={false} />
            ))}
            <group position={[34, 0, -14]}>
              <mesh castShadow position={[0, 20, 0]}>
                <cylinderGeometry args={[5.4, 6.4, 40, 8]} />
                <meshStandardMaterial color="#526072" roughness={0.9} flatShading />
              </mesh>
              <Block position={[0, 42, 0]} args={[12, 4, 12]} color="#64748b" />
              <mesh position={[0, 45, 0]}>
                <sphereGeometry args={[1.5, 8, 6]} />
                <meshStandardMaterial color={theme.danger} emissive={theme.danger} emissiveIntensity={1.6} />
              </mesh>
            </group>
            <WindowBand position={[0, 11, 21.2]} size={[26, 4, 0.4]} color={lit} intensity={intensity * 0.8} />
          </>
        );
      case 'office':
        return (
          <>
            <Block position={[0, 7, 0]} args={[52, 14, 38]} color={mixHex(shell, '#000000', 0.12)} />
            <Block position={[-2, 34, -2]} args={[34, 44, 26]} color={shell} roughness={0.6} metalness={0.12} />
            {[18, 26, 34, 42, 50].map((y) => (
              <group key={y}>
                <WindowBand position={[0, y, 12.2]} size={[30, 2.6, 0.4]} color={lit} intensity={intensity * 1.4} />
                <WindowBand position={[16.2, y, 0]} size={[0.4, 2.6, 22]} color={lit} intensity={intensity} />
              </group>
            ))}
            <Block position={[-2, 58, -2]} args={[2, 8, 2]} color="#64748b" edges={false} />
          </>
        );
      case 'civic':
        return (
          <>
            <Block position={[0, 9, 0]} args={[54, 18, 34]} color={shell} />
            <mesh castShadow position={[0, 20, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[31, 8, 4]} />
              <meshStandardMaterial color={mixHex(spec.accent, '#000000', 0.35)} roughness={0.85} flatShading />
            </mesh>
            {[-18, -6, 6, 18].map((x) => (
              <mesh key={x} castShadow position={[x, 6, 20]}>
                <cylinderGeometry args={[1.9, 1.9, 12, 8]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.7} flatShading />
              </mesh>
            ))}
            <Block position={[0, 13, 20]} args={[44, 1.6, 8]} color={mixHex(spec.accent, '#000000', 0.3)} />
            <group position={[22, 0, -6]}>
              <mesh position={[0, 12, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 24, 6]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
              </mesh>
              <mesh position={[2.4, 23, 0]}>
                <boxGeometry args={[4.4, 2.4, 0.2]} />
                <meshStandardMaterial color={theme.success} emissive={theme.success} emissiveIntensity={0.35} />
              </mesh>
            </group>
            <WindowBand position={[0, 9, 18.2]} size={[34, 5, 0.4]} color={lit} intensity={intensity} />
          </>
        );
      case 'logistics':
        return (
          <>
            <Block position={[0, 9, 0]} args={[64, 18, 40]} color={shell} />
            <Block position={[0, 19, 12]} args={[58, 1.4, 16]} color={roof} />
            {[-18, 0, 18].map((x) => (
              <mesh key={x} position={[x, 6.5, 20.2]}>
                <boxGeometry args={[12, 10, 0.5]} />
                <meshStandardMaterial color="#0b1420" roughness={0.9} />
              </mesh>
            ))}
            {[-20, -6, 8].map((x) => (
              <Block key={x} position={[x, 21, -4]} args={[6, 1.6, 5]} color="#526072" edges={false} />
            ))}
            <group position={[-34, 0, 18]}>
              <mesh castShadow position={[0, 10, 0]}>
                <boxGeometry args={[1.2, 20, 1.2]} />
                <meshStandardMaterial color={STEEL} roughness={0.8} />
              </mesh>
              <mesh position={[6, 20, 0]}>
                <boxGeometry args={[14, 0.8, 0.8]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.4} roughness={0.5} />
              </mesh>
            </group>
            <WindowBand position={[0, 9, 21.2]} size={[40, 4, 0.4]} color={lit} intensity={intensity} />
          </>
        );
      case 'product':
        return <ProductTower floors={floors} active={activeSite} statusColor={statusColor} />;
    }
  };

  return (
    <group
      position={[station.position.x, 0, station.position.z]}
      rotation={[0, station.rotation, 0]}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(node.id);
      }}
      {...over}
    >
      {/* fake AO + sidewalk plinth + street edge */}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[hw * 1.45, hd * 1.45, 1]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.32} />
      </mesh>
      <mesh receiveShadow position={[0, 0.35, 0]}>
        <boxGeometry args={[hw * 2 + 16, 0.7, hd * 2 + 16]} />
        <meshStandardMaterial color="#334155" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.1, hd + 12]}>
        <boxGeometry args={[hw * 2 + 24, 0.2, 8]} />
        <meshStandardMaterial color="#1b2738" roughness={1} />
      </mesh>
      {selected && (
        <mesh position={[0, 0.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[hw * 1.15, hw * 1.3, 32]} />
          <meshBasicMaterial color={statusColor} transparent opacity={0.5} side={2} />
        </mesh>
      )}
      {renderKind()}

      {/* yard platform in front of the plot */}
      <mesh receiveShadow position={[0, 0.25, hd + 26]}>
        <boxGeometry args={[64, 0.5, 26]} />
        <meshStandardMaterial color="#1b2738" roughness={0.95} />
      </mesh>
    </group>
  );
});

function ProductTower({
  floors,
  active,
  statusColor,
}: {
  floors: number;
  active: boolean;
  statusColor: string;
}) {
  const clamped = Math.min(PRODUCT_TOWER_MAX_FLOORS, Math.max(0, floors));
  const floorHeight = 9.4;
  const lit = mixHex(statusColor, '#ffffff', 0.4);
  return (
    <group>
      <Block position={[0, 7, 0]} args={[44, 14, 34]} color="#475569" />
      {Array.from({ length: clamped }, (_, index) => {
        const width = 34 - index * 0.9;
        const depth = 26 - index * 0.7;
        const y = 14 + index * floorHeight;
        return (
          <group key={index}>
            <Block
              position={[0, y + floorHeight / 2, 0]}
              args={[width, floorHeight - 0.9, depth]}
              color={index === clamped - 1 ? '#475569' : '#334155'}
            />
            <Block position={[0, y + floorHeight - 0.35, 0]} args={[width + 1.6, 0.7, depth + 1.4]} color="#64748b" edges={false} />
            <WindowBand
              position={[0, y + floorHeight / 2, depth / 2 + 0.2]}
              size={[width - 6, 2.8, 0.4]}
              color={lit}
              intensity={1.7}
            />
          </group>
        );
      })}
      {clamped > 0 && <Block position={[0, 14 + clamped * floorHeight + 1.2, 0]} args={[10, 2.4, 10]} color="#64748b" />}
      {active && (
        <group position={[-34, 0, 14]}>
          <mesh castShadow position={[0, 40, 0]}>
            <boxGeometry args={[2, 80, 2]} />
            <meshStandardMaterial color="#64748b" roughness={0.8} flatShading />
          </mesh>
          <mesh position={[14, 79, 0]}>
            <boxGeometry args={[34, 1.4, 1.4]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.6} />
          </mesh>
          <mesh position={[-6, 76, 0]}>
            <boxGeometry args={[10, 4, 3]} />
            <meshStandardMaterial color="#475569" roughness={0.8} />
          </mesh>
        </group>
      )}
      {clamped === 0 && (
        <mesh position={[0, 14.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[14, 17, 4]} />
          <meshBasicMaterial color={active ? theme.warning : '#64748b'} transparent opacity={0.8} side={2} />
        </mesh>
      )}
    </group>
  );
}
