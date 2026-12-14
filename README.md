# Trosečníci mechaniky – fyzikální desková hra

Webová aplikace se simulacemi stanovišť (Web VPython 3.2 / GlowScript).

## Struktura

| Soubor | Účel |
|---|---|
| `index.html` | Rozcestník stanovišť |
| `hra.html?s=<id>` | Načte `stanoviste/<id>.py`, v prohlížeči ho zkompiluje a spustí |
| `stanoviste.js` | Seznam stanovišť (id, číslo, název) |
| `stanoviste/*.py` | Zdrojové kódy stanovišť – stejné jako na glowscript.org |

## Přidání / úprava stanoviště

1. Ulož `.py` do `stanoviste/` (první řádek `Web VPython 3.2` může zůstat).
2. Přidej řádek do `stanoviste.js`.
3. Commit + push – GitHub Pages web automaticky aktualizuje.

## Lokální spuštění

Stránky načítají `.py` přes `fetch`, takže nefungují otevřené přímo ze souboru – je potřeba lokální server, např.:

```
npx serve .
```

a otevřít `http://localhost:3000`.

Knihovny GlowScript se načítají z `www.glowscript.org`, je tedy potřeba připojení k internetu.
