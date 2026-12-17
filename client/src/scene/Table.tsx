import { Centerpiece } from './Centerpiece.js';
// fix: 말풍선 띄우려고 가져옴
import { ChatBubble } from './chat/ChatBubble.js';
import { useChatBubbles } from './chat/useChatBubbles.js';
import { FaultyLamp, Visitor } from './Visitor.js';
import React from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { Group } from 'three';
import type { PlayerPublic } from '../../../shared/protocol.js';

const coats = [
    '#211a19',
    '#181e26',
    '#301719',
    '#15221f',
    '#241a22',
    '#292319',
];
function Eyes({ yaw, self }: { yaw: number; self: boolean }) {
    const pitch = self ? -0.69 : -0.11;
    const reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
    ).matches;
    useFrame(({ camera }, dt) => {
        const speed = 1 - Math.exp(-12 * dt);
        camera.rotation.set(
            camera.rotation.x + (pitch - camera.rotation.x) * speed,
            camera.rotation.y + (yaw - camera.rotation.y) * speed,
            0,
            'YXZ',
        );
    });

    const { camera, size, invalidate } = useThree();
    React.useLayoutEffect(() => {
        if (!('isPerspectiveCamera' in camera)) {
            return;
        }
        const aspect = size.width / size.height;
        camera.fov = (2 * Math.atan(1.5 / aspect) * 180) / Math.PI;
        camera.position.set(0, 1.21, 2.85);
        if (reduced) {
            camera.rotation.set(pitch, yaw, 0, 'YXZ');
        }
        camera.setViewOffset(
            size.width,
            size.height,
            0,
            size.height * 0.06,
            size.width,
            size.height,
        );
        camera.updateProjectionMatrix();
        invalidate();
    }, [camera, size, yaw, pitch, reduced, invalidate]);
    return null;
}

