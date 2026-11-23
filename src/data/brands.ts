/**
 * Бренды, которые чаще всего подделывают в фишинге (Казахстан, СНГ, мир).
 * domains — официальные регистрируемые домены (поддомены тоже считаются официальными).
 * labels  — «основные метки» для поиска опечаток и гомографов (kaspi → kaspi.kz).
 * keywords — токены для поиска упоминания бренда в чужом домене/поддомене.
 *   Длина ≥ 6 — поиск подстроки; 5 — начало/конец токена; ≤ 4 — точное совпадение токена.
 * exclude — легитимные слова, содержащие ключевое слово (pineapple ≠ Apple).
 */
export interface Brand {
  id: string;
  name: string;
  domains: string[];
  labels: string[];
  keywords: string[];
  exclude?: string[];
  /** Бренд легитимно использует национальные зоны: google.fr, amazon.co.jp. */
  anyCcTld?: boolean;
}

export const BRANDS: Brand[] = [
  // ── Казахстан ────────────────────────────────────────────────────────────
  { id: "kaspi", name: "Kaspi.kz", domains: ["kaspi.kz"], labels: ["kaspi"], keywords: ["kaspi"] },
  {
    id: "halyk",
    name: "Halyk Bank",
    domains: ["halykbank.kz", "homebank.kz", "halyk.kz", "onlinebank.kz"],
    labels: ["halykbank", "homebank"],
    keywords: ["halyk", "homebank"],
  },
  { id: "egov", name: "eGov.kz", domains: ["egov.kz", "gov.kz"], labels: ["egov"], keywords: ["egov"] },
  { id: "jusan", name: "Jusan Bank", domains: ["jusan.kz"], labels: ["jusan"], keywords: ["jusan"] },
  { id: "forte", name: "ForteBank", domains: ["forte.kz", "fortebank.com"], labels: ["fortebank"], keywords: ["fortebank"] },
  { id: "bcc", name: "Bank CenterCredit", domains: ["bcc.kz"], labels: [], keywords: ["bcc"] },
  { id: "freedom", name: "Freedom Bank", domains: ["bankffin.kz", "ffin.kz", "freedombank.kz"], labels: ["bankffin"], keywords: ["bankffin", "freedombank"] },
  { id: "bereke", name: "Bereke Bank", domains: ["berekebank.kz"], labels: ["berekebank"], keywords: ["bereke"] },
  { id: "kazpost", name: "Казпочта", domains: ["post.kz", "kazpost.kz"], labels: ["kazpost"], keywords: ["kazpost"] },
  { id: "kolesa", name: "Kolesa.kz", domains: ["kolesa.kz"], labels: ["kolesa"], keywords: ["kolesa"] },
  { id: "krisha", name: "Krisha.kz", domains: ["krisha.kz"], labels: ["krisha"], keywords: ["krisha"] },
  { id: "olx", anyCcTld: true, name: "OLX", domains: ["olx.kz", "olx.ua", "olx.uz", "olx.pl", "olx.com"], labels: [], keywords: ["olx"] },
  { id: "beeline", anyCcTld: true, name: "Beeline", domains: ["beeline.kz", "beeline.ru", "beeline.uz"], labels: ["beeline"], keywords: ["beeline"] },
  { id: "kcell", name: "Kcell / Activ", domains: ["kcell.kz", "activ.kz"], labels: ["kcell"], keywords: ["kcell"] },
  { id: "enbek", name: "Enbek.kz", domains: ["enbek.kz"], labels: ["enbek"], keywords: ["enbek"] },
  { id: "airastana", name: "Air Astana", domains: ["airastana.com"], labels: ["airastana"], keywords: ["airastana"] },
  // ── СНГ ──────────────────────────────────────────────────────────────────
  { id: "gosuslugi", name: "Госуслуги", domains: ["gosuslugi.ru"], labels: ["gosuslugi"], keywords: ["gosuslug"] },
  { id: "sber", name: "Сбербанк", domains: ["sberbank.ru", "sberbank.com", "sber.ru", "sberbank.kz"], labels: ["sberbank"], keywords: ["sberbank"] },
  { id: "tinkoff", name: "Т-Банк", domains: ["tinkoff.ru", "tbank.ru"], labels: ["tinkoff"], keywords: ["tinkoff"] },
  {
    id: "wildberries",
    anyCcTld: true,
    name: "Wildberries",
    domains: ["wildberries.ru", "wildberries.kz", "wb.ru", "wbstatic.net"],
    labels: ["wildberries"],
    keywords: ["wildberries", "wildberies"],
  },
  { id: "ozon", anyCcTld: true, name: "Ozon", domains: ["ozon.ru", "ozon.kz"], labels: [], keywords: ["ozon"] },
  { id: "yandex", anyCcTld: true, name: "Яндекс", domains: ["yandex.ru", "yandex.kz", "yandex.com", "ya.ru", "yandex.net"], labels: ["yandex"], keywords: ["yandex"] },
  { id: "mailru", name: "Mail.ru", domains: ["mail.ru"], labels: [], keywords: ["mailru"] },
  { id: "vk", name: "VK", domains: ["vk.com", "vk.ru", "vkontakte.ru", "userapi.com", "vk.me"], labels: ["vkontakte"], keywords: ["vkontakte"] },
  // ── Мир ──────────────────────────────────────────────────────────────────
  {
    id: "google",
    anyCcTld: true,
    name: "Google",
    domains: [
      "google.com", "google.kz", "google.ru", "gmail.com", "youtube.com", "youtu.be", "googleapis.com",
      "googleusercontent.com", "gstatic.com", "googlevideo.com", "withgoogle.com", "forms.gle", "goo.gl", "g.co",
      "googleblog.com", "google.co.uk", "google.de", "googledrive.com",
    ],
    labels: ["google", "gmail", "youtube"],
    keywords: ["google", "gmail", "youtube"],
  },
  {
    id: "apple",
    anyCcTld: true,
    name: "Apple",
    domains: ["apple.com", "icloud.com", "me.com", "apple.news", "itunes.com", "mzstatic.com"],
    labels: ["apple", "icloud"],
    keywords: ["apple", "icloud", "appleid"],
    exclude: ["pineapple", "snapple", "applebees"],
  },
  {
    id: "microsoft",
    anyCcTld: true,
    name: "Microsoft",
    domains: [
      "microsoft.com", "live.com", "outlook.com", "office.com", "microsoftonline.com", "microsoft365.com", "msn.com",
      "office365.com", "windows.com", "azure.com", "sharepoint.com", "onedrive.com", "skype.com", "aka.ms", "bing.com",
      "xbox.com", "hotmail.com",
    ],
    labels: ["microsoft", "outlook", "office365", "onedrive", "hotmail"],
    keywords: ["microsoft", "office365", "outlook", "onedrive", "hotmail", "microsoftonline"],
  },
  { id: "paypal", anyCcTld: true, name: "PayPal", domains: ["paypal.com", "paypal.me", "paypalobjects.com"], labels: ["paypal"], keywords: ["paypal"] },
  { id: "amazon", anyCcTld: true, name: "Amazon", domains: ["amazon.com", "amazon.de", "amazon.co.uk", "amazon.com.tr", "amzn.to", "amazonaws.com", "media-amazon.com"], labels: ["amazon"], keywords: ["amazon"] },
  { id: "netflix", anyCcTld: true, name: "Netflix", domains: ["netflix.com", "nflxext.com"], labels: ["netflix"], keywords: ["netflix"] },
  {
    id: "facebook",
    anyCcTld: true,
    name: "Facebook / Meta",
    domains: ["facebook.com", "fb.com", "fb.me", "meta.com", "messenger.com", "fbcdn.net", "m.me"],
    labels: ["facebook"],
    keywords: ["facebook"],
  },
  { id: "instagram", anyCcTld: true, name: "Instagram", domains: ["instagram.com", "cdninstagram.com", "ig.me"], labels: ["instagram"], keywords: ["instagram", "instagramm"] },
  { id: "whatsapp", name: "WhatsApp", domains: ["whatsapp.com", "whatsapp.net", "wa.me"], labels: ["whatsapp"], keywords: ["whatsapp", "whatsap"] },
  { id: "telegram", name: "Telegram", domains: ["telegram.org", "t.me", "telegram.me", "telegra.ph", "telesco.pe"], labels: ["telegram"], keywords: ["telegram", "telegramm"] },
  { id: "tiktok", name: "TikTok", domains: ["tiktok.com", "tiktokcdn.com", "tiktokv.com"], labels: ["tiktok"], keywords: ["tiktok"] },
  { id: "steam", name: "Steam", domains: ["steampowered.com", "steamcommunity.com", "steamstatic.com", "steam.tv"], labels: ["steampowered", "steamcommunity"], keywords: ["steamcommunity", "steampowered", "steamcommunlty"] },
  { id: "binance", name: "Binance", domains: ["binance.com", "binance.me", "bnbstatic.com"], labels: ["binance"], keywords: ["binance"] },
  { id: "linkedin", name: "LinkedIn", domains: ["linkedin.com", "lnkd.in", "licdn.com"], labels: ["linkedin"], keywords: ["linkedin"] },
  { id: "dhl", anyCcTld: true, name: "DHL", domains: ["dhl.com", "dhl.de", "dhl.kz"], labels: [], keywords: ["dhl"] },
];
