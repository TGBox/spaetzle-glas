import "./styles/main.css";
import "./styles/onboarding.css";
import { SoundscapeController } from "./audio/soundscape";
import {
  getActiveTodayDay,
  getAdventDayByNumber,
  getMissedDayNote,
  getStarVisualState,
  getVisibleOpenedDays,
  isDayMissed,
  isDayUnlocked,
  isFinaleUnlocked,
} from "./domain/adventRules";
import {
  loadAppState,
  markDayOpened,
  addBeeFoundWord,
  markQuizSolved,
  markVoucherScratched,
  pruneFutureDays,
  redeemVoucherDay,
  setJarUnlockedState,
  setMutedState,
  resetPreviewState,
  useMainStorage,
  usePreviewStorage,
} from "./domain/storage";
import { Haptics } from "./feedback/haptics";
import { MotionController } from "./input/motionController";
import { StarPhysicsWorld } from "./physics/starPhysics";
import { JarScene } from "./scene/jarScene";
import type { PersistedAppState, StarVisualState } from "./types/advent";
import {
  formatPreviewDay,
  PREVIEW_MAX_DAY,
  PREVIEW_MIN_DAY,
  PreviewBar,
  readPreviewDay,
  simulatedDate,
} from "./preview/previewTools";
import { AppUi } from "./ui/appUi";
import { DEFAULT_LULLABY_VOLUME } from "./audio/lullabies";
import { DAY_LINES, NIGHT_LINES } from "./data/shootingStarLines";
import {
  isNightTime,
  readNightOverride,
  ShootingStarPicker,
} from "./domain/shootingStars";
import {
  detectInstallContext,
  isAppleTouchDevice,
  type MotionPermission,
  readEnvironment,
  readTourOverride,
  TourProgress,
} from "./domain/onboarding";
import type { StorageLike } from "./domain/storage";
import { TOUR_STEPS } from "./data/tourSteps";
import { GuidedTour, SetupWizard } from "./ui/onboardingUi";
import { watchForAppUpdates } from "./update/appUpdates";

function registerServiceWorker(): void {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Ignore registration errors in unsupported or insecure dev contexts.
      });
    });
  }
}

function readInitialPreviewFlag(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get("preview") === "true" || params.get("preview") === "1";
}

/** Charge added to today's star per detected shake: base plus a share of the shake strength. */
const WAKE_CHARGE_BASE = 0.07;
const WAKE_CHARGE_PER_STRENGTH = 0.11;
/** Charge lost per tick when she stops shaking (a full charge fades in about 8 seconds). */
const WAKE_CHARGE_DECAY_PER_TICK = 0.0125;
const WAKE_CHARGE_TICK_MS = 100;

let screenWakeLock: WakeLockSentinel | null = null;

/** Keeps the display on while she plays with the jar (no touches happen while shaking). */
async function requestScreenWakeLock(): Promise<void> {
  try {
    screenWakeLock = (await navigator.wakeLock?.request("screen")) ?? null;
  } catch {
    // Unsupported or denied (e.g. low power mode); the jar works without it.
  }
}

/** Resolves true as soon as `check` passes, or false after `timeoutMs`. */
function waitForCondition(check: () => boolean, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const poll = (): void => {
      if (check()) {
        resolve(true);
      } else if (Date.now() - startedAt >= timeoutMs) {
        resolve(false);
      } else {
        window.setTimeout(poll, 100);
      }
    };
    poll();
  });
}

function readTourStorage(): StorageLike {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined };
  }
}

/** Lets the display go dark again (after the music box's sleep timer). */
function releaseScreenWakeLock(): void {
  void screenWakeLock?.release().catch(() => undefined);
  screenWakeLock = null;
}

