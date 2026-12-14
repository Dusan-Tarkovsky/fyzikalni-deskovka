// Station control widgets (the GlowScript slider/menu/button equivalents). Each widget can be locked while an
// attempt animates and updated from synced state without re-firing its callback.
import { h } from "./dom";

export interface Control {
  el: HTMLElement;
  setDisabled(disabled: boolean): void;
}

export interface SliderControl extends Control {
  set(value: number): void;
  readonly value: number;
}

export interface SliderOptions {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  /** Text shown next to the slider (trusted HTML, e.g. "S<sub>1</sub> = 10 cm²"). */
  format(value: number): string;
  /** Fires on every input (drag); the station forwards it with ctx.setParams. */
  onInput(value: number): void;
}

export function slider(o: SliderOptions): SliderControl {
  const input = h("input", { attrs: { type: "range", min: o.min, max: o.max, step: o.step } });
  input.value = String(o.value);
  const out = h("span", { class: "ctl-value", html: o.format(o.value) });
  const round = (x: number) => Math.round(x * 1e6) / 1e6;
  input.addEventListener("input", () => {
    const v = round(Number(input.value));
    out.innerHTML = o.format(v);
    o.onInput(v);
  });
  const el = h("label", { class: "ctl ctl-slider" }, h("span", { class: "ctl-label", text: o.label }), input, out);
  return {
    el,
    get value() {
      return round(Number(input.value));
    },
    set(v: number) {
      input.value = String(v);
      out.innerHTML = o.format(v);
    },
    setDisabled(d) {
      input.disabled = d;
      el.classList.toggle("disabled", d);
    },
  };
}

export interface ChoiceControl extends Control {
  set(index: number): void;
}

/** Segmented choice (radio buttons styled as tabs), the GlowScript `menu` replacement. */
export function choice(o: { label: string; options: string[]; value: number; onChange(index: number): void }): ChoiceControl {
  const buttons = o.options.map((text, i) =>
    h("button", {
      class: "seg",
      text,
      attrs: { type: "button" },
      on: {
        click: () => {
          set(i);
          o.onChange(i);
        },
      },
    }),
  );
  const set = (i: number) => buttons.forEach((b, j) => b.classList.toggle("active", i === j));
  set(o.value);
  const el = h("div", { class: "ctl ctl-choice" }, h("span", { class: "ctl-label", text: o.label }), h("div", { class: "segs" }, ...buttons));
  return {
    el,
    set,
    setDisabled(d) {
      for (const b of buttons) b.disabled = d;
      el.classList.toggle("disabled", d);
    },
  };
}

export interface ButtonControl extends Control {
  el: HTMLButtonElement;
}

export function button(text: string, onClick: () => void, cls = "btn"): ButtonControl {
  const el = h("button", { class: cls, text, attrs: { type: "button" }, on: { click: onClick } });
  return {
    el,
    setDisabled(d) {
      el.disabled = d;
    },
  };
}

/** Read-only line of rich text in the control panel (e.g. "→ břemeno visí na 4 nosných lanech"). */
export function note(html = ""): { el: HTMLElement; set(html: string): void } {
  const el = h("div", { class: "ctl-note", html });
  return { el, set: (s) => (el.innerHTML = s) };
}
