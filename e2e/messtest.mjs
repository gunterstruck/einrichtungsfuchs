/**
 * Prüft die gebaute App (npm run build) in echtem Chrome, mit denselben Schutz-Kopfzeilen wie live.
 * Handy und Raum sind simuliert: IWER liefert WebXR, der Raum unten hat bekannte Maße.
 * Wie genau ein echtes Handy misst, zeigt dieser Test NICHT.
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ logLevel: 'error' });
const adresse = 'http://localhost:4180/';
const browser = await chromium.launch({ channel: 'chrome' });
await mkdir('e2e/bilder', { recursive: true });

function simulator() {
  const { XRDevice, metaQuest3 } = window.IWER;
  const geraet = new XRDevice(metaQuest3);
  geraet.ipd = 0; // IWER ist eine Brille mit zwei Augen, ein Handy hat eine Kamera in der Mitte.
  geraet.installSEM(class {
    environmentCanvas = Object.assign(document.createElement('canvas'), { width: 0, height: 0 }); // sonst schiebt sie das Bild zur Seite
    trackedPlanes = new Set();
    trackedMeshes = new Set();
    render() {}
    computeHitTestResults(m) {
      const [rx, ry, rz] = [-m[8], -m[9], -m[10]];
      if (ry >= -0.01) return [];
      const t = -m[13] / ry;
      return [new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, m[12] + rx * t, 0, m[14] + rz * t, 1])];
    }
  });
  geraet.installRuntime({ forceInstall: true });
  // IWER kippt den Bezugsraum „local“ mit der Handyhaltung beim Start. ARCore richtet ihn nach der
  // Schwerkraft aus; das wird hier nachgestellt, mit dem Ursprung 1,5 m über dem Boden.
  const starten = navigator.xr.requestSession.bind(navigator.xr);
  navigator.xr.requestSession = (modus, o) => starten(modus, { ...o, optionalFeatures: [...o.optionalFeatures, 'local-floor'] });
  const anfragen = XRSession.prototype.requestReferenceSpace;
  XRSession.prototype.requestReferenceSpace = async function (art) {
    if (art !== 'local') return anfragen.call(this, art);
    return (await anfragen.call(this, 'local-floor')).getOffsetReferenceSpace(new XRRigidTransform({ x: 0, y: 1.5, z: 0 }));
  };
  let grundlage = [0, 0];
  window.zittern = 0;
  const lenken = () => {
    const n = () => (Math.random() - 0.5) * 2 * window.zittern;
    const [gier, nick] = [grundlage[0] + n(), grundlage[1] + n()];
    const [sg, cg, sn, cn] = [Math.sin(gier / 2), Math.cos(gier / 2), Math.sin(nick / 2), Math.cos(nick / 2)];
    geraet.quaternion.set(cg * sn, sg * cn, -sg * sn, cg * cn);
  };
  setInterval(lenken, 10);
  window.zielen = (von, nach) => {
    geraet.position.set(...von);
    const [dx, dy, dz] = nach.map((v, i) => v - von[i]);
    grundlage = [Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))];
    lenken();
  };
}

async function seite(mitKamera) {
  const kontext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await kontext.newPage();
  page.setDefaultTimeout(8000);
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && fehler.push(`console: ${m.text()}`));
  page.on('response', (r) => r.status() >= 400 && fehler.push(`${r.status()}: ${r.url()}`));
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4180|data:|blob:)/.test(r.url())) fehler.push(`fremde Anfrage: ${r.url()}`); });
  await page.addInitScript(() => {
    window.verstoesse = [];
    document.addEventListener('securitypolicyviolation', (e) => window.verstoesse.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  if (mitKamera) {
    await page.addInitScript({ path: 'node_modules/iwer/build/iwer.min.js' });
    await page.addInitScript(simulator);
  }
  await page.goto(adresse);
  return { page, kontext, fehler, sauber: async () => assert.deepEqual([...fehler, ...(await page.evaluate(() => window.verstoesse))], []) };
}

const klick = async (page, id) => {
  await page.waitForFunction((i) => !document.getElementById(i).disabled, id, { timeout: 8000 });
  await page.evaluate((i) => document.getElementById(i).click(), id);
};
const setzen = async (page, von, nach) => {
  await page.evaluate(([v, n]) => window.zielen(v, n), [von, nach]);
  // Lehnt die App wegen Zitterns oder zu weniger Bilder ab, tippt man eben noch einmal.
  for (let versuch = 0; versuch < 4; versuch++) {
    await page.waitForTimeout(800);
    await klick(page, 'ar-setzen');
    if (!/^Kurz ruhig/.test(await page.textContent('#ar-tipp'))) return;
  }
  assert.fail('Punkt ließ sich nicht setzen');
};
const bodenFinden = (page) => setzen(page, [1, 1.5, 1], [1.5, 0, 1.8]);
const starten = async (page, art) => {
  await page.click(`[data-art="${art}"]`);
  await page.waitForSelector('#aufnahme:not([hidden])');
};
const werte = (page) => page.$$eval('.messung:first-child .wert', (e) => e.map((x) => parseFloat(x.textContent.replace('.', '').replace(',', '.'))));
const nah = (ist, soll, toleranz, was) => {
  assert.equal(ist.length, soll.length, was);
  soll.forEach((s, i) => assert.ok(Math.abs(ist[i] - s) <= toleranz, `${was} ${i + 1}: ${ist[i]} statt ${s}`));
};
const breite = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const faelle = {
  async 'Raum, L-förmig, mit Rückweg und Vergleich'() {
    const { page, sauber } = await seite(true);
    await starten(page, 'raum');
    await bodenFinden(page);
    const ecken = [[0, 0], [4.2, 0], [4.2, 2], [2.5, 2], [2.5, 3.6], [0, 3.6]];
    const vor = ([x, z]) => [x + (x < 2 ? 1 : -1), 1.45, z + (z < 1.8 ? 1 : -1)];
    await setzen(page, vor(ecken[0]), [0, 0, 0]);
    await setzen(page, [2, 1.4, 1], [3, 0, 1]); // absichtlich falsch
    await klick(page, 'ar-zurueck');
    for (const e of ecken.slice(1)) await setzen(page, vor(e), [e[0], 0, e[1]]);
    await page.evaluate(() => window.zielen([1.2, 1.45, 2], [0, 0, 1.8]));
    await page.waitForTimeout(300);
    // Auf dem Handy liegt hier das Kamerabild. Im Test steht dafür eine helle Fläche.
    await page.evaluate(() => document.querySelectorAll('main, footer, .kopf').forEach((e) => { e.hidden = true; }));
    await page.screenshot({ path: 'e2e/bilder/aufnahme.png' });
    await page.evaluate(() => document.querySelectorAll('main, footer, .kopf').forEach((e) => { e.hidden = false; }));
    await klick(page, 'ar-schliessen');
    await setzen(page, vor(ecken[0]), [0, 0, 0]);
    await setzen(page, [1.5, 1.45, 1.5], [0, 2.48, 0]);
    await page.waitForSelector('.messung');
    nah(await werte(page), [420, 200, 170, 160, 250, 360, 248], 0.5, 'Raummaß');
    assert.match(await page.textContent('.messung .klein'), /Fläche 12,4 m².*0,0 cm daneben/);
    for (const [i, t] of ['421', '204,5', 'abc'].entries()) await page.locator('.messung input').nth(i).fill(t);
    assert.deepEqual((await page.$$eval('.diff', (d) => d.map((x) => x.textContent))).slice(0, 3), ['-1,0 cm', '-4,5 cm', '']);
    assert.match(await page.textContent('#bilanz'), /4,5 cm.*2 Vergleichen.*Brauchbar/);
    await page.click('#teilen');
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Wand 1: 420,0 cm \(Zollstock 421,0 cm, Abweichung -1,0 cm\)/);
    await page.reload();
    assert.equal(await page.locator('.messung input').nth(1).inputValue(), '204,5');
    assert.ok(await breite(page) <= 0, 'Seite läuft seitlich über');
    await page.locator('#ergebnisse').screenshot({ path: 'e2e/bilder/vergleich-tag.png' });
    await page.click('#fuchs');
    await page.locator('#ergebnisse').screenshot({ path: 'e2e/bilder/vergleich-nacht.png' });
    await sauber();
  },

  async 'Zollstock und Möbel, mit zitternder Hand'() {
    const { page, sauber } = await seite(true);
    await page.evaluate(() => { window.zittern = 0.003; });
    await starten(page, 'strecke');
    await bodenFinden(page);
    await setzen(page, [0.2, 1.4, 1.2], [0, 0, 0]);
    await setzen(page, [1.8, 1.4, 1.2], [2, 0, 0]);
    await page.waitForSelector('.messung');
    nah(await werte(page), [200], 2, 'Zollstock');
    await starten(page, 'moebel');
    await bodenFinden(page);
    await setzen(page, [0.4, 1.4, 1.2], [0, 0, 0]);
    await setzen(page, [0.6, 1.4, 1.2], [0.8, 0, 0]);
    await setzen(page, [1.9, 1.4, 0], [0.8, 0, -0.28]);
    await setzen(page, [1.2, 1.4, 1.6], [0.8, 2.02, 0]);
    await page.waitForFunction(() => document.querySelectorAll('.messung').length === 2);
    nah(await werte(page), [80, 28, 202], 2, 'Möbelmaß');
    await sauber();
  },

  async 'Abbrechen speichert nichts, danach geht es wieder'() {
    const { page, sauber } = await seite(true);
    for (let i = 0; i < 2; i++) {
      await starten(page, 'raum');
      await bodenFinden(page);
      await klick(page, 'ar-beenden');
      await page.waitForSelector('#aufnahme', { state: 'hidden' });
    }
    assert.equal(await page.locator('.messung').count(), 0);
    await sauber();
  },

  async 'Ohne AR ehrlich, offline nutzbar, Datenschutzseite'() {
    const { page, kontext, sauber } = await seite(false);
    await page.waitForSelector('#ohne-kamera:not([hidden])');
    assert.ok(await page.isDisabled('[data-art="raum"]'));
    assert.ok(await breite(page) <= 0, 'Seite läuft seitlich über');
    await page.screenshot({ path: 'e2e/bilder/start-ohne-ar.png', fullPage: true });
    await page.goto(`${adresse}datenschutz.html`);
    assert.match(await page.textContent('h1'), /Datenschutz/);
    await page.goto(adresse);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await sauber();
    await kontext.setOffline(true);
    await page.reload();
    assert.match(await page.textContent('h1'), /EinrichtungsFuchs/);
    await page.waitForSelector('#ohne-kamera:not([hidden])');
    await sauber();
  },
};

const ausgang = await Promise.allSettled(Object.values(faelle).map((f) => f()));
Object.keys(faelle).forEach((name, i) => {
  const r = ausgang[i];
  console.log(`${r.status === 'fulfilled' ? 'OK    ' : 'FEHLER'} ${name}${r.status === 'rejected' ? `\n${r.reason.stack ?? r.reason}` : ''}`);
});
await browser.close();
await server.close();
process.exit(ausgang.every((r) => r.status === 'fulfilled') ? 0 : 1);
