# Trosečníci mechaniky – fyzikální úniková hra

Webová aplikace pro výuku mechaniky. Skupiny studentů (1–4 lidé) ztroskotaly na ostrově. Aby odpluly, musí vyřešit pět stanovišť: páku, hydraulický zvedák, nakloněnou rovinu nebo stavbu přístřešku, kladkostroj a nakonec vor podle Archimédova zákona.

- **3D ve stylu low-poly** (three.js): stanoviště stojí přímo na ostrově (pláž, pobřeží, rokle pro kladkostroj). Studenti po ostrově chodí (WASD / šipky, na tabletu klepnutím), u stanoviště stisknou **E** a kamera najede na úlohu. Spoluhráče ze skupiny vidí chodit po ostrově.
- **Učitel** vytvoří místnost a ukáže studentům kód. Na nástěnce vidí skupiny a průběh na každém stanovišti (pokusy, čas, vyřešeno). Může hru spustit, pozastavit nebo ukončit, přesouvat a odebírat studenty, přidat skupině čas a stáhnout výsledky v CSV.
- **Student** zadá kód a jméno a vybere si skupinu. Stanoviště sdílí celá skupina: když jeden posune posuvník, ostatní to vidí.
- **Server vyhodnocuje každý pokus.** Klient posílá jen nastavení (validované podle mřížky posuvníků). Výsledek, záznam pokusů, časový limit a odemykání stanovišť určuje server.
- **Lektoři** se můžou zaregistrovat. Místnosti založené pod účtem se uloží do přehledu „Moje místnosti“ i s výsledky.

## Struktura

| Cesta | Obsah |
|---|---|
| `src/shared/stations/*.ts` | Pravidla stanovišť: zadání skupin, validace parametrů, vyhodnocení, texty. Běží na serveru i v prohlížeči. |
| `src/shared/runtime.ts` | Stav jednoho stanoviště skupiny: pokusy, fáze, časomíra |
| `src/shared/room.ts`, `protocol.ts` | Model místnosti a protokol WebSocket/HTTP |
| `src/server/` | HTTP + WebSocket server, místnosti, účty lektorů, SQLite (`node:sqlite`) |
| `src/client/stations/*.ts` | 3D scény a ovládání stanovišť |
| `src/client/stations/screen.ts` | Společný rámec stanoviště: zadání, tlačítka, stav, záznam pokusů, graf a zápis |
| `src/client/render/` | Low-poly stavebnice (`kit.ts`), ostrov (`island.ts`), renderer (`stage.ts`) |
| `src/client/ui/` | Úvod, nástěnka učitele, hra studenta, účet lektora |
| `legacy/` | Původní stanoviště pro GlowScript (předloha čísel a textů) |

## Vývoj

```
npm install
npm run dev        # server (port 3000) + Vite (http://localhost:5173)
npm test           # pravidla stanovišť + end-to-end test serveru
npm run typecheck
```

- Náhled bez místnosti: `http://localhost:5173/?nahled=paka&v=0` otevře offline ostrov se zvoleným stanovištěm (ostatní stanoviště jdou obejít pěšky). Parametr `v` je zadání skupiny 0–3, volitelně `&cas=600` zapne časový limit.
- Terén pod každým stanovištěm popisuje `SITE_SHAPES` v `src/client/render/world.ts`; scéna stanoviště přidává jen svoje vybavení do `ctx.root`.
- Odkazy na náhledy jsou i na stránce `/lektor`.
- Nové stanoviště:
  1. Pravidla napiš do `src/shared/stations/<id>.ts`, scénu do `src/client/stations/<id>.ts`.
  2. Zapiš ho do obou `index.ts`.
  3. `StationId` doplň v `src/shared/stations/types.ts`.

## Nasazení (Railway)

Server je jeden proces: místnosti žijí v paměti a průběžně se ukládají do SQLite. Proto vždy běží **1 replika** (`railway.json`).

1. Vytvoř službu z tohoto repozitáře. Railway sestaví `Dockerfile`.
2. Připoj **volume** na `/data`. Je tam databáze s místnostmi a účty, takže přežije redeploy.
3. Nastav proměnné:
   - `SESSION_SECRET`: náhodný řetězec.
   - `SIGNUP_CODE` (volitelně): registrace lektorů pak vyžaduje tento kód.
4. Healthcheck běží na `/healthz`.

Spuštění bez Dockeru: `npm run build && npm start`. Proměnné jsou popsané v `.env.example`.
