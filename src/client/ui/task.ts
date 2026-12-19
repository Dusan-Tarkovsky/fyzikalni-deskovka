// Task statement of a station ("Skupina N – zadání"): a short story line, a table of the given quantities, the goal
// and an optional hint. Quantity symbols are italic, units upright, number and unit separated by a no-break space
// (ČSN EN ISO 80000-1).

export interface GivenRow {
  /** What the quantity is ("Hmotnost motoru"). */
  label: string;
  /** Symbol and value as trusted HTML, e.g. q("m", "300 kg") → "<i>m</i> = 300 kg". */
  value: string;
}

export interface TaskSpec {
  /** One or two sentences of story (trusted HTML). */
  story?: string;
  given: GivenRow[];
  /** What the team has to achieve (trusted HTML). */
  goal: string;
  /** Practical hint about the scene or the controls (trusted HTML). */
  hint?: string;
}

/** Italic quantity symbol with an optional upright (descriptive) subscript: sym("F", "max") → <i>F</i><sub>max</sub>. */
export const sym = (s: string, sub?: string) => `<i>${s}</i>${sub ? `<sub>${sub}</sub>` : ""}`;

/** "symbol = value unit" with a no-break space between number and unit. */
export const q = (s: string, value: string, unit = "", sub?: string) => `${sym(s, sub)} = ${value}${unit ? `&nbsp;${unit}` : ""}`;

/** g in N/kg: "10" in the classic tasks, "9,81" in the harder ones. */
export const gText = (g: number) => (Number.isInteger(g) ? String(g) : String(g).replace(".", ","));

/** Number and unit with a no-break space. */
export const nu = (value: string, unit: string) => `${value}&nbsp;${unit}`;

export function taskHtml(t: TaskSpec): string {
  const rows = t.given.map((g) => `<div class="tg-row"><span class="tg-label">${g.label}</span><span class="tg-value">${g.value}</span></div>`).join("");
  return (
    (t.story ? `<p class="task-story">${t.story}</p>` : "") +
    `<div class="task-given"><div class="tg-head">Známe</div>${rows}</div>` +
    `<div class="task-goal"><span class="tg-head">Úkol</span>${t.goal}</div>` +
    (t.hint ? `<p class="task-hint">${t.hint}</p>` : "")
  );
}
