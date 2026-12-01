import { describe, expect, it } from "vitest";
import {
  createDefaultAppState,
  formatGermanRedeemDate,
  loadAppState,
  markDayOpened,
  addBeeFoundWord,
  markQuizSolved,
  markVoucherScratched,
  pruneFutureDays,
  redeemVoucherDay,
  setJarUnlockedState,
  setMutedState,
  type StorageLike,
} from "../src/domain/storage";

function createMockStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("storage persistence", () => {
  it("returns default state for missing or corrupted storage data", () => {
    const storage = createMockStorage();
    expect(loadAppState(storage)).toEqual(createDefaultAppState());

    storage.setItem("spaetzle-glas-state-v1", "{invalid-json");
    expect(loadAppState(storage)).toEqual(createDefaultAppState());
  });

  it("persists unlock state, opened days, redeemed vouchers, and mute preference", () => {
    const storage = createMockStorage();
    let state = loadAppState(storage);

    state = setJarUnlockedState(state, true, storage);
    state = markDayOpened(state, 5, storage);
    state = markDayOpened(state, 1, storage);
    state = markDayOpened(state, 5, storage); // duplicate ignored
    state = redeemVoucherDay(state, 3, new Date(2026, 11, 7), storage);
    state = setMutedState(state, true, storage);

    const reloaded = loadAppState(storage);
    expect(reloaded.unlockedJar).toBe(true);
    expect(reloaded.openedDays).toEqual([1, 5]);
    expect(reloaded.redeemedVouchers).toEqual({ 3: "07.12.2026" });
    expect(reloaded.muted).toBe(true);
  });

  it("persists scratched vouchers and solved quizzes and tolerates older saved states", () => {
    const storage = createMockStorage();
    let state = loadAppState(storage);

    state = markVoucherScratched(state, 7, storage);
    state = markVoucherScratched(state, 3, storage);
    state = markVoucherScratched(state, 7, storage); // duplicate ignored
    state = markQuizSolved(state, 6, storage);
    state = markQuizSolved(state, 99, storage); // out of range ignored

    const reloaded = loadAppState(storage);
    expect(reloaded.scratchedVouchers).toEqual([3, 7]);
    expect(reloaded.solvedQuizzes).toEqual([6]);

    // A state saved before these features existed has neither field.
    storage.setItem(
      "spaetzle-glas-state-v1",
      JSON.stringify({ unlockedJar: true, openedDays: [1], muted: false })
    );
    const legacy = loadAppState(storage);
    expect(legacy.beeFoundWords).toEqual({});
    expect(legacy.scratchedVouchers).toEqual([]);
    expect(legacy.solvedQuizzes).toEqual([]);
    expect(legacy.openedDays).toEqual([1]);
  });

  it("persists found Buchstabiene words per day without duplicates", () => {
    const storage = createMockStorage();
    let state = loadAppState(storage);

    state = addBeeFoundWord(state, 12, "GRUß", storage);
    state = addBeeFoundWord(state, 12, "BUS", storage);
    state = addBeeFoundWord(state, 12, "GRUß", storage);
    state = addBeeFoundWord(state, 19, "BRIEF", storage);
    state = addBeeFoundWord(state, 30, "BUS", storage);

    expect(loadAppState(storage).beeFoundWords).toEqual({
      12: ["GRUß", "BUS"],
      19: ["BRIEF"],
    });
  });

  it("formats German redeem dates with leading zeros", () => {
    expect(formatGermanRedeemDate(new Date(2026, 11, 3))).toBe("03.12.2026");
  });

  it("prunes locked future days across all persisted progress fields and skips writing when clean", () => {
    let writeCount = 0;
    const base = createMockStorage();
    const countingStorage: StorageLike = {
      getItem: (key) => base.getItem(key),
      setItem: (key, value) => {
        writeCount += 1;
        base.setItem(key, value);
      },
    };

    const dirty = {
      unlockedJar: true,
      openedDays: [1, 2, 15, 24],
      redeemedVouchers: { 1: "01.12.2026", 11: "11.12.2026" },
      muted: false,
      scratchedVouchers: [1, 7],
      solvedQuizzes: [1, 6],
      beeFoundWords: { 1: ["WORT"], 12: ["BUS"] },
    };

    const pruned = pruneFutureDays(dirty, (day) => day <= 1, countingStorage);
    expect(pruned).toEqual({
      unlockedJar: true,
      openedDays: [1],
      redeemedVouchers: { 1: "01.12.2026" },
      muted: false,
      scratchedVouchers: [1],
      solvedQuizzes: [1],
      beeFoundWords: { 1: ["WORT"] },
    });
    expect(writeCount).toBe(1);
    expect(loadAppState(countingStorage)).toEqual(pruned);

    const secondPass = pruneFutureDays(pruned, (day) => day <= 1, countingStorage);
    expect(secondPass).toBe(pruned);
    expect(writeCount).toBe(1);
  });
});
