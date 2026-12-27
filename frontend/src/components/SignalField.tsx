import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { AdditiveBlending, Color, Group, MathUtils } from 'three';

// A single line-segment buffer keeps every filament in one draw call.
function Field() {
  const group = useRef<Group>(null);
  const geometry = useMemo(() => {
    const points: number[] = [],
      colors: number[] = [];
    const mint = new Color('#97ffdc'),
      teal = new Color('#087681');
    for (let i = 0; i < 86; i++) {
      const u = (i / 86) * Math.PI * 2;
      for (let j = 0; j < 300; j++) {
        for (const k of [j, j + 1]) {
          const t = (k * Math.PI) / 150;
          const phase = u + 3 * t;
          const radius = 1.54 + 0.32 * Math.sin(3 * t) + 0.39 * Math.cos(phase);
          const z = 0.62 * Math.cos(3 * t) + 0.42 * Math.sin(phase);
          points.push(radius * Math.cos(t), radius * Math.sin(t), z);
          const color = teal
            .clone()
            .lerp(
              mint,
              MathUtils.clamp(0.5 + 0.4 * z + 0.18 * Math.cos(phase), 0, 1),
            );
          colors.push(color.r, color.g, color.b);
        }
      }
    }
    return [new Float32Array(points), new Float32Array(colors)];
  }, []);
  useFrame(({ clock, pointer }, dt) => {
    if (!group.current) return;
    const rotation = group.current.rotation;
    rotation.z += Math.min(dt, 0.04) * 0.07;
    rotation.x = MathUtils.damp(
      rotation.x,
      0.58 + 0.14 * Math.sin(clock.elapsedTime * 0.38) + pointer.y * 0.36,
      4,
      dt,
    );
    rotation.y = MathUtils.damp(rotation.y, -0.24 + pointer.x * 0.45, 4, dt);
  });
  return (
    <group ref={group} rotation={[0.58, -0.24, 0.35]}>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[geometry[0], 3]}
          />
          <bufferAttribute attach="attributes-color" args={[geometry[1], 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          transparent
          opacity={0.34}
          vertexColors
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>
      <Sparkles
        count={76}
        scale={4.8}
        size={2.6}
        speed={0.25}
        color="#99ffdd"
      />
    </group>
  );
}
export default function SignalField({
  active,
  ready,
}: {
  active: boolean;
  ready: () => void;
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? 'always' : 'never'}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      camera={{ position: [0, 0, 7], fov: 41 }}
      onCreated={ready}
    >
      <Field />
    </Canvas>
  );
}
