// Lecturer account: sign in / register, list of own rooms (open, results, delete), new room, station previews.
import type { ConfigResponse, CreateRoomResponse, LecturerInfo, RoomListItem } from "../../shared/protocol";
import { STATIONS } from "../../shared/stations";
import { api } from "../net";
import { PHASE_TEXT, navigate, storage, toast } from "./common";
import { h, setChildren } from "./dom";

export function lecturerPage(me: LecturerInfo | null, onAuth: (me: LecturerInfo | null) => void): HTMLElement {
  const root = h("div", { class: "page" });
  if (!me) setChildren(root, authForms(onAuth));
  else setChildren(root, dashboard(me, onAuth));
  return root;
}

function authForms(onAuth: (me: LecturerInfo) => void): HTMLElement {
  let mode: "login" | "register" = "login";
  const email = h("input", { attrs: { type: "email", autocomplete: "email", required: true } });
  const password = h("input", { attrs: { type: "password", autocomplete: "current-password", required: true, minlength: 8 } });
  const name = h("input", { attrs: { type: "text", autocomplete: "name", maxlength: 60 } });
  const signup = h("input", { attrs: { type: "text", autocomplete: "off" } });
  const nameField = h("label", { class: "field" }, h("span", { text: "Jméno a příjmení" }), name);
  const signupField = h("label", { class: "field" }, h("span", { text: "Registrační kód (od správce)" }), signup);
  const title = h("h2");
  const submit = h("button", { class: "btn btn-primary btn-big", attrs: { type: "submit" } });
  const switchLink = h("a", { attrs: { href: "#" } });
  let signupRequired = false;
  void api<ConfigResponse>("/api/config").then((c) => {
    signupRequired = c.signupCodeRequired;
    render();
  });
  const render = () => {
    title.textContent = mode === "login" ? "Přihlášení lektora" : "Nový účet lektora";
    submit.textContent = mode === "login" ? "Přihlásit se" : "Vytvořit účet";
    switchLink.textContent = mode === "login" ? "Nemáte účet? Zaregistrujte se" : "Už máte účet? Přihlaste se";
    nameField.classList.toggle("hidden", mode === "login");
    signupField.classList.toggle("hidden", mode === "login" || !signupRequired);
    password.autocomplete = mode === "login" ? "current-password" : "new-password";
  };
  switchLink.addEventListener("click", (e) => {
    e.preventDefault();
    mode = mode === "login" ? "register" : "login";
    render();
  });
  render();
  const form = h(
    "form",
    {
      class: "card auth-card",
      on: {
        submit: async (e) => {
          e.preventDefault();
          submit.disabled = true;
          try {
            const me = await api<LecturerInfo>(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
              method: "POST",
              json: { email: email.value, password: password.value, name: name.value, signupCode: signup.value },
            });
            onAuth(me);
          } catch (err) {
            toast((err as Error).message, "bad");
          } finally {
            submit.disabled = false;
          }
        },
      },
    },
    title,
    h("p", { class: "muted", text: "Účet lektora uchová vaše místnosti a výsledky skupin. Místnost lze vytvořit i bez účtu." }),
    nameField,
    h("label", { class: "field" }, h("span", { text: "E-mail" }), email),
    h("label", { class: "field" }, h("span", { text: "Heslo (aspoň 8 znaků)" }), password),
    signupField,
    submit,
    switchLink,
    h("a", { class: "muted small", text: "← Zpět na úvod", attrs: { href: "/" } }),
  );
  return h("div", { class: "center" }, form);
}

