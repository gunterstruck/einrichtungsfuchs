import * as THREE from 'three';
import { Ablauf, type Art, type Ergebnis } from '../messen/ablauf.ts';
import { cm, zahl, type Diagnose } from '../messen/auswertung.ts';
import { abstandFlach, strahlDurchBildmitte, zielAufBoden, zielUeberPunkt, type Punkt, type Strahl } from '../messen/geometrie.ts';
import { Bodensuche, Ruhefenster } from '../messen/ruhe.ts';

const MAX_STREUUNG = 0.03;
const NAH_GENUG = 2.5;

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const vektor = (p: Punkt) => new THREE.Vector3(p.x, p.y, p.z);

function stabLegen(stab: THREE.Mesh, a: Punkt, b: Punkt): void {
  const von = vektor(a);
  const nach = vektor(b);
  const laenge = von.distanceTo(nach);
  stab.visible = laenge > 0.001;
  if (!stab.visible) return;
  stab.position.copy(von).lerp(nach, 0.5);
  stab.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nach.sub(von).normalize());
  stab.scale.set(1, laenge, 1);
}

/**
 * Eine Kameramessung von Anfang bis Ende. Liefert null, wenn der Mensch vorher beendet.
 * Die Seite bekommt dabei keine Kamerabilder zu sehen: WebXR reicht nur Lage und Flächen
 * weiter, und die Bilderlaubnis (`camera-access`) wird bewusst nicht angefragt.
 */
