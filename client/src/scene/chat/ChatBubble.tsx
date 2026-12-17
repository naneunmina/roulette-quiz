/*
Date: 16DEC2026
Author: Jung Minkyu
Purpose: 말풍선 모양 만드는 거 (긴 말은 2줄까지만 ㅋ 더 필요하면 합의 필요 알려주세요~)
*/
// Table.tsx 관련 내용. Table.tsx 파일 너무 길어서 별도 분리
export function ChatBubble({ text }: { text: string }) {
    return (
        <span className='chat-bubble'>
            <span className='chat-bubble-text'>{text}</span>
        </span>
    );
}
