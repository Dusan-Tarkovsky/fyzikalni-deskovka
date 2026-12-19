// Teacher dashboard: room code to share, settings (stations on the route, time for the escape), game controls, groups
// with their escape clock and per-station progress of every member, student management, a detail view of one group
// (every member's attempt logs) and the escape ranking.
import { mmss } from "../../shared/format";
import type { TeacherMessage } from "../../shared/protocol";
import { LEVEL_TEXT, LIMITS, SLOTS, groupName, routeOf, timeLeftMs, type GroupView, type PlayerView, type RoomSettings, type RoomView } from "../../shared/room";
import { formatFreq, radioCode } from "../../shared/radio";
import { stationDef } from "../../shared/stations";
import type { StationId } from "../../shared/stations/types";
import { RoomClient } from "../room-client";
import { PHASE_TEXT, copyLink, storage, toast } from "./common";
import { h, setChildren } from "./dom";
import { previews } from "./lecturer";

export class TeacherScreen {
  readonly el = h("div", { class: "page teacher" });
  private rc: RoomClient;
  private receivedAt = performance.now();
  private watched: number | null = null;
  private tick: number;
  private unsub: () => void;
  private settingsForm: HTMLElement | null = null;
  private settingsKey = "";

  constructor(code: string) {
    this.rc = new RoomClient({ type: "hello", role: "teacher", code, hostToken: storage.host(code) });
    this.rc.notices = (n) => toast(n.text, n.tone === "ok" ? "ok" : n.tone === "bad" ? "bad" : "warn");
    this.unsub = this.rc.subscribe(() => {
      this.receivedAt = performance.now();
      this.render();
    });
    this.tick = window.setInterval(() => this.renderTimers(), 1000);
    this.render();
  }

  dispose(): void {
    this.unsub();
    window.clearInterval(this.tick);
    this.rc.close();
  }

  private send(msg: TeacherMessage): void {
    this.rc.send(msg);
  }

  private render(): void {
    const r = this.rc.room;
    if (!r) {
      const err = this.rc.lastError;
      setChildren(
        this.el,
        h(
          "div",
          { class: "center" },
          h(
            "div",
            { class: "card" },
            err ? h("h2", { text: "Nelze otevřít místnost" }) : h("h2", { text: "Připojování…" }),
            err ? h("p", { text: err.message }) : null,
            err ? h("p", { class: "muted", text: "Učitelský přístup má prohlížeč, který místnost vytvořil, nebo přihlášený lektor, kterému patří." }) : null,
            h("a", { class: "btn", text: "← Úvod", attrs: { href: "/" } }),
          ),
        ),
      );
      return;
    }
    // Keep the settings form (and focus inside it) while settings stay the same.
    const key = JSON.stringify([r.settings, r.phase]);
    if (!this.settingsForm || key !== this.settingsKey) {
      this.settingsKey = key;
      this.settingsForm = this.settings(r);
    }
    setChildren(
      this.el,
      h(
        "div",
        { class: "page-inner" },
        this.header(r),
        h("div", { class: "teacher-grid" }, h("div", { class: "teacher-main" }, this.groups(r), this.unassigned(r), this.watchedGroup(r)), h("div", { class: "teacher-side" }, this.settingsForm, this.ranking(r))),
        previews(),
      ),
    );
  }

  private header(r: RoomView): HTMLElement {
    const link = `${location.origin}/?kod=${r.code}`;
    const ctl: HTMLElement[] = [];
    const btn = (text: string, cls: string, fn: () => void) => h("button", { class: `btn ${cls}`, text, attrs: { type: "button" }, on: { click: fn } });
    if (r.phase === "lobby") ctl.push(btn("▶ Spustit hru", "btn-primary btn-big", () => this.send({ type: "start" })));
    if (r.phase === "running") ctl.push(btn("⏸ Pozastavit", "", () => this.send({ type: "pause" })));
    if (r.phase === "paused") ctl.push(btn("▶ Pokračovat", "btn-primary", () => this.send({ type: "resume" })));
    if (r.phase === "running" || r.phase === "paused")
      ctl.push(btn("■ Ukončit hru", "btn-ghost", () => confirm("Ukončit hru pro všechny skupiny?") && this.send({ type: "end" })));
    if (r.phase === "ended") ctl.push(btn("↺ Znovu otevřít", "", () => this.send({ type: "reopen" })));
    const host = storage.host(r.code);
    ctl.push(h("a", { class: "btn", text: "⬇ Výsledky (CSV)", attrs: { href: `/api/rooms/${r.code}/results.csv${host ? `?host=${encodeURIComponent(host)}` : ""}`, download: "" } }));
    const online = this.rc.status === "open";
    return h(
      "header",
      { class: "teacher-head card" },
      h(
        "div",
        { class: "code-box" },
        h("span", { class: "muted small", text: "Kód místnosti" }),
        h("span", { class: "room-code mono", text: r.code }),
        h("button", { class: "btn btn-small", text: "Kopírovat odkaz", attrs: { type: "button" }, on: { click: () => copyLink(link) } }),
      ),
      h(
        "div",
        { class: "head-info" },
        h("h1", { text: r.settings.title || "Trosečníci mechaniky" }),
        h(
          "div",
          { class: "muted" },
          h("span", { class: `phase phase-${r.phase}`, text: PHASE_TEXT[r.phase] }),
          ` · studenti se připojí na ${location.host} kódem ${r.code} · ${r.players.filter((p) => p.online).length}/${r.players.length} online`,
          online ? null : h("b", { class: "tone-bad", text: " · spojení přerušeno" }),
        ),
      ),
      h("div", { class: "head-actions" }, ...ctl),
    );
  }