export async function aufnehmen(art: Art): Promise<{ ergebnis: Ergebnis; diagnose: Diagnose } | null> {
  const schicht = element('aufnahme');
  const session = await navigator.xr!.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test', 'local'],
    optionalFeatures: ['dom-overlay', 'plane-detection'],
    domOverlay: { root: schicht },
  });

  const ablauf = new Ablauf(art);
  const ruhe = new Ruhefenster();
  let boden = new Bodensuche();
  const diagnose: Diagnose = {
    streuungCm: 0, bodenversatzCm: 0, spruenge: 0,
    flaechenerkennung: session.enabledFeatures?.includes('plane-detection') ?? false, waende: 0, boeden: 0,
  };

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  const szene = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera();
  const farbe = (c: number) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true });
  const orange = farbe(0xf97316);
  const dunkel = farbe(0x0b0a1a);
  const kugel = new THREE.SphereGeometry(0.012, 16, 12);
  const stabform = new THREE.CylinderGeometry(0.004, 0.004, 1, 8);
  const gesetztes = new THREE.Group();
  const hilfslinie = new THREE.Mesh(stabform, orange);
  hilfslinie.visible = false;
  const fadenkreuz = new THREE.Group();
  // Orange mit dunklem Rand: sichtbar auf weißer Wand und auf dunklem Holz.
  for (const [w, h, stoff, ebene] of [[0.034, 0.005, dunkel, 2], [0.005, 0.034, dunkel, 2], [0.031, 0.002, orange, 3], [0.002, 0.031, orange, 3]] as const) {
    const balken = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stoff);
    balken.renderOrder = ebene;
    fadenkreuz.add(balken);
  }
  szene.add(gesetztes, hilfslinie, fadenkreuz);

  const hinweis = element('ar-hinweis');
  const laenge = element('ar-laenge');
  const tipp = element('ar-tipp');
  const setzen = element<HTMLButtonElement>('ar-setzen');
  const zurueck = element<HTMLButtonElement>('ar-zurueck');
  const schliessen = element<HTMLButtonElement>('ar-schliessen');
  const beenden = element<HTMLButtonElement>('ar-beenden');
  let warnungBis = 0;
  const warnen = (text: string) => { tipp.textContent = text; warnungBis = performance.now() + 2500; };

  function neuZeichnen(): void {
    ruhe.leeren();
    warnungBis = 0;
    tipp.textContent = '';
    gesetztes.clear();
    ablauf.ecken.forEach((p, i) => {
      const punkt = new THREE.Mesh(kugel, orange);
      punkt.position.copy(vektor(p));
      gesetztes.add(punkt);
      if (i > 0) linie(ablauf.ecken[i - 1], p);
    });
    const e = ablauf.ecken;
    if (art === 'raum' && (ablauf.schritt === 'schluss' || ablauf.schritt === 'hoehe')) linie(e[e.length - 1], e[0]);
    hinweis.textContent = ablauf.hinweis;
    setzen.textContent = ablauf.schritt === 'boden' ? 'Boden übernehmen' : 'Punkt setzen';
    schliessen.hidden = !ablauf.darfSchliessen;
    zurueck.disabled = ablauf.schritt === 'boden';
  }
  function linie(a: Punkt, b: Punkt): void {
    const stab = new THREE.Mesh(stabform, orange);
    stabLegen(stab, a, b);
    gesetztes.add(stab);
  }

  const knoepfe = new AbortController();
  const beiKlick = (k: HTMLElement, tun: () => void) => k.addEventListener('click', tun, { signal: knoepfe.signal });
  beiKlick(setzen, () => {
    if (ablauf.schritt === 'boden') {
      if (boden.hoehe === null) return;
      ablauf.bodenSetzen(boden.hoehe);
      boden = new Bodensuche();
    } else {
      const ziel = ruhe.auswerten(performance.now());
      if (!ziel || ziel.streuung > MAX_STREUUNG) {
        warnen('Kurz ruhig halten, dann noch einmal tippen');
        return;
      }
      diagnose.streuungCm = Math.max(diagnose.streuungCm, cm(ziel.streuung));
      ablauf.punktSetzen(ziel.punkt);
      navigator.vibrate?.(30);
    }
    if (ablauf.schritt === 'fertig') void session.end();
    else neuZeichnen();
  });
  beiKlick(zurueck, () => { ablauf.zurueck(); if (ablauf.schritt === 'boden') boden = new Bodensuche(); neuZeichnen(); });
  beiKlick(schliessen, () => { ablauf.raumSchliessen(); neuZeichnen(); });
  beiKlick(beenden, () => void session.end());

  let trefferquelle: XRHitTestSource | undefined;
  let letzteLage: { zeit: number; ort: Punkt } | null = null;

  function zielVon(s: Strahl): Punkt | null {
    if (ablauf.bodenY === null) return null;
    return ablauf.fuss ? zielUeberPunkt(s, ablauf.fuss) : zielAufBoden(s, ablauf.bodenY);
  }

  function ersterTreffer(frame: XRFrame, raum: XRReferenceSpace): Float32Array | undefined {
    try {
      return trefferquelle && frame.getHitTestResults(trefferquelle)[0]?.getPose(raum)?.transform.matrix;
    } catch {
      return undefined; // Im allerersten Bild liegen noch keine Treffer vor. Eine Ausnahme hier würde die Anzeige anhalten.
    }
  }

  function bild(frame: XRFrame): void {
    const raum = renderer.xr.getReferenceSpace();
    const sicht = raum && frame.getViewerPose(raum);
    if (!raum || !sicht || sicht.emulatedPosition) {
      setzen.disabled = true;
      hilfslinie.visible = false;
      fadenkreuz.visible = false;
      laenge.textContent = '';
      tipp.textContent = 'Ich orientiere mich. Bewege das Handy langsam.';
      return;
    }
    const jetzt = performance.now();
    const ansicht = sicht.views[0];
    const strahl = strahlDurchBildmitte(ansicht.transform.matrix, ansicht.projectionMatrix);

    // Springt die Lage schneller, als ein Mensch gehen kann, hat sich die Ortung korrigiert.
    if (letzteLage && jetzt - letzteLage.zeit < 200 && vektor(letzteLage.ort).distanceTo(vektor(strahl.ort)) > 0.25) diagnose.spruenge++;
    letzteLage = { zeit: jetzt, ort: strahl.ort };

    const treffer = ersterTreffer(frame, raum);
    if (treffer && treffer[5] > 0.95) {
      const y = treffer[13];
      if (ablauf.bodenY === null) boden.merke(y);
      else if (Math.abs(y - ablauf.bodenY) < 0.1) {
        boden.merke(y);
        if (boden.hoehe !== null) diagnose.bodenversatzCm = Math.max(diagnose.bodenversatzCm, cm(Math.abs(boden.hoehe - ablauf.bodenY)));
      }
    }
    if (frame.detectedPlanes) {
      let waende = 0;
      let boeden = 0;
      for (const f of frame.detectedPlanes) f.orientation === 'vertical' ? waende++ : boeden++;
      diagnose.waende = Math.max(diagnose.waende, waende);
      diagnose.boeden = Math.max(diagnose.boeden, boeden);
    }

    fadenkreuz.visible = true;
    fadenkreuz.position.copy(vektor(strahl.ort)).addScaledVector(vektor(strahl.richtung), 0.5);
    const q = ansicht.transform.orientation;
    fadenkreuz.quaternion.set(q.x, q.y, q.z, q.w);

    if (ablauf.schritt === 'boden') {
      setzen.disabled = boden.hoehe === null;
      laenge.textContent = '';
      hilfslinie.visible = false;
      tipp.textContent = boden.hoehe === null ? 'Ich suche den Boden …' : 'Boden gefunden. Zeigt das Fadenkreuz auf den Boden, nicht auf einen Tisch?';
      return;
    }
    const ziel = zielVon(strahl);
    setzen.disabled = !ziel;
    if (ziel) ruhe.merke(jetzt, ziel);
    else ruhe.leeren();
    const von = ablauf.letzter;
    const laengeJetzt = ziel && ablauf.laengeBis(ziel);
    laenge.textContent = laengeJetzt ? `${zahl(cm(laengeJetzt), 0)} cm` : '';
    hilfslinie.visible = false;
    if (ziel && von) stabLegen(hilfslinie, von, ziel);
    if (jetzt < warnungBis) return;
    if (!ziel) tipp.textContent = ablauf.schritt === 'hoehe' ? 'Etwas zurücktreten und nach oben zielen' : 'Das Handy weiter nach unten neigen';
    else tipp.textContent = abstandFlach(strahl.ort, ziel) > NAH_GENUG && ablauf.schritt !== 'hoehe' ? 'Geh näher heran, dann wird es genauer' : '';
  }

  return new Promise((fertig, fehler) => {
    session.addEventListener('end', () => {
      knoepfe.abort();
      renderer.setAnimationLoop(null);
      for (const o of [kugel, stabform, orange, dunkel]) o.dispose();
      fadenkreuz.children.forEach((k) => (k as THREE.Mesh).geometry.dispose());
      renderer.dispose();
      schicht.hidden = true;
      fertig(ablauf.schritt === 'fertig' ? { ergebnis: ablauf.ergebnis(), diagnose } : null);
    }, { once: true });

    schicht.hidden = false;
    neuZeichnen();
    setzen.disabled = true;
    tipp.textContent = '';
    laenge.textContent = '';
    (async () => {
      await renderer.xr.setSession(session);
      renderer.xr.getReferenceSpace()?.addEventListener('reset', () => {
        diagnose.spruenge++;
        warnen('Die Ortung ist gesprungen. Bitte beenden und neu messen.');
      });
      trefferquelle = await session.requestHitTestSource!({ space: await session.requestReferenceSpace('viewer') });
      renderer.setAnimationLoop((_zeit, frame) => {
        if (frame) bild(frame);
        renderer.render(szene, kamera);
      });
    })().catch((e) => {
      fehler(e);
      void session.end().catch(() => {});
    });
  });
}
