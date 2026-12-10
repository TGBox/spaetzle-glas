import {
  parseBuildId,
  RELOAD_GUARD_KEY,
  shouldReloadForBuild,
} from "../domain/appVersion";

/** How often an app that stays in the foreground looks for a new deployment. */
const FOREGROUND_CHECK_INTERVAL_MS = 5 * 60_000;

async function fetchDeployedBuildId(): Promise<string | null> {
  try {
    const response = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) {
      return null;
    }
    return parseBuildId(await response.json());
  } catch {
    // Offline or a flaky connection: keep the running version.
    return null;
  }
}

function readReloadGuard(): string | null {
  try {
    return sessionStorage.getItem(RELOAD_GUARD_KEY);
  } catch {
    return null;
  }
}

function writeReloadGuard(buildId: string): void {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, buildId);
  } catch {
    // Without storage the guard is skipped; the CDN catches up within minutes anyway.
  }
}

/**
 * iOS keeps a home-screen app alive in the background, so returning to it never loads
 * the new bundle. This checks for a new deployment whenever she brings the app back
 * (and every few minutes while it is open) and reloads into the new version.
 */
export function watchForAppUpdates(): void {
  let pendingReload = false;
  let checking = false;

  const check = async (reloadNow: boolean): Promise<void> => {
    if (checking) {
      return;
    }
    checking = true;
    try {
      void navigator.serviceWorker?.getRegistration().then((reg) => reg?.update());
      const deployed = await fetchDeployedBuildId();
      if (!shouldReloadForBuild(__BUILD_ID__, deployed, readReloadGuard())) {
        return;
      }
      writeReloadGuard(deployed as string);
      if (reloadNow) {
        window.location.reload();
      } else {
        // She is in the middle of something; switch over the next time the app is hidden.
        pendingReload = true;
      }
    } finally {
      checking = false;
    }
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && pendingReload) {
      window.location.reload();
    } else if (document.visibilityState === "visible") {
      // Just back from the background: nothing is in progress, so reload right away.
      void check(true);
    }
  });

  window.setInterval(() => {
    if (document.visibilityState === "visible") {
      void check(false);
    }
  }, FOREGROUND_CHECK_INTERVAL_MS);

  void check(true);
}
