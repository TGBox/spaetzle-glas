import { describe, expect, it } from "vitest";
import {
  getActiveTodayDay,
  getAdventDayByNumber,
  getMissedDayNote,
  getStarVisualState,
  getVisibleOpenedDays,
  isJarPasswordValid,
  isDayMissed,
  isDayUnlocked,
  isFinaleUnlocked,
} from "../src/domain/adventRules";

describe("isJarPasswordValid", () => {
  it("accepts the pet name regardless of case and surrounding whitespace", () => {
    expect(isJarPasswordValid("Fusili")).toBe(true);
    expect(isJarPasswordValid(" fusili ")).toBe(true);
    expect(isJarPasswordValid("FUSILI")).toBe(true);
    expect(isJarPasswordValid("Fusilli")).toBe(true);
    expect(isJarPasswordValid("Fussili")).toBe(true);
    expect(isJarPasswordValid("fussilli")).toBe(true);
  });

  it("rejects empty or incorrect passwords, including the old date codes", () => {
    expect(isJarPasswordValid("")).toBe(false);
    expect(isJarPasswordValid("   ")).toBe(false);
    expect(isJarPasswordValid("01.12.2021")).toBe(false);
    expect(isJarPasswordValid("5")).toBe(false);
    expect(isJarPasswordValid("Spätzle")).toBe(false);
  });
});

describe("isDayUnlocked", () => {
  it("locks all days in November 2026 unless previewAll is true", () => {
    const nov2026 = new Date(2026, 10, 20, 12, 0, 0);
    expect(isDayUnlocked(1, nov2026, false)).toBe(false);
    expect(isDayUnlocked(1, nov2026, true)).toBe(true);
    expect(isDayUnlocked(24, nov2026, true)).toBe(true);
  });

  it("unlocks days up to current date in December 2026", () => {
    const dec10 = new Date(2026, 11, 10, 9, 0, 0);
    expect(isDayUnlocked(1, dec10, false)).toBe(true);
    expect(isDayUnlocked(10, dec10, false)).toBe(true);
    expect(isDayUnlocked(11, dec10, false)).toBe(false);
    expect(isDayUnlocked(24, dec10, false)).toBe(false);
  });

  it("keeps days unlocked after December 2026 and rejects out-of-range days", () => {
    const jan2027 = new Date(2027, 0, 2, 12, 0, 0);
    expect(isDayUnlocked(24, jan2027, false)).toBe(true);
    expect(isDayUnlocked(0, jan2027, true)).toBe(false);
    expect(isDayUnlocked(25, jan2027, true)).toBe(false);
  });
});

describe("getStarVisualState & getActiveTodayDay", () => {
  it("distinguishes locked, available_today, available_past, and opened in December", () => {
    const dec5 = new Date(2026, 11, 5, 10, 0, 0);
    const opened = new Set<number>([1, 2]);

    expect(getActiveTodayDay(dec5, opened, false)).toBe(5);
    expect(getStarVisualState(1, opened, dec5, false)).toBe("opened");
    expect(getStarVisualState(3, opened, dec5, false)).toBe("available_past");
    expect(getStarVisualState(5, opened, dec5, false)).toBe("available_today");
    expect(getStarVisualState(6, opened, dec5, false)).toBe("locked");
  });

  it("points to the next unopened day in preview mode outside December", () => {
    const nov16 = new Date(2026, 10, 16, 12, 0, 0);
    const opened = new Set<number>([1, 2]);

    expect(getActiveTodayDay(nov16, opened, false)).toBeNull();
    expect(getActiveTodayDay(nov16, opened, true)).toBe(3);
    expect(getStarVisualState(3, opened, nov16, true)).toBe("available_today");
  });
});

describe("isFinaleUnlocked", () => {
  it("activates only when day 24 is unlocked and opened", () => {
    const dec23 = new Date(2026, 11, 23, 20, 0, 0);
    const dec24 = new Date(2026, 11, 24, 18, 0, 0);

    expect(isFinaleUnlocked(new Set([24]), dec23, false)).toBe(false);
    expect(isFinaleUnlocked(new Set([1, 2]), dec24, false)).toBe(false);
    expect(isFinaleUnlocked(new Set([24]), dec24, false)).toBe(true);
    expect(isFinaleUnlocked(new Set([24]), dec23, true)).toBe(true);
  });

  it("finds entries by day number", () => {
    expect(getAdventDayByNumber(1)?.day).toBe(1);
    expect(getAdventDayByNumber(24)?.day).toBe(24);
    expect(getAdventDayByNumber(99)).toBeUndefined();
  });
});

describe("missed days", () => {
  it("treats only earlier, already unlocked days as missed", () => {
    const dec10 = new Date(2026, 11, 10, 9, 0, 0);
    expect(isDayMissed(9, dec10)).toBe(true);
    expect(isDayMissed(10, dec10)).toBe(false);
    expect(isDayMissed(11, dec10)).toBe(false);
    expect(isDayMissed(3, new Date(2026, 10, 20))).toBe(false);
    expect(isDayMissed(24, new Date(2027, 0, 2))).toBe(true);
  });

  it("returns a teasing note with the day filled in, or null when on time", () => {
    const dec10 = new Date(2026, 11, 10, 9, 0, 0);
    expect(getMissedDayNote(10, dec10)).toBeNull();

    const note = getMissedDayNote(4, dec10);
    expect(note).not.toBeNull();
    expect(note).not.toContain("{day}");
  });
});

describe("getVisibleOpenedDays", () => {
  it("excludes locked future days unless previewAll is enabled", () => {
    const dec1 = new Date(2026, 11, 1, 15, 0, 0);
    const allDays = Array.from({ length: 24 }, (_, idx) => idx + 1);

    expect(Array.from(getVisibleOpenedDays(allDays, dec1, false))).toEqual([1]);
    expect(getVisibleOpenedDays(allDays, dec1, true).size).toBe(24);
  });
});
