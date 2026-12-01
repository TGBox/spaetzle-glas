import { ChimeLimiter } from "./chimeLimiter";
import {
  DEFAULT_LULLABY_VOLUME,
  LULLABIES,
  lullabyVolumeToGain,
  scheduleLullaby,
  type NoteEvent,
} from "./lullabies";

/** Pause between two lullabies, in seconds. */
const LULLABY_GAP_SECONDS = 3;
/** Notes are scheduled this far ahead so timers on a busy phone never cause gaps. */
const LULLABY_LOOKAHEAD_SECONDS = 1.2;

interface LullabyRun {
  gain: GainNode;
  timerId: number;
  songIndex: number;
  events: NoteEvent[];
  duration: number;
  nextEvent: number;
  songStart: number;
}

const PENTATONIC_FREQUENCIES: readonly number[] = [
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0, // A5
  987.77, // B5
  1174.66, // D6
  1318.51, // E6
  1479.98, // F#6
  1760.0, // A6
];

interface WebkitWindow {
  webkitAudioContext?: typeof AudioContext;
}

interface AudioSessionNavigator {
  audioSession?: { type: string };
}

/**
 * Procedural Web Audio synthesizer generating pentatonic wind chimes,
 * warm star-opening arpeggios, cork-pop unlock effects, and tactile stamps.
 */