function Guest({
    deciding,
    highlight,
    person,
    angle,
    impact,
    bubble,
}: {
    deciding: boolean;
    highlight: boolean;
    person?: PlayerPublic;
    angle: number;
    impact: boolean;
    // fix: 방금 한 말, 없으면 안 뜸
    bubble?: string;
}) {
    const body = React.useRef<Group>(null);
    const elapsed = React.useRef(0);
    const fall = React.useRef(0);
    const reaction = React.useRef(0);
    React.useLayoutEffect(() => {
        reaction.current = 0;
    }, [impact]);
    React.useLayoutEffect(() => {
        elapsed.current = window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches
            ? 1
            : 0;
    }, [person?.id]);

    const x = Math.sin(angle) * 2.3,
        z = Math.cos(angle) * 2.3;
    const soul = person?.status === 'soul';
    React.useLayoutEffect(() => {
        fall.current = 0;
    }, [soul]);
    const tint = person?.connected ? coats[person.seat] : '#34312e';
    useFrame(({ clock }, delta) => {
        if (body.current) {
            elapsed.current = Math.min(1, elapsed.current + delta / 0.72);
            const settling = (1 - elapsed.current) ** 3;
            body.current.position.z = -0.18 * settling;
            fall.current = Math.min(1, fall.current + delta / 1.2);
            const slump = soul ? 0.42 * Math.max(0, fall.current * 2 - 1) : 0;
            reaction.current += delta;
            const recoil =
                impact && !soul
                    ? Math.sin(
                          Math.PI *
                              Math.min(
                                  1,
                                  Math.max(0, (reaction.current - 0.52) / 0.42),
                              ),
                      )
                    : 0;
            body.current.rotation.x = 0.18 * settling + slump - 0.09 * recoil;
            body.current.position.y =
                0.54 * settling -
                slump * 0.44 +
                Math.sin(clock.elapsedTime * 1.6 + angle) * 0.012;
        }
    });
    const cloth = {
        color: soul ? '#82a9ad' : tint,
        transparent: !!soul,
        opacity: soul ? 0.46 : 1,
    };
    return (
        <group position={[x, 0, z]} rotation={[0, Math.atan2(-x, 1.95 - z), 0]}>
            <mesh position={[0, 0.47, -0.31]}>
                <boxGeometry args={[0.94, 1.9, 0.14]} />
                <meshStandardMaterial color='#33241f' />
            </mesh>
            <mesh position={[0, 0.47, -0.22]}>
                <boxGeometry args={[0.82, 1.8, 0.06]} />
                <meshStandardMaterial color='#4a2822' />
            </mesh>
            {person && (
                <>
                    {highlight && (
                        <>
                            <pointLight
                                position={[0, 1.84, 0.68]}
                                color='#ffce84'
                                intensity={3.6}
                                distance={2.7}
                            />
                            <pointLight
                                position={[0, 1.42, -0.43]}
                                color='#ff7821'
                                intensity={1.9}
                                distance={1.8}
                            />
                            <mesh position={[0, 0.95, -0.19]}>
                                <boxGeometry args={[1.025, 1.4, 0.025]} />
                                <meshBasicMaterial color='#ab5921' />
                            </mesh>
                            <mesh position={[0, 0.95, -0.161]}>
                                <boxGeometry args={[0.985, 1.36, 0.025]} />
                                <meshStandardMaterial color='#802618' />
                            </mesh>
                        </>
                    )}
                    <group ref={body}>
                        <mesh
                            position={[0, 0.88, 0.245]}
                            scale={[0.129, 0.225, 0.046]}
                        >
                            <octahedronGeometry />
                            <meshStandardMaterial color='#9b886f' />
                        </mesh>
                        <mesh
                            position={[0, 0.756, 0.29]}
                            scale={[0.049, 0.21, 0.026]}
                        >
                            <octahedronGeometry />
                            <meshStandardMaterial color='#430e13' />
                        </mesh>
                        {[-1, 1].map((side) => (
                            <mesh
                                key={side}
                                position={[side * 0.215, 0.87, 0.225]}
                                rotation={[0, 0, -side * 0.51]}
                                scale={[0.09, 0.27, 0.068]}
                            >
                                <octahedronGeometry />
                                <meshStandardMaterial
                                    color='#343035'
                                    roughness={0.68}
                                />
                            </mesh>
                        ))}
                        <mesh position={[0, 0.46, 0]} scale={[1, 0.97, 0.65]}>
                            <cylinderGeometry args={[0.38, 0.49, 1, 16]} />
                            <meshStandardMaterial {...cloth} />
                        </mesh>
                        <mesh position={[0, 0.91, 0]} scale={[1, 0.43, 0.61]}>
                            <sphereGeometry args={[0.48, 24, 16]} />
                            <meshStandardMaterial {...cloth} />
                        </mesh>
                        <Visitor
                            seat={person.mask ?? person.seat}
                            attentive={highlight || deciding}
                            soul={!!soul}
                            connected={person.connected}
                        />{' '}
                        {[-1, 1].map((side) => (
                            <group key={side}>
                                <mesh
                                    position={[side * 0.133, 0.802, 0.24]}
                                    rotation={[0, 0, -side * 0.36]}
                                >
                                    <boxGeometry args={[0.094, 0.51, 0.036]} />
                                    <meshStandardMaterial color='#100f10' />
                                </mesh>
                                <mesh
                                    position={[side * 0.425, 0.625, 0.12]}
                                    rotation={[-0.37, 0, side * 0.18]}
                                >
                                    <capsuleGeometry
                                        args={[0.134, 0.44, 6, 16]}
                                    />
                                    <meshStandardMaterial {...cloth} />
                                </mesh>
                                <mesh
                                    position={[side * 0.36, 0.355, 0.495]}
                                    rotation={[1.55, -0.1, side * 0.31]}
                                >
                                    <capsuleGeometry
                                        args={[0.124, 0.42, 6, 16]}
                                    />
                                    <meshStandardMaterial {...cloth} />
                                </mesh>
                                <mesh
                                    position={[side * 0.26, 0.33, 0.838]}
                                    scale={[1, 0.63, 1.42]}
                                >
                                    <sphereGeometry args={[0.122]} />
                                    <meshStandardMaterial color='#211c19' />
                                </mesh>
                            </group>
                        ))}
                    </group>
                    <Html
                        center
                        position={[
                            0,
                            z > 0 && !highlight
                                ? 0.84
                                : (person.mask ?? person.seat) === 1 ||
                                    (person.mask ?? person.seat) === 4
                                  ? 2.15
                                  : 1.89,
                            0,
                        ]}
                        zIndexRange={[3, 1]}
                        style={{ pointerEvents: 'none' }}
                    >
                        {/* fix: 이름표 위에 말풍선 붙이려고 묶음 */}
                        <div className='nameplate-stack'>
                            {bubble && <ChatBubble text={bubble} />}
                            <span
                                className={
                                    highlight
                                        ? 'nameplate current-seat'
                                        : 'nameplate'
                                }
                            >
                                {highlight ? '◆  ' : person.isHost ? '♛ ' : ''}
                                {person.nickname}
                                {person.ready ? ' ✓' : ''}
                                {deciding ? ' · 선택 중' : ''}
                                {soul
                                    ? ' · 영혼'
                                    : !person.connected
                                      ? ' · 연결 끊김'
                                      : ''}
                            </span>
                        </div>
                    </Html>
                </>
            )}
        </group>
    );
}

