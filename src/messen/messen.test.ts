import { describe, expect, it } from 'vitest';
import { Ablauf } from './ablauf.ts';
import { abweichung, bericht, bilanz, sollLesen, type Messung } from './auswertung.ts';
import { abstandZurLinie, flaeche, strahlDurchBildmitte, zielAufBoden, zielUeberPunkt, type Punkt } from './geometrie.ts';
import { Bodensuche, Ruhefenster } from './ruhe.ts';

const p = (x: number, z: number, y = 0): Punkt => ({ x, y, z });
/** Strahl von `ort` genau durch `ziel`. */
const blick = (ort: Punkt, ziel: Punkt) => {
  const r = { x: ziel.x - ort.x, y: ziel.y - ort.y, z: ziel.z - ort.z };
  const l = Math.hypot(r.x, r.y, r.z);
  return { ort, richtung: { x: r.x / l, y: r.y / l, z: r.z / l } };
};

describe('Blickstrahl', () => {
  const lage = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1.5, 2, 1];
  it('zeigt ohne Versatz geradeaus', () => {
    const s = strahlDurchBildmitte(lage, [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0]);
    expect(s.ort).toEqual({ x: 1, y: 1.5, z: 2 });
    expect(s.richtung.z).toBeCloseTo(-1);
  });
  it('trifft auch bei verschobener optischer Achse die Bildmitte', () => {
    const P = [2, 0, 0, 0, 0, 1, 0, 0, 0.1, -0.06, -1, -1, 0, 0, -0.2, 0];
    const { richtung: r } = strahlDurchBildmitte(lage, P);
    expect((P[0] * r.x + P[8] * r.z) / -r.z).toBeCloseTo(0, 10);
    expect((P[5] * r.y + P[9] * r.z) / -r.z).toBeCloseTo(0, 10);
  });
});

describe('Zielpunkte', () => {
  it('findet den Bodenpunkt', () => {
    const z = zielAufBoden(blick(p(0, 0, 1.5), p(1, -2, -0.1)), -0.1)!;
    expect(z.x).toBeCloseTo(1);
    expect(z.z).toBeCloseTo(-2);
  });
  it('lehnt Blicke nach oben und in die Ferne ab', () => {
    expect(zielAufBoden(blick(p(0, 0, 1.5), p(1, 0, 2)), 0)).toBeNull();
    expect(zielAufBoden(blick(p(0, 0, 1.5), p(9, 0, 0)), 0)).toBeNull();
  });
  it('misst Höhen senkrecht über dem Fußpunkt, auch nach oben', () => {
    expect(zielUeberPunkt(blick(p(0, 0, 1.5), p(2, 1, 2.5)), p(2, 1))!.y).toBeCloseTo(2.5);
    expect(zielUeberPunkt(blick(p(0, 0, 1.5), p(2, 1, 0.8)), p(2, 1))!.y).toBeCloseTo(0.8);
  });
  it('misst keine Höhe hinter dem Rücken', () => {
    expect(zielUeberPunkt(blick(p(0, 0, 1.5), p(-2, 0, 2)), p(2, 0))).toBeNull();
  });
});

describe('Flächen und Linien', () => {
  it('rechnet auch L-förmige Räume richtig, egal in welcher Richtung', () => {
    const l = [p(0, 0), p(4, 0), p(4, 2), p(2, 2), p(2, 5), p(0, 5)];
    expect(flaeche(l)).toBeCloseTo(14);
    expect(flaeche([...l].reverse())).toBeCloseTo(14);
  });
  it('misst Tiefe rechtwinklig zur Vorderkante', () => {
    expect(abstandZurLinie(p(3, 0.6), p(0, 0), p(2, 0))).toBeCloseTo(0.6);
  });
});

describe('Ruhefenster', () => {
  it('ignoriert das Wackeln beim Tippen und einzelne Ausreißer', () => {
    const r = new Ruhefenster();
    for (let t = 0; t <= 1000; t += 16) r.merke(t, p(t > 940 ? 9 : t === 720 ? 5 : 1, 0));
    const e = r.auswerten(1000)!;
    expect(e.punkt.x).toBe(1);
    expect(e.streuung).toBe(0);
  });
  it('verlangt genug Bilder', () => {
    const r = new Ruhefenster();
    r.merke(900, p(0, 0));
    expect(r.auswerten(1000)).toBeNull();
  });
});

