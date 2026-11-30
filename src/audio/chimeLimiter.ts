/**
 * Thins out the collision chimes when the stars tumble a lot (shaking, carrying the
 * phone), so the jar stays a calm wind chime instead of a constant jingle. Calm
 * movement still gets a chime for almost every bump.
 */

/** Never two chimes closer together than this. */
const MIN_GAP_MS = 180;
/** At most this many chimes per second, however wild the shaking. */
const MAX_CHIMES_PER_SECOND = 4;
/** While the jar is busy, only bumps at least this strong may chime. */
const BUSY_MIN_INTENSITY = 0.25;
/** Bumps per second above which the jar counts as busy. */
const BUSY_BUMPS_PER_SECOND = 8;

export class ChimeLimiter {
  private readonly playedAtMs: number[] = [];
  private readonly bumpsAtMs: number[] = [];

  /**
   * Returns a volume factor (0..1) for this bump, or null to stay silent.
   * Busier jars get fewer and quieter chimes.
   */
  public decide(nowMs: number, intensity: number): number | null {
    prune(this.bumpsAtMs, nowMs);
    prune(this.playedAtMs, nowMs);
    this.bumpsAtMs.push(nowMs);

    const lastPlayed = this.playedAtMs[this.playedAtMs.length - 1];
    if (lastPlayed !== undefined && nowMs - lastPlayed < MIN_GAP_MS) {
      return null;
    }
    if (this.playedAtMs.length >= MAX_CHIMES_PER_SECOND) {
      return null;
    }

    const busyness = this.bumpsAtMs.length / BUSY_BUMPS_PER_SECOND;
    if (busyness >= 1 && intensity < BUSY_MIN_INTENSITY) {
      return null;
    }

    this.playedAtMs.push(nowMs);
    // Full volume while calm, down to about 45 % while she shakes hard.
    return Math.max(0.45, 1 / (1 + Math.max(0, busyness - 0.5) * 0.6));
  }
}

function prune(times: number[], nowMs: number): void {
  while (times.length > 0 && nowMs - times[0] > 1000) {
    times.shift();
  }
}
