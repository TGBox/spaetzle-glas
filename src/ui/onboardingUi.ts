import type { InstallContext, MotionPermission } from "../domain/onboarding";
import type { TourContext, TourStep } from "../data/tourSteps";

const ICON_SHARE = `<svg class="setup-glyph" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-label="Teilen-Symbol"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M7 10H5.5A1.5 1.5 0 0 0 4 11.5v8A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18.5 10H17"/></svg>`;
const ICON_MORE = `<span class="setup-glyph setup-glyph-text" aria-label="Mehr-Symbol">•••</span>`;
const ICON_ADD = `<svg class="setup-glyph" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-label="Hinzufügen-Symbol"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>`;

type SetupStep = "greeting" | "welcome" | "install" | "installed" | "permissions";

export interface SetupHandlers {
  /** Must start the motion prompt synchronously inside the tap. */
  readonly onRequestPermissions: () => Promise<MotionPermission>;
  /** Plays a test chime (inside a tap). */
  readonly onTestSound: () => void;
}

/**
 * First-run setup shown above the password card: a welcome, how to put the jar
 * on the home screen (or the Mac's Dock), and asking for motion and sound.
 */
export class SetupWizard {
  private readonly overlay: HTMLElement;
  private readonly card: HTMLElement;
  private readonly context: InstallContext;
  private readonly touchDevice: boolean;
  private readonly handlers: SetupHandlers;
  private readonly onDone: () => void;
  private readonly steps: SetupStep[];
  private current: SetupStep = "greeting";
  private permission: MotionPermission | null = null;
  private requesting = false;

  constructor(options: {
    readonly root: HTMLElement;
    readonly context: InstallContext;
    readonly touchDevice: boolean;
    readonly handlers: SetupHandlers;
    readonly onDone: () => void;
  }) {
    this.context = options.context;
    this.touchDevice = options.touchDevice;
    this.handlers = options.handlers;
    this.onDone = options.onDone;
    const canInstall =
      this.context === "ios-safari" ||
      this.context === "ios-other-browser" ||
      this.context === "mac-safari";
    this.steps = canInstall
      ? ["greeting", "welcome", "install", "permissions"]
      : ["greeting", "welcome", "permissions"];

    this.overlay = document.createElement("div");
    this.overlay.className = "overlay overlay-setup";
    this.overlay.setAttribute("role", "dialog");
    this.overlay.setAttribute("aria-modal", "true");
    this.overlay.setAttribute("aria-label", "Glas einrichten");
    this.card = document.createElement("div");
    this.card.className = "lock-card setup-card";
    this.overlay.append(this.card);
    options.root.append(this.overlay);
    this.render();
  }

  private goTo(step: SetupStep): void {
    this.current = step;
    this.render();
    this.card.scrollTop = 0;
  }

  private finish(): void {
    this.overlay.classList.add("is-leaving");
    window.setTimeout(() => this.overlay.remove(), 260);
    this.onDone();
  }

  private renderDots(): string {
    // The anniversary letter stands on its own; the dots count only the setup steps.
    const setupSteps: SetupStep[] = this.steps.filter((step) => step !== "greeting");
    const position = setupSteps.indexOf(this.current === "installed" ? "install" : this.current);
    return `<div class="setup-dots" aria-hidden="true">${setupSteps
      .map((_, idx) => `<span class="setup-dot${idx === position ? " is-active" : ""}"></span>`)
      .join("")}</div>`;
  }

