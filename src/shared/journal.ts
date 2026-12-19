// The group's field journal ("Polní deník"): inventory items, the crew checklist and the handbook pages. Everything
// follows from which stations the group has solved, so the server needs no extra state and every member sees the same.
import { digitStations, radioWorks } from "./radio";
import { routeOf } from "./room";
import type { StationId } from "./stations/types";

export interface JournalItem {
  id: string;
  /** Emoji used until the 3D picture is ready. */
  icon: string;
  name: string;
  /** Two or three very short tags (emoji + a few words) instead of a description. */
  tags: string[];
}

export interface ChecklistEntry {
  id: string;
  text: string;
  done: boolean;
}

export interface JournalPage {
  id: string;
  title: string;
  /** Shown in place of the page while it is still locked. */
  lockedHint: string;
  unlocked: boolean;
}

/** One digit of the rescue frequency: which station reveals it, and the digit once that station is solved. */
export interface FreqDigit {
  station: StationId;
  icon: string;
  digit: string | null;
}

export interface JournalState {
  items: JournalItem[];
  checklist: ChecklistEntry[];
  pages: JournalPage[];
  freq: FreqDigit[];
  radioWorks: boolean;
  radioDone: boolean;
}

export interface JournalInput {
  route: StationId[];
  solved: (id: StationId) => boolean;
  /** The raft can be worked on (not locked by the route). */
  raftOpen: boolean;
  escaped: boolean;
  /** The group's frequency (radioCode) and whether the ship has answered. */
  code: string;
  radioDone: boolean;
}

export const JOURNAL_ITEM: JournalItem = { id: "denik", icon: "📖", name: "Polní deník", tags: ["📜 rady k přežití", "✅ seznam úkolů"] };

/** What each solved station puts into the inventory. */
export function stationItem(id: StationId): JournalItem {
  switch (id) {
    case "paka":
      return { id, icon: "🥫", name: "Zásoby z vraku", tags: ["🥫 jídlo", "🩹 lékárnička", "🔧 nářadí"] };
    case "hydraulika":
      return { id, icon: "📻", name: "Vysílačka", tags: ["🆘 přivolá pomoc", "🪫 mrtvá baterie"] };
    case "barely":
      return { id, icon: "🛢️", name: "Barel s vodou", tags: ["💧 pitná voda", "🌊 příliv nedosáhne"] };
    case "pristresek":
    case "stavba":
      return { id, icon: "⛺", name: "Přístřešek", tags: ["☔ věci v suchu", "🌬️ odolá větru"] };
    case "kladky":
      return { id, icon: "📦", name: "Nouzová bedna", tags: ["🪢 lana a popruhy", "🔋 náhradní baterie"] };
    case "vor":
      return { id, icon: "🛶", name: "Vor", tags: ["🛶 unese posádku", "🌊 cesta k lodi"] };
  }
}

/** The crew checklist line of each station. */
function checkText(id: StationId): string {
  switch (id) {
    case "paka":
      return "Zabezpečené zásoby z vraku";
    case "hydraulika":
      return "Nalezená a vyproštěná vysílačka";
    case "barely":
      return "Barel s pitnou vodou v bezpečí na skále";
    case "pristresek":
    case "stavba":
      return "Přístřešek pro zásoby a vysílačku";
    case "kladky":
      return "Nouzová bedna vytažená z rokle";
    case "vor":
      return "Postavený a prověřený vor";
  }
}

export function journalState(input: JournalInput): JournalState {
  const { solved } = input;
  const route = routeOf(input);
  const works = radioWorks(input, solved);
  const items = [JOURNAL_ITEM, ...route.filter(solved).map(stationItem)].map((it) =>
    it.id !== "hydraulika"
      ? it
      : input.radioDone
        ? { ...it, tags: ["✅ spojení s lodí Aurora", "🛳️ loď čeká"] }
        : works
          ? { ...it, tags: ["🔋 nová baterie", "⛰️ chytí signál na hoře"] }
          : it,
  );
  const freq: FreqDigit[] = digitStations(input).map((id, i) => ({
    station: id,
    icon: stationItem(id).icon,
    digit: solved(id) ? input.code[i] : null,
  }));
  const checklist: ChecklistEntry[] = [
    ...route.slice(0, -1).map((id) => ({ id, text: checkText(id), done: solved(id) })),
    { id: "radio", text: "Spojení se záchrannou lodí z vrcholu hory", done: input.radioDone },
    ...route.slice(-1).map((id) => ({ id, text: checkText(id), done: solved(id) })),
    { id: "unik", text: "Úspěšný únik z ostrova", done: input.escaped },
  ];
  const pages: JournalPage[] = [
    { id: "prvni", title: "První chvíle", lockedHint: "", unlocked: true },
    { id: "zabezpecit", title: "Co si zabezpečit", lockedHint: "", unlocked: true },
    { id: "vysilacka", title: "Pátrání po vysílačce", lockedHint: "Stránka se odkryje, až zajistíte zásoby z vraku.", unlocked: solved(route[0]) || solved(route[1]) },
    { id: "frekvence", title: "Frekvence záchranné lodi", lockedHint: "Stránka se odkryje, až vyprostíte vysílačku.", unlocked: solved(route[1]) },
    { id: "vor", title: "Jak postavit vor", lockedHint: "Stránka se odkryje, až budete připraveni opustit ostrov.", unlocked: input.raftOpen || solved(route[route.length - 1]) },
    { id: "checklist", title: "Kontrolní seznam posádky", lockedHint: "", unlocked: true },
  ];
  return { items, checklist, pages, freq, radioWorks: works, radioDone: input.radioDone };
}
