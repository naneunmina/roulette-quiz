export function product(times: number[]) {
    return times.length === 2 ? (times[0] % 10) * (times[1] % 10) : null;
}
export function displayTime(ticks: number) {
    return (ticks / 100).toFixed(2);
}
