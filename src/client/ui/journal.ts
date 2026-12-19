// The field journal on screen: an inventory bar in the bottom-left corner (the journal itself is its first slot) and
// the open journal, a two-page book: contents on the left, the chosen page on the right. Tab toggles it.
// A click on an item opens its popup (3D show + short tags); a new item is written into the journal from there.
import type { JournalItem, JournalPage, JournalState } from "../../shared/journal";
import { h, setChildren } from "./dom";
import { toast } from "./common";
import { ItemPopup, itemThumb } from "./item-viewer";
import { formatFreq } from "../../shared/radio";

interface Tip {
  icon: string;
  title: string;
  text: string;
}

/** Handbook pages as picture cards, shortened from the board game's "Příručka přežití trosečníka". */
const PAGES: Record<string, { lead?: string; numbered?: boolean; tips: Tip[] }> = {
  prvni: {
    lead: "Tvrdě jste přistáli na pustém ostrově. Nepanikařte!",
    tips: [
      { icon: "👥", title: "Zkontrolujte tým", text: "Jsou všichni v pořádku? Držte se u vraku." },
      { icon: "⏱️", title: "Hlídejte čas", text: "Asi za hodinu přijde příliv a bouře." },
      { icon: "🧭", title: "Rozdělte si role", text: "Kdo hlídá čas, kdo počítá, kdo zkouší." },
      { icon: "🪜", title: "Krok za krokem", text: "Vyřešte stanoviště, pak jděte dál." },
      { icon: "🔁", title: "Nevzdávejte to", text: "Nevyšlo to? Zkontrolujte zadání a znovu!" },
    ],
  },
  zabezpecit: {
    lead: "S prázdnýma rukama nepřežijete. Zajistěte:",
    tips: [
      { icon: "🥫", title: "Jídlo a vybavení", text: "Vytáhněte je z trosek letadla." },
      { icon: "💧", title: "Pitnou vodu", text: "Dostaňte ji z dosahu přílivu." },
      { icon: "⛺", title: "Bezpečné místo", text: "Vysoko a pevně – ne do bahna ani ze srázu." },
      { icon: "🔩", title: "Materiál z vraku", text: "Lana, sudy, plechy – hodí se všechno." },
    ],
  },
  vysilacka: {
    lead: "Vysílačka je vaše šance na záchranu.",
    tips: [
      { icon: "🔎", title: "Najděte ji", text: "Je zavalená někde v troskách trupu." },
      { icon: "🧤", title: "Opatrně", text: "Při vyprošťování ji nerozbijte." },
      { icon: "🆘", title: "Přivolejte pomoc", text: "S ní se ozvete záchranářům." },
    ],
  },
  vor: {
    lead: "Na širé moře se neplave. Postavte vor:",
    numbered: true,
    tips: [
      { icon: "🪵", title: "Materiál", text: "Klády, bambus, sudy a plováky." },
      { icon: "🧱", title: "Plošina", text: "Klády těsně k sobě, ať nic nevypadne." },
      { icon: "🛢️", title: "Plováky", text: "Rovnoměrně, ať se vor nepřevrátí." },
      { icon: "🪢", title: "Svázat", text: "Všechno pevně, jinak se rozpadne." },
      { icon: "⚖️", title: "Nosnost", text: "Unese vor celou posádku i věci?" },
      { icon: "🌊", title: "Vyplout", text: "Na vodu a hurá k záchraně!" },
    ],
  },
};

export interface JournalOptions {
  /** localStorage prefix for this room and group (what was announced and written into the journal). */
  storageKey: string;
}

export class Journal {
  readonly el = h("div", { class: "journal-ui" });
  private bar = h("div", { class: "inv-bar" });
  private book = h("div", { class: "journal hidden" });
  private state: JournalState | null = null;
  private page = "prvni";
  private visible = false;
  private lastKey = "";
  private popup: ItemPopup | null = null;
  /** Pages the player has not opened yet (dot on the journal and on the page tab). */
  private freshPages = new Set<string>();

