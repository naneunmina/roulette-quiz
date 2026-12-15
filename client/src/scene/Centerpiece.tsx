import React, { useRef } from 'react';
import { Shape, type Group } from 'three';
import { useFrame } from '@react-three/fiber';

const emblem = new Shape();
emblem.moveTo(-0.66, 0.12);
for (const [x, y] of [
    [-0.63, 0.22],
    [-0.13, 0.22],
    [-0.08, 0.26],
    [0.25, 0.26],
    [0.32, 0.21],
    [0.39, 0.25],
    [0.37, 0.14],
    [0.44, 0.06],
    [0.56, -0.25],
    [0.48, -0.31],
    [0.28, -0.31],
    [0.18, -0.05],
    [0.04, -0.095],
    [-0.1, -0.05],
    [-0.14, 0.03],
    [-0.19, 0.065],
    [-0.66, 0.065],
]) {
    emblem.lineTo(x, y);
}
emblem.closePath();
export function Centerpiece({
    impact,
    owner,
    destination,
}: {
    impact: boolean;
    owner?: number;
    destination?: number;
}) {
    const prop = useRef<Group>(null);
    const burst = useRef<Group>(null);
    const progress = useRef(0);
    const reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
    ).matches;

    const halo = useRef<Group>(null);
    const elapsed = useRef(0);
    React.useLayoutEffect(() => {
        elapsed.current = 0;
    }, [impact]);
    useFrame((_, dt) => {
        elapsed.current += dt;
        const obj = prop.current;
        if (obj && burst.current) {
            const active =
                owner !== undefined && (!impact || elapsed.current < 0.55);
            const delta = Math.min(dt, 0.05);
            progress.current = reduced
                ? Number(active)
                : Math.min(
                      1,
                      Math.max(
                          0,
                          progress.current + ((active ? 1 : -1) * delta) / 0.52,
                      ),
                  );
            const u = progress.current;
            const k = u * u * (3 - 2 * u);
            const a = ((owner ?? 0) * Math.PI) / 3;
            const b = ((destination ?? (owner ?? 0) + 3) * Math.PI) / 3;
            const x = 1.52 * Math.sin(a),
                z = 1.52 * Math.cos(a);
            const heading = Math.atan2(
                2.3 * Math.cos(b) - z,
                x - 2.3 * Math.sin(b),
            );
            const diff = heading - obj.rotation.y;
            const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
            const time = elapsed.current;
            const pulse =
                impact && !reduced && time > 0.13 && time < 0.27
                    ? Math.sin(((time - 0.13) * Math.PI) / 0.14)
                    : 0;
            burst.current.visible = pulse > 0;
            burst.current.scale.setScalar(0.3 + pulse * 0.8);
            obj.position.set(
                x * k,
                0.414 + 0.38 * k + 0.15 * Math.sin(Math.PI * k),
                -0.08 + (z + 0.08) * k,
            );
            obj.rotation.set(
                (-Math.PI / 2) * (1 - k),
                active
                    ? obj.rotation.y +
                          turn * (reduced ? 1 : 1 - Math.exp(-24 * delta))
                    : obj.rotation.y * (reduced ? 0 : Math.exp(-9 * delta)),
                -0.17 * pulse,
                'YXZ',
            );
        }
        const t = Math.min(1, elapsed.current / 1.15);
        const lift =
            impact &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? Math.sin(Math.PI * t) ** 2
                : 0;
        if (halo.current) {
            halo.current.visible = lift > 0.02;
            halo.current.scale.setScalar(0.6 + lift * 0.67);
        }
    });
    return (
        <>
            {' '}
            <group position={[0, 0, -0.08]}>
                <mesh position={[0, 0.24, 0]} scale={[1, 1, 0.7]}>
                    <cylinderGeometry args={[0.82, 0.86, 0.052, 64]} />
                    <meshStandardMaterial color='#967147' metalness={0.48} />
                </mesh>
                <mesh position={[0, 0.269, 0]} scale={[1, 1, 0.7]}>
                    <cylinderGeometry args={[0.79, 0.79, 0.014, 64]} />
                    <meshStandardMaterial color='#44131a' />
                </mesh>
                <group
                    ref={halo}
                    visible={false}
                    position={[0, 0.282, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                >
                    <mesh>
                        <ringGeometry args={[0.91, 0.926, 80]} />
                        <meshBasicMaterial
                            color='#e2a750'
                            transparent
                            opacity={0.68}
                        />
                    </mesh>
                    <mesh>
                        <ringGeometry args={[0.968, 0.975, 80]} />
                        <meshBasicMaterial color='#ca4c36' />
                    </mesh>
                </group>
            </group>
            <group ref={prop}>
                <group ref={burst} visible={false} position={[-0.75, 0.15, 0]}>
                    <pointLight color='#ffbc67' intensity={5} distance={3} />
                    <mesh scale={[1.65, 0.75, 0.75]}>
                        <icosahedronGeometry args={[0.14, 0]} />
                        <meshBasicMaterial color='#fff4cb' />
                    </mesh>
                </group>
                <mesh
                    rotation={[0, 0, Math.PI / 2]}
                    position={[0.035, 0.125, 0]}
                >
                    <cylinderGeometry args={[0.135, 0.135, 0.29, 12]} />
                    <meshStandardMaterial
                        color='#666874'
                        metalness={0.45}
                        roughness={0.31}
                    />
                </mesh>
                {[-0.095, 0.165].map((x) => (
                    <mesh
                        key={x}
                        rotation={[0, 0, Math.PI / 2]}
                        position={[x, 0.125, 0]}
                    >
                        <cylinderGeometry args={[0.139, 0.139, 0.016, 24]} />
                        <meshStandardMaterial color='#bd9257' />
                    </mesh>
                ))}
                <mesh
                    position={[-0.43, 0.15, 0]}
                    rotation={[0, 0, Math.PI / 2]}
                >
                    <cylinderGeometry args={[0.076, 0.076, 0.49, 12]} />
                    <meshStandardMaterial color='#474651' metalness={0.4} />
                </mesh>
                <mesh
                    position={[-0.677, 0.15, 0]}
                    rotation={[0, Math.PI / 2, 0]}
                >
                    <circleGeometry args={[0.05, 24]} />
                    <meshBasicMaterial color='#080709' side={2} />
                </mesh>
                <mesh position={[0.37, -0.15, 0]} rotation={[0, 0, 0.41]}>
                    <boxGeometry args={[0.18, 0.29, 0.121]} />
                    <meshStandardMaterial color='#562c21' />
                </mesh>
                <group position={[0, 0, -0.0375]}>
                    <mesh>
                        <extrudeGeometry
                            args={[
                                emblem,
                                {
                                    depth: 0.075,
                                    bevelThickness: 0.018,
                                    bevelSize: 0.014,
                                    bevelSegments: 2,
                                },
                            ]}
                        />
                        <meshStandardMaterial
                            attach='material-0'
                            color='#36343b'
                        />
                        <meshStandardMaterial
                            attach='material-1'
                            color='#d3a25d'
                            metalness={0.34}
                        />
                    </mesh>
                </group>
            </group>
        </>
    );
}
