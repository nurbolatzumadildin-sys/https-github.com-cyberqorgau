/**
 * Классификация содержимого QR-кода. Ничего не открывает — только определяет тип.
 */
import { validateUrl } from "@/services/urlValidationService";

export type QrContentType = "url" | "text" | "wifi" | "email" | "phone" | "sms" | "geo" | "contact" | "payment" | "app";

export interface QrContent {
  type: QrContentType;
  text: string;
  /** Нормализованный адрес — только для type === "url". */
  url?: string;
  ssid?: string;
}

const MAX_QR_TEXT = 4096;
const BARE_DOMAIN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)*\.[a-z]{2,24}(?::\d{2,5})?(?:[/?#]\S*)?$/i;

function unescapeWifi(v: string): string {
  return v.replace(/\\([\;,:"])/g, "$1");
}

export function classifyQrContent(raw: string): QrContent {
  const text = (raw ?? "").slice(0, MAX_QR_TEXT);
  const t = text.trim();
  const lower = t.toLowerCase();

  if (lower.startsWith("wifi:")) {
    const m = /(?:^|;)S:((?:\\.|[^;])*)/i.exec(t.slice(5));
    return { type: "wifi", text, ssid: m ? unescapeWifi(m[1]) : "" };
  }
  if (lower.startsWith("mailto:") || lower.startsWith("matmsg:")) return { type: "email", text };
  if (lower.startsWith("tel:")) return { type: "phone", text };
  if (lower.startsWith("smsto:") || lower.startsWith("sms:") || lower.startsWith("mmsto:")) return { type: "sms", text };
  if (lower.startsWith("geo:")) return { type: "geo", text };
  if (lower.startsWith("begin:vcard") || lower.startsWith("mecard:")) return { type: "contact", text };
  if (/^(bitcoin|ethereum|litecoin|bitcoincash|monero):/i.test(t) || /^ST0001[12]\|/.test(t)) return { type: "payment", text };
  if (/^(market|intent|itms-apps|itms-services):/i.test(t)) return { type: "app", text };

  const looksLikeUrl = /^https?:\/\//i.test(t) || /^www\./i.test(t) || (!/\s/.test(t) && BARE_DOMAIN.test(t));
  if (looksLikeUrl) {
    const v = validateUrl(t);
    if (v.ok) return { type: "url", text, url: t };
  }
  return { type: "text", text };
}