function dashboard(me: LecturerInfo, onAuth: (me: LecturerInfo | null) => void): HTMLElement {
  const list = h("div", { class: "room-list" }, h("p", { class: "muted", text: "Načítám…" }));
  const load = async () => {
    try {
      const rooms = await api<RoomListItem[]>("/api/rooms");
      if (!rooms.length) return setChildren(list, h("p", { class: "muted", text: "Zatím žádné místnosti. Vytvořte první tlačítkem výše." }));
      setChildren(
        list,
        h(
          "table",
          { class: "table" },
          h("thead", null, h("tr", null, ...["Kód", "Název", "Stav", "Studentů", "Skupin", "Uniklo", "Vytvořeno", ""].map((t) => h("th", { text: t })))),
          h(
            "tbody",
            null,
            ...rooms.map((r) =>
              h(
                "tr",
                null,
                h("td", null, h("b", { class: "mono", text: r.code })),
                h("td", { text: r.title || "—" }),
                h("td", { text: PHASE_TEXT[r.phase] ?? r.phase }),
                h("td", { text: String(r.players) }),
                h("td", { text: String(r.groups) }),
                h("td", { text: String(r.escaped) }),
                h("td", { text: new Date(r.createdAt).toLocaleString("cs-CZ") }),
                h(
                  "td",
                  { class: "row-actions" },
                  h("button", { class: "btn btn-small btn-sea", text: "Otevřít", attrs: { type: "button" }, on: { click: () => navigate(`/ucitel/${r.code}`) } }),
                  h("a", { class: "btn btn-small", text: "CSV", attrs: { href: `/api/rooms/${r.code}/results.csv`, download: "" } }),
                  h("button", {
                    class: "btn btn-small btn-ghost",
                    text: "Smazat",
                    attrs: { type: "button" },
                    on: {
                      click: async () => {
                        if (!confirm(`Smazat místnost ${r.code}? Studenti se do ní už nepřipojí.`)) return;
                        await api(`/api/rooms/${r.code}`, { method: "DELETE" }).catch((e) => toast((e as Error).message, "bad"));
                        void load();
                      },
                    },
                  }),
                ),
              ),
            ),
          ),
        ),
      );
    } catch (e) {
      setChildren(list, h("p", { class: "tone-bad", text: (e as Error).message }));
    }
  };
  void load();
  const create = h("button", {
    class: "btn btn-primary btn-big",
    text: "+ Nová místnost",
    attrs: { type: "button" },
    on: {
      click: async () => {
        try {
          const r = await api<CreateRoomResponse>("/api/rooms", { method: "POST", json: { settings: {} } });
          storage.setHost(r.code, r.hostToken);
          navigate(`/ucitel/${r.code}`);
        } catch (e) {
          toast((e as Error).message, "bad");
        }
      },
    },
  });
  const logout = h("button", {
    class: "btn btn-ghost",
    text: "Odhlásit se",
    attrs: { type: "button" },
    on: {
      click: async () => {
        await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        onAuth(null);
      },
    },
  });
  return h(
    "div",
    { class: "page-inner" },
    h("header", { class: "page-head" }, h("a", { class: "brand", text: "Trosečníci mechaniky", attrs: { href: "/" } }), h("span", { class: "muted", text: `${me.name} · ${me.email}` }), logout),
    h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: "Moje místnosti" }), create), list),
    previews(),
  );
}

/** Links to offline previews of every station and group variant (for preparing a lesson). */
export function previews(): HTMLElement {
  return h(
    "section",
    { class: "card" },
    h("h2", { text: "Náhled stanovišť" }),
    h(
      "p",
      null,
      h("a", { class: "btn btn-small", text: "▶ Úvodní animace (havárie letadla)", attrs: { href: "/?uvod", target: "_blank" } }),
      h("span", { class: "muted small", text: " – studenti ji uvidí jednou, hned jak spustíte hru." }),
    ),
    h(
      "p",
      null,
      h("a", { class: "btn btn-small", text: "📖 Polní deník a inventář", attrs: { href: "/?denik&n=2", target: "_blank" } }),
      h("span", { class: "muted small", text: " – náhled po dvou splněných stanovištích (deník se otevírá klávesou Tab)." }),
    ),
    h(
      "p",
      null,
      h("a", { class: "btn btn-small", text: "📻 Vysílačka na hoře", attrs: { href: "/?vysilacka", target: "_blank" } }),
      " ",
      h("a", { class: "btn btn-small", text: "🛳️ Scéna se záchrannou lodí", attrs: { href: "/?lod", target: "_blank" } }),
      " ",
      h("a", { class: "btn btn-small", text: "🎬 Záchrana a titulky", attrs: { href: "/?zachrana", target: "_blank" } }),
      " ",
      h("a", { class: "btn btn-small", text: "🚁 Přelet ostrova", attrs: { href: "/?prelet", target: "_blank" } }),
    ),
    h(
      "p",
      null,
      h("span", { class: "muted small", text: "Scény po vyřešení stanoviště: " }),
      ...(
        [
          ["paka", "🥫 1"],
          ["hydraulika", "📻 2"],
          ["barely", "🛢️ 3 barely"],
          ["pristresek&s3=pristresek", "⛺ 3 přístřešek"],
          ["kladky", "📦 4"],
        ] as const
      ).flatMap(([id, text]) => [h("a", { class: "btn btn-small", text, attrs: { href: `/?scena=${id}`, target: "_blank" } }), " "]),
      h("span", { class: "muted small", text: " – stanoviště 1–4 splněná, frekvence v náhledu je 147,2 MHz." }),
    ),
    h("p", { class: "muted", text: "Vyzkoušejte si stanoviště bez místnosti. Každý člen skupiny dostane jiné zadání (1–4), podle své volby klasické nebo těžší." }),
    h(
      "table",
      { class: "table" },
      h(
        "tbody",
        null,
        ...Object.values(STATIONS)
          .sort((a, b) => a.number - b.number)
          .map((d) =>
          h(
            "tr",
            null,
            h("td", { text: `${d.number}. ${d.title}` }),
            h(
              "td",
              { class: "row-actions" },
              ...d.variants.map((_, i) => h("a", { class: "btn btn-small", text: `Zadání ${i + 1}`, attrs: { href: `/?nahled=${d.id}&v=${i}`, target: "_blank" } })),
              ...d.hard.map((_, i) => h("a", { class: "btn btn-small btn-hard", text: `🔥 ${i + 1}`, attrs: { href: `/?nahled=${d.id}&v=${i}&tezsi`, target: "_blank", title: `Těžší zadání ${i + 1}` } })),
            ),
          ),
        ),
      ),
    ),
  );
}
