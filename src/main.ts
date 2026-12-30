import './styles.css';
import { kameramessung } from './ar/faehigkeit.ts';
import { NAMEN, type Art } from './messen/ablauf.ts';
import { abweichung, bericht, bilanz, cm, sollLesen, zahl, type Messung } from './messen/auswertung.ts';
import { laden, sichern } from './speicher.ts';

const VERSION = '0.1.0';
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function neu<K extends keyof HTMLElementTagNameMap>(art: K, klasse = '', ...inhalt: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(art);
  if (klasse) e.className = klasse;
  e.append(...inhalt);
  return e;
}

let messungen = laden();
let meldungsUhr = 0;

function melden(text: string): void {
  const m = element('meldung');
  m.textContent = text;
  m.hidden = false;
  clearTimeout(meldungsUhr);
  meldungsUhr = window.setTimeout(() => { m.hidden = true; }, 4500);
}

function speichern(): void {
  if (!sichern(messungen)) melden('Dein Browser speichert gerade nichts. Teile den Bericht, bevor du die Seite schließt.');
}

/* ── Farbwelt: Tipp auf den Fuchskopf ─────────────────────────────────────── */

const fuchs = element<HTMLButtonElement>('fuchs');
fuchs.addEventListener('click', () => {
  const nacht = document.documentElement.dataset.theme !== 'night';
  document.documentElement.dataset.theme = nacht ? 'night' : 'pastel';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nacht ? '#0b0a1a' : '#0d9488');
  try { localStorage.setItem('einrichtungsfuchs_farbwelt_v1', nacht ? 'night' : 'pastel'); } catch { /* gilt dann nur für jetzt */ }
  melden(nacht ? 'Sternennacht' : 'Pastell-Tag');
});
try {
  if (!localStorage.getItem('einrichtungsfuchs_hinweis_v1')) {
    localStorage.setItem('einrichtungsfuchs_hinweis_v1', '1');
    setTimeout(() => fuchs.classList.add('neigt'), 1500);
  }
} catch { /* ohne Speicher kein Hinweis */ }

/* ── Ergebnisse ───────────────────────────────────────────────────────────── */

