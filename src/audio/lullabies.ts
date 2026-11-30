/**
 * Gemeinfreie Schlaflieder für den Spieluhr-Modus, als Noten notiert.
 * Jede Note ist "Tonname+Oktave/Länge", die Länge zählt in `unitSeconds`-Schritten.
 * Jeder Takt hat `unitsPerBar` Schritte (der erste darf ein kürzerer Auftakt sein).
 */
export interface Lullaby {
  title: string;
  unitSeconds: number;
  unitsPerBar: number;
  /** Takte; der erste Takt darf ein Auftakt sein. */
  bars: string[][];
}

export interface NoteEvent {
  frequency: number;
  /** Start in Sekunden ab Liedbeginn. */
  start: number;
  /** Klingdauer der Spieluhr-Note in Sekunden. */
  ring: number;
}

/** Standard-Lautstärke der Spieluhr in Prozent (100 % = volle Lautstärke). */
export const DEFAULT_LULLABY_VOLUME = 35;

/**
 * Maps the volume slider (0..100) to a gain. The curve is quadratic, so the lower half
 * of the slider covers the really quiet levels a sleeping baby needs.
 */
export function lullabyVolumeToGain(percent: number): number {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  return Math.pow(clamped / 100, 2);
}

/** Spieluhren klingen eine Oktave höher als gesungen. */
const MUSIC_BOX_TRANSPOSE = 12;

export const LULLABIES: readonly Lullaby[] = [
  {
    // Johannes Brahms, Wiegenlied op. 49 Nr. 4 (1868).
    title: "Guten Abend, gut' Nacht",
    unitSeconds: 0.36,
    unitsPerBar: 6,
    bars: [
      ["E4/1", "E4/1"],
      ["G4/3", "E4/1", "E4/2"],
      ["G4/4", "E4/1", "G4/1"],
      ["C5/2", "B4/3", "A4/1"],
      ["A4/2", "G4/2", "D4/1", "E4/1"],
      ["F4/2", "D4/2", "D4/1", "E4/1"],
      ["F4/4", "D4/1", "F4/1"],
      ["B4/1", "A4/1", "G4/2", "B4/2"],
      ["C5/4", "C4/1", "C4/1"],
      ["C5/4", "A4/1", "F4/1"],
      ["G4/4", "E4/1", "C4/1"],
      ["F4/2", "G4/2", "A4/2"],
      ["G4/4", "C4/1", "C4/1"],
      ["C5/4", "A4/1", "F4/1"],
      ["G4/4", "E4/1", "C4/1"],
      ["F4/2", "E4/2", "D4/2"],
      ["C4/6"],
    ],
  },
  {
    // Franz Xaver Gruber (1818).
    title: "Stille Nacht",
    unitSeconds: 0.32,
    unitsPerBar: 6,
    bars: [
      ["G4/3", "A4/1", "G4/2"],
      ["E4/6"],
      ["G4/3", "A4/1", "G4/2"],
      ["E4/6"],
      ["D5/4", "D5/2"],
      ["B4/6"],
      ["C5/4", "C5/2"],
      ["G4/6"],
      ["A4/4", "A4/2"],
      ["C5/3", "B4/1", "A4/2"],
      ["G4/3", "A4/1", "G4/2"],
      ["E4/6"],
      ["A4/4", "A4/2"],
      ["C5/3", "B4/1", "A4/2"],
      ["G4/3", "A4/1", "G4/2"],
      ["E4/6"],
      ["D5/4", "D5/2"],
      ["F5/3", "D5/1", "B4/2"],
      ["C5/6"],
      ["E5/6"],
      ["C5/3", "G4/1", "E4/2"],
      ["G4/3", "F4/1", "D4/2"],
      ["C4/6"],
    ],
  },
  {
    // Französisches Volkslied (18. Jh.), Text von Hoffmann von Fallersleben (1835).
    title: "Morgen kommt der Weihnachtsmann",
    unitSeconds: 0.62,
    unitsPerBar: 4,
    bars: [
      ["C4/1", "C4/1", "G4/1", "G4/1"],
      ["A4/1", "A4/1", "G4/2"],
      ["F4/1", "F4/1", "E4/1", "E4/1"],
      ["D4/1", "D4/1", "C4/2"],
      ["G4/1", "G4/1", "F4/1", "F4/1"],
      ["E4/1", "E4/1", "D4/2"],
      ["G4/1", "G4/1", "F4/1", "F4/1"],
      ["E4/1", "E4/1", "D4/2"],
      ["C4/1", "C4/1", "G4/1", "G4/1"],
      ["A4/1", "A4/1", "G4/2"],
      ["F4/1", "F4/1", "E4/1", "E4/1"],
      ["D4/1", "D4/1", "C4/2"],
    ],
  },
];

const SEMITONES: Record<string, number> = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};

export interface ParsedNote {
  midi: number;
  units: number;
}

/** Parses "F#5/2" into a MIDI number and a length in units. */
export function parseNote(token: string): ParsedNote {
  const match = /^([A-G])([#b]?)(\d)\/(\d+)$/.exec(token);
  if (!match) {
    throw new Error(`Ungültige Note: ${token}`);
  }
  const [, letter, accidental, octave, units] = match;
  const shift = accidental === "#" ? 1 : accidental === "b" ? -1 : 0;
  return {
    midi: 12 * (Number(octave) + 1) + SEMITONES[letter] + shift,
    units: Number(units),
  };
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Turns a lullaby into timed music-box notes and returns its length in seconds. */
export function scheduleLullaby(song: Lullaby): { events: NoteEvent[]; duration: number } {
  const events: NoteEvent[] = [];
  let time = 0;
  for (const bar of song.bars) {
    for (const token of bar) {
      const note = parseNote(token);
      const length = note.units * song.unitSeconds;
      events.push({
        frequency: midiToFrequency(note.midi + MUSIC_BOX_TRANSPOSE),
        start: time,
        ring: Math.max(1.3, length * 1.8),
      });
      time += length;
    }
  }
  return { events, duration: time };
}
