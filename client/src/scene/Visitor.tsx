import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { type Group, type PointLight, type MeshStandardMaterial } from 'three';

const disguises = [
    ['#e2ceb2', '#8f2319', 0.32, 0.19, 0.27], // fox
    ['#283543', '#cda76a', 0.38, 0.075, 0.14], // hare
    ['#521c1a', '#ac895c', 0.23, 0.18, 0.32],
    ['#c2b7a3', '#352322', 0.14, 0.22, 0.4],
    ['#352538', '#c89971', 0.37, 0.14, 0.42],
    ['#967034', '#241617', 0.27, 0.17, 0.15],
    ['#191a22', '#ba9255', 0.125, 0.146, 0.64],
    ['#a4adb3', '#263445', 0.26, 0.127, 0.31],
] as const;
export function Visitor({
    attentive,
    seat,
    soul,
    connected,
}: {
    attentive: boolean;
    seat: number;
    soul: boolean;
    connected: boolean;
}) {
    const head = useRef<Group>(null);
    const [base, trim, height, width, tilt] = disguises[seat];
    const color = soul ? '#497578' : connected ? base : '#474445';
    const edge = soul ? '#ade5e8' : trim;
    const owl = seat === 3;
    useFrame(({ clock }) => {
        if (!head.current) {
            return;
        }
        const t = clock.elapsedTime;
        head.current.rotation.z = Math.sin(seat * 4.3 + t * 0.33) * 0.04;
        head.current.rotation.y = Math.sin(t * 0.52 + seat) * 0.1;
        head.current.rotation.x = connected
            ? (attentive ? -0.11 : 0.09) + Math.sin(t * 0.45) * 0.045
            : 0.46;
    });
    return (
        <group ref={head} position={[0, 1.32, 0.05]} scale={[0.78, 1.02, 0.88]}>
            <mesh scale={[0.275, 0.317, 0.26]} position={[0, -0.02, -0.08]}>
                <sphereGeometry args={[1, 20, 16]} />
                <meshStandardMaterial color='#131317' />
            </mesh>
            <mesh scale={[0.32, 0.325, 0.25]} position={[0, 0, 0.04]}>
                <icosahedronGeometry args={[1, 1]} />
                <meshStandardMaterial
                    color={color}
                    roughness={0.52}
                    metalness={0.18}
                    flatShading
                />
            </mesh>
            <mesh position={[0, -0.086, 0.182]} scale={[0.194, 0.216, 0.15]}>
                <octahedronGeometry />
                <meshStandardMaterial
                    color={color}
                    roughness={0.52}
                    metalness={0.18}
                    flatShading
                />
            </mesh>
            {[-1, 1].map((d) => (
                <group key={d}>
                    {seat === 2 ? (
                        <group scale={[d, 1, 1]}>
                            <mesh
                                position={[0.295, 0.151, 0]}
                                rotation={[0, 0.23, 0.52]}
                            >
                                <torusGeometry
                                    args={[0.158, 0.058, 8, 20, Math.PI * 1.65]}
                                />
                                <meshStandardMaterial
                                    color='#bf8847'
                                    flatShading
                                />
                            </mesh>
                            <mesh position={[0.328, 0.11, 0.01]}>
                                <torusGeometry
                                    args={[0.077, 0.028, 6, 12, 4.1]}
                                />
                                <meshStandardMaterial color={edge} />
                            </mesh>
                        </group>
                    ) : seat === 4 ? (
                        <group scale={[d, 1, 1]}>
                            {[
                                [-0.06, 0.26, 0.28, 0.029],
                                [0.09, 0.34, 0.2, 0.029],
                                [0.41, 0.55, 0.17, 0.018],
                                [-0.88, 0.44, 0.14, 0.022],
                            ].map(([r, y, h, w], i) => (
                                <mesh
                                    key={i}
                                    position={[
                                        [0.19, 0.254, 0.231, 0.338][i],
                                        y,
                                        0,
                                    ]}
                                    rotation={[0, 0, r]}
                                >
                                    <cylinderGeometry
                                        args={[
                                            i > 1 ? 0.003 : w,
                                            w * 1.6,
                                            h * 1.48,
                                            6,
                                        ]}
                                    />
                                    <meshStandardMaterial
                                        color='#d5b68b'
                                        flatShading
                                    />
                                </mesh>
                            ))}
                            <mesh
                                position={[0.32, 0.13, 0.018]}
                                rotation={[0, 0, -1.25]}
                                scale={[0.072, 0.165, 0.04]}
                            >
                                <octahedronGeometry />
                                <meshStandardMaterial color={color} />
                            </mesh>
                        </group>
                    ) : seat === 5 ? (
                        <group scale={[d, 1, 1]}>
                            {[0, 1, 2].map((i) => (
                                <mesh
                                    key={i}
                                    position={[0.258, 0.17 - i * 0.078, -0.02]}
                                    rotation={[0, 0, -0.8 - i * 0.35]}
                                    scale={[0.077, 0.235 - i * 0.03, 0.068]}
                                >
                                    <octahedronGeometry />
                                    <meshStandardMaterial
                                        color={i === 1 ? edge : color}
                                        flatShading
                                    />
                                </mesh>
                            ))}
                        </group>
                    ) : seat === 3 ? (
                        <mesh
                            position={[d * 0.14, 0.041, 0.237]}
                            rotation={[0, d * 0.47, 0]}
                        >
                            <torusGeometry args={[0.139, 0.014, 8, 32]} />
                            <meshStandardMaterial color='#dfad62' />
                        </mesh>
                    ) : (
                        <group
                            position={[d * 0.18, 0.17 + height * 0.27, 0.01]}
                            rotation={[0, 0, -d * tilt]}
                        >
                            <mesh scale={[width, height, 0.105]}>
                                {seat === 1 ? (
                                    <sphereGeometry args={[1, 10, 12]} />
                                ) : (
                                    <octahedronGeometry />
                                )}
                                <meshStandardMaterial
                                    color={color}
                                    flatShading
                                />
                            </mesh>
                            <mesh
                                position={[0, 0, 0.064]}
                                scale={[width * 0.61, height * 0.74, 0.055]}
                            >
                                {seat === 1 ? (
                                    <sphereGeometry args={[1, 10, 12]} />
                                ) : (
                                    <octahedronGeometry />
                                )}
                                <meshStandardMaterial
                                    color={edge}
                                    flatShading
                                />
                            </mesh>
                        </group>
                    )}
                    <group
                        position={[d * 0.133, 0.012, 0.237]}
                        rotation={[0, d * 0.43, d * (owl ? 0 : 0.24)]}
                    >
                        <mesh scale={[0.136, owl ? 0.082 : 0.056, 0.04]}>
                            <sphereGeometry args={[1, 12, 8]} />
                            <meshStandardMaterial
                                color={edge}
                                metalness={0.36}
                                flatShading
                            />
                        </mesh>
                        <mesh
                            position={[0, 0, 0.017]}
                            scale={[0.117, owl ? 0.071 : 0.044, 0.037]}
                        >
                            <sphereGeometry args={[1, 18, 10]} />
                            <meshBasicMaterial color='#09080b' />
                        </mesh>
                        {connected && (
                            <mesh
                                position={[-d * 0.013, 0.003, 0.054]}
                                scale={[0.009, 0.012, 0.008]}
                            >
                                <octahedronGeometry />
                                <meshBasicMaterial
                                    color={soul ? '#a9ffff' : '#ffe6aa'}
                                />
                            </mesh>
                        )}
                    </group>
                    <mesh
                        position={[d * 0.188, -0.092, 0.219]}
                        rotation={[0, d * 0.54, d * 0.54]}
                        scale={[0.099, 0.013, 0.017]}
                    >
                        <octahedronGeometry />
                        <meshBasicMaterial color={edge} />
                    </mesh>
                    <mesh
                        position={[d * 0.144, 0.119, 0.24]}
                        rotation={[0, d * 0.43, d * 0.48]}
                        scale={[0.122, 0.021, 0.019]}
                    >
                        <octahedronGeometry />
                        <meshStandardMaterial color={edge} />
                    </mesh>
                </group>
            ))}
            <mesh
                position={[0, -0.125, 0.328]}
                rotation={[seat === 5 ? 0.61 : 0, 0, 0]}
                scale={
                    seat === 5
                        ? [0.086, 0.098, 0.207]
                        : [0.057, owl ? 0.104 : 0.043, 0.048]
                }
            >
                <octahedronGeometry />
                <meshStandardMaterial color={owl ? '#d29d45' : '#17121a'} />
            </mesh>
            {seat === 6 && (
                <mesh
                    position={[0, 0.12, 0.285]}
                    rotation={[0, 0, Math.PI / 4]}
                >
                    <boxGeometry args={[0.072, 0.072, 0.018]} />
                    <meshStandardMaterial color={edge} metalness={0.6} />
                </mesh>
            )}
            {seat === 7 &&
                [-1, 1].map((d) => (
                    <mesh
                        key={d}
                        position={[d * 0.174, -0.155, 0.19]}
                        scale={[0.075, 0.192, 0.066]}
                        rotation={[0, 0, d * 0.34]}
                    >
                        <octahedronGeometry />
                        <meshStandardMaterial color={color} />
                    </mesh>
                ))}
            {seat === 0 &&
                [-1, 1].map((d) => (
                    <group key={d}>
                        {[0, 1, 2].map((n) => (
                            <mesh
                                key={n}
                                position={[d * 0.22, -0.06 - n * 0.04, 0.208]}
                                scale={[0.11 - n * 0.015, 0.012, 0.013]}
                                rotation={[0, d * 0.65, d * 0.35]}
                            >
                                <octahedronGeometry />
                                <meshBasicMaterial color={edge} />
                            </mesh>
                        ))}
                    </group>
                ))}
            {seat === 2 &&
                [-1, 1].map((d) => (
                    <mesh
                        key={d}
                        position={[0.085 * d, -0.175, 0.294]}
                        rotation={[0, 0, -0.25 * d]}
                    >
                        <coneGeometry args={[0.022, 0.096, 6]} />
                        <meshStandardMaterial color='#fff1c6' />
                    </mesh>
                ))}
            <mesh position={[0, 0.166, 0.255]} scale={[0.036, 0.076, 0.02]}>
                <octahedronGeometry />
                <meshStandardMaterial color={edge} />
            </mesh>
            <mesh position={[0, -0.335, 0.224]} scale={[0.056, 0.08, 0.03]}>
                <octahedronGeometry />
                <meshStandardMaterial color='#e4b467' />
            </mesh>
        </group>
    );
}
export function FaultyLamp({ active }: { active: boolean }) {
    const inDip = useRef(false);
    const light = useRef<PointLight>(null),
        bulb = useRef<MeshStandardMaterial>(null);
    useFrame(({ clock }) => {
        if (!light.current || !bulb.current) {
            return;
        }
        const t = clock.elapsedTime;
        const phase = t % 13.7;
        const gap = Math.min(
            Math.abs(phase - 3.3),
            Math.abs(phase - 9.7),
            Math.abs(phase - 10.25),
        );
        const power = active
            ? 1 -
              0.65 * Math.exp((-gap * gap) / 0.014) +
              0.024 * Math.sin(t * 16)
            : 1;
        if (power < 0.72 && !inDip.current) {
            window.dispatchEvent(new Event('lamp:dip'));
        }
        inDip.current = power < 0.72;
        light.current.intensity = 17 * power;
        bulb.current.emissiveIntensity = 0.85 * power * power;
    });
    return (
        <>
            <pointLight
                ref={light}
                position={[0, 2.85, 0.2]}
                color='#ffdfb4'
                intensity={17}
            />
            <mesh position={[0, 2.987, 0]}>
                <cylinderGeometry args={[0.77, 0.77, 0.025, 48]} />
                <meshStandardMaterial ref={bulb} emissive='#ffdb9f' />
            </mesh>
        </>
    );
}