describe('Bodensuche', () => {
  it('beginnt neu, wenn der Blick vom Tisch auf den Boden wandert', () => {
    const b = new Bodensuche();
    for (let i = 0; i < 25; i++) b.merke(-0.7);
    expect(b.hoehe).toBeCloseTo(-0.7);
    for (let i = 0; i < 19; i++) b.merke(-1.4);
    expect(b.hoehe).toBeNull();
    b.merke(-1.4);
    expect(b.hoehe).toBeCloseTo(-1.4);
  });
});

describe('Ablauf', () => {
  it('führt durch einen Raum mit Kontrolle und Höhe', () => {
    const a = new Ablauf('raum');
    a.bodenSetzen(0);
    a.punktSetzen(p(0, 0));
    a.punktSetzen(p(4, 0));
    expect(a.darfSchliessen).toBe(false);
    a.punktSetzen(p(4, 3));
    a.punktSetzen(p(0, 3));
    a.raumSchliessen();
    a.punktSetzen(p(0.03, 0.04));
    a.punktSetzen(p(0, 0, 2.5));
    const e = a.ergebnis();
    expect(e.werte.map((w) => [w.name, w.gemessen])).toEqual([['Wand 1', 4], ['Wand 2', 3], ['Wand 3', 4], ['Wand 4', 3], ['Höhe', 2.5]]);
    expect(e.flaeche).toBeCloseTo(12);
    expect(e.schlussfehler).toBeCloseTo(0.05);
  });
  it('misst ein Möbel', () => {
    const a = new Ablauf('moebel');
    a.bodenSetzen(-1);
    [p(0, 0, -1), p(0.8, 0, -1), p(0.82, -0.28, -1), p(0.8, 0, 1.02)].forEach((q) => a.punktSetzen(q));
    const w = a.ergebnis().werte.map((x) => x.gemessen);
    [0.8, 0.28, 2.02].forEach((soll, i) => expect(w[i]).toBeCloseTo(soll));
  });
  it('geht jeden Schritt bis zum Anfang zurück', () => {
    const a = new Ablauf('raum');
    a.bodenSetzen(0);
    [p(0, 0), p(4, 0), p(4, 3)].forEach((q) => a.punktSetzen(q));
    a.raumSchliessen();
    a.punktSetzen(p(0, 0));
    const weg = [a.schritt];
    for (let i = 0; i < 6; i++) { a.zurueck(); weg.push(a.schritt); }
    expect(weg).toEqual(['hoehe', 'schluss', 'ecken', 'ecken', 'ecken', 'ecken', 'boden']);
    const m = new Ablauf('moebel');
    m.bodenSetzen(0);
    [p(0, 0), p(1, 0), p(1, 1)].forEach((q) => m.punktSetzen(q));
    m.zurueck();
    expect([m.schritt, m.ecken.length]).toEqual(['ecken', 2]);
  });
});

describe('Auswertung', () => {
  it('liest Zollstock-Eingaben', () => {
    expect(sollLesen('200')).toBe(2);
    expect(sollLesen(' 81,5 cm')).toBeCloseTo(0.815);
    expect(sollLesen('')).toBeNull();
    for (const t of ['abc', '0', '-5', '1.234,5', '99999']) expect(sollLesen(t)).toBeUndefined();
  });
  it('bewertet nach der größten Abweichung in beide Richtungen', () => {
    const werte = [{ name: 'a', gemessen: 2.01, soll: 2 }, { name: 'b', gemessen: 0.97, soll: 1 }, { name: 'c', gemessen: 1 }];
    expect(abweichung(werte[1])).toBe(-3);
    const b = bilanz([{ werte }])!;
    expect([b.anzahl, b.mittel, b.groesste]).toEqual([2, 2, 3]);
    expect(b.urteil).toMatch(/^Brauchbar/);
    expect(bilanz([{ werte: [werte[2]] }])).toBeNull();
  });
  it('schreibt einen lesbaren Bericht', () => {
    const m: Messung = {
      id: '1', zeit: '2026-12-30T12:00:00Z', art: 'strecke', werte: [{ name: 'Länge', gemessen: 2.012, soll: 2 }],
      diagnose: { streuungCm: 0.3, bodenversatzCm: 0.5, spruenge: 0, flaechenerkennung: true, waende: 2, boeden: 1 },
    };
    const t = bericht([m], 'Testgerät', '0.1.0');
    expect(t).toContain('Länge: 201,2 cm (Zollstock 200,0 cm, Abweichung +1,2 cm)');
    expect(t).toContain('2 senkrecht, 1 waagerecht');
  });
});
