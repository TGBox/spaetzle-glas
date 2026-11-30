import { NIGHT_END_HOUR, NIGHT_START_HOUR } from "../data/shootingStarLines";
import type { StorageLike } from "./storage";

const BAG_STORAGE_KEY = "spaetzle-glas-shooting-stars-v1";
const PREVIEW_BAG_STORAGE_KEY = "spaetzle-glas-preview-shooting-stars-v1";

export type ShootingStarPool = "day" | "night";

/** True between NIGHT_START_HOUR and NIGHT_END_HOUR (local time). */
export function isNightTime(now: Date): boolean {
  const hour = now.getHours();
  return NIGHT_START_HOUR > NIGHT_END_HOUR
    ? hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR
    : hour >= NIGHT_START_HOUR && hour < NIGHT_END_HOUR;
}

/** Reads `?night=1` / `?night=0` (preview only); null means "use the clock". */
export function readNightOverride(search: string): boolean | null {
  const value = new URLSearchParams(search).get("night");
  if (value === "1" || value === "true") {
    return true;
  }
  if (value === "0" || value === "false") {
    return false;
  }
  return null;
}

interface BagState {
  day?: number[];
  night?: number[];
  last?: string;
  hintShown?: boolean;
}

function readBag(storage: StorageLike, key: string): BagState {
  try {
    const raw = storage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return typeof parsed === "object" && parsed !== null ? (parsed as BagState) : {};
  } catch {
    return {};
  }
}

function writeBag(storage: StorageLike, key: string, bag: BagState): void {
  try {
    storage.setItem(key, JSON.stringify(bag));
  } catch {
    // Without storage the lines simply repeat more often.
  }
}

function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Picks the next line of a pool like drawing from a bag: every line comes once before
 * any repeats, and a new round never starts with the line that was just shown.
 */
export class ShootingStarPicker {
  private readonly storage: StorageLike;
  private readonly key: string;
  private readonly random: () => number;

  constructor(options: {
    preview?: boolean;
    storage?: StorageLike | null;
    random?: () => number;
  } = {}) {
    const memory = new Map<string, string>();
    this.storage = options.storage ?? defaultStorage() ?? {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => {
        memory.set(k, v);
      },
    };
    this.key = options.preview ? PREVIEW_BAG_STORAGE_KEY : BAG_STORAGE_KEY;
    this.random = options.random ?? Math.random;
  }

  public next(pool: ShootingStarPool, lines: readonly string[]): string | null {
    if (lines.length === 0) {
      return null;
    }
    const bag = readBag(this.storage, this.key);
    let remaining = (bag[pool] ?? []).filter(
      (index) => Number.isInteger(index) && index >= 0 && index < lines.length
    );
    if (remaining.length === 0) {
      remaining = lines.map((_, index) => index);
      if (remaining.length > 1 && bag.last !== undefined) {
        remaining = remaining.filter((index) => lines[index] !== bag.last);
      }
    }
    const pick = Math.min(
      remaining.length - 1,
      Math.floor(this.random() * remaining.length)
    );
    const lineIndex = remaining[pick];
    remaining.splice(pick, 1);
    const line = lines[lineIndex];
    writeBag(this.storage, this.key, { ...bag, [pool]: remaining, last: line });
    return line;
  }

  /** True only the first time it is asked, so the gesture hint appears once. */
  public consumeHint(): boolean {
    const bag = readBag(this.storage, this.key);
    if (bag.hintShown) {
      return false;
    }
    writeBag(this.storage, this.key, { ...bag, hintShown: true });
    return true;
  }
}
