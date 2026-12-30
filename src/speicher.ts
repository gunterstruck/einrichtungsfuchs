import type { Messung } from './messen/auswertung.ts';

const SCHLUESSEL = 'einrichtungsfuchs_messtest_v1';

export function laden(): Messung[] {
  try {
    const d: unknown = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '[]');
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}

/** Liefert false, wenn der Browser das Speichern verweigert. */
export function sichern(m: Messung[]): boolean {
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(m));
    return true;
  } catch {
    return false;
  }
}