  private render(): void {
    switch (this.current) {
      case "greeting":
        this.card.innerHTML = `
          <div class="setup-icon" aria-hidden="true">💛</div>
          <p class="lock-kicker">1. Dezember 2026 · 5 Jahre wir</p>
          <h2 class="lock-title">Alles Liebe zu unserem Jahrestag, mein Spätzle</h2>
          <div class="setup-letter">
            <p>
              Heute sind es fünf Jahre mit dir, und ich wünsche dir von Herzen alles Liebe zu unserem Jahrestag.
            </p>
            <p>
              Dieses Glas ist mein Geschenk für dich: Bis Heiligabend wartet hier jeden Tag ein kleiner Stern
              auf dich. So hast du in den nächsten Wochen jeden Tag etwas, auf das du dich freuen kannst.
            </p>
            <p class="setup-letter-sign">In Liebe ♥</p>
          </div>
          <button type="button" class="btn btn-primary setup-primary js-next">Mein Geschenk öffnen</button>`;
        this.bind(".js-next", () => this.goTo("welcome"));
        break;
      case "welcome":
        this.card.innerHTML = `
          ${this.renderDots()}
          <div class="setup-icon" aria-hidden="true">🌟</div>
          <p class="lock-kicker">Bevor es losgeht</p>
          <h2 class="lock-title">Hallo, mein Spätzle</h2>
          <p class="lock-subtitle">
            Wir richten dein Glas kurz zusammen ein, damit es alles kann: im Vollbild leuchten,
            jedes Kippen spüren und leise klingen. Das dauert nur eine Minute.
          </p>
          <button type="button" class="btn btn-primary setup-primary js-next">Los geht's</button>`;
        this.bind(".js-next", () =>
          this.goTo(this.steps[this.steps.indexOf("welcome") + 1] ?? "permissions")
        );
        break;
      case "install":
        this.renderInstall();
        break;
      case "installed":
        this.card.innerHTML = `
          ${this.renderDots()}
          <div class="setup-icon" aria-hidden="true">🏠</div>
          <h2 class="lock-title">Super!</h2>
          <p class="lock-subtitle">
            ${
              this.context === "mac-safari"
                ? "Öffne das Glas jetzt über das neue Symbol <b>Spätzle-Glas</b> in deinem Dock. Dort geht es weiter."
                : "Schließ jetzt Safari und öffne das Glas über das neue Symbol <b>Spätzle-Glas</b> auf deinem Homescreen. Dort geht es weiter."
            }
          </p>
          <p class="setup-note">
            Die App und Safari merken sich deine Sterne getrennt. Öffne das Glas deshalb ab jetzt
            immer über das Symbol.
          </p>
          <button type="button" class="setup-link js-stay">Doch lieber hier im Browser weitermachen</button>`;
        this.bind(".js-stay", () => this.goTo("permissions"));
        break;
      case "permissions":
        this.renderPermissions();
        break;
    }
  }

  private renderInstall(): void {
    if (this.context === "ios-other-browser") {
      this.card.innerHTML = `
        ${this.renderDots()}
        <div class="setup-icon" aria-hidden="true">🧭</div>
        <h2 class="lock-title">Öffne mich in Safari</h2>
        <p class="lock-subtitle">
          Nur aus Safari kann das Glas als eigene App auf deinen Homescreen. Kopiere den Link,
          öffne Safari und füge ihn oben in die Adresszeile ein.
        </p>
        <button type="button" class="btn btn-primary setup-primary js-copy">Link kopieren</button>
        <button type="button" class="setup-link js-skip">Trotzdem hier weitermachen</button>`;
      this.bind(".js-copy", () => {
        const button = this.card.querySelector<HTMLButtonElement>(".js-copy");
        void navigator.clipboard
          ?.writeText(window.location.href.split("?")[0] ?? window.location.href)
          .then(() => {
            if (button) {
              button.textContent = "Kopiert ✓ Jetzt in Safari einfügen";
            }
          })
          .catch(() => {
            if (button) {
              button.textContent = "Bitte die Adresse oben kopieren";
            }
          });
      });
      this.bind(".js-skip", () => this.goTo("permissions"));
      return;
    }

    const steps =
      this.context === "mac-safari"
        ? [
            `Klick oben in der Menüleiste auf <b>Ablage</b> und dann auf <b>Zum Dock hinzufügen …</b> (oder auf ${ICON_SHARE} und dann auf <b>Zum Dock hinzufügen</b>).`,
            `Bestätige mit <b>Hinzufügen</b>.`,
            `Öffne das Glas ab jetzt über das neue Symbol in deinem Dock.`,
          ]
        : [
            `Tippe in Safari unten auf ${ICON_MORE} und dann auf <b>Teilen</b>. Siehst du direkt das Teilen-Symbol ${ICON_SHARE}, tippe gleich darauf.`,
            `Scrolle etwas nach unten (eventuell auf <b>Mehr</b>) und wähle ${ICON_ADD} <b>Zum Home-Bildschirm</b>.`,
            `Lass <b>Als Web-App öffnen</b> eingeschaltet und tippe oben rechts auf <b>Hinzufügen</b>.`,
            `Öffne das Glas ab jetzt über das neue Symbol auf deinem Homescreen.`,
          ];
    const target = this.context === "mac-safari" ? "ins Dock" : "auf deinen Homescreen";

    this.card.innerHTML = `
      ${this.renderDots()}
      <div class="setup-icon" aria-hidden="true">📲</div>
      <h2 class="lock-title">Das Glas ${target}</h2>
      <p class="lock-subtitle">
        Als eigene App leuchtet das Glas im Vollbild, ohne Adressleiste, und ist immer nur einen Tipp entfernt.
      </p>
      <ol class="setup-steps">
        ${steps.map((text) => `<li>${text}</li>`).join("")}
      </ol>
      <button type="button" class="btn btn-primary setup-primary js-done">Erledigt</button>
      <button type="button" class="setup-link js-skip">Jetzt nicht, hier weitermachen</button>`;
    this.bind(".js-done", () => this.goTo("installed"));
    this.bind(".js-skip", () => this.goTo("permissions"));
  }