function Chamber({ active }: { active: boolean }) {
    return (
        <>
            <color attach='background' args={['#100e0d']} />
            <fog attach='fog' args={['#100e0d', 5.5, 12]} />
            <ambientLight intensity={0.22} />
            <FaultyLamp active={active} />
            <pointLight
                position={[0, 1.6, -3.8]}
                color='#ce3926'
                intensity={16}
            />
            {Array.from({ length: 16 }, (_, i) => (
                <group key={i} rotation={[0, (i * Math.PI) / 8, 0]}>
                    <mesh position={[0, 1, -5.5]}>
                        <boxGeometry args={[2.22, 7, 0.2]} />
                        <meshStandardMaterial
                            color='#392924'
                            emissive='#100c09'
                        />
                    </mesh>
                    <mesh position={[1.04, 1, -5.35]}>
                        <boxGeometry args={[0.17, 7, 0.23]} />
                        <meshStandardMaterial color='#282222' />
                    </mesh>
                    <mesh position={[0, 0.12, -5.32]}>
                        <boxGeometry args={[2.18, 1.85, 0.12]} />
                        <meshStandardMaterial color='#3f2418' />
                    </mesh>
                    {[1.04, 2.86].map((y) => (
                        <mesh key={y} position={[0, y, -5.22]}>
                            <boxGeometry args={[2.2, 0.063, 0.15]} />
                            <meshStandardMaterial
                                color='#826043'
                                emissive='#180f09'
                            />
                        </mesh>
                    ))}
                    {i % 2 === 0 && (
                        <group position={[0, 1.94, -5.29]}>
                            <mesh>
                                <boxGeometry args={[0.96, 1.39, 0.09]} />
                                <meshStandardMaterial
                                    color='#815933'
                                    emissive='#22190f'
                                />
                            </mesh>
                            <mesh position={[0, 0, 0.06]}>
                                <boxGeometry args={[0.86, 1.28, 0.05]} />
                                <meshStandardMaterial
                                    color='#231c18'
                                    emissive='#130e0b'
                                />
                            </mesh>
                            <mesh
                                position={[0, 0.09, 0.095]}
                                scale={[0.28, 0.46, 0.02]}
                            >
                                <icosahedronGeometry args={[1, 1]} />
                                <meshStandardMaterial
                                    color='#45332a'
                                    emissive='#251911'
                                />
                            </mesh>
                        </group>
                    )}
                    {i % 2 === 1 && (
                        <mesh position={[0, 1.9, -5.31]}>
                            <cylinderGeometry args={[0.055, 0.055, 0.74]} />
                            <meshStandardMaterial emissive='#754437' />
                        </mesh>
                    )}
                </group>
            ))}
            <mesh position={[0, 3.22, 0]}>
                <cylinderGeometry args={[0.26, 0.82, 0.46, 48]} />
                <meshStandardMaterial color='#5b4024' />
            </mesh>
            <mesh>
                <cylinderGeometry args={[2, 1.95, 0.36, 80]} />
                <meshStandardMaterial color='#553021' />
            </mesh>
            <mesh position={[0, 0.19, 0]}>
                <cylinderGeometry args={[1.9, 1.9, 0.04, 80]} />
                <meshStandardMaterial color='#182923' roughness={0.97} />
            </mesh>
            {[1.78, 1.74].map((r) => (
                <mesh
                    key={r}
                    position={[0, 0.217, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                >
                    <torusGeometry args={[r, 0.006, 8, 96]} />
                    <meshStandardMaterial color='#b8995d' />
                </mesh>
            ))}
        </>
    );
}

export default function Table({
    propOwner,
    destination,
    holder,
    litSeat,
    focusSeat,
    players,
    impact,
    flicker,
    me,
}: {
    propOwner?: number;
    destination?: number;
    holder?: number;
    litSeat?: number;
    focusSeat?: number;
    players: PlayerPublic[];
    impact: boolean;
    flicker: boolean;
    me: string;
}) {
    // fix: 사람별 말풍선 받아오기
    const bubbles = useChatBubbles();
    const [yaw, turn] = React.useState(0);
    const drag = React.useRef<number | null>(null);
    const seat = players.find((p) => p.id === me)?.seat ?? 0;
    const choosing = focusSeat !== undefined;
    const [ready, setReady] = React.useState(false);
    React.useLayoutEffect(() => {
        if (!choosing) {
            setReady(false);
            return;
        }
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setReady(true);
            return;
        }
        const id = setTimeout(() => setReady(true), 550);
        return () => clearTimeout(id);
    }, [choosing]);
    const angle = (((focusSeat ?? seat) - seat) * Math.PI) / 3;
    const view =
        choosing && ready
            ? Math.atan2(-Math.sin(angle) * 2.3, 2.85 - Math.cos(angle) * 2.3)
            : yaw;
    React.useEffect(() => {
        drag.current = null;
        turn(0);
    }, [me, choosing]);

    return (
        <div
            className={choosing ? 'table-view choosing' : 'table-view'}
            aria-label={
                choosing
                    ? '좌우 방향키로 생존자 선택'
                    : '내 자리에서 본 원탁. 좌우 드래그로 시선 이동, 더블 클릭으로 정면 복귀'
            }
            onPointerDown={(e) => {
                if (choosing) {
                    return;
                }
                drag.current = e.clientX;
                e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
                if (choosing || drag.current === null) {
                    return;
                }
                const dx = e.clientX - drag.current;
                drag.current = e.clientX;
                turn((y) => Math.min(0.78, Math.max(-0.78, y + dx * 0.003)));
            }}
            onLostPointerCapture={() => {
                drag.current = null;
            }}
            onDoubleClick={() => turn(0)}
        >
            <Canvas
                frameloop={
                    window.matchMedia('(prefers-reduced-motion: reduce)')
                        .matches
                        ? 'demand'
                        : 'always'
                }
                dpr={[1, 1.5]}
                camera={{ near: 0.05, far: 22 }}
            >
                <Eyes yaw={view} self={ready && focusSeat === seat} />
                <Chamber active={flicker} />
                <Centerpiece
                    impact={impact}
                    owner={
                        propOwner === undefined ? undefined : propOwner - seat
                    }
                    destination={
                        destination === undefined
                            ? undefined
                            : destination - seat
                    }
                />
                {holder !== undefined && (
                    <group rotation={[0, ((holder - seat) * Math.PI) / 3, 0]}>
                        <group position={[0, 0.26, 1.36]}>
                            <pointLight
                                position={[0, 0.18, 0]}
                                color='#ffad57'
                                intensity={1.8}
                                distance={1.45}
                            />
                            <mesh rotation={[-Math.PI / 2, 0, 0]}>
                                <ringGeometry args={[0.114, 0.13, 48]} />
                                <meshBasicMaterial color='#ffc780' />
                            </mesh>
                        </group>
                    </group>
                )}
                {litSeat === seat && (
                    <group position={[0, 0.26, 1.58]}>
                        <pointLight
                            position={[0, 0.32, 0]}
                            color='#ffd096'
                            intensity={2}
                            distance={1.5}
                        />
                        <Html
                            center
                            style={{ pointerEvents: 'none' }}
                            zIndexRange={[3, 1]}
                        >
                            <span className='nameplate current-seat'>
                                나 ·{' '}
                                {players.find((p) => p.id === me)?.nickname}
                            </span>
                        </Html>
                    </group>
                )}
                {/* fix: 누가 앉았는지 먼저 찾고 말풍선 넘김 */}
                {[1, 2, 3, 4, 5].map((i) => {
                    const person = players.find(
                        (p) => p.seat === (seat + i) % 6,
                    );
                    return (
                        <Guest
                            deciding={holder === (seat + i) % 6}
                            highlight={litSeat === (seat + i) % 6}
                            key={i}
                            impact={impact}
                            angle={(i * Math.PI) / 3}
                            person={person}
                            bubble={person && bubbles[person.id]}
                        />
                    );
                })}
            </Canvas>
        </div>
    );
}