  private settings(r: RoomView): HTMLElement {
    const s = r.settings;
    const lobby = r.phase === "lobby";
    const set = (patch: Partial<RoomSettings>) => this.send({ type: "settings", settings: patch });
    const num = (value: number, min: number, max: number, onSet: (v: number) => void, disabled = false) => {
      const i = h("input", { attrs: { type: "number", min, max, step: 1, disabled } });
      i.value = String(value);
      i.addEventListener("change", () => {
        const v = Math.round(Number(i.value));
        if (Number.isFinite(v) && v >= min && v <= max) onSet(v);
        else i.value = String(value);
      });
      return i;
    };
    const title = h("input", { attrs: { type: "text", maxlength: LIMITS.titleMax, placeholder: "např. 8.B – fyzika" } });
    title.value = s.title;
    title.addEventListener("change", () => set({ title: title.value }));
    const field = (label: string, input: HTMLElement, hint?: string) =>
      h("label", { class: "field" }, h("span", { text: label }), input, hint ? h("small", { class: "muted", text: hint }) : null);
    // The station on each spot of the route (always played 1 → 5, the mountain before the raft).
    const slots = SLOTS.map((slot, i) => {
      const sel = h(
        "select",
        { attrs: { disabled: !lobby || slot.options.length < 2 } },
        ...slot.options.map((id) => {
          const o = h("option", { text: stationDef(id).title, attrs: { value: id } });
          o.selected = id === s.route[i];
          return o;
        }),
      );
      sel.addEventListener("change", () => set({ route: s.route.map((x, j) => (j === i ? (sel.value as RoomSettings["route"][number]) : x)) }));
      return h("label", { class: "slot-field" }, h("b", { class: "slot-no", text: String(i + 1) }), h("span", { class: "slot-story muted small", text: slot.story }), sel);
    });
    return h(
      "section",
      { class: "card settings" },
      h("h2", { text: "Nastavení" }),
      field("Název hodiny", title),
      field("Počet skupin", num(s.groupCount, lobby ? LIMITS.groupsMin : s.groupCount, LIMITS.groupsMax, (v) => set({ groupCount: v })), lobby ? undefined : "Během hry lze skupiny jen přidat."),
      field("Nejvíc členů ve skupině", num(s.maxGroupSize, LIMITS.groupSizeMin, LIMITS.groupSizeMax, (v) => set({ maxGroupSize: v }))),
      field(
        "Čas na útěk z ostrova (min, 0 = bez limitu)",
        num(Math.round(s.timeLimitSec / 60), 0, LIMITS.timeLimitMaxSec / 60, (v) => set({ timeLimitSec: v * 60 })),
        "Celkový čas skupiny na všech 5 stanovišť a vysílačku. Skupině můžete přidat čas tlačítkem +5 min.",
      ),
      h("h3", { class: "settings-sub", text: "Stanoviště na trase" }),
      h("p", { class: "muted small", text: "Hraje se postupně 1 → 5, před vorem musí skupina vylézt na horu a zavolat loď. Každý člen skupiny má na stanovišti vlastní zadání; dál se jde, až ho vyřeší všichni." }),
      ...slots,
      lobby ? null : h("small", { class: "muted", text: "Stanoviště se mění jen před startem." }),
    );
  }