  private renderPermissions(): void {
    const device = this.touchDevice ? "dein iPhone" : "dein Gerät";
    const motionRow = this.renderMotionStatus();
    const soundRow =
      this.permission === null
        ? `<li class="setup-status"><span class="setup-status-icon">🔔</span><span><b>Ton</b><br>Die Sterne klingen wie kleine Glöckchen.</span></li>`
        : `<li class="setup-status is-ok"><span class="setup-status-icon">✓</span><span><b>Ton ist an</b><br>Hast du das Glöckchen gehört? Sonst dreh die Lautstärke hoch. <button type="button" class="setup-inline-link js-test-sound">Noch mal hören</button></span></li>`;

    const intro =
      this.permission === null
        ? this.touchDevice
          ? `Gleich fragt ${device}, ob das Glas <b>Bewegung und Ausrichtung</b> verwenden darf. Tippe dort auf <b>Erlauben</b>, sonst spüren die Sterne nichts.`
          : "Ein Klick, und das Glas darf klingen."
        : this.permission === "denied"
          ? "Fast geschafft."
          : "Alles bereit. Jetzt fehlt nur noch das Passwort.";

    const primary =
      this.permission === null
        ? `<button type="button" class="btn btn-primary setup-primary js-allow">${
            this.touchDevice ? "Bewegung & Ton erlauben" : "Ton erlauben"
          }</button>`
        : `<button type="button" class="btn btn-primary setup-primary js-continue">Weiter zum Passwort</button>`;
    const retry =
      this.permission === "denied"
        ? `<button type="button" class="btn btn-secondary setup-secondary js-allow">Noch einmal fragen</button>`
        : "";

    this.card.innerHTML = `
      ${this.renderDots()}
      <div class="setup-icon" aria-hidden="true">✨</div>
      <h2 class="lock-title">Darf das Glas dich spüren?</h2>
      <p class="lock-subtitle">${intro}</p>
      <ul class="setup-status-list">${motionRow}${soundRow}</ul>
      ${retry}
      ${primary}`;

    this.bind(".js-allow", () => void this.requestPermissions());
    this.bind(".js-continue", () => this.finish());
    this.bind(".js-test-sound", () => this.handlers.onTestSound());
  }

  private renderMotionStatus(): string {
    switch (this.permission) {
      case null:
        return this.touchDevice
          ? `<li class="setup-status"><span class="setup-status-icon">📳</span><span><b>Bewegung & Ausrichtung</b><br>Damit die Sterne jedem Kippen und Schütteln folgen.</span></li>`
          : "";
      case "granted":
        return `<li class="setup-status is-ok"><span class="setup-status-icon">✓</span><span><b>Bewegung ist an</b><br>Das Glas spürt jetzt jede Bewegung.</span></li>`;
      case "unavailable":
        return this.touchDevice
          ? `<li class="setup-status is-ok"><span class="setup-status-icon">✓</span><span><b>Bewegung ist erlaubt</b><br>Sobald du dein iPhone bewegst, folgen dir die Sterne.</span></li>`
          : `<li class="setup-status"><span class="setup-status-icon">🖱️</span><span><b>Keine Bewegungssensoren</b><br>Hier rührst du die Sterne mit Maus oder Trackpad um.</span></li>`;
      case "denied":
        return `<li class="setup-status is-warn"><span class="setup-status-icon">!</span><span><b>Bewegung wurde nicht erlaubt</b><br>Tippe auf „Noch einmal fragen“. Kommt keine Frage mehr, schließ das Glas einmal ganz (in der App-Übersicht nach oben wischen) und öffne es neu. Bis dahin rührst du die Sterne mit dem Finger um.</span></li>`;
    }
  }

  private async requestPermissions(): Promise<void> {
    if (this.requesting) {
      return;
    }
    this.requesting = true;
    const button = this.card.querySelector<HTMLButtonElement>(".js-allow");
    if (button) {
      button.disabled = true;
      button.textContent = "Einen Moment …";
    }
    // Started inside the tap so iOS shows its prompt.
    const result = await this.handlers.onRequestPermissions();
    this.requesting = false;
    this.permission = result;
    this.render();
  }

  private bind(selector: string, handler: () => void): void {
    this.card.querySelector<HTMLElement>(selector)?.addEventListener("click", handler);
  }
}

/**
 * Coach marks over the live jar: a card with the explanation and a ring around
 * the control it talks about. The jar stays touchable so she can try things.
 */
