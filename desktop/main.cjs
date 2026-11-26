"use strict";
/**
 * CyberQorgau Desktop — главный процесс Electron.
 *
 * Приложение запускает встроенный сервер Next.js (standalone) на 127.0.0.1 и
 * открывает его в окне. Проверка ссылок, API-ключи и история остаются на этом
 * компьютере. Ключи хранятся в зашифрованном виде (safeStorage: DPAPI на Windows,
 * Keychain на macOS, libsecret на Linux).
 */
const { app, BrowserWindow, Menu, dialog, ipcMain, safeStorage, session, shell } = require("electron");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const HOST = "127.0.0.1";
// Фиксированный порт: от него зависит origin, а значит — сохранность истории и настроек
// в localStorage между запусками. Остальные порты — запасные.
const PORTS = [47321, 47322, 47323, 47324, 47325];
const SECRET_FIELDS = ["GOOGLE_WEB_RISK_API_KEY", "URLHAUS_AUTH_KEY", "VIRUSTOTAL_API_KEY", "SUPABASE_SERVICE_ROLE_KEY"];
const PLAIN_FIELDS = ["VIRUSTOTAL_ENABLED", "VIRUSTOTAL_LICENSE_CONFIRMED", "VIRUSTOTAL_ALLOW_SUBMIT", "SUPABASE_URL"];
const PASS_ENV = [
  "PATH", "Path", "SystemRoot", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
  "LANG", "LC_ALL", "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "https_proxy", "http_proxy", "no_proxy", "NODE_EXTRA_CA_CERTS",
];

let serverProc = null;
let port = null;
let mainWindow = null;
let settingsWindow = null;
let quitting = false;
let restarting = false;

const kk = () => app.getLocale().toLowerCase().startsWith("kk");
const T = (ru, kz) => (kk() ? kz : ru);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
}

// ── Конфигурация и шифрование ключей ───────────────────────────────────────
const configPath = () => path.join(app.getPath("userData"), "config.json");
const logPath = () => path.join(app.getPath("userData"), "logs", "server.log");

function readConfig() {
  try {
    const c = JSON.parse(fs.readFileSync(configPath(), "utf8"));
    return c && typeof c === "object" ? c : {};
  } catch {
    return {};
  }
}

function writeConfig(cfg) {
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

function encrypt(value) {
  if (!value) return "";
  if (safeStorage.isEncryptionAvailable()) return `enc:${safeStorage.encryptString(value).toString("base64")}`;
  // Без системного хранилища ключей (редкие Linux-конфигурации) — только обфускация.
  return `b64:${Buffer.from(value, "utf8").toString("base64")}`;
}

function decrypt(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    if (value.startsWith("enc:")) return safeStorage.decryptString(Buffer.from(value.slice(4), "base64"));
    if (value.startsWith("b64:")) return Buffer.from(value.slice(4), "base64").toString("utf8");
  } catch {
    /* ключ зашифрован другим пользователем ОС или повреждён */
  }
  return "";
}

function loadConfigWithSalt() {
  const cfg = readConfig();
  if (typeof cfg.RATE_LIMIT_SALT !== "string" || cfg.RATE_LIMIT_SALT.length < 32) {
    cfg.RATE_LIMIT_SALT = crypto.randomBytes(24).toString("hex");
    writeConfig(cfg);
  }
  return cfg;
}

// ── Встроенный сервер ──────────────────────────────────────────────────────
const serverDir = () => (app.isPackaged ? path.join(process.resourcesPath, "server") : path.resolve(__dirname, "..", ".next", "standalone"));
const appOrigin = () => `http://${HOST}:${port}`;

