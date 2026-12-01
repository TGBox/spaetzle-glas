import { describe, expect, it } from "vitest";
import {
  detectInstallContext,
  readTourOverride,
  TourProgress,
} from "../src/domain/onboarding";
import type { StorageLike } from "../src/domain/storage";
import { TOUR_STEPS } from "../src/data/tourSteps";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function createMockStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("detectInstallContext", () => {
  it("recognises the home screen app first", () => {
    expect(
      detectInstallContext({ userAgent: IPHONE_SAFARI, maxTouchPoints: 5, standalone: true })
    ).toBe("standalone");
  });

  it("tells Safari on the iPhone apart from other iPhone browsers", () => {
    expect(
      detectInstallContext({ userAgent: IPHONE_SAFARI, maxTouchPoints: 5, standalone: false })
    ).toBe("ios-safari");
    expect(
      detectInstallContext({ userAgent: IPHONE_CHROME, maxTouchPoints: 5, standalone: false })
    ).toBe("ios-other-browser");
  });

  it("treats an iPad that reports a Mac user agent as iOS", () => {
    expect(
      detectInstallContext({ userAgent: MAC_SAFARI, maxTouchPoints: 5, standalone: false })
    ).toBe("ios-safari");
  });

  it("offers the Dock only in Safari on the Mac", () => {
    expect(
      detectInstallContext({ userAgent: MAC_SAFARI, maxTouchPoints: 0, standalone: false })
    ).toBe("mac-safari");
    expect(
      detectInstallContext({ userAgent: MAC_CHROME, maxTouchPoints: 0, standalone: false })
    ).toBe("other");
  });
});

describe("TourProgress", () => {
  it("remembers a finished tour", () => {
    const storage = createMockStorage();
    expect(new TourProgress(storage).isDone()).toBe(false);
    new TourProgress(storage).markDone();
    expect(new TourProgress(storage).isDone()).toBe(true);
  });

  it("can be forced to run again for testing", () => {
    const storage = createMockStorage();
    new TourProgress(storage).markDone();
    const forced = new TourProgress(storage, true);
    expect(forced.isDone()).toBe(false);
    forced.markDone();
    expect(forced.isDone()).toBe(true);
  });

  it("reads the tour override from the URL", () => {
    expect(readTourOverride("?preview=true&tour=1")).toBe(true);
    expect(readTourOverride("?preview=true")).toBe(false);
  });
});

describe("TOUR_STEPS", () => {
  const contexts = [
    { sensorsLive: true, touch: true, todayDay: 1 },
    { sensorsLive: false, touch: true, todayDay: null },
    { sensorsLive: false, touch: false, todayDay: 3 },
  ];

  it("has unique ids and text for iPhone and Mac", () => {
    const ids = TOUR_STEPS.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const step of TOUR_STEPS) {
      for (const context of contexts) {
        expect(step.body(context).length).toBeGreaterThan(20);
      }
    }
  });

  it("says click on the Mac and tap on the iPhone", () => {
    const mac = { sensorsLive: false, touch: false, todayDay: 3 };
    for (const step of TOUR_STEPS) {
      expect(step.body(mac)).not.toMatch(/\bTipp/);
    }
  });

  it("promises neither the snow globe nor videos", () => {
    for (const step of TOUR_STEPS) {
      for (const context of contexts) {
        const text = `${step.title} ${step.body(context)}`;
        expect(text).not.toMatch(/Schneekugel|Video/i);
      }
    }
  });
});
