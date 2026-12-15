import React, { useState } from 'react';
import { socket } from '../net/socket.js';

export function Lobby() {
    const [online, setOnline] = useState(socket.connected);
    React.useEffect(() => {
        const sync = () => setOnline(socket.connected);
        socket.on('connect', sync).on('disconnect', sync);
        sync();
        return () => {
            socket.off('connect', sync).off('disconnect', sync);
        };
    }, []);
    const [code, setCode] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    async function request(create: boolean) {
        setBusy(true);
        try {
            const response = await fetch(
                '/api/rooms' + (create ? '' : '/' + code),
                { method: create ? 'POST' : 'GET' },
            );
            if (!create && response.status === 404) {
                return setMessage('방을 찾을 수 없어요.');
            }
            if (!response.ok) {
                throw Error();
            }
            const data = await response.json();
            if (create) {
                setCode(data.roomCode);
            }
            setMessage(
                create
                    ? '방 코드 ' + data.roomCode + ' · 5분간 유효'
                    : code + ' · 대기 중',
            );
        } catch {
            setMessage('요청에 실패했어요. 다시 시도해 주세요.');
        } finally {
            setBusy(false);
        }
    }
    return (
        <main>
            <small>● {online ? '서버 연결됨' : '연결 중'}</small>
            <h1>룰렛 퀴즈</h1>
            <button disabled={busy} onClick={() => request(true)}>
                방 만들기
            </button>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void request(false);
                }}
            >
                <input
                    aria-label='방 코드'
                    placeholder='방 코드'
                    required
                    pattern='[A-Z]{4}'
                    maxLength={4}
                    disabled={busy}
                    value={code}
                    onChange={(e) => {
                        setCode(e.target.value.toUpperCase());
                        setMessage('');
                    }}
                />
                <button disabled={busy}>코드 확인</button>
            </form>
            <output>{message}</output>
        </main>
    );
}
