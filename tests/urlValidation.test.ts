import { describe, expect, it } from "vitest";
import { prepareForThirdParty, validateUrl, type ParsedUrl } from "@/services/urlValidationService";

function ok(input: string): ParsedUrl {
  const r = validateUrl(input);
  if (!r.ok) throw new Error(`expected valid: ${input} → ${r.code}`);
  return r;
}

describe("urlValidationService — корректные URL", () => {
  it("принимает обычный HTTPS-адрес", () => {
    const p = ok("https://example.com/path?a=1");
    expect(p.scheme).toBe("https");
    expect(p.hostname).toBe("example.com");
    expect(p.domain).toBe("example.com");
    expect(p.schemeAdded).toBe(false);
  });

  it("добавляет схему, если её нет", () => {
    const p = ok("example.kz/login");
    expect(p.href).toBe("https://example.kz/login");
    expect(p.schemeAdded).toBe(true);
  });

  it("различает HTTP и HTTPS", () => {
    expect(ok("http://example.org").scheme).toBe("http");
    expect(ok("https://example.org").scheme).toBe("https");
  });

  it("выделяет регистрируемый домен и поддомен", () => {
    const p = ok("https://kaspi.kz.secure-login.example.top/a");
    expect(p.domain).toBe("example.top");
    expect(p.subdomain).toBe("kaspi.kz.secure-login");
  });

  it("находит адрес перенаправления в параметрах", () => {
    const p = ok("https://example.com/out?url=https%3A%2F%2Fevil.example%2Fpay");
    expect(p.redirectTargets[0]).toEqual({ param: "url", target: "https://evil.example/pay" });
  });

  it("находит адрес перенаправления, вложенный в путь", () => {
    const p = ok("https://example.com/redirect/https://other.example/x");
    expect(p.redirectTargets.some((r) => r.target.startsWith("https://other.example"))).toBe(true);
  });

  it("помечает приватные параметры (токены, email)", () => {
    const p = ok("https://example.com/reset?token=abc123&user=x&email=a%40b.kz");
    expect(p.sensitiveParams).toEqual(expect.arrayContaining(["token", "email"]));
  });
});

describe("urlValidationService — некорректные URL", () => {
  it.each([
    ["", "EMPTY"],
    ["   ", "EMPTY"],
    ["javascript:alert(1)", "UNSUPPORTED_SCHEME"],
    ["data:text/html,<script>alert(1)</script>", "UNSUPPORTED_SCHEME"],
    ["ftp://example.com/file", "UNSUPPORTED_SCHEME"],
    ["file:///etc/passwd", "UNSUPPORTED_SCHEME"],
    ["mailto:user@example.com", "UNSUPPORTED_SCHEME"],
    ["hello", "INVALID_HOST"],
    ["https://exa mple.com", "INVALID_URL"],
    ["http://", "INVALID_URL"],
    ["https://example.com/\u0000", "CONTROL_CHARS"],
    ["https://example.com/‮", "CONTROL_CHARS"],
  ])("%j → %s", (input, code) => {
    const r = validateUrl(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe(code);
  });

  it("отклоняет слишком длинный адрес", () => {
    const r = validateUrl(`https://example.com/${"a".repeat(3000)}`);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("TOO_LONG");
  });
});

describe("urlValidationService — IP вместо домена и SSRF-защита", () => {
  it("распознаёт IPv4", () => {
    const p = ok("http://203.0.114.10/login");
    expect(p.isIp).toBe(true);
    expect(p.ipVersion).toBe(4);
    expect(p.isPrivate).toBe(false);
  });

  it("распознаёт закодированный IP (десятичный / hex / octal)", () => {
    for (const raw of ["http://3232235777/", "http://0xC0A80101/", "http://0300.0250.01.01/"]) {
      const p = ok(raw);
      expect(p.hostname).toBe("192.168.1.1");
      expect(p.ipObfuscated).toBe(true);
      expect(p.isPrivate).toBe(true);
    }
  });

  it.each([
    ["http://127.0.0.1:8080/admin", "loopback"],
    ["http://10.0.0.5/", "private_ip"],
    ["http://172.20.1.1/", "private_ip"],
    ["http://192.168.0.1/", "private_ip"],
    ["http://169.254.169.254/latest/meta-data/", "link_local"],
    ["http://[::1]/", "loopback"],
    ["http://[fd00::1]/", "private_ip"],
    ["http://[::ffff:127.0.0.1]/", "loopback"],
    ["http://localhost:3000/", "localhost"],
    ["http://router.local/", "internal_tld"],
    ["http://intranet.corp/", "internal_tld"],
  ])("%s помечается как внутренний (%s)", (input, reason) => {
    const p = ok(input);
    expect(p.isPrivate).toBe(true);
    expect(p.privateReason).toBe(reason);
  });
});

describe("urlValidationService — Unicode-домены", () => {
  it("декодирует punycode в Unicode", () => {
    // «раураl.com», где первые буквы — кириллица
    const p = ok("https://раураl.com/");
    expect(p.hostname.startsWith("xn--")).toBe(true);
    expect(p.unicodeHostname).toBe("раураl.com");
  });

  it("поддерживает кириллические домены и зоны", () => {
    const p = ok("https://пример.рф/");
    expect(p.hostname).toBe("xn--e1afmkfd.xn--p1ai");
    expect(p.unicodeHostname).toBe("пример.рф");
  });
});

describe("prepareForThirdParty — приватность", () => {
  it("всегда удаляет #фрагмент и логин/пароль", () => {
    const p = ok("https://user:secret@example.com/a?x=1#access_token=abc");
    const prep = prepareForThirdParty(p, false);
    expect(prep.url).toBe("https://example.com/a?x=1");
    expect(prep.fragmentStripped).toBe(true);
    expect(prep.credentialsStripped).toBe(true);
    expect(prep.queryStripped).toBe(false);
  });

  it("удаляет параметры запроса по выбору пользователя", () => {
    const p = ok("https://example.com/reset?token=abc");
    expect(prepareForThirdParty(p, true).url).toBe("https://example.com/reset");
  });
});
