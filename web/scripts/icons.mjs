// Renders the SVG app icon into the PNG sizes a PWA manifest needs.
// One-off design tool (PNGs are committed): run `npm i --no-save sharp` first.
import sharp from 'sharp';
import fs from 'node:fs';
const svg = fs.readFileSync(new URL('../public/icons/icon.svg', import.meta.url));
for (const size of [192, 512]) {
  await sharp(svg).resize(size, size).png().toFile(new URL(`../public/icons/icon-${size}.png`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
}
// Maskable: icon on a full-bleed background with safe-zone padding.
const pad = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#070b14"/></svg>`);
const inner = await sharp(svg).resize(400, 400).png().toBuffer();
await sharp(pad).composite([{ input: inner, left: 56, top: 56 }]).png().toFile(new URL('../public/icons/maskable-512.png', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
console.log('icons written');