  /** The team at one station: solved (with the time from the start), or how many members have solved their task. */
  private stationCell(r: RoomView, g: GroupView, id: StationId): HTMLElement {
    const s = g.stations[id];
    const d = stationDef(id);
    const n = r.settings.route.indexOf(id) + 1;
    if (!s || !s.opened) return h("div", { class: "cell cell-idle", title: d.title }, h("b", { text: String(n) }), h("span", { text: "—" }));
    const done = g.seats.filter((x) => x.stations[id]?.solved).length;
    return h(
      "div",
      { class: `cell ${s.solved ? "cell-ok" : "cell-open"}`, title: `${d.title}: ${s.attempts} pokusů` },
      h("b", { text: s.solved ? `${n} ✓` : String(n) }),
      h("span", { text: s.solved ? (r.startedAt && s.solvedAt ? mmss(Math.max(0, s.solvedAt - r.startedAt)) : "✓") : `${done}/${g.seats.length} hotovo` }),
      h("small", { text: `${s.attempts}×` }),
    );
  }

  /** The group's escape clock: time left (or used, without a limit), +5 min. */
  private clock(r: RoomView, g: GroupView): HTMLElement {
    const left = timeLeftMs(g, g.clock.elapsedMs);
    const over = left !== null && left <= 0;
    return h(
      "div",
      { class: `group-clock ${over ? "over" : ""}` },
      h("span", {
        class: "timer-cell",
        dataset: { ms: String(g.clock.elapsedMs), running: g.clock.running ? "1" : "", limit: String(g.limitMs) },
        text: over ? "čas vypršel" : left !== null ? `zbývá ${mmss(left)}` : mmss(g.clock.elapsedMs),
      }),
      g.limitMs && !g.escapedAt && r.phase !== "lobby"
        ? h("button", {
            class: "btn btn-small",
            text: "+5 min",
            attrs: { type: "button", title: "Přidat skupině 5 minut na útěk" },
            on: { click: () => this.send({ type: "addTime", groupId: g.id, sec: 300 }) },
          })
        : null,
    );
  }

  private groups(r: RoomView): HTMLElement {
    const route = routeOf(r.settings);
    const cards = r.groups.map((g) => {
      const members = r.players.filter((p) => p.groupId === g.id);
      return h(
        "article",
        { class: `group-card ${this.watched === g.id ? "watched" : ""} ${g.escapedAt ? "escaped" : ""}` },
        h(
          "div",
          { class: "group-head" },
          h("h3", { text: groupName(g.id) }),
          g.escapedAt
            ? h("span", { class: "badge badge-ok", text: "⛵ unikli" })
            : g.radioAt
              ? h("span", { class: "badge badge-ok", text: "📡 spojení s lodí", title: `Frekvence ${formatFreq(radioCode(r.code, g.id).split(""))}` })
              : h("span", { class: "badge", text: `📻 ${formatFreq(radioCode(r.code, g.id).split(""))}`, title: "Frekvence záchranné lodi této skupiny (pro případnou nápovědu)" }),
          this.clock(r, g),
          h("button", {
            class: "btn btn-small",
            text: this.watched === g.id ? "Skrýt detail" : "Detail",
            attrs: { type: "button" },
            on: { click: () => this.watch(this.watched === g.id ? null : g.id) },
          }),
        ),
        h("div", { class: "cells" }, ...route.map((id) => this.stationCell(r, g, id))),
        h(
          "ul",
          { class: "members" },
          ...members.map((p) => this.member(r, p)),
          members.length ? null : h("li", { class: "muted small", text: "zatím nikdo" }),
        ),
      );
    });
    return h("section", { class: "card" }, h("h2", { text: "Skupiny" }), h("div", { class: "group-grid" }, ...cards));
  }

  private member(r: RoomView, p: PlayerView): HTMLElement {
    const move = h(
      "select",
      { class: "mini", attrs: { title: "Přesunout do skupiny" } },
      h("option", { text: "bez skupiny", attrs: { value: "" } }),
      ...r.groups.map((g) => h("option", { text: groupName(g.id), attrs: { value: g.id } })),
    );
    move.value = p.groupId === null ? "" : String(p.groupId);
    move.addEventListener("change", () => this.send({ type: "assign", playerId: p.id, groupId: move.value === "" ? null : Number(move.value) }));
    const where = p.at ? `${r.settings.route.indexOf(p.at) + 1}. stanoviště` : "na ostrově";
    const seat = p.groupId !== null ? r.groups[p.groupId]?.seats.find((s) => s.playerId === p.id) : undefined;
    const route = r.settings.route;
    return h(
      "li",
      { class: p.online ? "" : "offline" },
      h("span", { class: `dot ${p.online ? "on" : ""}` }),
      h("span", { class: "member-name", text: p.name }),
      seat
        ? h(
            "span",
            { class: `member-task ${seat.level === "hard" ? "hard" : ""}`, title: `Zadání ${seat.variant + 1}, obtížnost ${LEVEL_TEXT[seat.level].toLowerCase()}` },
            `z${seat.variant + 1}${seat.level === "hard" ? " 🔥" : ""} `,
            ...route.map((id) => h("i", { class: `pip ${seat.stations[id]?.solved ? "ok" : seat.stations[id]?.opened ? "open" : ""}`, title: stationDef(id).title })),
          )
        : p.level === null && p.groupId !== null
          ? h("small", { class: "muted", text: "vybírá obtížnost" })
          : null,
      h("small", { class: "muted", text: p.online ? where : "offline" }),
      move,
      h("button", {
        class: "btn btn-small btn-ghost",
        text: "×",
        attrs: { type: "button", title: "Odebrat z místnosti" },
        on: { click: () => confirm(`Odebrat studenta ${p.name} z místnosti?`) && this.send({ type: "kick", playerId: p.id }) },
      }),
    );
  }

