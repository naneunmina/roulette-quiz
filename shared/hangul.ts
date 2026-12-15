export function split(word: string) {
    const extra: Record<string, string> = {
        ㅘ: 'ㅗㅏ',
        ㅙ: 'ㅗㅐ',
        ㅚ: 'ㅗㅣ',
        ㅝ: 'ㅜㅓ',
        ㅞ: 'ㅜㅔ',
        ㅟ: 'ㅜㅣ',
        ㅢ: 'ㅡㅣ',
        ㄳ: 'ㄱㅅ',
        ㄵ: 'ㄴㅈ',
        ㄶ: 'ㄴㅎ',
        ㄺ: 'ㄹㄱ',
        ㄻ: 'ㄹㅁ',
        ㄼ: 'ㄹㅂ',
        ㄽ: 'ㄹㅅ',
        ㄾ: 'ㄹㅌ',
        ㄿ: 'ㄹㅍ',
        ㅀ: 'ㄹㅎ',
        ㅄ: 'ㅂㅅ',
    };
    return [...word].flatMap((c) => {
        const n = c.charCodeAt(0) - 44032;
        const chars =
            'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor(n / 588)] +
            'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'[
                Math.floor(n / 28) % 21
            ] +
            ('ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'[
                (n % 28) - 1
            ] ?? '');
        return [...chars].flatMap((x) => [...(extra[x] ?? x)]);
    });
}
export function normalize(text: string) {
    return text.normalize('NFC').trim().replace(/\s+/g, ' ');
}

export const kordleSize = 6;
export function isKordleWord(word: string) {
    return /^[가-힣]{2,3}$/.test(word) && split(word).length === kordleSize;
}
