"use client";
import { Check, Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useMemo, useTransition, type ReactNode } from "react";
import { dayMonth } from "@/lib/domain/business-day";
import { vnd } from "@/lib/domain/pricing";
import { LANG_COOKIE, langs, localized, translate, translateText, type Dict, type Lang, type Tr, type Vars } from "@/lib/i18n/core";
import { Popover } from "./popover";

const make = (lang: Lang, dict: Dict) => ({
  lang,
  t: (key: string, vars?: Vars) => translate(dict, key, vars),
  /** Dịch câu tới từ server hoặc database. */
  tx: (text: string) => translateText(dict, text),
  vnd: (n: number) => vnd(n, lang),
  day: (at: string | Date) => dayMonth(at, lang),
  /** Nối các mẩu thông tin ngắn bằng dấu phẩy của ngôn ngữ đang chọn. */
  list: (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(lang === "hk" ? "，" : ", "),
  tr: <K extends string>(row: { tr?: Tr } & Record<K, string>, field: K) => localized(row, field, lang),
});
const Ctx = createContext(make("vi", {}));
export const useI18n = () => useContext(Ctx);

export function I18nProvider({ lang, dict, children }: { lang: Lang; dict: Dict; children: ReactNode }) {
  return <Ctx value={useMemo(() => make(lang, dict), [lang, dict])}>{children}</Ctx>;
}

export function LangMenu() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <Popover className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold hover:bg-foreground/5" aria-label={t("Ngôn ngữ")} aria-busy={busy}
      button={<><Languages className="size-5" aria-hidden />{langs[lang].short}</>}>
      {(close) => (Object.keys(langs) as Lang[]).map((l) => (
        <button key={l} type="button" lang={langs[l].html} aria-pressed={l === lang} className="menuitem justify-between" onClick={() => {
          document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
          close();
          start(() => router.refresh());
        }}>{langs[l].name}{l === lang && <Check className="size-4" aria-hidden />}</button>
      ))}
    </Popover>
  );
}
