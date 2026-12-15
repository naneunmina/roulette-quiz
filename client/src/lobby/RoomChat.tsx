import { useState, useEffect, useRef } from 'react';
import { socket } from '../net/socket.js';
import {
    chatLimit,
    type ChatMessage,
    type Ack,
} from '../../../shared/protocol.js';

export function RoomChat({
    code,
    self,
    online,
}: {
    code: string;
    self: string;
    online: boolean;
}) {
    const [open, toggle] = useState(false);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [unread, count] = useState(0);
    const [text, write] = useState('');
    const [error, warn] = useState('');
    const [busy, pending] = useState(false);
    const log = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const previous = useRef<HTMLElement | null>(null);
    const follow = useRef(true);
    useEffect(() => {
        function receive(m: ChatMessage) {
            if (m.roomCode !== code) {
                return;
            }
            if (m.playerId === self) {
                follow.current = true;
            }
            setMessages((old) => [...old.slice(-79), m]);
            if (!open && m.playerId !== self) {
                count((n) => n + 1);
            }
        }
        socket.on('chat:message', receive);
        return () => {
            socket.off('chat:message', receive);
        };
    }, [code, self, open]);
    useEffect(() => {
        if (open) {
            follow.current = true;
            input.current?.focus();
        }
    }, [open]);
    useEffect(() => {
        if (log.current && follow.current) {
            log.current.scrollTop = log.current.scrollHeight;
        }
    }, [messages, open]);
    function close() {
        toggle(false);
        previous.current?.focus({ preventScroll: true });
    }
    async function send() {
        if (!text.trim() || busy || !socket.connected) {
            return;
        }
        pending(true);
        warn('');
        try {
            const reply: Ack = await socket
                .timeout(5000)
                .emitWithAck('chat:send', { text });
            if (reply.ok) {
                write('');
            } else {
                warn(reply.error.message);
            }
        } catch {
            warn('전송을 확인하지 못했어요.');
        } finally {
            pending(false);
        }
    }
    return (
        <aside
            className='room-chat'
            aria-label='방 채팅'
            onKeyDown={(e) => {
                e.stopPropagation();
                if (e.nativeEvent.isComposing) {
                    return;
                }
                if (e.key === 'Escape' && open) {
                    e.preventDefault();
                    close();
                }
            }}
        >
            {open ? (
                <>
                    <div className='chat-head'>
                        방 채팅
                        <button
                            type='button'
                            onClick={close}
                            aria-label='채팅 닫기'
                        >
                            닫기 Esc
                        </button>
                    </div>
                    <div
                        role='log'
                        ref={log}
                        onScroll={(e) => {
                            const el = e.currentTarget;
                            follow.current =
                                el.scrollHeight -
                                    el.scrollTop -
                                    el.clientHeight <
                                24;
                        }}
                    >
                        {!messages.length && (
                            <span>같은 방에 있는 사람에게만 보여요.</span>
                        )}
                        {messages.map((m) => (
                            <div key={m.id}>
                                <b>{m.playerId === self ? '나' : m.nickname}</b>{' '}
                                {m.text}
                            </div>
                        ))}
                    </div>
                    {error && <small role='alert'>{error}</small>}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            void send();
                        }}
                    >
                        <input
                            ref={input}
                            aria-label='채팅 메시지'
                            placeholder={online ? '메시지 입력' : '연결 중…'}
                            value={text}
                            maxLength={chatLimit}
                            readOnly={busy}
                            disabled={!online}
                            onChange={(e) => write(e.target.value)}
                        />
                        <button
                            disabled={busy || !online || !text.trim()}
                            onMouseDown={(e) => e.preventDefault()}
                        >
                            전송
                        </button>
                    </form>
                </>
            ) : (
                <button
                    className='chat-open'
                    onMouseDown={(e) => {
                        e.preventDefault();
                        previous.current =
                            document.activeElement as HTMLElement;
                    }}
                    onClick={() => {
                        toggle(true);
                        count(0);
                    }}
                >
                    방 채팅{' '}
                    {unread > 0 && <b>{unread > 79 ? '79+' : unread}</b>}
                </button>
            )}
        </aside>
    );
}
