/** Справочные списки для эвристического анализа URL. Не являются «чёрными списками». */

/** Публичные сервисы сокращения ссылок: конечный адрес скрыт. */
export const SHORTENERS = new Set([
  "bit.ly", "bitly.com", "tinyurl.com", "t.co", "is.gd", "v.gd", "ow.ly", "buff.ly", "cutt.ly", "rb.gy",
  "shorturl.at", "tiny.cc", "clck.ru", "vk.cc", "u.to", "qps.ru", "t.ly", "s.id", "rebrand.ly", "bl.ink",
  "shorte.st", "adf.ly", "tiny.one", "shorturl.asia", "short.gy", "rotf.lol", "bit.do", "x.co", "lnkd.in",
  "surl.li", "goo.su", "inlnk.ru", "cli.re", "kurl.ru", "to.click", "urlz.fr", "2no.co", "gg.gg", "t2m.io",
  "ln.run", "l.wl.co", "qr.link", "qrco.de", "me-qr.com",
]);

/** Сокращатели, принадлежащие конкретному сервису и ведущие только на него. */
export const OFFICIAL_SHORTENERS: Record<string, string> = {
  "youtu.be": "YouTube",
  "goo.gl": "Google",
  "g.co": "Google",
  "forms.gle": "Google Forms",
  "amzn.to": "Amazon",
  "aka.ms": "Microsoft",
  "fb.me": "Facebook",
  "m.me": "Messenger",
  "wa.me": "WhatsApp",
  "t.me": "Telegram",
  "ig.me": "Instagram",
  "vk.me": "VK",
};

/**
 * Доменные зоны, которые по отчётам (Spamhaus, Interisle и др.) непропорционально
 * часто используются в фишинге/спаме. Это статистика, а не доказательство.
 */
export const SUSPICIOUS_TLDS = new Set([
  "zip", "mov", "xyz", "top", "click", "country", "gq", "tk", "ml", "cf", "ga", "work", "rest", "kim", "icu",
  "cam", "cyou", "buzz", "monster", "sbs", "cfd", "quest", "lol", "mom", "bond", "autos", "boats", "support",
  "live", "online", "site", "shop", "link", "life", "fun", "win", "bid", "loan", "date", "racing", "download",
  "stream", "accountant", "review", "party", "trade", "webcam", "men", "cricket", "science", "faith", "su",
]);

/**
 * Площадки бесплатного хостинга / туннелей / динамического DNS. Злоумышленники
 * быстро разворачивают на них фишинговые страницы. Легитимных сайтов там тоже много.
 */
export const SHARED_HOSTING_SUFFIXES = [
  "000webhostapp.com", "weebly.com", "wixsite.com", "square.site", "blogspot.com", "github.io", "gitlab.io",
  "netlify.app", "vercel.app", "pages.dev", "workers.dev", "web.app", "firebaseapp.com", "glitch.me",
  "repl.co", "replit.app", "replit.dev", "herokuapp.com", "onrender.com", "ngrok.io", "ngrok-free.app",
  "ngrok.app", "trycloudflare.com", "duckdns.org", "ddns.net", "no-ip.org", "hopto.org", "zapto.org",
  "ipfs.io", "dweb.link", "r2.dev", "azurewebsites.net", "web.core.windows.net", "storage.googleapis.com",
  "firebasestorage.googleapis.com", "s3.amazonaws.com", "translate.goog", "tilda.ws", "wordpress.com",
  "mystrikingly.com", "webflow.io", "framer.app", "surge.sh", "fly.dev", "railway.app", "codeanyway.com",
  "bubbleapps.io", "carrd.co", "jimdosite.com", "ucoz.net", "ucoz.ru", "narod.ru", "tiiny.site",
];

/** Внутренние/зарезервированные доменные зоны — внешним сервисам не передаются. */
export const INTERNAL_TLDS = new Set([
  "localhost", "local", "internal", "intranet", "lan", "home", "corp", "private", "localdomain",
]);

/** Ключевые слова, типичные для фишинговых адресов (EN/RU/KZ транслит). */
export const SUSPICIOUS_KEYWORDS = [
  "login", "signin", "logon", "verify", "verification", "secure", "security", "account", "update", "confirm",
  "banking", "wallet", "password", "unlock", "suspend", "suspended", "billing", "invoice", "payment", "refund",
  "bonus", "prize", "gift", "lottery", "airdrop", "recovery", "webscr", "authenticate", "validation", "reward",
  "giveaway", "claim", "kompensac", "kompensaci", "vyplata", "viplata", "posobie", "aktsiya", "akciya", "akcia",
  "priz", "vyigrysh", "tolem", "zhenimpaz", "blokirov", "podtverd", "vhod", "kirue", "kiru",
];

/** Параметры, в которых часто передают адрес для перенаправления. */
export const REDIRECT_PARAMS = new Set([
  "url", "u", "redirect", "redirect_uri", "redirect_url", "redirecturl", "redir", "next", "continue", "goto",
  "go", "dest", "destination", "return", "returnto", "return_to", "return_url", "returnurl", "target", "to",
  "link", "out", "r", "q", "back", "forward", "view", "away", "location", "jump", "ref_url", "rurl",
]);

/** Параметры, которые обычно содержат приватные данные (токены, пароли, коды). */
export const SENSITIVE_PARAMS = new Set([
  "token", "access_token", "id_token", "refresh_token", "auth", "authorization", "code", "password", "passwd",
  "pwd", "pass", "secret", "client_secret", "session", "sessionid", "session_id", "sid", "key", "api_key",
  "apikey", "signature", "sig", "otp", "pin", "ticket", "jwt", "bearer", "invite", "reset", "reset_token",
  "email", "mail", "phone", "tel", "iin", "bin", "card", "cvv", "x-amz-signature", "x-goog-signature", "hash",
]);

/** Расширения исполняемых файлов — прямая загрузка программы. */
export const EXECUTABLE_EXTENSIONS = new Set([
  "exe", "scr", "bat", "cmd", "msi", "msix", "appx", "ps1", "vbs", "vbe", "jse", "wsf", "hta", "jar", "apk",
  "xapk", "apks", "dmg", "pkg", "iso", "img", "lnk", "cpl", "reg", "dll", "pif", "run", "deb", "rpm",
]);

/** Архивы — могут содержать вредоносные программы. */
export const ARCHIVE_EXTENSIONS = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "cab", "ace", "arj"]);

/** «Безобидные» расширения, которые маскируют двойное расширение (document.pdf.exe). */
export const DECOY_EXTENSIONS = new Set(["pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png", "txt", "mp4", "mp3"]);