function serverEnv() {
  const cfg = loadConfigWithSalt();
  const env = {
    ELECTRON_RUN_AS_NODE: "1",
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    HOSTNAME: HOST,
    PORT: String(port),
    CQ_DESKTOP: "1",
    API_REQUIRE_ORIGIN: "true",
    RATE_LIMIT_SALT: cfg.RATE_LIMIT_SALT,
    // Кэш открытой базы фишинговых доменов (обновляется сервером раз в 6 часов)
    CQ_DATA_DIR: path.join(app.getPath("userData"), "feeds"),
  };
  for (const k of PASS_ENV) if (process.env[k]) env[k] = process.env[k];
  if (env.HTTPS_PROXY || env.https_proxy) env.NODE_USE_ENV_PROXY = "1";
  for (const k of SECRET_FIELDS) {
    const v = decrypt(cfg[k]);
    if (v) env[k] = v;
  }
  for (const k of PLAIN_FIELDS) if (typeof cfg[k] === "string" && cfg[k]) env[k] = cfg[k];
  return env;
}

function isPortFree(p) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(p, HOST);
  });
}

function httpGetStatus(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 2000 }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", () => resolve(0));
    req.on("timeout", () => {
      req.destroy();
      resolve(0);
    });
  });
}

async function waitForServer(timeoutMs = 45_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!serverProc) throw new Error("server exited");
    if ((await httpGetStatus(`${appOrigin()}/api/sources`)) === 200) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server start timeout");
}

async function startServer() {
  if (port === null) {
    for (const p of PORTS) {
      if (await isPortFree(p)) {
        port = p;
        break;
      }
    }
    if (port === null) throw new Error("no free port");
  } else {
    for (let i = 0; i < 40 && !(await isPortFree(port)); i++) await new Promise((r) => setTimeout(r, 150));
  }
  const entry = path.join(serverDir(), "server.js");
  if (!fs.existsSync(entry)) throw new Error(`server.js not found: ${entry}`);
  fs.mkdirSync(path.dirname(logPath()), { recursive: true });
  const log = fs.createWriteStream(logPath(), { flags: "a" });
  log.write(`\n=== ${new Date().toISOString()} start on ${HOST}:${port}\n`);
  serverProc = spawn(process.execPath, [entry], {
    cwd: serverDir(),
    env: serverEnv(),
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  serverProc.stdout.pipe(log);
  serverProc.stderr.pipe(log);
  serverProc.on("exit", (code) => {
    serverProc = null;
    if (!quitting && !restarting) {
      dialog.showErrorBox("CyberQorgau", T(`Встроенный сервер остановился (код ${code}). Журнал: ${logPath()}`, `Ішкі сервер тоқтады (код ${code}). Журнал: ${logPath()}`));
    }
  });
  await waitForServer();
}

function stopServer() {
  return new Promise((resolve) => {
    if (!serverProc) return resolve();
    const proc = serverProc;
    const timer = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {
        /* уже завершён */
      }
    }, 3000);
    proc.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    proc.kill();
  });
}

async function restartServer() {
  restarting = true;
  try {
    await stopServer();
    await startServer();
  } finally {
    restarting = false;
  }
  mainWindow?.webContents.reloadIgnoringCache();
}

// ── Безопасность окон ──────────────────────────────────────────────────────
function isAppUrl(u) {
  try {
    return port !== null && new URL(u).origin === appOrigin();
  } catch {
    return false;
  }
}

function openExternalSafe(u) {
  try {
    const url = new URL(u);
    // Наружу открываются только https-ссылки (отчёты источников, справка).
    // Проверяемые адреса в интерфейсе никогда не являются ссылками.
    if (url.protocol === "https:") shell.openExternal(url.href);
  } catch {
    /* некорректный адрес — игнорируем */
  }
}

app.on("web-contents-created", (_e, contents) => {
  contents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      openExternalSafe(url);
    }
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: "deny" };
  });
});

