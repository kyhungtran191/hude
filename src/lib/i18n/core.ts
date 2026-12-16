export type Lang = "vi" | "en" | "hk";
export const LANG_COOKIE = "hude_lang";
export const langs: Record<Lang, { name: string; short: string; html: string }> = {
  vi: { name: "Tiếng Việt", short: "VI", html: "vi" },
  en: { name: "English", short: "EN", html: "en" },
  hk: { name: "繁體中文（香港）", short: "繁", html: "zh-HK" },
};
export const isLang = (s: unknown): s is Lang => typeof s === "string" && Object.hasOwn(langs, s);

/** Câu tiếng Việt là khóa, nên thiếu bản dịch thì vẫn hiện tiếng Việt. */
export type Dict = Record<string, string>;
export type Vars = Record<string, string | number>;

/** Đánh dấu câu cần dịch khi nó nằm trong hằng số; kiểm thử dựa vào đây để tìm câu thiếu. */
export const k = (s: string) => s;

/** Phần sau `##` chỉ để phân biệt hai chỗ cùng chữ Việt nhưng dịch khác nhau, không hiện ra màn hình.
 *  `{n}` là chỗ điền số liệu, `{n|guest|guests}` chọn từ số ít hoặc số nhiều cho tiếng Anh. */
const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (m, name, one, many) => (!(name in vars) ? m : one === undefined ? String(vars[name]) : Number(vars[name]) === 1 ? one : many)) : s);
export const translate = (dict: Dict, key: string, vars?: Vars) => fill(dict[key] ?? key.split("##")[0], vars);

/** Dịch câu đã điền sẵn số liệu, ví dụ lỗi từ database: "Khách chỉ có 12 điểm." khớp khóa "Khách chỉ có {x} điểm." */
export function translateText(dict: Dict, text: string): string {
  if (dict[text]) return dict[text];
  // Khóa nhiều chữ cố định nhất xét trước, để câu dài không bị một khóa ngắn khớp nhầm.
  const fixed = (s: string) => s.replace(/\{\w+\}/g, "").length;
  for (const key of Object.keys(dict).filter((s) => s.includes("{")).sort((a, b) => fixed(b) - fixed(a))) {
    const names: string[] = [];
    const pattern = key.split(/(\{\w+\})/).map((part) => {
      if (/^\{\w+\}$/.test(part)) { names.push(part.slice(1, -1)); return "(.+?)"; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("");
    if (!/\p{L}{3}/u.test(key.replace(/\{\w+\}/g, ""))) continue; // khóa quá ngắn thì dễ khớp nhầm
    const m = text.match(new RegExp(`^${pattern}$`, "u"));
    if (m) return fill(dict[key], Object.fromEntries(names.map((n, i) => [n, m[i + 1]])));
  }
  return text;
}

/** Bản dịch của dữ liệu chủ quán nhập: {"en": {"name": "..."}, "hk": {...}} */
export type Tr = Partial<Record<Lang, Record<string, string>>>;
export function localized<K extends string>(row: { tr?: Tr } & Record<K, string>, field: K, lang: Lang): string {
  return row.tr?.[lang]?.[field]?.trim() || row[field];
}
