// Start page: students join with a room code and a name; teachers create a room (optionally signed in as lecturers).
import type { CreateRoomResponse, LecturerInfo } from "../../shared/protocol";
import { LIMITS } from "../../shared/room";
import { api } from "../net";
import { navigate, normalizeCode, storage, toast } from "./common";
import { h } from "./dom";

export function landing(opts: { code?: string; me: LecturerInfo | null; message?: string }): HTMLElement {
  const code = h("input", {
    class: "code-input",
    attrs: { type: "text", placeholder: "KÓD", maxlength: 8, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", "aria-label": "Kód místnosti" },
  });
  code.value = opts.code ?? "";
  code.addEventListener("input", () => (code.value = normalizeCode(code.value)));
  const name = h("input", { attrs: { type: "text", placeholder: "Tvoje jméno", maxlength: LIMITS.nameMax, autocomplete: "nickname", "aria-label": "Jméno" } });
  name.value = storage.name();
  const join = (e: Event) => {
    e.preventDefault();
    const c = normalizeCode(code.value);
    const n = name.value.trim();
    if (c.length < 4) return toast("Zadej kód místnosti od učitele.", "warn");
    if (!n) return toast("Zadej své jméno.", "warn");
    storage.setName(n);
    navigate(`/hra/${c}`);
  };
  const createBtn = h("button", { class: "btn btn-sea btn-big", text: "Vytvořit místnost", attrs: { type: "button" } });
  createBtn.addEventListener("click", async () => {
    createBtn.disabled = true;
    try {
      const r = await api<CreateRoomResponse>("/api/rooms", { method: "POST", json: { settings: {} } });
      storage.setHost(r.code, r.hostToken);
      navigate(`/ucitel/${r.code}`);
    } catch (e) {
      toast(String((e as Error).message), "bad");
      createBtn.disabled = false;
    }
  });
  if (!opts.code) setTimeout(() => code.focus(), 50);
  else setTimeout(() => name.focus(), 50);

  return h(
    "div",
    { class: "landing" },
    h(
      "div",
      { class: "landing-card" },
      h("h1", { class: "logo" }, h("span", { text: "Trosečníci" }), h("small", { text: "mechaniky" })),
      h("p", { class: "lead", text: "Ztroskotali jste na pustém ostrově. Vyřešte s týmem fyzikální úkoly, postavte vor a odplujte domů." }),
      opts.message ? h("p", { class: "landing-msg", text: opts.message }) : null,
      h(
        "div",
        { class: "landing-cols" },
        h(
          "form",
          { class: "landing-col", on: { submit: join } },
          h("h2", { text: "Jsem student" }),
          h("label", { class: "field" }, h("span", { text: "Kód místnosti" }), code),
          h("label", { class: "field" }, h("span", { text: "Jméno" }), name),
          h("button", { class: "btn btn-primary btn-big", text: "Připojit se", attrs: { type: "submit" } }),
        ),
        h(
          "div",
          { class: "landing-col" },
          h("h2", { text: "Jsem učitel" }),
          h("p", { class: "muted", text: "Vytvořte místnost, studentům ukažte kód a rozdělte je do skupin po 1–4." }),
          createBtn,
          h(
            "p",
            { class: "muted small" },
            opts.me
              ? h("span", null, "Přihlášen(a) jako ", h("b", { text: opts.me.name }), " – ", h("a", { text: "moje místnosti", attrs: { href: "/lektor" } }))
              : h("span", null, "Místnost uložená k účtu? ", h("a", { text: "Přihlášení lektora", attrs: { href: "/lektor" } })),
          ),
        ),
      ),
    ),
  );
}
