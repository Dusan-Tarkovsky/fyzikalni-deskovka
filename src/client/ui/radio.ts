// The radio on the island: a signal meter (bottom right) once the radio works – the higher the player stands, the
// better the signal; on the summit "E – naladit vysílačku" opens the tuner: four digit wheels, static on the speaker
// and a big "Vysílat" button. A wrong frequency gives only noise; the right one goes to the server.
import type { World } from "../render/world";
import { formatFreq } from "../../shared/radio";
import { h, setChildren } from "./dom";
import { toast } from "./common";

/** Signal levels by where the player stands. */
const SUMMIT_REACH = 5; // metres from the summit centre
const STRONG_Y = 9.6; // summit ground ≈ 10.7
const MID_Y = 7.5;
const WEAK_Y = 5; // the kladky hills reach ≈ 6.2

export interface RadioState {
  /** The radio works (radio from the wreck + the battery from the emergency crate). */
  works: boolean;
  /** The ship already answered. */
  done: boolean;
  /** Shown at all (not over a station, the intro, the lobby…). */
  visible: boolean;
  /** Why the call cannot be made yet (missing digits…), or null. */
  blocked: string | null;
}

export interface RadioOptions {
  world: World;
  /** The group's frequency (the tuner checks it right away; the server checks it again). */
  code: string;
  /** Right frequency tuned: send it to the server. */
  onCall(freq: string): void;
  /** localStorage key prefix (the "weak signal" hint is shown once). */
  storageKey: string;
}

type Level = 0 | 1 | 2 | 3;

const TEXT: Record<Level, string> = {
  0: "Žádný signál – jděte výš",
  1: "Slabý signál… potřebujeme větší výšku!",
  2: "Signál sílí – ještě výš!",
  3: "Silný signál! Tady to půjde.",
};

export class RadioHud {
  readonly el = h("div", { class: "radio-ui" });
  private meter = h("div", { class: "radio-meter hidden" });
  private prompt = h("div", { class: "prompt radio-prompt hidden" });
  private state: RadioState = { works: false, done: false, visible: false, blocked: null };
  private level: Level = 0;
  private timer: number;
  private tuner: RadioTuner | null = null;

  constructor(private o: RadioOptions) {
    this.el.append(this.meter, this.prompt);
    this.timer = window.setInterval(() => this.tick(), 200);
    window.addEventListener("keydown", this.onKey);
  }

  dispose(): void {
    window.clearInterval(this.timer);
    window.removeEventListener("keydown", this.onKey);
    this.tuner?.close();
    this.el.remove();
  }

  get tuning(): boolean {
    return !!this.tuner;
  }

  update(s: RadioState): void {
    this.state = s;
    if (!s.visible || s.done) this.tuner?.close();
    this.tick(true);
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== "e" || e.repeat || this.tuner) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    if (this.level === 3 && this.canTune()) this.openTuner();
  };

  private canTune(): boolean {
    const s = this.state;
    return s.visible && s.works && !s.done;
  }

  private tick(force = false): void {
    const s = this.state;
    const show = s.visible && s.works && !s.done;
    this.meter.classList.toggle("hidden", !show);
    if (!show) {
      this.prompt.classList.add("hidden");
      return;
    }
    const ph = this.o.world.playerHeight();
    const lvl: Level = !ph ? 0 : ph.toSummit < SUMMIT_REACH && ph.y > STRONG_Y ? 3 : ph.y > MID_Y ? 2 : ph.y > WEAK_Y ? 1 : 0;
    if (lvl === this.level && !force) return;
    if (lvl === 1 && this.level === 0) this.weakHint();
    this.level = lvl;
    setChildren(
      this.meter,
      h("span", { class: "radio-icon", text: "📻" }),
      h("span", { class: "radio-bars" }, ...[1, 2, 3].map((i) => h("i", { class: i <= lvl ? "on" : "", style: { height: `${6 + i * 5}px` } }))),
      h("span", { class: "radio-text", text: TEXT[lvl] }),
    );
    this.meter.dataset.level = String(lvl);
    this.prompt.classList.toggle("hidden", lvl !== 3 || !!this.tuner);
    if (lvl === 3)
      setChildren(
        this.prompt,
        h("span", { class: "prompt-title", text: "📡 Vrchol hory" }),
        h("button", { class: "btn btn-primary", attrs: { type: "button" }, on: { click: () => this.openTuner() } }, h("kbd", { text: "E" }), " Naladit vysílačku"),
      );
  }

  private weakHint(): void {
    const key = `${this.o.storageKey}.weak`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    toast("📶 Slabý signál! Potřebujeme větší výšku – najděte nejvyšší místo na ostrově.", "info", 7000);
  }

  private openTuner(): void {
    if (this.tuner || !this.canTune()) return;
    this.o.world.setFrozen(true);
    this.tuner = new RadioTuner({
      code: this.o.code,
      blocked: () => this.state.blocked,
      onCall: (f) => this.o.onCall(f),
      onClose: () => {
        this.tuner = null;
        this.o.world.setFrozen(false);
        this.tick(true);
      },
    });
    this.el.append(this.tuner.el);
    this.tick(true);
  }
}