function setupPermissions() {
  const ses = session.defaultSession;
  const allowed = new Set(["media", "clipboard-read", "clipboard-sanitized-write"]);
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const fromApp = isAppUrl(details.requestingUrl || wc.getURL());
    if (!fromApp || !allowed.has(permission)) return callback(false);
    // Только камера (для QR-сканера), без микрофона.
    if (permission === "media") return callback((details.mediaTypes || []).every((t) => t === "video"));
    callback(true);
  });
  ses.setPermissionCheckHandler((_wc, permission, requestingOrigin) => allowed.has(permission) && requestingOrigin === appOrigin());
}

// ── Окна ───────────────────────────────────────────────────────────────────
const ICON = path.join(__dirname, "build", "icon.png");

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 380,
    minHeight: 560,
    show: false,
    backgroundColor: "#071426",
    title: "CyberQorgau",
    icon: ICON,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, "preload-main.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: false,
    },
  });
  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.loadFile(path.join(__dirname, "splash.html"));
}

function openSettings() {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 620,
    height: 760,
    minWidth: 420,
    parent: mainWindow ?? undefined,
    modal: Boolean(mainWindow),
    show: false,
    backgroundColor: "#071426",
    title: T("Настройки API-ключей", "API кілттерінің баптаулары"),
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload-settings.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  settingsWindow.setMenu(null);
  settingsWindow.once("ready-to-show", () => settingsWindow?.show());
  settingsWindow.on("closed", () => {
    settingsWindow = null;
  });
  settingsWindow.loadFile(path.join(__dirname, "settings.html"), { query: { lang: kk() ? "kk" : "ru" } });
}

