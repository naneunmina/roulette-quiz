import { randomInt } from 'node:crypto';
import type { Reverse, Turn } from '../../shared/trials.js';
import { mix } from './trials.js';
export class ReverseGame {
    active: number;
    previous = -1;
    serial = 0;
    used: number[] = [];
    keys: number[] = [];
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
            start + (type === 'bomb' ? randomInt(20000, 35001) : 84000);
        this.reset(start);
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
        } else {
            if (pick >= this.size || this.used.includes(pick)) {
                return false;
            }
            this.used.push(pick);
            if (pick === this.trap) {
                this.loser = i;
            }
            this.active = (i + 1) % this.names.length;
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
        } else {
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
        }
    }
    finish() {
        if (this.loser < 0) {
            this.loser = this.active;
        }
        return this.loser;
    }
}
