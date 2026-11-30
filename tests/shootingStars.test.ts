import { describe, expect, it } from "vitest";
import { DAY_LINES, NIGHT_LINES } from "../src/data/shootingStarLines";
import {
  isNightTime,
  readNightOverride,
  ShootingStarPicker,
} from "../src/domain/shootingStars";
import type { StorageLike } from "../src/domain/storage";

function createMockStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

function at(hour: number, minute = 0): Date {
  return new Date(2026, 11, 3, hour, minute);
}

describe("isNightTime", () => {
  it("is night from 22:00 until 05:59", () => {
    expect(isNightTime(at(21, 59))).toBe(false);
    expect(isNightTime(at(22, 0))).toBe(true);
    expect(isNightTime(at(0, 30))).toBe(true);
    expect(isNightTime(at(3, 0))).toBe(true);
    expect(isNightTime(at(5, 59))).toBe(true);
    expect(isNightTime(at(6, 0))).toBe(false);
    expect(isNightTime(at(14, 0))).toBe(false);
  });
});

describe("readNightOverride", () => {
  it("reads night=1 and night=0, otherwise null", () => {
    expect(readNightOverride("?preview=true&night=1")).toBe(true);
    expect(readNightOverride("?night=0")).toBe(false);
    expect(readNightOverride("?preview=true")).toBeNull();
  });
});

describe("ShootingStarPicker", () => {
  it("shows every line once before any line repeats", () => {
    const picker = new ShootingStarPicker({ storage: createMockStorage() });
    const seen = new Set<string>();
    for (let i = 0; i < DAY_LINES.length; i++) {
      const line = picker.next("day", DAY_LINES);
      expect(line).not.toBeNull();
      seen.add(line as string);
    }
    expect(seen.size).toBe(new Set(DAY_LINES).size);
  });

  it("never shows the same line twice in a row across rounds", () => {
    const picker = new ShootingStarPicker({ storage: createMockStorage() });
    let previous: string | null = null;
    for (let i = 0; i < NIGHT_LINES.length * 5; i++) {
      const line = picker.next("night", NIGHT_LINES);
      expect(line).not.toBe(previous);
      previous = line;
    }
  });

  it("keeps day and night rounds apart and survives a reload", () => {
    const storage = createMockStorage();
    const first = new ShootingStarPicker({ storage, random: () => 0 });
    const nightLine = first.next("night", NIGHT_LINES);
    const reloaded = new ShootingStarPicker({ storage, random: () => 0 });
    expect(reloaded.next("night", NIGHT_LINES)).not.toBe(nightLine);
    expect(DAY_LINES).toContain(reloaded.next("day", DAY_LINES));
  });

  it("gives the gesture hint only once", () => {
    const storage = createMockStorage();
    expect(new ShootingStarPicker({ storage }).consumeHint()).toBe(true);
    expect(new ShootingStarPicker({ storage }).consumeHint()).toBe(false);
  });

  it("has non-empty, unique lines in both pools", () => {
    for (const pool of [DAY_LINES, NIGHT_LINES]) {
      expect(pool.length).toBeGreaterThan(0);
      expect(new Set(pool).size).toBe(pool.length);
      expect(pool.every((line) => line.trim().length > 0)).toBe(true);
    }
  });
});
