// Minimal SVG chart replacing GlowScript's graph/gcurve/gdots: line and dot series, axes with nice ticks, legend.
import { fd } from "../../shared/format";
import { h } from "./dom";

export interface Series {
  kind: "line" | "dots";
  color: string;
  label: string;
  points: [number, number][];
  width?: number;
  radius?: number;
}

export interface GraphSpec {
  /** Trusted HTML (may contain <b>, <sub>). */
  title: string;
  xtitle: string;
  ytitle: string;
  xmin?: number;
  xmax?: number;
  ymin?: number;
  ymax?: number;
  series: Series[];
}

const SVG = "http://www.w3.org/2000/svg";
function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function niceStep(range: number, target: number): number {
  const raw = range / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

const decimals = (step: number) => Math.max(0, -Math.floor(Math.log10(step) + 1e-9));

export function renderGraph(spec: GraphSpec): HTMLElement {
  const W = 760,
    H = 360,
    L = 62,
    R = 16,
    T = 14,
    B = 44;
  const all = spec.series.flatMap((se) => se.points);
  const xmin = spec.xmin ?? Math.min(0, ...all.map((p) => p[0]));
  const xmax = spec.xmax ?? Math.max(1, ...all.map((p) => p[0]));
  const ymin = spec.ymin ?? Math.min(0, ...all.map((p) => p[1]));
  let ymax = spec.ymax ?? Math.max(...all.map((p) => p[1]), ymin + 1e-6);
  if (spec.ymax === undefined) ymax = ymin + (ymax - ymin) * 1.08;
  const X = (x: number) => L + ((x - xmin) / (xmax - xmin)) * (W - L - R);
  const Y = (y: number) => T + (1 - (y - ymin) / (ymax - ymin)) * (H - T - B);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "graph-svg", role: "img" });
  const clipId = `clip${Math.random().toString(36).slice(2, 8)}`;
  const defs = s("defs", {});
  const clip = s("clipPath", { id: clipId });
  clip.append(s("rect", { x: L, y: T, width: W - L - R, height: H - T - B }));
  defs.append(clip);
  svg.append(defs);

  const xs = niceStep(xmax - xmin, 10),
    ys = niceStep(ymax - ymin, 6);
  for (let x = Math.ceil(xmin / xs) * xs; x <= xmax + 1e-9; x += xs) {
    svg.append(s("line", { x1: X(x), x2: X(x), y1: T, y2: H - B, class: "grid" }));
    const t = s("text", { x: X(x), y: H - B + 18, class: "tick", "text-anchor": "middle" });
    t.textContent = fd(x, decimals(xs));
    svg.append(t);
  }
  for (let y = Math.ceil(ymin / ys) * ys; y <= ymax + 1e-9; y += ys) {
    svg.append(s("line", { x1: L, x2: W - R, y1: Y(y), y2: Y(y), class: "grid" }));
    const t = s("text", { x: L - 8, y: Y(y) + 4, class: "tick", "text-anchor": "end" });
    t.textContent = fd(y, decimals(ys));
    svg.append(t);
  }
  svg.append(s("line", { x1: L, x2: W - R, y1: Y(Math.max(ymin, 0)), y2: Y(Math.max(ymin, 0)), class: "axis" }));
  svg.append(s("line", { x1: X(Math.max(xmin, 0)), x2: X(Math.max(xmin, 0)), y1: T, y2: H - B, class: "axis" }));

  const plot = s("g", { "clip-path": `url(#${clipId})` });
  for (const se of spec.series) {
    if (se.kind === "line" && se.points.length > 1) {
      const d = se.points.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
      plot.append(s("path", { d, fill: "none", stroke: se.color, "stroke-width": se.width ?? 2.5, "stroke-linejoin": "round" }));
    } else {
      for (const p of se.points) plot.append(s("circle", { cx: X(p[0]), cy: Y(p[1]), r: se.radius ?? 5, fill: se.color, stroke: "#fff", "stroke-width": 1.5 }));
    }
  }
  svg.append(plot);

  const legend = h(
    "ul",
    { class: "graph-legend" },
    ...spec.series.map((se) => h("li", null, h("i", { class: se.kind, style: { "--c": se.color } }), h("span", { html: se.label }))),
  );
  return h(
    "figure",
    { class: "graph" },
    h("figcaption", { class: "graph-title", html: spec.title }),
    h("div", { class: "graph-body" }, h("div", { class: "graph-ytitle", html: spec.ytitle }), svg),
    h("div", { class: "graph-xtitle", html: spec.xtitle }),
    legend,
  );
}

/** Sample y = f(x) on [x0, x1] with the given step (inclusive end). */
export function sample(f: (x: number) => number, x0: number, x1: number, step: number): [number, number][] {
  const pts: [number, number][] = [];
  const n = Math.round((x1 - x0) / step);
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * step;
    pts.push([x, f(x)]);
  }
  return pts;
}

/** Colours of the legacy graphs. */
export const GC = {
  blue: "#1f3fff",
  lightBlue: "#99bff2",
  red: "#d00000",
  green: "#009900",
  orange: "#ff8000",
  purple: "#8f45ad",
} as const;
