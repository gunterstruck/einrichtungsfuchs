import { abstand, abstandFlach, abstandZurLinie, flaeche, type Punkt } from './geometrie.ts';

export type Art = 'strecke' | 'raum' | 'moebel';
export type Schritt = 'boden' | 'ecken' | 'schluss' | 'hoehe' | 'fertig';

export interface Messwert { name: string; gemessen: number; soll?: number }

export interface Ergebnis {
  art: Art;
  werte: Messwert[];
  /** Nur Raum: Umriss von oben, Ecke 1 im Ursprung, in Metern. */
  umriss?: [number, number][];
  flaeche?: number;
  /** Nur Raum: Abstand zwischen dem ersten und dem erneuten Antippen von Ecke 1, in Metern. */
  schlussfehler?: number;
}

export const NAMEN: Record<Art, string> = { strecke: 'Zollstock', raum: 'Raum', moebel: 'Möbel' };

const MOEBEL_HINWEISE = [
  'Vordere linke Ecke des Möbels, unten am Boden',
  'Vordere rechte Ecke, unten am Boden',
  'Hintere Ecke an einer freien Seite, unten am Boden',
];

/** Führt durch eine Messung. Kennt weder Kamera noch Bildschirm. */
export class Ablauf {
  readonly art: Art;
  readonly ecken: Punkt[] = [];
  schritt: Schritt = 'boden';
  private bodenHoehe: number | null = null;
  private schlusspunkt: Punkt | null = null;
  private oben: Punkt | null = null;

  constructor(art: Art) {
    this.art = art;
  }

  get bodenY(): number | null { return this.bodenHoehe; }

  /** Punkt am Boden, über dem gerade die Höhe gemessen wird. */
  get fuss(): Punkt | null {
    if (this.schritt !== 'hoehe') return null;
    return this.art === 'raum' ? this.ecken[0] : this.ecken[1];
  }

  /** Von hier aus läuft die Hilfslinie zum Fadenkreuz. */
  get letzter(): Punkt | null {
    if (this.schritt === 'hoehe') return this.fuss;
    return this.schritt === 'ecken' ? (this.ecken.at(-1) ?? null) : null;
  }

  get darfSchliessen(): boolean {
    return this.art === 'raum' && this.schritt === 'ecken' && this.ecken.length >= 3;
  }

  get hinweis(): string {
    switch (this.schritt) {
      case 'boden': return 'Boden suchen: Handy langsam über eine freie Stelle am Boden bewegen';
      case 'ecken':
        if (this.art === 'strecke') return this.ecken.length ? 'Jetzt das andere Ende des Zollstocks' : 'Ein Ende des Zollstocks ins Fadenkreuz nehmen';
        if (this.art === 'moebel') return MOEBEL_HINWEISE[this.ecken.length];
        return this.ecken.length
          ? `Ecke ${this.ecken.length + 1}: der Wand entlang zur nächsten Raumecke am Boden`
          : 'Ecke 1: eine Raumecke unten am Boden ins Fadenkreuz nehmen';
      case 'schluss': return 'Zur Kontrolle: noch einmal genau auf Ecke 1 zielen';
      case 'hoehe': return this.art === 'raum'
        ? 'Raumhöhe: senkrecht über Ecke 1 auf die Kante zur Decke zielen'
        : 'Höhe: auf die Oberkante über der vorderen rechten Ecke zielen';
      case 'fertig': return 'Fertig';
    }
  }

  bodenSetzen(y: number): void {
    this.bodenHoehe = y;
    this.schritt = 'ecken';
  }

  punktSetzen(p: Punkt): void {
    if (this.schritt === 'ecken') {
      this.ecken.push(p);
      if (this.art === 'strecke' && this.ecken.length === 2) this.schritt = 'fertig';
      if (this.art === 'moebel' && this.ecken.length === 3) this.schritt = 'hoehe';
    } else if (this.schritt === 'schluss') {
      this.schlusspunkt = p;
      this.schritt = 'hoehe';
    } else if (this.schritt === 'hoehe') {
      this.oben = p;
      this.schritt = 'fertig';
    }
  }

  raumSchliessen(): void {
    if (this.darfSchliessen) this.schritt = 'schluss';
  }

  zurueck(): void {
    if (this.schritt === 'hoehe' && this.art === 'raum') {
      this.schlusspunkt = null;
      this.schritt = 'schluss';
    } else if (this.schritt === 'schluss') {
      this.schritt = 'ecken';
    } else if (this.schritt === 'hoehe') {
      this.ecken.pop();
      this.schritt = 'ecken';
    } else if (this.schritt === 'ecken') {
      if (this.ecken.length) this.ecken.pop();
      else {
        this.bodenHoehe = null;
        this.schritt = 'boden';
      }
    }
  }

  /** Länge, die gerade am Fadenkreuz angezeigt wird. */
  laengeBis(ziel: Punkt): number | null {
    if (this.art === 'moebel' && this.schritt === 'ecken' && this.ecken.length === 2) {
      return abstandZurLinie(ziel, this.ecken[0], this.ecken[1]);
    }
    return this.letzter ? abstand(this.letzter, ziel) : null;
  }

  ergebnis(): Ergebnis {
    if (this.schritt !== 'fertig') throw new Error('Messung ist noch nicht fertig');
    const e = this.ecken;
    if (this.art === 'strecke') return { art: this.art, werte: [{ name: 'Länge', gemessen: abstandFlach(e[0], e[1]) }] };
    const hoehe = { name: 'Höhe', gemessen: this.oben!.y - this.fussFertig().y };
    if (this.art === 'moebel') {
      return {
        art: this.art,
        werte: [
          { name: 'Breite', gemessen: abstandFlach(e[0], e[1]) },
          { name: 'Tiefe', gemessen: abstandZurLinie(e[2], e[0], e[1]) },
          hoehe,
        ],
      };
    }
    return {
      art: this.art,
      werte: [...e.map((p, i) => ({ name: `Wand ${i + 1}`, gemessen: abstandFlach(p, e[(i + 1) % e.length]) })), hoehe],
      umriss: e.map((p) => [p.x - e[0].x, p.z - e[0].z]),
      flaeche: flaeche(e),
      schlussfehler: abstandFlach(e[0], this.schlusspunkt!),
    };
  }

  private fussFertig(): Punkt {
    return this.art === 'raum' ? this.ecken[0] : this.ecken[1];
  }
}
