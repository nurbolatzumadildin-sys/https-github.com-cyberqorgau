import { BinaryBitmap, DecodeHintType, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from "@zxing/library";
import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { classifyQrContent } from "@/lib/qrContent";

/** Генерирует QR-код (qrcode) и распознаёт его ZXing — тот же декодер, что в браузере. */
function roundTrip(text: string): string {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const scale = 6;
  const margin = 4;
  const size = (n + margin * 2) * scale;
  const lum = new Uint8ClampedArray(size * size).fill(255);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.modules.get(y, x))
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) lum[((y + margin) * scale + dy) * size + (x + margin) * scale + dx] = 0;
  const source = new RGBLuminanceSource(lum, size, size);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  const hints = new Map([[DecodeHintType.TRY_HARDER, true]]);
  return new QRCodeReader().decode(bitmap, hints).getText();
}

describe("QR: распознавание и классификация", () => {
  it("QR-код с URL → распознан и передаётся в URL Scanner", () => {
    const text = roundTrip("https://parking-pay.example/kz?id=42");
    expect(text).toBe("https://parking-pay.example/kz?id=42");
    const c = classifyQrContent(text);
    expect(c.type).toBe("url");
    expect(c.url).toBe("https://parking-pay.example/kz?id=42");
  });

  it("QR-код с обычным текстом → показывается как текст, не как ссылка", () => {
    const text = roundTrip("Сәлем! Кабинет 214, 2 этаж");
    expect(text).toBe("Сәлем! Кабинет 214, 2 этаж");
    expect(classifyQrContent(text)).toEqual({ type: "text", text });
  });

  it("адрес без схемы (www.)", () => {
    expect(classifyQrContent("www.example.kz/menu").type).toBe("url");
  });

  it("Wi-Fi: распознаётся сеть, пароль не нужен для отображения", () => {
    const c = classifyQrContent(String.raw`WIFI:T:WPA;S:Cafe\;Free;P:secret123;;`);
    expect(c.type).toBe("wifi");
    expect(c.ssid).toBe("Cafe;Free");
  });

  it.each([
    ["mailto:info@example.kz", "email"],
    ["tel:+77001234567", "phone"],
    ["SMSTO:+77001234567:hello", "sms"],
    ["geo:43.238,76.945", "geo"],
    ["BEGIN:VCARD\nFN:Test\nEND:VCARD", "contact"],
    ["ST00012|Name=ТОО|PersonalAcc=123", "payment"],
    ["market://details?id=com.example", "app"],
    ["javascript:alert(1)", "text"],
    ["просто текст без ссылки", "text"],
  ])("%j → %s", (raw, type) => {
    expect(classifyQrContent(raw).type).toBe(type);
  });
});
