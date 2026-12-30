import { abstand, median, type Punkt } from './geometrie.ts';

interface Probe { zeit: number; punkt: Punkt }

/**
 * Das Antippen wackelt am Handy. Deshalb zählt nicht der Augenblick des Tippens, sondern
 * die Mitte der Bilder kurz davor.
 */
export class Ruhefenster {
  private proben: Probe[] = [];
  private readonly von: number;
  private readonly bis: number;

  constructor(von = 450, bis = 80) {
    this.von = von;
    this.bis = bis;
  }

  merke(zeit: number, punkt: Punkt): void {
    this.proben.push({ zeit, punkt });
    while (this.proben.length && zeit - this.proben[0].zeit > this.von + 200) this.proben.shift();
  }

  leeren(): void {
    this.proben = [];
  }

  /** Ruhiger Zielpunkt und die Streuung in Metern, oder null bei zu wenigen Bildern. */
  auswerten(jetzt: number): { punkt: Punkt; streuung: number } | null {
    const p = this.proben.filter((x) => jetzt - x.zeit <= this.von && jetzt - x.zeit >= this.bis).map((x) => x.punkt);
    if (p.length < 5) return null;
    const punkt = { x: median(p.map((q) => q.x)), y: median(p.map((q) => q.y)), z: median(p.map((q) => q.z)) };
    return { punkt, streuung: median(p.map((q) => abstand(q, punkt))) };
  }
}

/** Sucht die Höhe des Bodens aus vielen Treffern auf waagerechten Flächen. */
export class Bodensuche {
  private hoehen: number[] = [];

  merke(y: number): void {
    // Springt der Blick auf eine andere Fläche (Tisch, Teppichkante), beginnt die Suche neu.
    if (this.hoehen.length && Math.abs(y - median(this.hoehen)) > 0.04) this.hoehen = [];
    this.hoehen.push(y);
    if (this.hoehen.length > 60) this.hoehen.shift();
  }

  get hoehe(): number | null {
    return this.hoehen.length >= 20 ? median(this.hoehen) : null;
  }
}