export class GuidedTour {
  private readonly ring: HTMLElement;
  private readonly card: HTMLElement;
  private steps: readonly TourStep[] = [];
  private index = 0;
  private getContext: () => TourContext = () => ({ sensorsLive: false, touch: true, todayDay: null });
  private onFinish: () => void = () => undefined;
  private frameId: number | null = null;
  private active = false;

  constructor(root: HTMLElement) {
    this.ring = document.createElement("div");
    this.ring.className = "tour-ring";
    this.ring.hidden = true;
    this.card = document.createElement("div");
    this.card.className = "tour-card";
    this.card.setAttribute("role", "dialog");
    this.card.setAttribute("aria-live", "polite");
    this.card.hidden = true;
    root.append(this.ring, this.card);
    window.addEventListener("keydown", this.handleKey);
  }

  public isActive(): boolean {
    return this.active;
  }

  public start(options: {
    readonly steps: readonly TourStep[];
    readonly getContext: () => TourContext;
    readonly onFinish: () => void;
  }): void {
    this.steps = options.steps;
    this.getContext = options.getContext;
    this.onFinish = options.onFinish;
    this.index = 0;
    this.active = true;
    document.documentElement.classList.add("is-touring");
    this.card.hidden = false;
    this.render();
    this.trackTarget();
  }

  private finish(): void {
    if (!this.active) {
      return;
    }
    this.active = false;
    document.documentElement.classList.remove("is-touring");
    this.card.hidden = true;
    this.ring.hidden = true;
    if (this.frameId !== null) {
      window.cancelAnimationFrame(this.frameId);
      this.frameId = null;
    }
    this.onFinish();
  }

  private go(delta: number): void {
    const next = this.index + delta;
    if (next >= this.steps.length) {
      this.finish();
      return;
    }
    this.index = Math.max(0, next);
    this.render();
  }

  private render(): void {
    const step = this.steps[this.index];
    if (!step) {
      return;
    }
    const isLast = this.index === this.steps.length - 1;
    this.card.innerHTML = `
      <div class="tour-head">
        <span class="tour-icon" aria-hidden="true">${step.icon}</span>
        <h2 class="tour-title">${step.title}</h2>
      </div>
      <p class="tour-body">${step.body(this.getContext())}</p>
      <div class="tour-footer">
        ${
          isLast
            ? "<span></span>"
            : `<button type="button" class="setup-link tour-skip js-tour-skip">Überspringen</button>`
        }
        <span class="tour-count" aria-label="Schritt ${this.index + 1} von ${this.steps.length}">${this.index + 1} / ${this.steps.length}</span>
        <div class="tour-nav">
          ${
            this.index > 0
              ? `<button type="button" class="btn btn-secondary tour-btn js-tour-back" aria-label="Zurück">‹</button>`
              : ""
          }
          <button type="button" class="btn btn-primary tour-btn js-tour-next">${isLast ? "Los geht's ✨" : "Weiter"}</button>
        </div>
      </div>`;
    this.card.querySelector(".js-tour-next")?.addEventListener("click", () => this.go(1));
    this.card.querySelector(".js-tour-back")?.addEventListener("click", () => this.go(-1));
    this.card.querySelector(".js-tour-skip")?.addEventListener("click", () => this.finish());
    this.card.classList.remove("is-entering");
    void this.card.offsetWidth;
    this.card.classList.add("is-entering");
    this.positionToTarget();
  }

  /** Follows the highlighted control while the layout moves (rotation, safe areas). */
  private trackTarget(): void {
    const tick = (): void => {
      if (!this.active) {
        return;
      }
      this.positionToTarget();
      this.frameId = window.requestAnimationFrame(tick);
    };
    this.frameId = window.requestAnimationFrame(tick);
  }

  private positionToTarget(): void {
    const step = this.steps[this.index];
    const target = step?.target ? document.querySelector<HTMLElement>(step.target) : null;
    const rect = target?.getBoundingClientRect();
    if (!target || !rect || rect.width === 0 || rect.height === 0) {
      this.ring.hidden = true;
      this.card.classList.remove("is-top");
      return;
    }
    const pad = 8;
    this.ring.hidden = false;
    this.ring.style.left = `${rect.left - pad}px`;
    this.ring.style.top = `${rect.top - pad}px`;
    this.ring.style.width = `${rect.width + pad * 2}px`;
    this.ring.style.height = `${rect.height + pad * 2}px`;
    // Put the card on the opposite half of the screen so it never covers the control.
    this.card.classList.toggle("is-top", rect.top + rect.height / 2 > window.innerHeight / 2);
  }

  private readonly handleKey = (event: KeyboardEvent): void => {
    if (!this.active) {
      return;
    }
    if (event.key === "ArrowRight") {
      this.go(1);
    } else if (event.key === "ArrowLeft") {
      this.go(-1);
    } else if (event.key === "Escape") {
      this.finish();
    }
  };
}
