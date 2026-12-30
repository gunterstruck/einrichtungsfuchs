// Rechnet die PNG-Icons aus den SVG-Vorlagen: npm run icons
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const ziele = [
  ['public/icons/einrichtungsfuchs.svg', 'icon-192', 192],
  ['public/icons/einrichtungsfuchs.svg', 'icon-512', 512],
  ['tools/maskable.svg', 'maskable-512', 512],
  ['tools/maskable.svg', 'apple-touch-icon', 180],
];
await Promise.all(ziele.map(async ([quelle, name, px]) => {
  const page = await browser.newPage({ viewport: { width: px, height: px } });
  const svg = await readFile(quelle, 'utf8');
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${px}px;height:${px}px}</style>${svg}`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
}));
await browser.close();
