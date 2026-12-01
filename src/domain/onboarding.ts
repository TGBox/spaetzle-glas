import type { StorageLike } from "./storage";

/**
 * Where the jar is running, which decides the install instructions she sees.
 * - standalone: already opened from the home screen (iPhone) or the Dock (Mac)
 * - ios-safari: Safari on iPhone/iPad, can add the jar to the home screen
 * - ios-other-browser: Chrome, Firefox, Google app … on iPhone: open it in Safari first
 * - mac-safari: Safari on the Mac, can add the jar to the Dock
 * - other: anything else (no install step)
 */
export type InstallContext =
  | "standalone"
  | "ios-safari"
  | "ios-other-browser"
  | "mac-safari"
  | "other";

export interface EnvironmentInfo {
  readonly userAgent: string;
  readonly maxTouchPoints: number;
  readonly standalone: boolean;
}

/** Result of asking for motion access during setup. */
export type MotionPermission = "granted" | "denied" | "unavailable";

const OTHER_IOS_BROWSERS = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo/;

export function isAppleTouchDevice(env: EnvironmentInfo): boolean {
  return (
    /iPhone|iPad|iPod/.test(env.userAgent) ||
    // iPadOS reports itself as a Mac but has a touch screen.
    (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1)
  );
}

export function detectInstallContext(env: EnvironmentInfo): InstallContext {
  if (env.standalone) {
    return "standalone";
  }
  const ua = env.userAgent;
  if (isAppleTouchDevice(env)) {
    return OTHER_IOS_BROWSERS.test(ua) ? "ios-other-browser" : "ios-safari";
  }
  const isSafari =
    /Safari\//.test(ua) && /Version\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
  if (/Macintosh/.test(ua) && isSafari) {
    return "mac-safari";
  }
  return "other";
}

/** Reads the current browser environment (only call in the browser). */
export function readEnvironment(): EnvironmentInfo {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  const displayStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone: navigatorWithStandalone.standalone === true || displayStandalone,
  };
}

/** `?preview=true&tour=1` shows the guided tour again, however often it was seen. */
export function readTourOverride(search: string): boolean {
  const value = new URLSearchParams(search).get("tour");
  return value === "1" || value === "true";
}

const TOUR_KEY = "spaetzle-glas-tour-v1";

/**
 * Remembers whether she has finished (or skipped) the guided tour.
 * Note: on iOS, Safari and the home screen app keep separate storage,
 * so the tour runs once in each place where she unlocks the jar.
 */
export class TourProgress {
  private readonly storage: StorageLike;
  private forced: boolean;

  constructor(storage: StorageLike, forceTour = false) {
    this.storage = storage;
    this.forced = forceTour;
  }

  public isDone(): boolean {
    if (this.forced) {
      return false;
    }
    try {
      return this.storage.getItem(TOUR_KEY) === "done";
    } catch {
      return false;
    }
  }

  public markDone(): void {
    this.forced = false;
    try {
      this.storage.setItem(TOUR_KEY, "done");
    } catch {
      // Without storage the tour simply shows again next time.
    }
  }
}