export class SoundscapeController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private readonly chimeLimiter = new ChimeLimiter();
  /** Night light: all jar sounds play softer. */
  private nightFactor = 1;
  private lullaby: LullabyRun | null = null;
  /** Volume slider of the music box; stays between songs and runs. */
  private lullabyVolumeGain: GainNode | null = null;
  private lullabyVolume = lullabyVolumeToGain(DEFAULT_LULLABY_VOLUME);
  private onLullabyChange: ((title: string) => void) | null = null;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  /** Softer chimes at night (22 to 6 o'clock). */
  public setNightMode(night: boolean): void {
    this.nightFactor = night ? 0.6 : 1;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = muted ? 0 : 0.6;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  /**
   * Must be invoked inside a direct user gesture (click / touchend) for iOS Safari.
   */
  public async unlock(): Promise<void> {
    if (typeof window === "undefined") {
      return;
    }

    if (!this.ctx) {
      // iOS 17+: play even when the silent switch is on (like a music app, not a ringtone).
      try {
        const session = (navigator as AudioSessionNavigator).audioSession;
        if (session) {
          session.type = "playback";
        }
      } catch {
        // Older iOS / other browsers: the silent switch keeps muting Web Audio.
      }

      const AudioCtx =
        window.AudioContext ??
        (window as unknown as WebkitWindow).webkitAudioContext;
      if (!AudioCtx) {
        return;
      }
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.6;
      this.masterGain.connect(this.ctx.destination);
    }

    // iOS also reports a non-standard "interrupted" state after the app was in the
    // background or a call came in; that needs a resume just like "suspended".
    if (this.ctx.state !== "running") {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore resume failure if browser policies block audio before interaction.
      }
    }
  }

  /**
   * Plays a rate-limited pentatonic chime when stars collide inside the jar.
   */
  public playCollisionChime(intensity: number, day: number): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }

    const busyFactor = this.chimeLimiter.decide(performance.now(), intensity);
    if (busyFactor === null) {
      return;
    }

    const freqIndex =
      Math.abs(day * 3 + Math.round(intensity * 5)) %
      PENTATONIC_FREQUENCIES.length;
    const freq = PENTATONIC_FREQUENCIES[freqIndex];
    const volume =
      Math.min(0.14, 0.03 + intensity * 0.11) * busyFactor * this.nightFactor;

    this.playBellTone(freq, this.ctx.currentTime, 0.95, volume);
  }

  /**
   * Plays a soft muted wood/glass knock when tapping a future locked star.
   */
  public playLockedTap(): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Plays a warm ascending pentatonic arpeggio when opening an advent star.
   */
  public playStarOpen(day: number): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const rootOffset = day % 3;
    const indices = [
      rootOffset,
      rootOffset + 2,
      rootOffset + 3,
      rootOffset + 5,
    ];

    indices.forEach((idx, step) => {
      const freq =
        PENTATONIC_FREQUENCIES[idx % PENTATONIC_FREQUENCIES.length];
      this.playBellTone(freq, now + step * 0.07, 1.45, 0.16);
    });
  }

  /**
   * Plays a cork-pop + shimmering welcome chord upon unlocking the anniversary gate.
   */
  public playJarUnlock(): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;

    // Gentle cork pop.
    const popOsc = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    popOsc.type = "sine";
    popOsc.frequency.setValueAtTime(175, now);
    popOsc.frequency.exponentialRampToValueAtTime(460, now + 0.075);

    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime(0.22, now + 0.012);
    popGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);

    popOsc.connect(popGain);
    popGain.connect(this.masterGain);
    popOsc.start(now);
    popOsc.stop(now + 0.1);

    // Warm Dmaj9 shimmer chord.
    const chord = [293.66, 440.0, 659.25, 739.99, 1174.66];
    chord.forEach((freq, i) => {
      this.playBellTone(freq, now + 0.08 + i * 0.055, 1.85, 0.12);
    });
  }

  /**
   * Plays a tactile stamp thud followed by a sparkle chime when redeeming a voucher.
   */
  public playVoucherRedeem(): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;

    const stampOsc = this.ctx.createOscillator();
    const stampGain = this.ctx.createGain();
    stampOsc.type = "sine";
    stampOsc.frequency.setValueAtTime(140, now);
    stampOsc.frequency.exponentialRampToValueAtTime(58, now + 0.11);

    stampGain.gain.setValueAtTime(0.24, now);
    stampGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    stampOsc.connect(stampGain);
    stampGain.connect(this.masterGain);
    stampOsc.start(now);
    stampOsc.stop(now + 0.14);

    this.playBellTone(880.0, now + 0.09, 0.9, 0.14);
    this.playBellTone(1174.66, now + 0.17, 1.2, 0.16);
  }

  /**
   * Plays a rising scale note while today's star is being shaken awake (progress 0..1).
   */
  public playChargeStep(progress: number): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }

    const lastIndex = PENTATONIC_FREQUENCIES.length - 1;
    const index = Math.max(
      0,
      Math.min(lastIndex, Math.round(progress * lastIndex))
    );
    this.playBellTone(
      PENTATONIC_FREQUENCIES[index],
      this.ctx.currentTime,
      0.7,
      0.1 + progress * 0.06
    );
  }

  /** Soft hollow cork-unseat sound when opening the jar for a shooting star. */
  public playCorkPop(night = false): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.095);

    const peak = night ? 0.08 : 0.14;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** A soft rising glissando for a shooting star (quieter at night). */
  public playShootingStar(night = false): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }
    const start = this.ctx.currentTime;
    const volume = night ? 0.045 : 0.08;
    [3, 4, 5, 6, 8].forEach((index, step) => {
      this.playBellTone(
        PENTATONIC_FREQUENCIES[index],
        start + step * 0.06,
        0.9,
        volume
      );
    });
  }

  public playGlassKnock(): void {
    if (this.muted || !this.ctx || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;
    this.playBellTone(2349.32, now, 0.28, 0.07);
    this.playBellTone(1760.0, now + 0.012, 0.4, 0.05);
  }

  /**
   * Starts the music box at `songIndex` and then plays all lullabies in turn.
   * `onSongChange` gets the title whenever a new song begins.
   */
  public async startLullaby(
    songIndex: number,
    onSongChange: (title: string) => void
  ): Promise<void> {
    await this.unlock();
    if (!this.ctx || !this.masterGain) {
      return;
    }
    this.stopLullaby(0.3);
    if (!this.lullabyVolumeGain) {
      this.lullabyVolumeGain = this.ctx.createGain();
      this.lullabyVolumeGain.gain.value = this.lullabyVolume;
      this.lullabyVolumeGain.connect(this.masterGain);
    }
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, this.ctx.currentTime + 1.2);
    gain.connect(this.lullabyVolumeGain);
    this.onLullabyChange = onSongChange;
    this.lullaby = {
      gain,
      timerId: window.setInterval(() => this.tickLullaby(), 150),
      songIndex: -1,
      events: [],
      duration: 0,
      nextEvent: 0,
      songStart: 0,
    };
    this.beginSong(songIndex, this.ctx.currentTime + 0.4);
    this.tickLullaby();
  }

  /** Sets the music box volume from the slider (0..100). */
  public setLullabyVolume(percent: number): void {
    this.lullabyVolume = lullabyVolumeToGain(percent);
    if (this.ctx && this.lullabyVolumeGain) {
      this.lullabyVolumeGain.gain.setTargetAtTime(
        this.lullabyVolume,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  /** Skips to the next lullaby. */
  public nextLullaby(): void {
    if (!this.ctx || !this.lullaby) {
      return;
    }
    // Let the notes already scheduled ring out, then start the next song.
    const run = this.lullaby;
    run.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    run.gain.gain.setValueAtTime(run.gain.gain.value, this.ctx.currentTime);
    run.gain.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.25);
    const onChange = this.onLullabyChange ?? (() => undefined);
    const next = (run.songIndex + 1) % LULLABIES.length;
    window.clearInterval(run.timerId);
    this.lullaby = null;
    window.setTimeout(() => run.gain.disconnect(), 400);
    void this.startLullaby(next, onChange);
  }

  /** Fades the music box out over `fadeSeconds` and stops it. */
  public stopLullaby(fadeSeconds = 1.5): void {
    const run = this.lullaby;
    if (!run || !this.ctx) {
      return;
    }
    this.lullaby = null;
    window.clearInterval(run.timerId);
    const now = this.ctx.currentTime;
    run.gain.gain.cancelScheduledValues(now);
    run.gain.gain.setValueAtTime(Math.max(0.0001, run.gain.gain.value), now);
    run.gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.05, fadeSeconds));
    window.setTimeout(() => run.gain.disconnect(), (fadeSeconds + 0.3) * 1000);
  }

  public isLullabyPlaying(): boolean {
    return this.lullaby !== null;
  }

  private beginSong(songIndex: number, startTime: number): void {
    if (!this.lullaby) {
      return;
    }
    const index = ((songIndex % LULLABIES.length) + LULLABIES.length) % LULLABIES.length;
    const { events, duration } = scheduleLullaby(LULLABIES[index]);
    Object.assign(this.lullaby, {
      songIndex: index,
      events,
      duration,
      nextEvent: 0,
      songStart: startTime,
    });
    this.onLullabyChange?.(LULLABIES[index].title);
  }

  private tickLullaby(): void {
    const run = this.lullaby;
    if (!run || !this.ctx) {
      return;
    }
    const horizon = this.ctx.currentTime + LULLABY_LOOKAHEAD_SECONDS;
    while (
      run.nextEvent < run.events.length &&
      run.songStart + run.events[run.nextEvent].start < horizon
    ) {
      const note = run.events[run.nextEvent];
      this.playBellTone(
        note.frequency,
        Math.max(this.ctx.currentTime, run.songStart + note.start),
        note.ring,
        0.085,
        run.gain
      );
      run.nextEvent++;
    }
    const songEnd = run.songStart + run.duration + LULLABY_GAP_SECONDS;
    if (run.nextEvent >= run.events.length && songEnd < horizon) {
      this.beginSong(run.songIndex + 1, songEnd);
    }
  }

  private playBellTone(
    frequency: number,
    startTime: number,
    duration: number,
    peakVolume: number,
    destination?: AudioNode
  ): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }

    const oscFundamental = this.ctx.createOscillator();
    const oscOvertone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    oscFundamental.type = "sine";
    oscFundamental.frequency.setValueAtTime(frequency, startTime);

    // Subtle glass harmonic overtone at 2.0x frequency.
    oscOvertone.type = "sine";
    oscOvertone.frequency.setValueAtTime(frequency * 2.0, startTime);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.22;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakVolume, startTime + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    oscFundamental.connect(gain);
    oscOvertone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(destination ?? this.masterGain);

    oscFundamental.start(startTime);
    oscOvertone.start(startTime);
    oscFundamental.stop(startTime + duration + 0.02);
    oscOvertone.stop(startTime + duration + 0.02);
  }
}
