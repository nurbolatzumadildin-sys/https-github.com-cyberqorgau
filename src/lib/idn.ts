/**
 * Работа с интернационализированными доменами (IDN): декодирование punycode
 * (RFC 3492) и «скелет» строки для поиска гомографов (Unicode-двойников).
 * Чистый TypeScript — работает и в браузере, и на сервере.
 */

const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;

function adapt(delta: number, numPoints: number, firstTime: boolean): number {
  let d = firstTime ? Math.floor(delta / DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > ((BASE - T_MIN) * T_MAX) >> 1) {
    d = Math.floor(d / (BASE - T_MIN));
    k += BASE;
  }
  return Math.floor(k + ((BASE - T_MIN + 1) * d) / (d + SKEW));
}

function basicToDigit(cp: number): number {
  if (cp >= 0x30 && cp < 0x3a) return 26 + (cp - 0x30);
  if (cp >= 0x41 && cp < 0x5b) return cp - 0x41;
  if (cp >= 0x61 && cp < 0x7b) return cp - 0x61;
  return BASE;
}

/** Декодирует одну метку punycode без префикса xn--. Бросает ошибку на некорректном вводе. */
export function punycodeDecode(input: string): string {
  if (input.length > 63) throw new Error("label too long");
  const output: number[] = [];
  let n = INITIAL_N;
  let i = 0;
  let bias = INITIAL_BIAS;
  let basic = input.lastIndexOf("-");
  if (basic < 0) basic = 0;
  for (let j = 0; j < basic; j++) {
    const cp = input.charCodeAt(j);
    if (cp >= 0x80) throw new Error("not basic");
    output.push(cp);
  }
  for (let index = basic > 0 ? basic + 1 : 0; index < input.length; ) {
    const oldi = i;
    for (let w = 1, k = BASE; ; k += BASE) {
      if (index >= input.length) throw new Error("invalid input");
      const digit = basicToDigit(input.charCodeAt(index++));
      if (digit >= BASE) throw new Error("invalid digit");
      i += digit * w;
      const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
      if (digit < t) break;
      w *= BASE - t;
      if (w > 0x7fffffff) throw new Error("overflow");
    }
    const out = output.length + 1;
    bias = adapt(i - oldi, out, oldi === 0);
    n += Math.floor(i / out);
    i %= out;
    if (n > 0x10ffff) throw new Error("overflow");
    output.splice(i++, 0, n);
  }
  return String.fromCodePoint(...output);
}

/** Переводит ASCII-хост (с метками xn--) в Unicode. При ошибке возвращает исходную метку. */
export function hostnameToUnicode(hostname: string): string {
  return hostname
    .split(".")
    .map((label) => {
      if (!label.toLowerCase().startsWith("xn--")) return label;
      try {
        return punycodeDecode(label.slice(4).toLowerCase());
      } catch {
        return label;
      }
    })
    .join(".");
}

/**
 * Символы, визуально неотличимые (или почти) от латинских.
 * Основано на Unicode confusables (UTS #39), сокращено до самых опасных пар.
 */
const CONFUSABLES: Record<string, string> = {
  // Кириллица
  "а": "a", "в": "b", "е": "e", "ё": "e", "з": "3", "і": "i", "ї": "i", "ј": "j", "к": "k", "м": "m", "н": "h",
  "о": "o", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x", "ѕ": "s", "ԁ": "d", "ԛ": "q", "ԝ": "w", "һ": "h",
  "ӏ": "l", "ү": "y", "ұ": "y", "ɡ": "g", "ь": "b", "ы": "bl", "ш": "w", "п": "n", "г": "r", "ԍ": "g", "ӧ": "o",
  // Греческий
  "α": "a", "β": "b", "ε": "e", "ι": "i", "κ": "k", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u", "χ": "x",
  "ω": "w", "γ": "y",
  // Латиница-«двойники»
  "ı": "i", "ɑ": "a", "ʟ": "l", "ɩ": "i", "ɪ": "i", "ᴏ": "o", "ꜱ": "s", "ʀ": "r", "ᴅ": "d", "ɢ": "g", "ɴ": "n",
  "à": "a", "á": "a", "â": "a", "ã": "a", "ä": "a", "å": "a", "ç": "c", "è": "e", "é": "e", "ê": "e", "ë": "e",
  "ì": "i", "í": "i", "î": "i", "ï": "i", "ñ": "n", "ò": "o", "ó": "o", "ô": "o", "õ": "o", "ö": "o", "ù": "u",
  "ú": "u", "û": "u", "ü": "u", "ý": "y", "ÿ": "y", "ł": "l", "ș": "s", "ț": "t",
};

/** Цифры и сочетания, которыми подменяют буквы в опечатках (paypa1, g00gle, rnicrosoft). */
const LEET: Array<[RegExp, string]> = [
  [/0/g, "o"],
  [/1/g, "l"],
  [/3/g, "e"],
  [/4/g, "a"],
  [/5/g, "s"],
  [/7/g, "t"],
  [/rn/g, "m"],
  [/vv/g, "w"],
];

/** Визуальный «скелет» строки: как она выглядит для человека. */
export function skeleton(input: string): string {
  let out = "";
  for (const ch of input.toLowerCase()) out += CONFUSABLES[ch] ?? ch;
  return out;
}

/** Скелет + замена цифр — для поиска опечаток вида paypa1 / g00gle. */
export function leetSkeleton(input: string): string {
  let s = skeleton(input);
  for (const [re, rep] of LEET) s = s.replace(re, rep);
  return s;
}

export type Script = "latin" | "cyrillic" | "greek" | "other";

export function charScript(ch: string): Script | null {
  const cp = ch.codePointAt(0) ?? 0;
  if ((cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a) || (cp >= 0xc0 && cp <= 0x24f) || (cp >= 0x250 && cp <= 0x2af))
    return "latin";
  if (cp >= 0x400 && cp <= 0x52f) return "cyrillic";
  if (cp >= 0x370 && cp <= 0x3ff) return "greek";
  if ((cp >= 0x30 && cp <= 0x39) || ch === "-") return null; // цифры и дефис нейтральны
  return "other";
}

/** Набор письменностей, использованных в строке (цифры и дефис не учитываются). */
export function scriptsOf(label: string): Set<Script> {
  const set = new Set<Script>();
  for (const ch of label) {
    const s = charScript(ch);
    if (s) set.add(s);
  }
  return set;
}

/** Расстояние Дамерау–Левенштейна (с транспозицией соседних символов). */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);
  const d: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[m][n];
}
