/**
 * The guided tour she sees once after entering the password.
 * Bodies may contain simple HTML (<b>, <br>); all text is static and written here.
 */

export interface TourContext {
  /** True when the phone's motion sensors deliver data (iPhone), false on the Mac. */
  readonly sensorsLive: boolean;
  /** Today's unopened star, or null when there is none. */
  readonly todayDay: number | null;
}

export interface TourStep {
  readonly id: string;
  readonly icon: string;
  readonly title: string;
  readonly body: (context: TourContext) => string;
  /** CSS selector of the control to highlight; without it the jar stays fully visible. */
  readonly target?: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: "welcome",
    icon: "💛",
    title: "Willkommen im Glas",
    body: () =>
      "In diesem Glas wohnen 24 kleine Origami-Sterne. Jeden Tag bis Heiligabend erwacht einer davon für dich. Ich zeig dir kurz, wie alles funktioniert.",
  },
  {
    id: "jar",
    icon: "🫙",
    title: "Ein echtes Glas in deiner Hand",
    body: ({ sensorsLive }) =>
      sensorsLive
        ? "Kipp dein iPhone, dann rutschen die Sterne immer nach unten. Dreh dich mit dem Glas und sie wirbeln herum. Mit dem Finger kannst du <b>durchs Glas rühren</b>, und ein Tipp aufs Glas <b>klopft an</b>. Probier es ruhig gleich aus!"
        : "Zieh mit dem Finger (oder am Mac mit Maus und Trackpad) <b>durchs Glas</b>, um die Sterne umzurühren oder das Glas zu drehen. Ein Tipp aufs Glas <b>klopft an</b>. Mit erlaubten Bewegungssensoren folgt das Glas sogar jedem Kippen und Schütteln.",
  },
  {
    id: "today",
    icon: "⭐",
    title: "Der Stern des Tages",
    target: ".js-today-btn",
    body: ({ sensorsLive, todayDay }) => {
      const star = todayDay === null ? "Der heutige Stern" : `Stern ${todayDay}`;
      return sensorsLive
        ? `${star} leuchtet heller als die anderen. <b>Schüttle dein iPhone</b>: Mit jedem Schütteln wird er wacher, bis er sich von selbst öffnet. Du kannst ihn auch einfach antippen oder diesen Knopf nehmen.`
        : `${star} leuchtet heller als die anderen. Tippe ihn an oder nimm diesen Knopf. Mit „Schütteln“ kannst du ihn auch Stück für Stück aufwecken.`;
    },
  },
  {
    id: "missed",
    icon: "😉",
    title: "Kein Tag geht verloren",
    target: ".progress-row",
    body: () =>
      "Hier siehst du, wie viele Sterne schon wach sind. Hast du einen Tag verpasst, <b>zwinkert dir sein Stern zu</b> und wartet auf dich. Künftige Sterne schlafen noch, bis ihr Tag gekommen ist.",
  },
  {
    id: "cards",
    icon: "🎁",
    title: "Was in den Sternen steckt",
    body: () =>
      "Fotos, Briefe, Videos und Sprachnachrichten, aber auch kleine Rätsel: ein Quiz, Buchstabenwaben und eine Landkarte mit unseren Orten. Gutscheine liegen unter einer <b>Goldfolie, die du mit dem Finger freirubbelst</b>. Mit „Einlösen“ stempelst du sie ab, wenn wir sie zusammen erleben.",
  },
  {
    id: "shooting-star",
    icon: "🌠",
    title: "Sternschnuppen",
    body: () =>
      `Tippe oben auf den <b>Korken</b> oder zieh ihn kurz hoch: Dann fliegt eine Sternschnuppe mit einem kleinen Satz von mir aus dem Glas. So oft du magst, und jeder Satz kommt erst einmal dran, bevor sich einer wiederholt. Probier es gleich!`,
  },
  {
    id: "lullaby",
    icon: "🌙",
    title: "Die Spieluhr",
    target: ".js-lullaby-btn",
    body: () =>
      "Ein Tipp auf den Mond: Das Glas wird ganz dunkel, die Sterne schweben langsam und Schlaflieder spielen wie auf einer Spieluhr. Wähle 15, 30 oder 60 Minuten, danach wird die Musik leise und das Display darf ausgehen.",
  },
  {
    id: "night",
    icon: "✨",
    title: "Nachtlicht",
    body: () =>
      "Zwischen 22 und 6 Uhr dimmt sich das Glas von selbst. Wenn du es nachts aufweckst, schickt es dir eine Gute-Nacht-Sternschnuppe, und die Sätze werden leiser und verträumter.",
  },
  {
    id: "constellation",
    icon: "💫",
    title: "Unser Sternbild",
    target: ".js-constellation-btn",
    body: () =>
      "Hier verbinden sich alle geöffneten Sterne mit goldenen Lichtfäden. Je mehr Sterne wach sind, desto deutlicher siehst du, was sie zusammen ergeben.",
  },
  {
    id: "gallery",
    icon: "📖",
    title: "Unsere 24 Momente",
    target: ".js-gallery-btn",
    body: () =>
      "Alle geöffneten Sterne auf einen Blick, zum Wiederansehen. Nach dem 24. Stern kannst du hier alle Momente als Erinnerungsbuch (PDF) speichern. Und diese Anleitung findest du hier auch wieder.",
  },
  {
    id: "sound",
    icon: "🔔",
    title: "Ton an oder aus",
    target: ".js-mute-btn",
    body: () =>
      "Die Sterne klingen wie kleine Glöckchen, wenn sie aneinanderstoßen. Hier schaltest du den Ton aus, zum Beispiel in der Bahn.",
  },
  {
    id: "start",
    icon: "❄️",
    title: "Jetzt bist du dran",
    body: ({ sensorsLive, todayDay }) => {
      const action = sensorsLive
        ? "Schüttle dein iPhone, bis"
        : "Tippe den hellsten Stern an, damit";
      const star = todayDay === null ? "der heutige Stern" : `Stern ${todayDay}`;
      return `Am 24. Dezember wird das Glas zur Schneekugel. Bis dahin: ${action} ${star} erwacht. Viel Freude, mein Spätzle 💛`;
    },
  },
];
