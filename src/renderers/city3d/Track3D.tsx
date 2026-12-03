import { memo, useMemo } from 'react';
import { CatmullRomCurve3, Vector3 } from 'three';
import { Instance, Instances } from '@react-three/drei';
import { theme } from '../../config/theme';
import type { Route3D } from './model';

const RECOVERY = ['failure', 'retry', 'rejected', 'changes_requested'];

function offsetCurve(curve: CatmullRomCurve3, offset: number): CatmullRomCurve3 {
  const points = curve.getPoints(40).map((point, index) => {
    const u = index / 40;
    const tangent = curve.getTangentAt(Math.min(0.999, Math.max(0.001, u)));
    const normal = new Vector3(-tangent.z, 0, tangent.x).normalize();
    return point.clone().addScaledVector(normal, offset);
  });
  return new CatmullRomCurve3(points, false, 'catmullrom', 0.3);
}

/** Two rails, sleeper instances and a switch marker on one projected route. */
export const Track3D = memo(function Track3D({ route, active }: { route: Route3D; active: boolean }) {
  const isRecovery = RECOVERY.includes(route.condition);
  const railColor = isRecovery ? theme.danger : '#6b7f9c';
  const railOpacity = isRecovery && !active ? 0.5 : 1;
  const curves = useMemo(
    () => [offsetCurve(route.curve, 1.9), offsetCurve(route.curve, -1.9)],
    [route.curve],
  );
  const sleepers = useMemo(() => {
    const length = route.curve.getLength();
    const count = Math.max(6, Math.round(length / 5.4));
    return Array.from({ length: count }, (_, index) => {
      const u = (index + 0.5) / count;
      const point = route.curve.getPointAt(u);
      const tangent = route.curve.getTangentAt(Math.min(0.999, Math.max(0.001, u)));
      return { point, heading: Math.atan2(tangent.x, tangent.z) };
    });
  }, [route.curve]);

  return (
    <group>
      {/* ballast / viaduct body */}
      <mesh position={[0, 0.4, 0]} receiveShadow>
        <tubeGeometry args={[route.curve, 70, 3.1, 5, false]} />
        <meshStandardMaterial color="#0a1220" roughness={0.95} flatShading />
      </mesh>
      {curves.map((curve, index) => (
        <mesh key={index}>
          <tubeGeometry args={[curve, 64, 0.42, 5, false]} />
          <meshStandardMaterial
            color={railColor}
            metalness={0.65}
            roughness={0.32}
            transparent={railOpacity < 1}
            opacity={railOpacity}
            emissive={active ? theme.accent : '#000000'}
            emissiveIntensity={active ? 0.55 : 0}
          />
        </mesh>
      ))}
      <Instances limit={120} range={sleepers.length}>
        <boxGeometry args={[5.4, 0.32, 1.2]} />
        <meshStandardMaterial
          color={isRecovery ? '#6d3142' : '#2b3d56'}
          roughness={0.9}
          transparent={isRecovery && !active}
          opacity={isRecovery && !active ? 0.55 : 1}
        />
        {sleepers.map((sleeper, index) => (
          <Instance
            key={index}
            position={[sleeper.point.x, 0.95, sleeper.point.z]}
            rotation={[0, sleeper.heading, 0]}
          />
        ))}
      </Instances>
      {route.junction && (
        <group position={[route.points[0]!.x, 1.5, route.points[0]!.z]}>
          <mesh rotation={[0, Math.PI / 4, 0]}>
            <boxGeometry args={[3.2, 0.5, 3.2]} />
            <meshStandardMaterial color={theme.warning} emissive={theme.warning} emissiveIntensity={0.35} />
          </mesh>
        </group>
      )}
    </group>
  );
});