function bootstrap(): void {
  const root = document.getElementById("app");
  if (!root) {
    return;
  }

  const previewMode = readInitialPreviewFlag();
  if (previewMode) {
    usePreviewStorage();
  }
  let appState: PersistedAppState = loadAppState();
  /** Simulated calendar day while previewing (null = real date). */
  let previewDay = previewMode ? readPreviewDay(window.location.search) : null;
  let previewAll = previewMode && previewDay === null;
  const getNow = (): Date =>
    previewDay === null ? new Date() : simulatedDate(previewDay);
  if (!previewMode) {
    appState = pruneFutureDays(appState, (day) =>
      isDayUnlocked(day, getNow(), false)
    );
  }
  let constellationMode = false;
  let todayCharge = 0;
  /** `?preview=true&night=1` (or `night=0`) forces the night light on or off for testing. */
  const nightOverride = previewMode
    ? readNightOverride(window.location.search)
    : null;
  let nightMode = false;
  let greetedThisNight = false;
  const shootingStars = new ShootingStarPicker({ preview: previewMode });
  /** Music box: lullabies in a dark, slowly drifting jar, with a sleep timer. */
  let lullabyActive = false;
  let lullabyMinutes = 30;
  let lullabyEndsAt = 0;
  let lullabyCheckId: number | null = null;
  let lullabyExitId: number | null = null;
  const LULLABY_VOLUME_KEY = "spaetzle-glas-lullaby-volume";
  const readLullabyVolume = (): number => {
    try {
      const stored = Number(localStorage.getItem(LULLABY_VOLUME_KEY));
      return localStorage.getItem(LULLABY_VOLUME_KEY) !== null && stored >= 0 && stored <= 100
        ? stored
        : DEFAULT_LULLABY_VOLUME;
    } catch {
      return DEFAULT_LULLABY_VOLUME;
    }
  };
  let lullabyVolume = readLullabyVolume();

  const physics = new StarPhysicsWorld();
  const soundscape = new SoundscapeController(appState.muted);
  const haptics = new Haptics();
  soundscape.setLullabyVolume(lullabyVolume);

  let jarScene: JarScene | null = null;
  let motionController: MotionController | null = null;
  /** First-run guided tour (shown once after the password, replayable from the gallery). */
  const tourProgress = new TourProgress(
    readTourStorage(),
    previewMode && readTourOverride(window.location.search)
  );
  let guidedTour: GuidedTour | null = null;
  const environment = readEnvironment();
  const touchDevice = isAppleTouchDevice(environment) || environment.maxTouchPoints > 0;
  const isTouring = (): boolean => guidedTour?.isActive() ?? false;

  const syncAllViews = (): void => {
    const now = getNow();
    const openedSet = getVisibleOpenedDays(appState.openedDays, now, previewAll);
    const stateByDay = new Map<number, StarVisualState>();
    for (let day = 1; day <= 24; day++) {
      stateByDay.set(day, getStarVisualState(day, openedSet, now, previewAll));
    }

    const todayDay = getActiveTodayDay(now, openedSet, previewAll);
    const finaleMode = isFinaleUnlocked(openedSet, now, previewAll);

    ui.setGalleryContext(appState, now, previewAll);
    ui.renderState({
      state: appState,
      now,
      previewAll,
      constellationMode,
    });

    jarScene?.updateVisualSnapshot({
      stateByDay,
      todayDay,
      constellationMode,
      finaleMode,
    });
  };

  const setTodayCharge = (value: number): void => {
    todayCharge = Math.max(0, Math.min(1, value));
    jarScene?.setTodayCharge(todayCharge);
    ui.setTodayCharge(todayCharge);
  };

  const getUnopenedTodayDay = (): number | null => {
    const openedSet = new Set<number>(appState.openedDays);
    const todayDay = getActiveTodayDay(getNow(), openedSet, previewAll);
    return todayDay !== null && !openedSet.has(todayDay) ? todayDay : null;
  };

  const handleSelectStar = (day: number): void => {
    if (lullabyActive) {
      // Little hands on the screen should not open cards during the music box.
      return;
    }
    if (isTouring()) {
      haptics.tick();
      jarScene?.triggerLockedStarWiggle(day);
      ui.showToast("Gleich darfst du – erst noch kurz die Anleitung ✨");
      return;
    }
    void soundscape.unlock();
    haptics.tick();
    const now = getNow();

    if (!isDayUnlocked(day, now, previewAll)) {
      soundscape.playLockedTap();
      jarScene?.triggerLockedStarWiggle(day);
      ui.showToast(`Dieses Türchen erwacht erst am ${day}. Dezember ✨`);
      return;
    }

    const entry = getAdventDayByNumber(day);
    if (!entry) {
      return;
    }

    const wasAlreadyOpened = appState.openedDays.includes(day);
    appState = markDayOpened(appState, day);
    setTodayCharge(0);
    jarScene?.cancelShootingStar();
    ui.hideShootingStar();
    soundscape.playStarOpen(day);
    syncAllViews();
    // A star opened after its day greets her with a wink (not while previewing).
    const lateNote =
      !wasAlreadyOpened && !previewAll ? getMissedDayNote(day, now) : null;
    ui.openCardModal(entry, appState, lateNote);

    if (!wasAlreadyOpened && day === 24) {
      ui.showToast("Alle 24 Sterne sind erwacht ✨");
    }
  };

  /** Tells her when stars from earlier days are still waiting (they wink in the jar). */
  const announceMissedStars = (): void => {
    if (previewAll) {
      return;
    }
    const now = getNow();
    let missedCount = 0;
    for (let day = 1; day <= 24; day++) {
      if (isDayMissed(day, now) && !appState.openedDays.includes(day)) {
        missedCount++;
      }
    }
    if (missedCount === 1) {
      ui.showToast("Ein Stern zwinkert dir zu: Er wartet noch auf dich 😉");
    } else if (missedCount > 1) {
      ui.showToast(
        `${missedCount} Sterne zwinkern dir zu: Sie warten noch auf dich 😉`
      );
    }
  };

  /** Tapping or pulling up the cork sends a shooting star with one of his lines out of the jar. */
  const sendShootingStar = (): void => {
    if (!appState.unlockedJar || ui.isOverlayOpen() || lullabyActive) {
      return;
    }
    const line = nightMode
      ? shootingStars.next("night", NIGHT_LINES)
      : shootingStars.next("day", DAY_LINES);
    if (line === null) {
      return;
    }
    ui.hideShootingStar();
    void soundscape.unlock().then(() => soundscape.playCorkPop(nightMode));
    haptics.tick();

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion || !jarScene) {
      void soundscape.unlock().then(() => soundscape.playShootingStar(nightMode));
      ui.showShootingStar(line);
      return;
    }

    jarScene.launchShootingStar({
      onEmerge: () => {
        void soundscape
          .unlock()
          .then(() => soundscape.playShootingStar(nightMode));
        jarScene?.registerShakeBurst(0.35);
      },
      onArrive: () => {
        if (!ui.isOverlayOpen() && !lullabyActive) {
          ui.showShootingStar(line);
        }
      },
    });
  };

  /** Switches the dimmed night light on at 22 o'clock and off again at 6. */
  const syncNightMode = (): void => {
    const night = nightOverride ?? isNightTime(new Date());
    if (night === nightMode) {
      return;
    }
    nightMode = night;
    if (!night) {
      greetedThisNight = false;
    }
    jarScene?.setNightMode(night);
    ui.setNightMode(night);
    soundscape.setNightMode(night);
  };

  /** After the jar wakes: missed stars, a good-night star at night, and the gesture hint once. */
  const greetAfterWake = (): void => {
    announceMissedStars();
    if (nightMode && !greetedThisNight) {
      greetedThisNight = true;
      window.setTimeout(sendShootingStar, 1800);
    }
    if (shootingStars.consumeHint()) {
      window.setTimeout(() => {
        ui.showToast(
          "Neu im Glas: Tippe auf den Korken oder zieh ihn kurz hoch – dann fliegt eine Sternschnuppe heraus ✨"
        );
      }, 3400);
    }
  };

  /** Starts the guided tour over the jar; afterwards the usual greetings follow. */
  const startTour = (): void => {
    if (!guidedTour || guidedTour.isActive()) {
      return;
    }
    setTodayCharge(0);
    // The tour explains the cork itself, so the one-time cork toast is not needed.
    shootingStars.consumeHint();
    guidedTour.start({
      steps: TOUR_STEPS,
      getContext: () => ({
        sensorsLive: motionController?.hasLiveSensors() ?? false,
        touch: touchDevice,
        todayDay: getUnopenedTodayDay(),
      }),
      onFinish: () => {
        tourProgress.markDone();
        greetAfterWake();
      },
    });
  };

  /** Afterwards the jar greets her as usual, or starts the tour on the very first visit. */
  const afterWake = (motionGranted: boolean): void => {
    if (!tourProgress.isDone()) {
      startTour();
    } else if (!motionGranted) {
      ui.showToast(
        "Ohne Bewegungssensoren: Ziehe durch das Glas oder tippe auf „Schütteln“"
      );
    } else {
      greetAfterWake();
    }
  };

  /** Setup wizard: asks for motion (inside her tap) and sound, then checks the sensors. */
  const requestSetupPermissions = async (): Promise<MotionPermission> => {
    const motionRequest =
      motionController?.requestPermissionsFromUserGesture() ??
      Promise.resolve(false);
    const audioRequest = soundscape.unlock();
    haptics.tick();
    const [motionAllowed] = await Promise.all([motionRequest, audioRequest]);
    soundscape.playStarOpen(1);
    if (!motionAllowed) {
      return "denied";
    }
    const live = await waitForCondition(
      () => motionController?.hasLiveSensors() ?? false,
      1500
    );
    return live ? "granted" : "unavailable";
  };

  /**
   * Reacts to a shake from the sensors, the shake button, or the unlock flourish:
   * tumbles the stars and gradually wakes today's unopened star until it opens.
   */
  const handleShake = (strength: number): void => {
    if (motionController?.hasLiveSensors()) {
      // Real acceleration already moves the stars; only add tumbling on top.
      physics.applyShakeImpulse({ x: 0, y: 0, z: 0 }, 0.9 + strength * 1.6);
    } else {
      const angle = Math.random() * Math.PI * 2;
      physics.applyShakeImpulse({
        x: Math.cos(angle) * 2.2 * strength,
        y: 3.4 * strength,
        z: Math.sin(angle) * 2.2 * strength,
      });
    }
    jarScene?.registerShakeBurst(0.35 + strength * 0.5);

    if (constellationMode || ui.isOverlayOpen() || lullabyActive || isTouring()) {
      return;
    }
    const unopenedToday = getUnopenedTodayDay();
    if (unopenedToday === null) {
      return;
    }

    const nextCharge =
      todayCharge + WAKE_CHARGE_BASE + strength * WAKE_CHARGE_PER_STRENGTH;
    if (nextCharge >= 1) {
      handleSelectStar(unopenedToday);
      return;
    }
    setTodayCharge(nextCharge);
    soundscape.playChargeStep(nextCharge);
  };

  const showLullabyTimeLeft = (): void => {
    const minutesLeft = Math.ceil((lullabyEndsAt - Date.now()) / 60_000);
    ui.setLullabyTimer(lullabyMinutes, minutesLeft);
  };

  const setLullabyTimer = (minutes: number): void => {
    lullabyMinutes = minutes;
    lullabyEndsAt = Date.now() + minutes * 60_000;
    showLullabyTimeLeft();
  };

  /** Ends the music box; after the sleep timer it fades slowly and lets the screen sleep. */
  const stopLullaby = (fadeSeconds: number, bySleepTimer: boolean): void => {
    if (!lullabyActive) {
      return;
    }
    lullabyActive = false;
    soundscape.stopLullaby(fadeSeconds);
    if (lullabyCheckId !== null) {
      window.clearInterval(lullabyCheckId);
      lullabyCheckId = null;
    }
    if (bySleepTimer) {
      releaseScreenWakeLock();
    }
    lullabyExitId = window.setTimeout(() => {
      lullabyExitId = null;
      jarScene?.setLullabyMode(false);
      ui.setLullabyActive(false);
    }, bySleepTimer ? fadeSeconds * 1000 : 0);
  };

  const startLullaby = (): void => {
    if (lullabyActive) {
      return;
    }
    lullabyActive = true;
    if (lullabyExitId !== null) {
      window.clearTimeout(lullabyExitId);
      lullabyExitId = null;
    }
    haptics.tick();
    if (appState.muted) {
      // She asked for music, so the sound comes back on.
      appState = setMutedState(appState, false);
      soundscape.setMuted(false);
      syncAllViews();
    }
    setTodayCharge(0);
    jarScene?.cancelShootingStar();
    ui.closeCardModal();
    jarScene?.setLullabyMode(true);
    ui.setLullabyActive(true);
    ui.setLullabyVolume(lullabyVolume);
    setLullabyTimer(lullabyMinutes);
    void soundscape.startLullaby(0, (title) => ui.setLullabyTitle(title));
    void requestScreenWakeLock();
    lullabyCheckId = window.setInterval(() => {
      if (Date.now() >= lullabyEndsAt) {
        stopLullaby(8, true);
      } else {
        showLullabyTimeLeft();
      }
    }, 10_000);
  };

  const ui = new AppUi(root, {
    onUnlockJar: async () => {
      // Both requests start synchronously inside the tap so iOS accepts them.
      const motionRequest =
        motionController?.requestPermissionsFromUserGesture() ??
        Promise.resolve(false);
      const audioRequest = soundscape.unlock();
      haptics.tick();
      const [motionGranted] = await Promise.all([motionRequest, audioRequest]);

      appState = setJarUnlockedState(appState, true);
      soundscape.playJarUnlock();
      syncAllViews();
      handleShake(0.9);
      void requestScreenWakeLock();
      afterWake(motionGranted);
    },
    onWakeJar: () => {
      void motionController?.requestPermissionsFromUserGesture();
      void soundscape.unlock().then(() => soundscape.playJarUnlock());
      haptics.tick();
      handleShake(0.6);
      void requestScreenWakeLock();
      afterWake(true);
    },
    onSelectStar: handleSelectStar,
    onOpenTodayStar: () => {
      const now = getNow();
      const openedSet = new Set<number>(appState.openedDays);
      const todayDay = getActiveTodayDay(now, openedSet, previewAll);
      if (todayDay !== null) {
        handleSelectStar(todayDay);
      } else {
        ui.showToast("Ab dem 1. Dezember öffnet sich der erste Stern ✨");
      }
    },
    onManualShake: () => {
      void soundscape.unlock();
      haptics.tick();
      motionController?.triggerManualShake(1);
    },
    onToggleConstellation: () => {
      void soundscape.unlock();
      constellationMode = !constellationMode;
      setTodayCharge(0);
      syncAllViews();
    },
    onToggleMute: () => {
      const nextMuted = !appState.muted;
      appState = setMutedState(appState, nextMuted);
      soundscape.setMuted(nextMuted);
      if (!nextMuted) {
        void soundscape.unlock();
      }
      syncAllViews();
    },
    onRedeemVoucher: (day: number) => {
      void soundscape.unlock();
      appState = redeemVoucherDay(appState, day, getNow());
      soundscape.playVoucherRedeem();
      haptics.tick();
      syncAllViews();
      ui.showToast("Gutschein abgestempelt ♥");
    },
    onVoucherScratched: (day: number) => {
      appState = markVoucherScratched(appState, day);
      soundscape.playStarOpen(day);
      haptics.tick();
      syncAllViews();
    },
    onQuizAnswer: (day: number, correct: boolean) => {
      void soundscape.unlock();
      haptics.tick();
      if (correct) {
        appState = markQuizSolved(appState, day);
        soundscape.playStarOpen(day);
        syncAllViews();
      } else {
        soundscape.playLockedTap();
      }
    },
    onBeeWordFound: (
      day: number,
      word: string,
      isPangram: boolean,
      solvesPuzzle: boolean
    ) => {
      void soundscape.unlock();
      haptics.tick();
      appState = addBeeFoundWord(appState, day, word);
      if (isPangram || solvesPuzzle) {
        soundscape.playStarOpen(day);
      } else {
        soundscape.playChargeStep(Math.min(1, Array.from(word).length / 9));
      }
      syncAllViews();
    },
    onBeeMiss: () => {
      void soundscape.unlock();
      haptics.tick();
      soundscape.playLockedTap();
    },
    onStartLullaby: startLullaby,
    onReplayTour: startTour,
    onNextLullaby: () => {
      haptics.tick();
      soundscape.nextLullaby();
    },
    onStopLullaby: () => {
      haptics.tick();
      stopLullaby(1.2, false);
    },
    onLullabyTimer: (minutes: number) => {
      haptics.tick();
      setLullabyTimer(minutes);
    },
    onLullabyVolume: (percent: number) => {
      lullabyVolume = percent;
      soundscape.setLullabyVolume(percent);
      try {
        localStorage.setItem(LULLABY_VOLUME_KEY, String(percent));
      } catch {
        // The slider still works for this visit.
      }
    },
    onTogglePreviewSecret: () => {
      previewAll = !previewAll;
      if (!previewMode) {
        if (previewAll) {
          usePreviewStorage();
          appState = loadAppState();
        } else {
          useMainStorage();
          appState = pruneFutureDays(loadAppState(), (day) =>
            isDayUnlocked(day, getNow(), false)
          );
        }
      }
      syncAllViews();
      ui.showToast(
        previewAll
          ? "Vorschau-Modus aktiviert (alle 24 Tage testbar)"
          : "Vorschau-Modus deaktiviert"
      );
    },
  });

  if (previewMode) {
    /** Opens any day from a card's arrows; a locked day is shown without counting as opened. */
    const openPreviewDay = (day: number): void => {
      if (day < 1 || day > 24) {
        return;
      }
      if (isDayUnlocked(day, getNow(), previewAll)) {
        handleSelectStar(day);
        return;
      }
      const entry = getAdventDayByNumber(day);
      if (entry) {
        ui.openCardModal(entry, appState, null);
        ui.showToast(`Vorschau: Tag ${day} ist am ${formatPreviewDay(previewDay)} noch gesperrt`);
      }
    };

    const applyPreviewDay = (day: number | null): void => {
      previewDay =
        day === null ? null : Math.max(PREVIEW_MIN_DAY, Math.min(PREVIEW_MAX_DAY, day));
      if (previewDay !== null) {
        previewAll = false;
      }
      const url = new URL(window.location.href);
      if (previewDay === null) {
        url.searchParams.delete("day");
      } else {
        url.searchParams.set("day", String(previewDay));
      }
      window.history.replaceState(null, "", url);
      setTodayCharge(0);
      ui.closeCardModal();
      syncAllViews();
      previewBar.update(previewDay, previewAll);
      ui.showToast(`Vorschau: ${formatPreviewDay(previewDay)}`);
      window.setTimeout(announceMissedStars, 1600);
    };

    const previewBar = new PreviewBar({
      onSetDay: applyPreviewDay,
      onShiftDay: (delta) => applyPreviewDay((previewDay ?? PREVIEW_MIN_DAY) + delta),
      onToggleAll: () => {
        previewAll = !previewAll;
        syncAllViews();
        previewBar.update(previewDay, previewAll);
      },
      onReset: () => {
        appState = resetPreviewState();
        setTodayCharge(0);
        ui.closeCardModal();
        syncAllViews();
        ui.showToast("Vorschau zurückgesetzt: kein Stern geöffnet");
      },
    });
    previewBar.update(previewDay, previewAll);
    ui.setCardDayNavigation(openPreviewDay);
  }

  motionController = new MotionController({
    onGravityDirection: (direction) => {
      jarScene?.setGravityDirection(direction);
    },
    onLinearAcceleration: (acceleration) => {
      jarScene?.setLinearAcceleration(acceleration);
    },
    onTwist: (radiansPerSecond) => {
      jarScene?.setTwistRate(radiansPerSecond);
    },
    onShake: handleShake,
    onSensorsLive: () => {
      ui.setSensorsLive(true);
    },
  });

  jarScene = new JarScene({
    canvas: ui.canvas,
    physics,
    onStarTap: handleSelectStar,
    onCollision: (intensity, day) => {
      // Stay quiet while a card is open so chimes never talk over her music or videos.
      if (!ui.isOverlayOpen() && !lullabyActive) {
        soundscape.playCollisionChime(intensity, day);
      }
    },
    onGlassKnock: () => {
      if (lullabyActive) {
        return;
      }
      void soundscape.unlock();
      soundscape.playGlassKnock();
      haptics.tick();
    },
    onCorkPop: sendShootingStar,
  });

  syncNightMode();
  window.setInterval(syncNightMode, 60_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      syncNightMode();
    }
  });

  // Today's star slowly falls back asleep when she stops shaking.
  window.setInterval(() => {
    if (todayCharge > 0) {
      setTodayCharge(todayCharge - WAKE_CHARGE_DECAY_PER_TICK);
    }
  }, WAKE_CHARGE_TICK_MS);

  // iOS releases the wake lock and suspends audio whenever the app goes to the background.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && appState.unlockedJar) {
      void requestScreenWakeLock();
    }
  });

  // Coming back from the background (without a relaunch) shows no wake veil, so iOS
  // would keep the audio silent. Her next tap anywhere brings the sound back.
  document.addEventListener(
    "pointerdown",
    () => {
      if (appState.unlockedJar) {
        void soundscape.unlock();
      }
    },
    { passive: true }
  );

  guidedTour = new GuidedTour(root);

  if (appState.unlockedJar) {
    // Sensors and audio need a fresh tap after every app launch on iOS.
    ui.showWakeVeil();
  } else {
    // First visit: home screen, permissions, then the password.
    new SetupWizard({
      root,
      context: detectInstallContext(environment),
      touchDevice,
      handlers: {
        onRequestPermissions: requestSetupPermissions,
        onTestSound: () => {
          haptics.tick();
          void soundscape.unlock().then(() => soundscape.playStarOpen(1));
        },
      },
      onDone: () => ui.prepareLockAfterSetup(),
    });
  }

  syncAllViews();
  jarScene.start();
  registerServiceWorker();
  watchForAppUpdates();
}

bootstrap();
