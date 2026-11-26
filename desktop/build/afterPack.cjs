"use strict";
// Прописывает в CyberQorgau.exe иконку и сведения о версии (ProductName, FileDescription…).
// Использует resedit (чистый JavaScript), поэтому сборка под Windows работает и на Linux/macOS без Wine.
const fs = require("node:fs");
const path = require("node:path");

/** Каталог resources внутри собранного приложения для каждой платформы. */
function resourcesDir(context) {
  if (context.electronPlatformName === "darwin") {
    return path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents", "Resources");
  }
  return path.join(context.appOutDir, "resources");
}

exports.default = async function afterPack(context) {
  // 1) node_modules встроенного сервера Next.js (electron-builder их не копирует)
  const src = path.resolve(__dirname, "..", "..", ".next", "standalone", "node_modules");
  const dst = path.join(resourcesDir(context), "server", "node_modules");
  if (!fs.existsSync(src)) throw new Error(`Нет ${src} — сначала выполните npm run desktop:prepare`);
  fs.rmSync(dst, { recursive: true, force: true });
  fs.cpSync(src, dst, { recursive: true, dereference: true });
  console.log(`  • afterPack: node_modules сервера скопированы (${path.relative(context.appOutDir, dst)})`);

  // 2) Иконка и сведения о версии .exe
  if (context.electronPlatformName !== "win32") return;
  const ResEdit = await import("resedit");
  const productFilename = context.packager.appInfo.productFilename;
  const version = context.packager.appInfo.version;
  const exePath = path.join(context.appOutDir, `${productFilename}.exe`);
  const icoPath = path.join(__dirname, "icon.ico");

  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);

  // Иконка: заменяем существующую группу иконок Electron
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const target = groups[0] ?? { id: 1, lang: 1033 };
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, target.id, target.lang, ico.icons.map((i) => i.data));

  // Сведения о версии
  const [a, b, c] = version.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const infos = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  const vi = infos[0] ?? ResEdit.Resource.VersionInfo.createEmpty();
  vi.setFileVersion(a, b, c, 0, 1033);
  vi.setProductVersion(a, b, c, 0, 1033);
  const strings = {
    ProductName: "CyberQorgau",
    FileDescription: "CyberQorgau — интеллектуальная система киберзащиты",
    CompanyName: "CyberQorgau",
    LegalCopyright: "© 2026 CyberQorgau",
    OriginalFilename: `${productFilename}.exe`,
    InternalName: productFilename,
    FileVersion: version,
    ProductVersion: version,
  };
  const langs = vi.getAllLanguagesForStringValues();
  for (const l of langs.length ? langs : [{ lang: 1033, codepage: 1200 }]) vi.setStringValues(l, strings);
  vi.outputToResourceEntries(res.entries);

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log(`  • afterPack: иконка и сведения о версии записаны в ${path.basename(exePath)}`);
};
