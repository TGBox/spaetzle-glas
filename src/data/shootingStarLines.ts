/**
 * Sätze für die Sternschnuppe (auf den Korken tippen oder ihn kurz hochziehen).
 * Nachts (NIGHT_START_HOUR bis NIGHT_END_HOUR) kommen nur die NIGHT_LINES, tagsüber nur die DAY_LINES.
 * Jeder Satz kommt einmal, bevor sich einer wiederholt.
 */

/** Ab dieser Stunde (einschließlich) ist Nacht. */
export const NIGHT_START_HOUR = 22;
/** Ab dieser Stunde (einschließlich) ist wieder Tag. */
export const NIGHT_END_HOUR = 6;

export const NIGHT_LINES: readonly string[] = [
  "Du bist gerade wach, während die halbe Welt schläft. Und trotzdem bist du nicht allein. 😘",
  "Nachtschicht-Stern: Du machst das großartig, auch wenn es sich gerade nicht so anfühlt.",
  "Kurz die Augen zu, tief durchatmen. Das hier ist genug.",
  "Gute Nacht, meine Liebe. Hoffentlich wird sie ein bissle länger als die letzte.",
  "Wenn du das liest: Trink einen Schluck Wasser. Anweisung vom Stern. 🙈",
  "Es gibt keinen falschen Weg, ein Baby satt zu kriegen. Es gibt nur euren.",
  "Müde sein heißt nicht, dass du es schlecht machst. Es heißt, dass du alles gibst.",
  "Ich schick dir eine Decke aus Sternenlicht. Leider nur digital. 😅",
  "Schlaf gut mein Spätzle. Was heute liegen geblieben ist, darf auch morgen noch liegen.",
  "Dieser Stern ist extra leise geflogen, um niemanden aufzuwecken. 🤫",
  "Auch wenn du dich übermüdet und überfordert fühlst: Du machst das gut! Hab ein bisschen Mitleid mit dir selbst. ;)",
  "Draußen ist es dunkel, drinnen ist es hell, Mavi hat Hunger und du springst ganz schnell. Gönn dir auch ein paar Minuten für dich selbst! ;)"
];

export const DAY_LINES: readonly string[] = [
  "Heute muss gar nichts perfekt sein. Nicht mal ansatzweise.",
  "Überfordert sein ist keine Schwäche. Es passiert, wenn man so viel trägt wie du gerade.",
  "Du darfst müde, genervt und traurig sein und trotzdem eine tolle Mama.",
  "Wenn heute nur „irgendwie durchgekommen“ war, dann war das ein guter Tag.",
  "Wie schwer das Stillen gerade ist, sagt nichts darüber, wie gut du bist.",
  "Ein Tag, an dem du nur das Nötigste geschafft hast, ist kein verlorener Tag.",
  "Weinen ist erlaubt. Danach vielleicht ein Kaffee.",
  "Wenn alles zu viel ist: erst mal tief durchatmen. Du machst das sehr gut!",
  "Kleine Erinnerung: Du bist nicht nur Mama. Du bist immer noch du.",
  "Fünf Minuten Sofa sind auch Freizeit. Ohne schlechtes Gewissen.",
  "Ich denk an dich. Einfach so, ohne dass du antworten musst.",
  "Du musst nicht zurückschreiben. Ich weiß auch so, dass du an mich denkst.",
  "Wenn du lächelst, dann leuchten die Sterne im Glas ein bisschen heller.",
  "Das Glas wartet. Es hat Zeit. Du darfst dir auch welche lassen.",
  "Ein Stern für die Frau, die gerade alles gleichzeitig macht.",
  "Essen ist keine Nebensache. Auch nicht für dich.",
  "Irgendwo in Ulm grinst gerade jemand, weil er an dich denkt.",
  "Du bist mein Spätzle. Daran ändert kein Windelwechsel etwas.",
  "Unser Rhythmus hat sich verändert. Aber er ist immer noch unserer.",
  "Spätzle & Fusili: zwei Nudeln, die zusammengehören, auch wenn der Topf gerade voll ist. 😅",
  "Fünf Jahre wir. Egal wie viel Zeit gerade bleibt, die gehören uns.",
  "Dieser Stern ist extra leise geflogen, um niemanden aufzuwecken. 🤫",
  "Heute im Angebot: ein Stern, null Verpflichtungen.",
  "Augenringe sind die Orden der Nachtschicht. Du hast schon eine ganze Sammlung.",
  "Dieser Stern hat nur eine Mission: dir ein 😅 abzuringen.",
  "Der Stern wollte heute einfach mal auf dem Sofa liegen. Ich hab ja gesagt. Du darfst auch.",
  "Spoiler: Du rockst das!",
  "Wenn's laut wird, denk dran: Im Glas ist es ganz ruhig. 😄",
  "Wissenschaftlich erwiesen: Wer diesen Stern findet, hat sich ein Stück Schokolade verdient. 🍫",
  "😘",
  "Gruß und Kuss vom Fusili 😘 (oder Fussili?😄)",
  "Jemand denkt an dich!"
];
