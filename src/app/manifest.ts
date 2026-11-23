import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CyberQorgau — Ақылды киберқорғау жүйесі",
    short_name: "CyberQorgau",
    description: "Сілтемелер мен QR-кодтарды тексеру · Проверка ссылок и QR-кодов на фишинг и вредоносное ПО",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#071426",
    theme_color: "#071426",
    lang: "kk",
    dir: "ltr",
    categories: ["security", "education", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Сілтемені тексеру / Проверить ссылку", short_name: "Check", url: "/check", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "QR-кодты сканерлеу / Сканировать QR", short_name: "QR", url: "/qr", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
