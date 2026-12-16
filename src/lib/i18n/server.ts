import "server-only";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { dayMonth } from "../domain/business-day";
import { vnd } from "../domain/pricing";
import { isLang, LANG_COOKIE, localized, translate, type Dict, type Lang, type Tr, type Vars } from "./core";
import { rows } from "./dict";

const dicts: Record<Lang, Dict> = {
  vi: {},
  en: Object.fromEntries(Object.entries(rows).map(([key, v]) => [key, v[0]])),
  hk: Object.fromEntries(Object.entries(rows).map(([key, v]) => [key, v[1]])),
};

/** Lần đầu vào: điện thoại tiếng Trung thì hiện tiếng Quảng Đông, ngôn ngữ lạ thì tiếng Anh.
 *  Máy cài tiếng Anh vẫn hiện tiếng Việt, vì nhiều khách Việt để máy như vậy. */
function guess(accept: string | null): Lang {
  const first = accept?.split(",")[0].trim().toLowerCase().slice(0, 2);
  if (first === "zh" || first === "yu") return "hk";
  return !first || first === "vi" || first === "en" || first === "*" ? "vi" : "en";
}

export const getI18n = cache(async () => {
  const saved = (await cookies()).get(LANG_COOKIE)?.value;
  const lang = isLang(saved) ? saved : guess((await headers()).get("accept-language"));
  const dict = dicts[lang];
  return {
    lang, dict,
    t: (key: string, vars?: Vars) => translate(dict, key, vars),
    vnd: (n: number) => vnd(n, lang),
    day: (at: string | Date) => dayMonth(at, lang),
    tr: <K extends string>(row: { tr?: Tr } & Record<K, string>, field: K) => localized(row, field, lang),
  };
});

export const pageMeta = (title: string, rest: Metadata = {}) => async (): Promise<Metadata> => ({ ...rest, title: (await getI18n()).t(title) });