// ── IPC ────────────────────────────────────────────────────────────────────
/** Запрос пришёл именно из окна настроек (локальный файл settings.html). */
function fromSettings(event) {
  const url = (event.senderFrame?.url ?? "").split(/[?#]/)[0];
  const expected = pathToFileURL(path.join(__dirname, "settings.html")).href;
  return process.platform === "win32" ? url.toLowerCase() === expected.toLowerCase() : url === expected;
}

ipcMain.on("cq:open-settings", (event) => {
  if (isAppUrl(event.senderFrame?.url ?? "")) openSettings();
});

ipcMain.handle("cq:get-settings", (event) => {
  if (!fromSettings(event)) throw new Error("forbidden");
  const cfg = readConfig();
  return {
    secrets: Object.fromEntries(SECRET_FIELDS.map((k) => [k, Boolean(decrypt(cfg[k]))])),
    plain: Object.fromEntries(PLAIN_FIELDS.map((k) => [k, typeof cfg[k] === "string" ? cfg[k] : ""])),
    encrypted: safeStorage.isEncryptionAvailable(),
    dataPath: app.getPath("userData"),
    version: app.getVersion(),
  };
});

ipcMain.handle("cq:save-settings", async (event, payload) => {
  if (!fromSettings(event)) throw new Error("forbidden");
  if (!payload || typeof payload !== "object") throw new Error("bad payload");
  const cfg = loadConfigWithSalt();
  const secrets = payload.secrets && typeof payload.secrets === "object" ? payload.secrets : {};
  for (const k of SECRET_FIELDS) {
    const v = secrets[k];
    if (v === null || v === undefined) continue; // без изменений
    if (typeof v !== "string" || v.length > 512 || /[\r\n\0]/.test(v)) throw new Error(`invalid ${k}`);
    cfg[k] = v.trim() ? encrypt(v.trim()) : "";
  }
  const plain = payload.plain && typeof payload.plain === "object" ? payload.plain : {};
  for (const k of ["VIRUSTOTAL_ENABLED", "VIRUSTOTAL_LICENSE_CONFIRMED", "VIRUSTOTAL_ALLOW_SUBMIT"]) {
    if (k in plain) cfg[k] = plain[k] === "true" ? "true" : "false";
  }
  if ("SUPABASE_URL" in plain) {
    const u = String(plain.SUPABASE_URL || "").trim();
    if (u && !/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(u)) throw new Error("invalid SUPABASE_URL");
    cfg.SUPABASE_URL = u.replace(/\/+$/, "");
  }
  writeConfig(cfg);
  await restartServer();
  return { ok: true };
});

ipcMain.on("cq:close-settings", (event) => {
  if (fromSettings(event)) settingsWindow?.close();
});

// ── Меню ───────────────────────────────────────────────────────────────────
function buildMenu() {
  const template = [
    {
      label: "CyberQorgau",
      submenu: [
        { label: T("Настройки API-ключей…", "API кілттерінің баптаулары…"), accelerator: "CmdOrCtrl+,", click: openSettings },
        { label: T("Открыть папку данных", "Деректер қалтасын ашу"), click: () => shell.openPath(app.getPath("userData")) },
        { label: T("Перезапустить сервер", "Серверді қайта іске қосу"), click: () => restartServer().catch(showFatal) },
        { type: "separator" },
        { role: "quit", label: T("Выход", "Шығу") },
      ],
    },
    {
      label: T("Правка", "Түзету"),
      submenu: [
        { role: "undo", label: T("Отменить", "Болдырмау") },
        { role: "redo", label: T("Повторить", "Қайталау") },
        { type: "separator" },
        { role: "cut", label: T("Вырезать", "Қиып алу") },
        { role: "copy", label: T("Копировать", "Көшіру") },
        { role: "paste", label: T("Вставить", "Қою") },
        { role: "selectAll", label: T("Выделить всё", "Барлығын белгілеу") },
      ],
    },
    {
      label: T("Вид", "Көрініс"),
      submenu: [
        { role: "reload", label: T("Обновить", "Жаңарту") },
        { type: "separator" },
        { role: "zoomIn", label: T("Увеличить", "Үлкейту") },
        { role: "zoomOut", label: T("Уменьшить", "Кішірейту") },
        { role: "resetZoom", label: T("Исходный масштаб", "Бастапқы масштаб") },
        { type: "separator" },
        { role: "togglefullscreen", label: T("Во весь экран", "Толық экран") },
        ...(app.isPackaged ? [] : [{ role: "toggleDevTools" }]),
      ],
    },
    {
      label: T("Справка", "Анықтама"),
      submenu: [
        {
          label: T("О программе", "Бағдарлама туралы"),
          click: () =>
            dialog.showMessageBox({
              type: "info",
              title: "CyberQorgau",
              message: `CyberQorgau ${app.getVersion()}`,
              detail: T(
                "Интеллектуальная система киберзащиты.\nПроверка ссылок и QR-кодов на фишинг и вредоносное ПО.\n\nПомощь при мошенничестве: KZ-CERT — 1400, полиция — 102.",
                "Ақылды киберқорғау жүйесі.\nСілтемелер мен QR-кодтарды фишингке және зиянды бағдарламаға тексеру.\n\nАлаяқтыққа тап болсаңыз: KZ-CERT — 1400, полиция — 102.",
              ),
            }),
        },
        { label: T("Журнал сервера", "Сервер журналы"), click: () => shell.showItemInFolder(logPath()) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function showFatal(err) {
  dialog.showErrorBox(
    "CyberQorgau",
    T(`Не удалось запустить приложение: ${err?.message ?? err}\nЖурнал: ${logPath()}`, `Қосымшаны іске қосу мүмкін болмады: ${err?.message ?? err}\nЖурнал: ${logPath()}`),
  );
}

// ── Запуск ─────────────────────────────────────────────────────────────────
app.setAppUserModelId("kz.cyberqorgau.desktop");

app.whenReady().then(async () => {
  buildMenu();
  setupPermissions();
  createMainWindow();
  try {
    await startServer();
    await mainWindow?.loadURL(`${appOrigin()}/`);
  } catch (err) {
    showFatal(err);
    quitting = true;
    await stopServer();
    app.quit();
  }
});

app.on("window-all-closed", () => app.quit());

app.on("before-quit", () => {
  quitting = true;
  if (serverProc) {
    try {
      serverProc.kill();
    } catch {
      /* уже завершён */
    }
  }
});
