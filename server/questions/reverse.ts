import { randomInt } from 'node:crypto';
import type { Reverse, Turn } from '../../shared/trials.js';
import { mix } from './trials.js';
export class ReverseGame {
    active: number;
    previous = -1;
    serial = 0;
    used: number[] = [];
    keys: number[] = [];
    finished: number[] = [];
    draws = new Map<number, { card: number; paired: boolean; from: number }>();
    hands: number[][];
    size: number;
    trap: number;
    until = 0;
    deadline: number;
    loser = -1;
    constructor(
        public type: Reverse,
        public names: string[],
        start: number,
    ) {
        const n = names.length;
        this.active = randomInt(n);
        this.size = n * 3;
        this.trap = randomInt(this.size);
        this.deadline =
            start +
            (type === 'bomb'
                ? randomInt(20000, 35001)
                : type === 'croc'
                  ? 84000
                  : 90000);
        this.hands = names.map(() => []);
        if (type === 'thief') {
            // Give each pair to distinct seats so nobody starts with an empty hand.
            const seats = mix(names.map((_, i) => i));
            const labels = mix(Array.from({ length: 2 * n }, (_, i) => i));
            for (const [i, card] of labels.entries()) {
                this.receive(seats[i % n], card);
                this.receive(seats[(i + 1 + Math.floor(i / n)) % n], card);
            }
            this.receive(randomInt(n), -1);
        }
        this.reset(start);
    }
    receive(i: number, c: number) {
        const h = this.hands[i],
            k = h.indexOf(c);
        if (k < 0) {
            h.push(c);
        } else {
            h.splice(k, 1);
        }
        mix(h);
    }
    collect() {
        this.hands.forEach((h, i) => {
            if (!h.length && !this.finished.includes(i)) {
                this.finished.push(i);
            }
        });
        if (this.finished.length === this.names.length - 1) {
            this.loser = this.hands.findIndex((h) => h.length > 0);
        }
    }
    next() {
        for (let i = 1; i <= this.names.length; i++) {
            const j = (this.active + i) % this.names.length;
            if (this.hands[j].length) {
                return j;
            }
        }
        return this.active;
    }
    reset(now: number) {
        this.until = now + 4000;
        this.keys =
            this.type === 'bomb'
                ? Array.from({ length: 3 }, () => randomInt(4))
                : [];
    }
    view(self: number): Turn {
        return {
            names: this.names,
            self,
            active: this.active,
            previous: this.previous,
            serial: this.serial,
            keys: this.keys,
            used: this.used,
            size: this.size,
            until: this.until,
            lastDraw: this.draws.get(self),
            hand: this.hands[self] ?? [],
            counts: this.hands.map((h) => h.length),
            from: this.next(),
            finished: this.finished,
        };
    }
    move(i: number, pick: number, serial: number, now: number) {
        if (
            i !== this.active ||
            serial !== this.serial ||
            !Number.isInteger(pick) ||
            pick < 0 ||
            this.loser >= 0 ||
            now >= this.deadline
        ) {
            return false;
        }
        if (this.type === 'bomb') {
            if (this.keys.length) {
                if (pick > 3) {
                    return false;
                }
                if (this.keys[0] === pick) {
                    this.keys.shift();
                } else {
                    this.keys = Array.from({ length: 3 }, () => randomInt(4));
                }
                this.serial++;
                return true;
            }
            if (
                pick === this.previous ||
                pick === i ||
                pick >= this.names.length
            ) {
                return false;
            }
            this.previous = i;
            this.active = pick;
        } else if (this.type === 'croc') {
            if (pick >= this.size || this.used.includes(pick)) {
                return false;
            }
            this.used.push(pick);
            if (pick === this.trap) {
                this.loser = i;
            }
            this.active = (i + 1) % this.names.length;
        } else {
            const h = this.hands[this.next()];
            if (pick >= h.length) {
                return false;
            }
            const card = h[pick];
            this.draws.set(i, {
                card,
                paired: this.hands[i].includes(card),
                from: this.next(),
            });
            this.receive(i, h.splice(pick, 1)[0]);
            this.collect();
            this.active = this.next();
        }
        this.serial++;
        this.reset(now);
        return true;
    }
    auto(now: number) {
        if (this.type === 'bomb') {
            this.keys = [];
            this.move(
                this.active,
                this.names.findIndex(
                    (_, i) => i !== this.active && i !== this.previous,
                ),
                this.serial,
                now,
            );
        } else if (this.type === 'croc') {
            this.move(
                this.active,
                mix(
                    Array.from({ length: this.size }, (_, i) => i).filter(
                        (i) => !this.used.includes(i),
                    ),
                )[0],
                this.serial,
                now,
            );
        } else {
            this.move(
                this.active,
                randomInt(this.hands[this.next()].length),
                this.serial,
                now,
            );
        }
    }
    finish() {
        if (this.loser < 0) {
            this.loser =
                this.type === 'thief'
                    ? this.hands.findIndex((h) => h.includes(-1))
                    : this.active;
        }
        return this.loser;
    }
}
