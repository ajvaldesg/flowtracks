import { useMemo, type ReactNode } from 'react';
import { Edges } from '@react-three/drei';
import { faceGeometry } from './faceGeometry';

export interface FaceBoxProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  size: [number, number, number];
  color: string;
  roughness?: number;
  metalness?: number;
  edges?: boolean;
  edgeColor?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  emissive?: string;
  emissiveIntensity?: number;
  map?: import('three').Texture | null;
  children?: ReactNode;
}

/** A box mesh with explicit face tones, flat shading and optional edges. */
export function FaceBox({
  position,
  rotation,
  size,
  color,
  roughness = 0.55,
  metalness = 0.1,
  edges = true,
  edgeColor = '#cbd5e1',
  castShadow = true,
  receiveShadow = true,
  emissive,
  emissiveIntensity = 0,
  map,
  children,
}: FaceBoxProps) {
  const geometry = useMemo(() => faceGeometry(size[0], size[1], size[2]), [size]);
  return (
    <mesh
      geometry={geometry}
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      <meshStandardMaterial
        vertexColors
        map={map ?? null}
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
        flatShading
      />
      {edges && <Edges scale={1.002} color={edgeColor} threshold={20} />}
      {children}
    </mesh>
  );
}
