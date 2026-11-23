import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Android-оболочка CyberQorgau.
 *
 * Приложение использует серверные Route Handlers (ключи API хранятся только на
 * сервере), поэтому Android-оболочка открывает опубликованный адрес (Vercel),
 * а не статическую копию. Адрес задаётся переменной CAP_SERVER_URL при `cap sync`.
 * Папка capacitor-shell — запасная страница, если адрес недоступен.
 */
const serverUrl = process.env.CAP_SERVER_URL || "https://cyberqorgau.vercel.app";
const host = new URL(serverUrl).host;

const config: CapacitorConfig = {
  appId: "kz.cyberqorgau.app",
  appName: "CyberQorgau",
  webDir: "capacitor-shell",
  server: {
    url: serverUrl,
    androidScheme: "https",
    cleartext: false,
    // Внутри WebView открывается только сам CyberQorgau; остальные адреса — во внешнем браузере.
    allowNavigation: [host],
    errorPath: "index.html",
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: "#071426",
  },
};

export default config;
