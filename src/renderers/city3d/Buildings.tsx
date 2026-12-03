import { memo } from 'react';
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

const STEEL = '#2b3a50';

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
        color="#0a1626"
        emissive={color}
        emissiveIntensity={intensity}
        roughness={0.35}
        metalness={0.15}
      />
    </mesh>
  );
}

/** One workflow stage as a low-poly district block. */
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
  const shell = mixHex('#2b405e', spec.accent, activity > 0.1 ? 0.24 : 0.12);
  const roof = mixHex(shell, '#ffffff', 0.08);
  const lit = mixHex(statusColor, '#ffffff', 0.25);
  const intensity = 0.15 + activity * 1.15;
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
            <mesh castShadow receiveShadow position={[4, 8, 2]}>
              <boxGeometry args={[62, 16, 38]} />
              <meshStandardMaterial color={shell} roughness={0.85} flatShading />
            </mesh>
            <mesh castShadow position={[4, 18.5, 2]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[34, 7, 4]} />
              <meshStandardMaterial color={roof} roughness={0.9} flatShading />
            </mesh>
            {[0, 1, 2].map((index) => (
              <WindowBand
                key={index}
                position={[-12 + index * 15, 8, 21.2]}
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
              <mesh key={index} castShadow position={[x, y + 1.4, z]}>
                <boxGeometry args={[10, 2.8, 4.4]} />
                <meshStandardMaterial
                  color={[theme.warning, theme.accent, theme.queued][index]}
                  roughness={0.8}
                  flatShading
                />
              </mesh>
            ))}
          </>
        );
      case 'studio':
        return (
          <>
            <mesh castShadow receiveShadow position={[0, 7, 0]}>
              <boxGeometry args={[44, 14, 32]} />
              <meshStandardMaterial color={shell} roughness={0.8} flatShading />
            </mesh>
            <mesh castShadow position={[-2, 16, -2]}>
              <boxGeometry args={[30, 6, 24]} />
              <meshStandardMaterial color={mixHex(shell, '#ffffff', 0.06)} roughness={0.85} flatShading />
            </mesh>
            <WindowBand position={[0, 7, 16.3]} size={[36, 8, 0.4]} color={lit} intensity={intensity * 1.1} />
            <WindowBand position={[22.3, 7, 0]} size={[0.4, 8, 24]} color={lit} intensity={intensity} />
          </>
        );
      case 'factory':
        return (
          <>
            <mesh castShadow receiveShadow position={[0, 10, 0]}>
              <boxGeometry args={[64, 20, 40]} />
              <meshStandardMaterial color={shell} roughness={0.9} flatShading />
            </mesh>
            {[-18, 0, 18].map((x) => (
              <mesh key={x} castShadow position={[x, 23, 0]} rotation={[0, 0, -0.35]}>
                <boxGeometry args={[16, 2.2, 40]} />
                <meshStandardMaterial color={roof} roughness={0.85} flatShading />
              </mesh>
            ))}
            {[-20, -8].map((x, index) => (
              <group key={x} position={[x, 0, -12]}>
                <mesh castShadow position={[0, 23 + index * 3, 0]}>
                  <cylinderGeometry args={[2.4, 2.8, 46 + index * 6, 8]} />
                  <meshStandardMaterial color="#5d6b7d" roughness={0.9} flatShading />
                </mesh>
                <mesh position={[0, 46 + index * 3, 0]}>
                  <cylinderGeometry args={[2.9, 2.9, 1.2, 8]} />
                  <meshStandardMaterial color="#3a4658" roughness={0.9} />
                </mesh>
              </group>
            ))}
            <WindowBand position={[0, 9, 20.3]} size={[44, 7, 0.4]} color={lit} intensity={intensity} />
            <WindowBand position={[32.3, 9, 0]} size={[0.4, 7, 28]} color={lit} intensity={intensity} />
          </>
        );
      case 'lab':
        return (
          <>
            <mesh castShadow receiveShadow position={[0, 15, 0]}>
              <boxGeometry args={[44, 30, 36]} />
              <meshStandardMaterial color={shell} roughness={0.35} metalness={0.25} flatShading />
            </mesh>
            {[5, 12, 19, 26].map((y) => (
              <group key={y}>
                <WindowBand position={[0, y, 18.3]} size={[38, 3.4, 0.4]} color={lit} intensity={intensity * 1.5} />
                <WindowBand position={[22.3, y, 0]} size={[0.4, 3.4, 30]} color={lit} intensity={intensity * 1.2} />
              </group>
            ))}
            <mesh position={[12, 31.5, 0]}>
              <boxGeometry args={[10, 3, 12]} />
              <meshStandardMaterial color="#3c4c63" roughness={0.9} />
            </mesh>
          </>
        );
      case 'vault':
        return (
          <>
            <mesh castShadow receiveShadow position={[0, 9, 0]}>
              <boxGeometry args={[52, 18, 40]} />
              <meshStandardMaterial color={shell} roughness={0.95} flatShading />
            </mesh>
            {[
              [0, 2, 27, 58, 4, 4],
              [0, 2, -27, 58, 4, 4],
              [-30, 2, 0, 4, 4, 50],
              [30, 2, 0, 4, 4, 50],
            ].map(([x, y, z, w, h, d], index) => (
              <mesh key={index} castShadow position={[x, y + 2, z]}>
                <boxGeometry args={[w, h, d]} />
                <meshStandardMaterial color="#2a3444" roughness={0.95} flatShading />
              </mesh>
            ))}
            <group position={[34, 0, -14]}>
              <mesh castShadow position={[0, 20, 0]}>
                <cylinderGeometry args={[5, 6, 40, 8]} />
                <meshStandardMaterial color="#3a4759" roughness={0.9} flatShading />
              </mesh>
              <mesh position={[0, 42, 0]}>
                <boxGeometry args={[12, 4, 12]} />
                <meshStandardMaterial color="#4b5a70" roughness={0.9} />
              </mesh>
              <mesh position={[0, 45, 0]}>
                <sphereGeometry args={[1.4, 8, 6]} />
                <meshStandardMaterial color={theme.danger} emissive={theme.danger} emissiveIntensity={1.4} />
              </mesh>
            </group>
            <WindowBand position={[0, 11, 20.3]} size={[26, 4, 0.4]} color={lit} intensity={intensity * 0.7} />
          </>
        );
      case 'office':
        return (
          <>
            <mesh castShadow receiveShadow position={[0, 7, 0]}>
              <boxGeometry args={[52, 14, 38]} />
              <meshStandardMaterial color={mixHex(shell, '#000000', 0.12)} roughness={0.8} flatShading />
            </mesh>
            <mesh castShadow position={[-2, 34, -2]}>
              <boxGeometry args={[34, 44, 26]} />
              <meshStandardMaterial color={shell} roughness={0.6} metalness={0.15} flatShading />
            </mesh>
            {[18, 26, 34, 42, 50].map((y) => (
              <group key={y}>
                <WindowBand position={[0, y, 11.3]} size={[30, 2.6, 0.4]} color={lit} intensity={intensity * 1.3} />
                <WindowBand position={[15.3, y, 0]} size={[0.4, 2.6, 22]} color={lit} intensity={intensity} />
              </group>
            ))}
            <mesh position={[-2, 58, -2]}>
              <boxGeometry args={[2, 8, 2]} />
              <meshStandardMaterial color="#4a5c74" roughness={0.8} />
            </mesh>
          </>
        );
      case 'civic':
        return (
          <>
            <mesh castShadow receiveShadow position={[0, 9, 0]}>
              <boxGeometry args={[54, 18, 34]} />
              <meshStandardMaterial color={shell} roughness={0.85} flatShading />
            </mesh>
            <mesh castShadow position={[0, 20, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[30, 8, 4]} />
              <meshStandardMaterial color={mixHex(spec.accent, '#000000', 0.4)} roughness={0.85} flatShading />
            </mesh>
            {[-18, -6, 6, 18].map((x) => (
              <mesh key={x} castShadow position={[x, 6, 20]}>
                <cylinderGeometry args={[1.8, 1.8, 12, 8]} />
                <meshStandardMaterial color="#c8d2e0" roughness={0.7} flatShading />
              </mesh>
            ))}
            <mesh castShadow position={[0, 13, 20]}>
              <boxGeometry args={[44, 1.6, 8]} />
              <meshStandardMaterial color={mixHex(spec.accent, '#000000', 0.3)} roughness={0.8} />
            </mesh>
            <group position={[22, 0, -6]}>
              <mesh position={[0, 12, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 24, 6]} />
                <meshStandardMaterial color="#8fa3bf" metalness={0.5} roughness={0.4} />
              </mesh>
              <mesh position={[2.4, 23, 0]}>
                <boxGeometry args={[4.4, 2.4, 0.2]} />
                <meshStandardMaterial color={theme.success} emissive={theme.success} emissiveIntensity={0.25} />
              </mesh>
            </group>
            <WindowBand position={[0, 9, 17.3]} size={[34, 5, 0.4]} color={lit} intensity={intensity * 0.9} />
          </>
        );
      case 'logistics':
        return (
          <>
            <mesh castShadow receiveShadow position={[0, 9, 0]}>
              <boxGeometry args={[64, 18, 40]} />
              <meshStandardMaterial color={shell} roughness={0.9} flatShading />
            </mesh>
            <mesh castShadow position={[0, 19, 12]}>
              <boxGeometry args={[58, 1.4, 16]} />
              <meshStandardMaterial color={roof} roughness={0.85} flatShading />
            </mesh>
            {[-18, 0, 18].map((x) => (
              <mesh key={x} position={[x, 6.5, 20.2]}>
                <boxGeometry args={[12, 10, 0.5]} />
                <meshStandardMaterial color="#050c17" roughness={0.9} />
              </mesh>
            ))}
            {[-20, -6, 8].map((x) => (
              <mesh key={x} position={[x, 21, -4]}>
                <boxGeometry args={[6, 1.6, 5]} />
                <meshStandardMaterial color="#3a4a61" roughness={0.9} />
              </mesh>
            ))}
            <group position={[-34, 0, 18]}>
              <mesh castShadow position={[0, 10, 0]}>
                <boxGeometry args={[1.2, 20, 1.2]} />
                <meshStandardMaterial color={STEEL} roughness={0.8} />
              </mesh>
              <mesh position={[6, 20, 0]}>
                <boxGeometry args={[14, 0.8, 0.8]} />
                <meshStandardMaterial color="#8fa3bf" metalness={0.4} roughness={0.5} />
              </mesh>
            </group>
            <WindowBand position={[0, 9, 20.3]} size={[40, 4, 0.4]} color={lit} intensity={intensity} />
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
      {/* sidewalk plinth + street edge */}
      <mesh receiveShadow position={[0, 0.35, 0]}>
        <boxGeometry args={[hw * 2 + 16, 0.7, hd * 2 + 16]} />
        <meshStandardMaterial color="#101b2c" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.1, hd + 12]}>
        <boxGeometry args={[hw * 2 + 24, 0.2, 8]} />
        <meshStandardMaterial color="#0a1320" roughness={1} />
      </mesh>
      {selected && (
        <mesh position={[0, 0.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[hw * 1.15, hw * 1.3, 32]} />
          <meshBasicMaterial color={statusColor} transparent opacity={0.5} side={2} />
        </mesh>
      )}
      {renderKind()}

      {/* yard cargo when no train is parked */}
      <group position={[0, 0, hd + 26]}>
        <mesh receiveShadow position={[0, 0.25, 0]}>
          <boxGeometry args={[64, 0.5, 26]} />
          <meshStandardMaterial color="#0b1523" roughness={0.95} />
        </mesh>
      </group>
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
      <mesh castShadow receiveShadow position={[0, 7, 0]}>
        <boxGeometry args={[44, 14, 34]} />
        <meshStandardMaterial color="#2a3547" roughness={0.95} flatShading />
      </mesh>
      {Array.from({ length: clamped }, (_, index) => {
        const width = 34 - index * 0.9;
        const depth = 26 - index * 0.7;
        const y = 14 + index * floorHeight;
        return (
          <group key={index}>
            <mesh castShadow position={[0, y + floorHeight / 2, 0]}>
              <boxGeometry args={[width, floorHeight - 0.9, depth]} />
              <meshStandardMaterial
                color={index === clamped - 1 ? mixHex('#2c3b50', '#ffffff', 0.08) : '#243349'}
                roughness={0.75}
                flatShading
              />
            </mesh>
            <mesh position={[0, y + floorHeight - 0.35, 0]}>
              <boxGeometry args={[width + 1.6, 0.7, depth + 1.4]} />
              <meshStandardMaterial color="#5a6d88" roughness={0.7} />
            </mesh>
            <WindowBand
              position={[0, y + floorHeight / 2, depth / 2 + 0.2]}
              size={[width - 6, 2.8, 0.4]}
              color={lit}
              intensity={1.5}
            />
          </group>
        );
      })}
      {clamped > 0 && (
        <mesh position={[0, 14 + clamped * floorHeight + 1.2, 0]}>
          <boxGeometry args={[10, 2.4, 10]} />
          <meshStandardMaterial color="#4a5c74" roughness={0.7} />
        </mesh>
      )}
      {/* tower crane only while a release is really in flight */}
      {active && (
        <group position={[-34, 0, 14]}>
          <mesh castShadow position={[0, 40, 0]}>
            <boxGeometry args={[2, 80, 2]} />
            <meshStandardMaterial color="#4f6480" roughness={0.8} flatShading />
          </mesh>
          <mesh position={[14, 79, 0]}>
            <boxGeometry args={[34, 1.4, 1.4]} />
            <meshStandardMaterial color="#93a7c2" roughness={0.6} />
          </mesh>
          <mesh position={[-6, 76, 0]}>
            <boxGeometry args={[10, 4, 3]} />
            <meshStandardMaterial color="#3a4658" roughness={0.8} />
          </mesh>
        </group>
      )}
      {clamped === 0 && (
        <mesh position={[0, 14.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[14, 17, 4]} />
          <meshBasicMaterial color={active ? theme.warning : '#4a5c74'} transparent opacity={0.8} side={2} />
        </mesh>
      )}
    </group>
  );
}