function umrissBild(umriss: [number, number][]): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const xs = umriss.map((p) => p[0]);
  const zs = umriss.map((p) => p[1]);
  const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
  const gross = Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0) || 1;
  const p = umriss.map(([x, z]) => [20 + ((x - x0) / gross) * 160, 20 + ((z - z0) / gross) * 160]);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 200 ${Math.round(Math.max(...p.map((q) => q[1])) + 20)}`);
  svg.setAttribute('class', 'umriss');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Grundriss von oben mit nummerierten Wänden');
  const form = document.createElementNS(NS, 'polygon');
  form.setAttribute('points', p.map((q) => q.join(',')).join(' '));
  svg.append(form);
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const kreis = document.createElementNS(NS, 'circle');
    kreis.setAttribute('cx', String(x));
    kreis.setAttribute('cy', String(y));
    kreis.setAttribute('r', '9');
    const text = document.createElementNS(NS, 'text');
    text.setAttribute('x', String(x));
    text.setAttribute('y', String(y + 4));
    text.textContent = String(i + 1);
    svg.append(kreis, text);
  });
  return svg;
}

function bilanzZeigen(): void {
  const b = bilanz(messungen);
  element('bilanz').replaceChildren(...(b
    ? [
        neu('strong', 'gross', `${zahl(b.groesste)} cm`),
        neu('span', '', `größte Abweichung bei ${b.anzahl} ${b.anzahl === 1 ? 'Vergleich' : 'Vergleichen'}, im Mittel ${zahl(b.mittel)} cm`),
        neu('p', '', b.urteil),
      ]
    : [neu('p', '', 'Trage unten ein, was dein Zollstock sagt. Dann siehst du die Abweichung.')]));
}

function messungKarte(m: Messung): HTMLElement {
  const karte = neu('article', 'karte messung');
  const titel = `${NAMEN[m.art]} · ${new Date(m.zeit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
  const loeschen = neu('button', 'leise', 'Löschen');
  loeschen.addEventListener('click', () => {
    if (!confirm(`„${titel}“ löschen?`)) return;
    messungen = messungen.filter((x) => x.id !== m.id);
    speichern();
    zeigen();
  });
  karte.append(neu('header', '', neu('h3', '', titel), loeschen));
  if (m.umriss) karte.append(umrissBild(m.umriss));

  m.werte.forEach((w, i) => {
    const eingabe = neu('input');
    eingabe.id = `soll-${m.id}-${i}`;
    eingabe.inputMode = 'decimal';
    eingabe.placeholder = 'Zollstock';
    eingabe.autocomplete = 'off';
    if (w.soll !== undefined) eingabe.value = cm(w.soll).toLocaleString('de-DE', { useGrouping: false });
    eingabe.setAttribute('aria-label', `${w.name}: Zollstock-Maß in Zentimetern`);
    const diff = neu('output', 'diff');
    diff.htmlFor.add(eingabe.id);
    const vergleichen = () => {
      const a = abweichung(w);
      diff.textContent = a === null ? '' : `${a > 0 ? '+' : ''}${zahl(a)} cm`;
      diff.dataset.stufe = a === null ? '' : Math.abs(a) <= 2 ? 'gut' : Math.abs(a) <= 5 ? 'mittel' : 'grob';
    };
    eingabe.addEventListener('input', () => {
      const soll = sollLesen(eingabe.value);
      eingabe.setAttribute('aria-invalid', String(soll === undefined));
      if (typeof soll === 'number') w.soll = soll;
      else delete w.soll;
      vergleichen();
      bilanzZeigen();
      speichern();
    });
    vergleichen();
    karte.append(neu('div', 'zeile', neu('span', 'name', w.name), neu('span', 'wert', `${zahl(cm(w.gemessen))} cm`), eingabe, diff));
  });

  const extra: string[] = [];
  if (m.flaeche !== undefined) extra.push(`Fläche ${zahl(m.flaeche)} m²`);
  if (m.schlussfehler !== undefined) extra.push(`Ecke 1 beim zweiten Antippen ${zahl(cm(m.schlussfehler))} cm daneben`);
  if (extra.length) karte.append(neu('p', 'klein', extra.join(' · ')));
  return karte;
}

function zeigen(): void {
  element('ergebnisse').hidden = messungen.length === 0;
  element('liste').replaceChildren(...messungen.map(messungKarte));
  bilanzZeigen();
}

element('teilen').addEventListener('click', async () => {
  const text = bericht(messungen, navigator.userAgent, VERSION);
  try {
    await navigator.clipboard.writeText(text);
    melden('Bericht kopiert. Du kannst ihn jetzt einfügen, wo du möchtest.');
  } catch {
    const feld = element<HTMLTextAreaElement>('bericht');
    feld.value = text;
    feld.hidden = false;
    feld.select();
    melden('Kopieren ging nicht. Markiere den Text und kopiere ihn von Hand.');
  }
});

/* ── Messen ───────────────────────────────────────────────────────────────── */

function fehlertext(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Ohne deine Erlaubnis bleibt die Kamera aus. Tippe noch einmal und erlaube den Zugriff.';
  if (name === 'NotSupportedError') return 'Dein Handy konnte die Messung nicht starten. Prüfe, ob „Google Play-Dienste für AR“ installiert ist.';
  return `Die Messung ließ sich nicht starten (${e instanceof Error ? e.message : String(e)}).`;
}

const knoepfe = [...document.querySelectorAll<HTMLButtonElement>('[data-art]')];
let laeuft = false;

for (const knopf of knoepfe) {
  knopf.addEventListener('click', async () => {
    if (laeuft) return;
    laeuft = true;
    try {
      const { aufnehmen } = await import('./ar/aufnahme.ts');
      const e = await aufnehmen(knopf.dataset.art as Art);
      if (!e) {
        melden('Messung beendet, nichts gespeichert.');
        return;
      }
      messungen = [{ ...e.ergebnis, diagnose: e.diagnose, id: crypto.randomUUID(), zeit: new Date().toISOString() }, ...messungen];
      speichern();
      zeigen();
      element('ergebnisse').scrollIntoView();
    } catch (e) {
      console.warn('Messung nicht gestartet', e);
      melden(fehlertext(e));
    } finally {
      laeuft = false;
    }
  });
}

zeigen();
const kann = await kameramessung();
if (kann === 'ja') {
  // Vorab laden, damit der Tipp auf „Messen“ die Kamera ohne Wartezeit öffnen darf.
  void import('./ar/aufnahme.ts');
  for (const k of knoepfe) k.disabled = false;
} else {
  const hinweis = element('ohne-kamera');
  hinweis.textContent = kann === 'unsicher'
    ? 'Diese Seite wurde ohne HTTPS geöffnet. Die Kameramessung braucht eine sichere Adresse.'
    : 'Hier geht die Kameramessung nicht. Öffne die Seite in Chrome auf einem Android-Handy, zum Beispiel auf dem Galaxy S24.';
  hinweis.hidden = false;
}
