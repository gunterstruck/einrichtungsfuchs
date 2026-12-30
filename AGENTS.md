# Für KI-Agenten

EinrichtungsFuchs ist eine PWA der Fuchs-Familie. Es gilt die Hausregel `C:\Dev\fuchs-familie\FAMILIEN-CHARTA.md`,
Einzelheiten in `C:\Dev\fuchs-familie\AGENTS-VORLAGE.md`.

## Nicht verhandelbar

1. Alle Daten bleiben auf dem Gerät. Kein Konto, kein Backend, keine fremde Anfrage im Betrieb.
2. Einfachheit geht vor Funktionsumfang.
3. Kein Inline-Skript, kein Inline-Style: Die CSP in `vercel.json` ist streng, `vite preview` liefert sie mit aus.
4. Keine Kamerabilder: Das WebXR-Merkmal `camera-access` wird nicht angefragt.
5. Jede Funktion braucht einen einfachen Weg ohne AR, denn Safari auf dem iPhone kann kein WebXR-AR.

## Wo was liegt

| | |
|---|---|
| `src/messen/` | Rechnung, Ablauf, Auswertung. Ohne DOM und ohne WebXR, deshalb testbar |
| `src/ar/aufnahme.ts` | WebXR-Sitzung und Anzeige über dem Kamerabild (three.js) |
| `src/main.ts` | Seite, Vergleich, Speichern |
| `public/farben.css` | Farbwelten |
| `e2e/messtest.mjs` | Browser-Test mit IWER und einem Raum bekannter Größe |

## Beim Messen beachten

- Gemessen wird der Schnitt des Blickstrahls mit der Bodenebene, nicht der Hit-Test. Der sucht nur den Boden.
- Der Blickstrahl geht durch die Bildmitte und berücksichtigt den Versatz in der Projektionsmatrix.
- Es zählt der Median der Bilder kurz **vor** dem Tippen, weil das Tippen wackelt.
- `einrichtungsfuchs_messtest_v1` (localStorage) nicht umbenennen, sonst sind gespeicherte Messungen weg.
- IWER ist eine Brille: Augenabstand 0 und der Bezugsraum nach der Schwerkraft sind im Test bewusst gesetzt.

## Fertig heißt

`npm test`, `npm run build` und `npm run test:browser` sind grün, beide Farbwelten bei 390 px angesehen.