interface TunerOptions {
  code: string;
  blocked(): string | null;
  onCall(freq: string): void;
  onClose(): void;
}

class RadioTuner {
  readonly el: HTMLElement;
  private digits = [1, 0, 0, 0];
  private sel = 0;
  private display = h("div", { class: "rt-display" });
  private status = h("div", { class: "rt-status", text: "Nalaďte frekvenci záchranné lodi (najdete ji v deníku)." });
  private noise = h("canvas", { class: "rt-noise", attrs: { width: 160, height: 60 } });
  private card: HTMLElement;
  private raf = 0;
  private calling = false;

  constructor(private o: TunerOptions) {
    const wheel = (i: number) =>
      h(
        "div",
        { class: "rt-wheel" },
        h("button", { class: "rt-arrow", text: "▲", attrs: { type: "button" }, on: { click: () => this.turn(i, 1) } }),
        h("span", { class: "rt-digit", dataset: { i: String(i) }, on: { click: () => this.select(i) } }),
        h("button", { class: "rt-arrow", text: "▼", attrs: { type: "button" }, on: { click: () => this.turn(i, -1) } }),
      );
    setChildren(this.display, wheel(0), wheel(1), wheel(2), h("span", { class: "rt-comma", text: "," }), wheel(3), h("span", { class: "rt-unit", text: "MHz" }));
    this.card = h(
      "div",
      { class: "rt-card" },
      h("div", { class: "rt-top" }, h("span", { class: "rt-led" }), h("b", { text: "VYSÍLAČKA" }), h("span", { class: "rt-antenna" })),
      h("div", { class: "rt-speaker" }, this.noise),
      this.display,
      this.status,
      h(
        "div",
        { class: "rt-actions" },
        h("button", { class: "iv-btn iv-btn-go", text: "📡 Vysílat", attrs: { type: "button" }, on: { click: () => this.call() } }),
        h("button", { class: "iv-btn", text: "Zavřít", attrs: { type: "button" }, on: { click: () => this.close() } }),
      ),
      h("p", { class: "rt-help", text: "Šipky ↑ ↓ ← → nebo čísla na klávesnici · Enter = vysílat · Tab = deník" }),
    );
    this.el = h("div", { class: "rt" }, this.card);
    this.render();
    window.addEventListener("keydown", this.onKey);
    this.raf = requestAnimationFrame(this.drawNoise);
  }

  private onKey = (e: KeyboardEvent) => {
    if (this.calling) return;
    if (e.key === "Escape") return this.close();
    if (e.key === "ArrowUp") this.turn(this.sel, 1);
    else if (e.key === "ArrowDown") this.turn(this.sel, -1);
    else if (e.key === "ArrowLeft") this.select((this.sel + 3) % 4);
    else if (e.key === "ArrowRight") this.select((this.sel + 1) % 4);
    else if (/^[0-9]$/.test(e.key)) {
      this.digits[this.sel] = Number(e.key);
      this.select(Math.min(3, this.sel + 1));
    } else if (e.key === "Enter") this.call();
    else return;
    e.preventDefault();
  };

  private turn(i: number, d: number): void {
    this.sel = i;
    this.digits[i] = (this.digits[i] + d + 10) % 10;
    this.render();
  }

  private select(i: number): void {
    this.sel = i;
    this.render();
  }

  private render(): void {
    this.display.querySelectorAll<HTMLElement>(".rt-digit").forEach((el) => {
      const i = Number(el.dataset.i);
      el.textContent = String(this.digits[i]);
      el.classList.toggle("on", i === this.sel);
    });
  }

  private drawNoise = () => {
    const c = this.noise;
    const ctx = c.getContext("2d");
    if (ctx) {
      const img = ctx.createImageData(c.width, c.height);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = this.calling ? 40 : Math.random() * 255;
        img.data[i] = v * 0.6;
        img.data[i + 1] = v;
        img.data[i + 2] = v * 0.6;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    this.raf = requestAnimationFrame(this.drawNoise);
  };

  private call(): void {
    if (this.calling) return;
    const why = this.o.blocked();
    if (why) {
      this.fail(why);
      return;
    }
    const f = this.digits.join("");
    if (f !== this.o.code) {
      this.fail(`Jen šum… Na ${formatFreq(f.split(""))} nikdo neodpovídá. Zkontrolujte číslice v deníku.`);
      return;
    }
    this.calling = true;
    this.card.classList.add("rt-ok");
    this.status.textContent = "📡 Volám záchrannou loď…";
    this.o.onCall(f);
  }

  private fail(text: string): void {
    this.status.textContent = text;
    this.card.classList.remove("rt-shake");
    void this.card.offsetWidth;
    this.card.classList.add("rt-shake");
  }

  close(): void {
    if (!this.raf) return;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    window.removeEventListener("keydown", this.onKey);
    this.el.remove();
    this.o.onClose();
  }
}