  constructor(private o: JournalOptions) {
    this.el.append(this.bar, this.book);
    this.book.addEventListener("click", (e) => {
      if (e.target === this.book) this.close();
    });
    window.addEventListener("keydown", this.onKey);
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKey);
    this.popup?.close();
    this.el.remove();
  }

  get isOpen(): boolean {
    return !this.book.classList.contains("hidden");
  }

  /** New progress, and whether the journal may be shown at all (not over a station, the intro or the lobby). */
  update(state: JournalState, visible: boolean): void {
    // Called every second by the HUD: redraw only on a real change (a redraw would cut a hover tooltip short).
    const key = JSON.stringify(state) + visible;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.state = state;
    this.visible = visible;
    this.el.classList.toggle("hidden", !visible);
    if (!visible) {
      this.close();
      this.popup?.close();
    }
    if (visible) this.announce(state);
    this.renderBar();
    if (this.isOpen) this.renderBook();
  }

  open(page?: string): void {
    if (!this.state || !this.visible) return;
    if (page) this.page = page;
    this.book.classList.remove("hidden");
    this.renderBook();
    this.renderBar();
  }

  close(): void {
    if (!this.isOpen) return;
    this.book.classList.add("hidden");
    this.renderBar();
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (!this.visible || this.popup) return;
    if (e.key === "Tab" || (e.key.toLowerCase() === "j" && !e.repeat)) {
      e.preventDefault();
      if (!e.repeat) this.toggle();
    } else if (e.key === "Escape" && this.isOpen) this.close();
  };

  // ---------- stored flags: announced (toast shown), logged (written into the journal) ----------

  private flags(kind: "seen" | "logged"): Set<string> {
    try {
      return new Set(JSON.parse(localStorage.getItem(`${this.o.storageKey}.${kind}`) ?? "[]") as string[]);
    } catch {
      return new Set();
    }
  }

  private setFlag(kind: "seen" | "logged", ids: string[]): void {
    const s = this.flags(kind);
    for (const id of ids) s.add(id);
    localStorage.setItem(`${this.o.storageKey}.${kind}`, JSON.stringify([...s]));
  }

  private isLogged(id: string): boolean {
    return this.flags("logged").has(id);
  }

  private announce(state: JournalState): void {
    const seen = this.flags("seen");
    const first = !seen.has("i.denik");
    const news: string[] = [];
    for (const it of state.items) if (!seen.has(`i.${it.id}`)) news.push(`i.${it.id}`);
    for (const p of state.pages) if (p.unlocked && !seen.has(`p.${p.id}`)) news.push(`p.${p.id}`);
    state.freq.forEach((f, i) => {
      if (f.digit !== null && !seen.has(`f.${i}`)) news.push(`f.${i}`);
    });
    if (!news.length) return;
    this.setFlag("seen", news);
    if (first) {
      // The very first time: the crew finds the journal by the wreck, shown like any new item.
      window.setTimeout(() => this.showItem(state.items[0]), 500);
      return;
    }
    for (const n of news) {
      if (n.startsWith("f.")) {
        const i = Number(n.slice(2));
        this.freshPages.add("frekvence");
        toast(`📻 Číslice frekvence: ${state.freq[i].digit} – zapsáno v deníku (${formatFreq(state.freq.map((f) => f.digit))})`, "ok", 6000);
      } else if (n.startsWith("i.")) {
        const it = state.items.find((x) => `i.${x.id}` === n);
        if (it) toast(`Nový předmět: ${it.icon} ${it.name}! Klikni na něj v inventáři.`, "ok", 5000);
      } else {
        this.freshPages.add(n.slice(2));
        const p = state.pages.find((x) => `p.${x.id}` === n);
        if (p) toast(`📖 V deníku je nová stránka: ${p.title}`, "info", 4500);
      }
    }
  }

  // ---------- item popup ----------

  private showItem(it: JournalItem): void {
    if (this.popup || !this.visible) return;
    const isNew = !this.isLogged(it.id);
    this.popup = new ItemPopup({
      item: it,
      isNew,
      actionLabel: it.id === "denik" ? "📖 Otevřít deník" : "✍️ Zapsat do deníku",
      onLog: (from) => {
        this.setFlag("logged", [it.id]);
        if (it.id === "denik") {
          window.setTimeout(() => this.open("prvni"), 150);
          return;
        }
        this.flyToJournal(it.id, from);
      },
      onClose: () => {
        this.popup = null;
        this.renderBar();
        if (this.isOpen) this.renderBook();
      },
    });
    this.el.append(this.popup.el);
  }

  /** The item's picture flies from the popup into the journal slot, which then bounces. */
  private flyToJournal(id: string, from: DOMRect): void {
    const target = this.bar.querySelector(".inv-journal")?.getBoundingClientRect();
    if (!target) return;
    const img = h("img", { class: "iv-fly", attrs: { src: itemThumb(id), alt: "" } });
    const size = Math.min(from.width, from.height) * 0.8;
    Object.assign(img.style, { left: `${from.left + from.width / 2 - size / 2}px`, top: `${from.top + from.height / 2 - size / 2}px`, width: `${size}px`, height: `${size}px` });
    document.body.append(img);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        Object.assign(img.style, { left: `${target.left}px`, top: `${target.top}px`, width: `${target.width}px`, height: `${target.height}px`, opacity: "0.3" });
      }),
    );
    window.setTimeout(() => {
      img.remove();
      const slot = this.bar.querySelector(".inv-journal");
      slot?.classList.remove("bump");
      void (slot as HTMLElement | null)?.offsetWidth;
      slot?.classList.add("bump");
      toast("✍️ Zapsáno do deníku!", "ok", 2500);
    }, 750);
  }

  // ---------- inventory bar ----------

  private renderBar(): void {
    const st = this.state;
    if (!st) return;
    const [journal, ...rest] = st.items;
    const slots = rest.map((it) => this.slot(it));
    // Empty slots: how much there is still to find (Raft-like hotbar).
    for (let i = rest.length; i < 5; i++) slots.push(h("div", { class: "inv-slot inv-empty" }));
    setChildren(
      this.bar,
      h(
        "button",
        {
          class: `inv-slot inv-journal${this.isOpen ? " on" : ""}`,
          attrs: { type: "button", title: "Polní deník (Tab)" },
          on: { click: () => (this.isLogged("denik") ? this.toggle() : this.showItem(journal)) },
        },
        h("img", { class: "inv-img", attrs: { src: itemThumb("denik"), alt: "" } }),
        h("kbd", { text: "Tab" }),
        this.freshPages.size ? h("i", { class: "inv-dot" }) : null,
      ),
      ...slots,
    );
  }

  private slot(it: JournalItem): HTMLElement {
    const isNew = !this.isLogged(it.id);
    return h(
      "button",
      { class: `inv-slot${isNew ? " fresh" : ""}`, attrs: { type: "button" }, on: { click: () => this.showItem(it) } },
      h("img", { class: "inv-img", attrs: { src: itemThumb(it.id), alt: it.name } }),
      isNew ? h("b", { class: "inv-new", text: "!" }) : null,
      h("span", { class: "inv-tip", text: isNew ? `${it.name} – klikni!` : it.name }),
    );
  }

  // ---------- the open book ----------

  private renderBook(): void {
    const st = this.state;
    if (!st) return;
    this.freshPages.delete(this.page);
    const tab = (id: string, title: string, locked: boolean) =>
      h(
        "button",
        {
          class: `jr-tab${this.page === id ? " on" : ""}${locked ? " locked" : ""}${this.freshPages.has(id) ? " fresh" : ""}`,
          attrs: { type: "button" },
          on: {
            click: () => {
              this.page = id;
              this.renderBook();
              this.renderBar();
            },
          },
        },
        h("span", { text: locked ? "🔒 " + title : title }),
      );
    const left = h(
      "div",
      { class: "jr-page jr-left" },
      h("div", { class: "jr-head" }, h("small", { text: "Příručka přežití trosečníka" }), h("h2", { text: "Polní deník" })),
      h("div", { class: "jr-toc" }, ...st.pages.map((p, i) => tab(p.id, `${i + 1}. ${p.title}`, !p.unlocked)), tab("inventar", "🎒 Inventář", false)),
      h("p", { class: "jr-foot" }, h("kbd", { text: "Tab" }), " zavřít"),
    );
    setChildren(
      this.book,
      h(
        "div",
        { class: "jr-book" },
        left,
        h("div", { class: "jr-page jr-right" }, this.pageBody(st)),
        h("button", { class: "jr-close", text: "✕", attrs: { type: "button", title: "Zavřít (Tab)" }, on: { click: () => this.close() } }),
      ),
    );
  }

  private pageBody(st: JournalState): HTMLElement {
    if (this.page === "inventar") return this.inventoryPage(st);
    const p: JournalPage = st.pages.find((x) => x.id === this.page) ?? st.pages[0];
    if (!p.unlocked)
      return h("div", { class: "jr-body jr-locked" }, h("h3", { text: p.title }), h("div", { class: "jr-lock", text: "🔒" }), h("p", { text: p.lockedHint }));
    if (p.id === "checklist") {
      const done = st.checklist.filter((c) => c.done).length;
      return h(
        "div",
        { class: "jr-body" },
        h("h3", { text: p.title }),
        h("div", { class: "jr-progress" }, h("i", { style: { width: `${(100 * done) / st.checklist.length}%` } }), h("span", { text: `${done} / ${st.checklist.length}` })),
        h(
          "ul",
          { class: "jr-check" },
          ...st.checklist.map((c) => h("li", { class: c.done ? "done" : "" }, h("span", { class: "jr-box", text: c.done ? "✔" : "" }), h("span", { text: c.text }))),
        ),
      );
    }
    if (p.id === "frekvence") return this.freqPage(st);
    const pg = PAGES[p.id];
    return h(
      "div",
      { class: "jr-body" },
      h("h3", { text: p.title }),
      pg?.lead ? h("p", { class: "jr-lead", text: pg.lead }) : null,
      h(
        "div",
        { class: "jr-tips" },
        ...(pg?.tips ?? []).map((tip, i) =>
          h(
            "div",
            { class: "jr-tip" },
            h("span", { class: "jr-tip-icon", text: tip.icon }),
            h("div", null, h("b", { text: pg.numbered ? `${i + 1}. ${tip.title}` : tip.title }), h("span", { text: tip.text })),
          ),
        ),
      ),
    );
  }

  private freqPage(st: JournalState): HTMLElement {
    const known = st.freq.filter((f) => f.digit !== null).length;
    const hint = st.radioDone
      ? "✅ Spojení navázáno! Loď Aurora čeká za mělčinou naproti laguně."
      : known < st.freq.length
        ? "Každé vyřešené stanoviště (1–4) vám prozradí jednu číslici."
        : st.radioWorks
          ? "Máte celou frekvenci! Vylezte na nejvyšší horu a nalaďte ji na vysílačce."
          : "Máte celou frekvenci, ale vysílačka potřebuje baterii z nouzové bedny.";
    return h(
      "div",
      { class: "jr-body" },
      h("h3", { text: "Frekvence záchranné lodi" }),
      h("p", { class: "jr-lead", text: "Záchranná loď poslouchá na tajné frekvenci. Poskládejte ji:" }),
      h(
        "div",
        { class: "jr-freq" },
        ...st.freq.flatMap((f, i) => [
          i === 3 ? h("span", { class: "jr-freq-comma", text: "," }) : null,
          h(
            "div",
            { class: `jr-freq-slot${f.digit !== null ? " on" : ""}` },
            h("b", { text: f.digit ?? "?" }),
            h("small", { text: `${f.icon} ${i + 1}.` }),
          ),
        ]),
        h("span", { class: "jr-freq-unit", text: "MHz" }),
      ),
      h("p", { class: "jr-freq-hint", text: hint }),
    );
  }

  private inventoryPage(st: JournalState): HTMLElement {
    const logged = this.flags("logged");
    const cards: HTMLElement[] = st.items.map((it) =>
      logged.has(it.id)
        ? h(
            "button",
            { class: "jr-card", attrs: { type: "button" }, on: { click: () => this.showItem(it) } },
            h("img", { attrs: { src: itemThumb(it.id), alt: "" } }),
            h("b", { text: it.name }),
            h("span", { class: "jr-card-tags" }, ...it.tags.map((t) => h("small", { text: t }))),
          )
        : h(
            "button",
            { class: "jr-card jr-card-new", attrs: { type: "button" }, on: { click: () => this.showItem(it) } },
            h("img", { attrs: { src: itemThumb(it.id), alt: "" } }),
            h("b", { text: "Nový předmět!" }),
            h("small", { text: "Klikni a zapiš ho" }),
          ),
    );
    for (let i = st.items.length; i < 6; i++) cards.push(h("div", { class: "jr-card jr-card-empty" }, h("span", { text: "?" })));
    return h("div", { class: "jr-body" }, h("h3", { text: "Inventář posádky" }), h("div", { class: "jr-cards" }, ...cards));
  }
}
