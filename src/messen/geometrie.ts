/** Reine Rechenregeln der Kameramessung. Alle Längen in Metern, y zeigt nach oben. */

export interface Punkt { x: number; y: number; z: number }
export interface Strahl { ort: Punkt; richtung: Punkt }

/**
 * Blickstrahl durch die Bildmitte. Die optische Achse einer Handykamera liegt selten genau
 * in der Bildmitte; dieser Versatz steckt in der Projektionsmatrix und wird hier mitgerechnet.
 * Beide Matrizen sind spaltenweise abgelegt, wie WebXR sie liefert.
 */
export function strahlDurchBildmitte(lage: ArrayLike<number>, projektion: ArrayLike<number>): Strahl {
  const x = projektion[8] / projektion[0];
  const y = projektion[9] / projektion[5];
  const r = {
    x: lage[0] * x + lage[4] * y - lage[8],
    y: lage[1] * x + lage[5] * y - lage[9],
    z: lage[2] * x + lage[6] * y - lage[10],
  };
  const l = Math.hypot(r.x, r.y, r.z);
  return {
    ort: { x: lage[12], y: lage[13], z: lage[14] },
    richtung: { x: r.x / l, y: r.y / l, z: r.z / l },
  };
}

/**
 * Schnitt mit der Bodenebene. So lassen sich auch Ecken messen, bis zu denen die erkannte
 * Bodenfläche noch nicht reicht. Flache Blicke werden abgelehnt: Dort macht ein Zehntelgrad
 * Zittern schon mehrere Zentimeter aus.
 */
export function zielAufBoden(s: Strahl, bodenY: number, maxAbstand = 6): Punkt | null {
  const hoehe = s.ort.y - bodenY;
  if (hoehe < 0.15 || s.richtung.y > -0.05) return null;
  const t = -hoehe / s.richtung.y;
  const p = { x: s.ort.x + s.richtung.x * t, y: bodenY, z: s.ort.z + s.richtung.z * t };
  return abstandFlach(s.ort, p) > maxAbstand ? null : p;
}

/** Punkt senkrecht über `fuss`, auf dessen Höhe der Blick zeigt. */
export function zielUeberPunkt(s: Strahl, fuss: Punkt, maxHoehe = 6): Punkt | null {
  const dx = fuss.x - s.ort.x;
  const dz = fuss.z - s.ort.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.2) return null;
  const vor = (s.richtung.x * dx + s.richtung.z * dz) / d;
  if (vor < 0.1) return null;
  const y = s.ort.y + (s.richtung.y * d) / vor;
  if (y - fuss.y < 0.02 || y - fuss.y > maxHoehe) return null;
  return { x: fuss.x, y, z: fuss.z };
}

export function abstand(a: Punkt, b: Punkt): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function abstandFlach(a: Punkt, b: Punkt): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Senkrechter Abstand von `p` zur Geraden durch `a` und `b`, von oben gesehen. */
export function abstandZurLinie(p: Punkt, a: Punkt, b: Punkt): number {
  const l = abstandFlach(a, b);
  if (l === 0) return abstandFlach(p, a);
  return Math.abs((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / l;
}

/** Grundfläche eines Raums in Quadratmetern, auch bei L-Form. */
export function flaeche(ecken: Punkt[]): number {
  let summe = 0;
  ecken.forEach((a, i) => {
    const b = ecken[(i + 1) % ecken.length];
    summe += a.x * b.z - b.x * a.z;
  });
  return Math.abs(summe) / 2;
}

export function median(werte: number[]): number {
  if (werte.length === 0) return NaN;
  const s = [...werte].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
