import { NAMEN, type Ergebnis, type Messwert } from './ablauf.ts';

/** Beobachtungen während der Aufnahme. Sie erklären später, warum eine Messung gut oder schlecht war. */
export interface Diagnose {
  streuungCm: number;
  bodenversatzCm: number;
  spruenge: number;
  flaechenerkennung: boolean;
  waende: number;
  boeden: number;
}

export interface Messung extends Ergebnis {
  id: string;
  zeit: string;
  diagnose: Diagnose;
}

export interface Bilanz { anzahl: number; mittel: number; groesste: number; urteil: string }

export const cm = (meter: number): number => Math.round(meter * 1000) / 10;

export function zahl(wert: number, stellen = 1): string {
  return wert.toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
}

/** Liest eine Zollstock-Eingabe in Zentimetern. Liefert Meter, null bei leer, undefined bei Unsinn. */
export function sollLesen(text: string): number | null | undefined {
  const t = text.trim().replace(/\s*cm$/i, '').replace(',', '.');
  if (t === '') return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  const n = Number(t);
  return n > 0 && n <= 3000 ? n / 100 : undefined;
}

/** Abweichung in Zentimetern: positiv heißt, die Kamera hat zu viel gemessen. */
export function abweichung(w: Messwert): number | null {
  return w.soll === undefined ? null : cm(w.gemessen - w.soll);
}

export function bilanz(messungen: Pick<Messung, 'werte'>[]): Bilanz | null {
  const a = messungen.flatMap((m) => m.werte).map(abweichung).filter((x) => x !== null).map(Math.abs);
  if (a.length === 0) return null;
  const groesste = Math.max(...a);
  return { anzahl: a.length, mittel: a.reduce((s, x) => s + x, 0) / a.length, groesste, urteil: urteil(groesste) };
}

function urteil(groesste: number): string {
  if (groesste <= 2) return 'Sehr gut: genau genug, um Möbel zu planen.';
  if (groesste <= 5) return 'Brauchbar: Bei knappen Stellen lieber nachmessen.';
  return 'Zu ungenau: So reicht es nur für einen groben Eindruck.';
}

/** Lesbarer Bericht. Er verlässt das Gerät nur, wenn der Mensch ihn selbst kopiert oder teilt. */
export function bericht(messungen: Messung[], geraet: string, version: string): string {
  const zeilen = [`EinrichtungsFuchs Messtest ${version}`, geraet, ''];
  for (const m of messungen) {
    zeilen.push(`${NAMEN[m.art]} · ${new Date(m.zeit).toLocaleString('de-DE')}`);
    for (const w of m.werte) {
      const a = abweichung(w);
      const vergleich = a === null ? 'kein Vergleichsmaß' : `Zollstock ${zahl(cm(w.soll!))} cm, Abweichung ${a > 0 ? '+' : ''}${zahl(a)} cm`;
      zeilen.push(`  ${w.name}: ${zahl(cm(w.gemessen))} cm (${vergleich})`);
    }
    if (m.flaeche !== undefined) zeilen.push(`  Fläche: ${zahl(m.flaeche)} m²`);
    if (m.schlussfehler !== undefined) zeilen.push(`  Ecke 1 beim zweiten Antippen: ${zahl(cm(m.schlussfehler))} cm daneben`);
    const d = m.diagnose;
    zeilen.push(`  Technik: Zittern ${zahl(d.streuungCm)} cm, Bodenversatz ${zahl(d.bodenversatzCm)} cm, Sprünge ${d.spruenge}, `
      + (d.flaechenerkennung ? `erkannte Flächen: ${d.waende} senkrecht, ${d.boeden} waagerecht` : 'keine automatische Flächenerkennung'), '');
  }
  const b = bilanz(messungen);
  if (b) zeilen.push(`Gesamt: ${b.anzahl} Vergleiche, im Mittel ${zahl(b.mittel)} cm, größte Abweichung ${zahl(b.groesste)} cm`);
  return zeilen.join('\n').trimEnd();
}