  private unassigned(r: RoomView): HTMLElement | null {
    const list = r.players.filter((p) => p.groupId === null);
    if (!list.length) return null;
    return h("section", { class: "card" }, h("h2", { text: `Bez skupiny (${list.length})` }), h("ul", { class: "members" }, ...list.map((p) => this.member(r, p))));
  }

  private watch(groupId: number | null): void {
    this.watched = groupId;
    this.send({ type: "watch", groupId });
    this.render();
  }

  private watchedGroup(r: RoomView): HTMLElement | null {
    const gid = this.watched;
    if (gid === null || !r.groups[gid]) return null;
    const g = r.groups[gid];
    return h(
      "section",
      { class: "card" },
      h("h2", { text: `${groupName(gid)} – detail` }),
      ...routeOf(r.settings).flatMap((id, i) => {
        const d = stationDef(id);
        return g.seats.map((seat) => {
          const st = this.rc.state(seat.playerId, id);
          const name = r.players.find((p) => p.id === seat.playerId)?.name ?? "?";
          const attempts = st?.attempts ?? [];
          return h(
            "details",
            { class: "station-detail", attrs: { open: attempts.length > 0 && !st?.solved } },
            h(
              "summary",
              null,
              h("b", { text: `${i + 1}. ${d.title}` }),
              ` · ${name} (zadání ${seat.variant + 1}${seat.level === "hard" ? ", těžší" : ""})`,
              ` – ${st?.solved ? "vyřešeno" : st ? `${attempts.length} pokusů` : "neotevřeno"}`,
              h("a", { class: "btn btn-small", text: "Náhled", attrs: { href: `/?nahled=${id}&v=${seat.variant}${seat.level === "hard" ? "&tezsi" : ""}`, target: "_blank" } }),
            ),
            h(
              "ol",
              { class: "log" },
              ...attempts
              .slice()
              .reverse()
              .map((a) =>
                h(
                  "li",
                  { class: `tone-${a.report.tone}` },
                  h("span", { class: "log-n", text: `Pokus ${a.n}` }),
                  h("span", { class: "log-text", html: a.report.log ?? "" }),
                    h("span", { class: "log-by", text: `${a.by} · ${new Date(a.at).toLocaleTimeString("cs-CZ")}` }),
                  ),
                ),
            ),
          );
        });
      }),
    );
  }

  private ranking(r: RoomView): HTMLElement {
    const done = r.groups.filter((g) => g.escapedAt !== null).sort((a, b) => a.escapedAt! - b.escapedAt!);
    const solvedCount = (g: GroupView) => Object.values(g.stations).filter((s) => s?.solved).length;
    const rest = r.groups.filter((g) => g.escapedAt === null).sort((a, b) => solvedCount(b) - solvedCount(a));
    return h(
      "section",
      { class: "card" },
      h("h2", { text: "Pořadí" }),
      h(
        "ol",
        { class: "ranking" },
        ...done.map((g) =>
          h(
            "li",
            { class: "ok" },
            h("b", { text: groupName(g.id) }),
            ` ⛵ ${mmss(g.clock.elapsedMs)}`,
          ),
        ),
        ...rest.map((g) => {
          const left = timeLeftMs(g, g.clock.elapsedMs);
          return h("li", null, h("span", { text: groupName(g.id) }), h("small", { class: "muted", text: ` ${solvedCount(g)}/5 stanovišť${left !== null && left <= 0 ? " · ⏰ čas vypršel" : ""}` }));
        }),
      ),
    );
  }

  /** Update running timers without rebuilding the DOM. */
  private renderTimers(): void {
    const dt = performance.now() - this.receivedAt;
    for (const el of this.el.querySelectorAll<HTMLElement>(".timer-cell")) {
      if (!el.dataset.running) continue;
      const ms = Number(el.dataset.ms) + dt;
      const limit = Number(el.dataset.limit ?? 0);
      el.textContent = !limit ? mmss(ms) : ms >= limit ? "čas vypršel" : `zbývá ${mmss(limit - ms)}`;
    }
  }
}
