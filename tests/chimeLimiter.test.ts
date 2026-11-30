import { describe, expect, it } from "vitest";
import { ChimeLimiter } from "../src/audio/chimeLimiter";

describe("ChimeLimiter", () => {
  it("lets a calm single bump chime at full volume", () => {
    expect(new ChimeLimiter().decide(1000, 0.5)).toBe(1);
  });

  it("plays at most 4 chimes per second under wild shaking", () => {
    const limiter = new ChimeLimiter();
    let played = 0;
    // 60 frames per second with 3 strong bumps each, for 3 seconds.
    for (let frame = 0; frame < 180; frame++) {
      for (let bump = 0; bump < 3; bump++) {
        if (limiter.decide(frame * 16.7, 0.9) !== null) {
          played++;
        }
      }
    }
    expect(played).toBeLessThanOrEqual(12);
    expect(played).toBeGreaterThan(0);
  });

  it("keeps chimes apart and gets quieter when busy", () => {
    const limiter = new ChimeLimiter();
    const volumes: number[] = [];
    let last = -Infinity;
    for (let t = 0; t < 2000; t += 20) {
      const volume = limiter.decide(t, 0.9);
      if (volume !== null) {
        expect(t - last).toBeGreaterThanOrEqual(180);
        last = t;
        volumes.push(volume);
      }
    }
    expect(Math.min(...volumes)).toBeLessThan(1);
    expect(Math.min(...volumes)).toBeGreaterThanOrEqual(0.45);
  });

  it("ignores light bumps while the jar is busy", () => {
    const limiter = new ChimeLimiter();
    for (let t = 0; t < 500; t += 25) {
      limiter.decide(t, 0.9);
    }
    expect(limiter.decide(800, 0.1)).toBeNull();
  });
});
