// Renders public/icons/icon.svg into the PNG sizes needed by the PWA manifest and iPadOS.
// Run manually after changing the SVG:  NODE_PATH=$(npm root -g) node tools/generate-icons.mjs
// Requires Playwright with Chromium (pre-installed in the cloud dev container; not a project
// dependency, so it is not installed for Vercel builds).
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// CommonJS require honours NODE_PATH, so a globally installed Playwright also works.
const { chromium } = createRequire(import.meta.url)('playwright');

const iconsDir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const svg = await readFile(`${iconsDir}icon.svg`, 'utf8');
const toDataUrl = (text) => `data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`;
// Maskable / Apple icons: square full-bleed background (the OS applies its own mask). The leaf
// already sits inside the central 80% safe zone.
const squareSvg = svg.replace(/rx="\d+"/, 'rx="0"');

/** name, size, maskable (full-bleed square background). */
const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true], // iOS adds its own rounded mask; avoid transparent corners
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, maskable] of targets) {
  await page.setViewportSize({ width: size, height: size });
  const src = toDataUrl(maskable ? squareSvg : svg);
  await page.setContent(
    `<!doctype html><body style="margin:0"><img src="${src}" width="${size}" height="${size}" style="display:block">`,
  );
  await page.screenshot({ path: `${iconsDir}${name}`, omitBackground: !maskable });
  console.info(`wrote ${name}`);
}
await browser.close();
