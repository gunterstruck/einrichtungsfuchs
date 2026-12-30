# EinrichtungsFuchs

Räume mit dem Handy aufnehmen und Möbel planen. Kernfrage: **„Passt das bei mir rein?“**
Teil der Fuchs-Familie: kein Konto, keine Cloud, alles bleibt auf dem Gerät.

**Stand:** Messtest 0.1.0. Er klärt, wie genau eine Handykamera Räume und Möbel misst. Planen kann die App noch nicht.

## Messtest

1. **Zollstock:** ausgeklappt auf den Boden legen, beide Enden antippen.
2. **Raum:** Ecken reihum am Boden antippen, zur Kontrolle noch einmal Ecke 1, dann die Raumhöhe.
3. **Möbel:** drei Ecken am Boden, dann die Oberkante.

Danach die Zollstock-Maße eintragen. Die App zeigt die Abweichung und kopiert auf Wunsch einen Bericht.

Voraussetzung: Chrome auf einem Android-Handy mit „Google Play-Dienste für AR“ und eine sichere Adresse (HTTPS oder `localhost`). Safari auf dem iPhone kann diese Messung nicht.

## Entwickeln

```bash
npm install
npm run dev            # http://localhost:5180
npm test               # Messlogik
npm run build
npm run test:browser   # gebaute App in Chrome, Handy und Raum simuliert
```

Per USB-Kabel aufs Handy, ohne etwas zu veröffentlichen (USB-Debugging nötig):

```bash
npm run build && npm run preview
adb reverse tcp:4180 tcp:4180    # danach am Handy http://localhost:4180 öffnen
```

Der Browser-Test beweist, dass Ablauf und Rechnung stimmen. Die Genauigkeit eines echten Handys zeigt nur der Vergleich mit dem Zollstock.
