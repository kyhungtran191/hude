import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { translate, translateText } from "@/lib/i18n/core";
import { rows } from "@/lib/i18n/dict";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : join(dir, e.name)));
const read = (list: string[]) => list.map((f) => readFileSync(f, "utf8")).join("\n");
const source = read(files("src").filter((f) => /\.tsx?$/.test(f) && !/i18n[\\/]dict/.test(f)));
const sql = read(files("supabase/migrations"));
const all = (text: string, re: RegExp) => [...text.matchAll(re)].map((m) => m[1]);
const VI = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹắằặẳẵấầậẩẫếềệểễốồộổỗớờợởỡứừựửữ]/i;

const ui = all(source, /(?<![\w.])(?:t|k)\(\s*"((?:[^"\\]|\\.)+)"/g).map((s) => JSON.parse(`"${s}"`) as string);
// Lỗi của API và trình duyệt: fail("…"), new Error("…"), câu báo của zod và { error: … }.
const api = read([...files("src/app/api"), "src/lib/guest.ts", "src/lib/supabase/browser.ts"]).split("\n").filter((l) => !l.trim().startsWith("//"));
const apiText = api.flatMap((l) => all(l, /"((?:[^"\\]|\\.)+)"/g)).filter((s) => VI.test(s));
// Câu báo của database kết thúc bằng dấu chấm. Dấu % thành {x}, {y}.
const reasons = all(sql, /cancel_reason = (?:coalesce\(.*?, )?'([^']+)'/g);
const dbText = all(sql, /'((?:[^']|'')+\.)'/g).filter((s) => VI.test(s)).map((s) => { let i = 0; return s.replace(/%/g, () => `{${"xyz"[i++]}}`); });

describe("bản dịch", () => {
  it.each([["giao diện", ui], ["API", apiText], ["database", [...dbText, ...reasons]]])("câu ở %s đều có tiếng Anh và tiếng Quảng Đông", (_, list) => {
    expect(list.length).toBeGreaterThan(10);
    expect([...new Set(list)].filter((s) => !rows[s])).toEqual([]);
  });
  it("giữ đủ chỗ điền số liệu và không sót chữ Việt", () => {
    const vars = (s: string) => [...new Set(all(s, /\{(\w+)/g))].sort().join();
    for (const [key, [en, hk]] of Object.entries(rows)) {
      expect([vars(en), vars(hk)], key).toEqual([vars(key), vars(key)]);
      expect(VI.test(en) || VI.test(hk), key).toBe(false);
    }
  });
  it("không giữ câu không còn dùng", () => {
    const used = new Set([...ui, ...apiText, ...dbText, ...reasons]);
    expect(Object.keys(rows).filter((s) => !used.has(s))).toEqual([]);
  });
});

describe("điền số liệu", () => {
  const dict = Object.fromEntries(Object.entries(rows).map(([key, v]) => [key, v[0]]));
  it("chọn số ít, số nhiều", () => {
    expect(translate(dict, "{n} khách", { n: 1 })).toBe("1 guest");
    expect(translate(dict, "{n} khách", { n: 4 })).toBe("4 guests");
    expect(translate({}, "{n} khách", { n: 1 })).toBe("1 khách");
  });
  it("cùng chữ Việt, dịch theo chỗ dùng", () => {
    expect(translate({}, "Đặt bàn##mục")).toBe("Đặt bàn");
    expect(translate(dict, "Đặt bàn##mục")).toBe("Bookings");
  });
  it("dịch câu lỗi đã điền sẵn", () => {
    expect(translateText(dict, "Negroni vừa hết. Bỏ món này ra rồi gửi lại.")).toBe("Negroni just sold out. Remove it and send again.");
    expect(translateText(dict, 'Chọn lại "Đá" cho Gin (Tonic).')).toBe('Choose "Đá" again for Gin (Tonic).');
    expect(translateText(dict, "Câu lạ.")).toBe("Câu lạ.");
  });
});
