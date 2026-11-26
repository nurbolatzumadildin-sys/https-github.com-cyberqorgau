// Генерация PNG-иконок PWA/Android из SVG (Playwright + Chromium).
// Запуск: npm run icons
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const svg = (pad, radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
  <linearGradient id="g" x1="60" y1="20" x2="460" y2="492" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#18E07A"/><stop offset=".5" stop-color="#20D6CF"/><stop offset="1" stop-color="#2F8CFF"/>
  </linearGradient>
  <radialGradient id="bg" cx="30%" cy="15%" r="95%">
    <stop offset="0" stop-color="#123b4a"/><stop offset=".55" stop-color="#0b1d33"/><stop offset="1" stop-color="#071426"/>
  </radialGradient>
</defs>
<rect width="512" height="512" rx="${radius}" fill="url(#bg)"/>
<g transform="translate(${pad} ${pad}) scale(${(512 - pad * 2) / 512})">
  <path d="M256 70 404 124v108c0 94-61 162-148 193-87-31-148-99-148-193V124z" fill="url(#g)" fill-opacity=".16" stroke="url(#g)" stroke-width="22" stroke-linejoin="round"/>
  <circle cx="248" cy="238" r="64" fill="none" stroke="url(#g)" stroke-width="27"/>
  <path d="m286 278 40 40" stroke="url(#g)" stroke-width="30" stroke-linecap="round"/>
</g>
</svg>`;

const targets = [
  { file: "public/icons/icon-192.png", size: 192, pad: 36, radius: 112 },
  { file: "public/icons/icon-512.png", size: 512, pad: 36, radius: 112 },
  { file: "public/icons/icon-maskable-512.png", size: 512, pad: 92, radius: 0 },
  { file: "public/icons/apple-touch-icon.png", size: 180, pad: 40, radius: 0 },
  { file: "resources/icon.png", size: 1024, pad: 36, radius: 0 },
  { file: "resources/icon-foreground.png", size: 1024, pad: 150, radius: 0, transparent: true },
];

// Иконки лаунчера Android (если проект android/ уже создан командой `npx cap add android`)
import { existsSync } from "node:fs";
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
if (existsSync("android/app/src/main/res")) {
  for (const [dpi, k] of Object.entries(DENSITIES)) {
    const dir = `android/app/src/main/res/mipmap-${dpi}`;
    targets.push({ file: `${dir}/ic_launcher.png`, size: Math.round(48 * k), pad: 30, radius: 96 });
    targets.push({ file: `${dir}/ic_launcher_round.png`, size: Math.round(48 * k), pad: 56, radius: 256 });
    // Адаптивная иконка: 108dp, «безопасная зона» 66dp в центре
    targets.push({ file: `${dir}/ic_launcher_foreground.png`, size: Math.round(108 * k), pad: 120, radius: 0, transparent: true });
  }
}

// Иконки настольного приложения (Electron): PNG 512 и многоразмерный ICO для Windows
mkdirSync("desktop/build", { recursive: true });
targets.push({ file: "desktop/build/icon.png", size: 512, pad: 36, radius: 112 });
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

mkdirSync("public/icons", { recursive: true });
mkdirSync("resources", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  let markup = svg(t.pad, t.radius);
  if (t.transparent) markup = markup.replace(/<rect[^>]*\/>/, "");
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup.replace("<svg ", `<svg width="${t.size}" height="${t.size}" `)}</body></html>`);
  await page.screenshot({ path: t.file, omitBackground: true, clip: { x: 0, y: 0, width: t.size, height: t.size } });
  console.log("✓", t.file);
}
// ICO-контейнер с PNG-изображениями (поддерживается Windows Vista и новее)
const icoImages = [];
for (const size of ICO_SIZES) {
  await page.setViewportSize({ width: size, height: size });
  const markup = svg(size <= 32 ? 16 : 36, size <= 32 ? 96 : 112).replace("<svg ", `<svg width="${size}" height="${size}" `);
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
  icoImages.push({ size, png: await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }) });
}
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(icoImages.length, 4);
let offset = 6 + 16 * icoImages.length;
const dir = icoImages.map(({ size, png }) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(size >= 256 ? 0 : size, 0);
  e.writeUInt8(size >= 256 ? 0 : size, 1);
  e.writeUInt8(0, 2);
  e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(png.length, 8);
  e.writeUInt32LE(offset, 12);
  offset += png.length;
  return e;
});
writeFileSync("desktop/build/icon.ico", Buffer.concat([header, ...dir, ...icoImages.map((i) => i.png)]));
console.log("✓ desktop/build/icon.ico", ICO_SIZES.join(","));
await browser.close();
