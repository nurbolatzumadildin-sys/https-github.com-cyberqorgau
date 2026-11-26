// Подготовка встроенного сервера для настольного приложения:
// 1) next build в режиме standalone (CQ_DESKTOP=1);
// 2) копирование public/ и .next/static в .next/standalone;
// 3) удаление .env* из сборки — ключи разработчика никогда не попадают в установщик.
import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const standalone = path.join(root, ".next", "standalone");

const build = spawnSync(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, CQ_DESKTOP: "1", NEXT_TELEMETRY_DISABLED: "1" },
});
if (build.status !== 0) process.exit(build.status ?? 1);
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("standalone/server.js не найден — проверьте output: 'standalone' в next.config.ts");
  process.exit(1);
}

cpSync(path.join(root, "public"), path.join(standalone, "public"), { recursive: true });
cpSync(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true });

// sharp (оптимизатор изображений Next.js) приложению не нужен — next/image не используется.
// Его нативные библиотеки (~46 МБ) собраны под ОС сборки и на Windows всё равно бесполезны.
for (const dir of ["sharp", "@img", "@emnapi"]) {
  rmSync(path.join(standalone, "node_modules", dir), { recursive: true, force: true });
}

for (const f of readdirSync(standalone)) {
  if (f.startsWith(".env")) {
    rmSync(path.join(standalone, f), { force: true });
    console.log("  удалён", f);
  }
}
console.log("✓ встроенный сервер готов:", path.relative(root, standalone));
