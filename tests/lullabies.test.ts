import { describe, expect, it } from "vitest";
import {
  LULLABIES,
  lullabyVolumeToGain,
  midiToFrequency,
  parseNote,
  scheduleLullaby,
} from "../src/audio/lullabies";

describe("lullabies", () => {
  it("parses notes", () => {
    expect(parseNote("A4/2")).toEqual({ midi: 69, units: 2 });
    expect(parseNote("C4/1").midi).toBe(60);
    expect(parseNote("F#5/3").midi).toBe(78);
    expect(midiToFrequency(69)).toBeCloseTo(440);
    expect(() => parseNote("H4/1")).toThrow();
  });

  it("maps the volume slider from silence to full volume", () => {
    expect(lullabyVolumeToGain(0)).toBe(0);
    expect(lullabyVolumeToGain(100)).toBe(1);
    expect(lullabyVolumeToGain(50)).toBeCloseTo(0.25);
    expect(lullabyVolumeToGain(-5)).toBe(0);
    expect(lullabyVolumeToGain(250)).toBe(1);
    expect(lullabyVolumeToGain(Number.NaN)).toBe(0);
  });

  it("has full bars everywhere except an optional pickup", () => {
    for (const song of LULLABIES) {
      song.bars.forEach((bar, index) => {
        const units = bar.reduce((sum, token) => sum + parseNote(token).units, 0);
        if (index === 0) {
          expect(units).toBeLessThanOrEqual(song.unitsPerBar);
        } else {
          expect(units, `${song.title}, Takt ${index}`).toBe(song.unitsPerBar);
        }
      });
    }
  });

  it("schedules notes in order within a calm music-box range", () => {
    for (const song of LULLABIES) {
      const { events, duration } = scheduleLullaby(song);
      expect(events.length).toBeGreaterThan(20);
      expect(duration).toBeGreaterThan(15);
      for (let i = 1; i < events.length; i++) {
        expect(events[i].start).toBeGreaterThan(events[i - 1].start);
      }
      for (const event of events) {
        expect(event.frequency).toBeGreaterThan(500);
        expect(event.frequency).toBeLessThan(1500);
      }
    }
  });
});
