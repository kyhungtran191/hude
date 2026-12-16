"use client";
import { langs, type Lang, type Tr } from "@/lib/i18n/core";
import { useI18n } from "../i18n";

const others = (Object.keys(langs) as Lang[]).filter((l) => l !== "vi");
export const setTr = (tr: Tr | undefined, lang: Lang, field: string, value: string): Tr => ({ ...tr, [lang]: { ...tr?.[lang], [field]: value } });
/** Bỏ ô trống trước khi lưu, để trống thì khách thấy tiếng Việt. */
export const cleanTr = (tr: Tr | undefined): Tr => Object.fromEntries(others.map((l) => [l, Object.fromEntries(Object.entries(tr?.[l] ?? {}).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))] as const).filter(([, v]) => Object.keys(v).length));

/** Ô nhập tên và mô tả bằng tiếng Anh, tiếng Quảng Đông. */
export function Translations({ tr, onChange, fields }: { tr: Tr | undefined; onChange: (tr: Tr) => void; fields: { key: string; label: string; max: number }[] }) {
  const { t } = useI18n();
  return (
    <fieldset className="grid gap-4 rounded-2xl bg-sunken/60 p-4">
      <legend className="sr-only">{t("Bản dịch")}</legend>
      <p className="text-sm text-pretty text-muted">{t("Bản dịch cho khách nước ngoài. Để trống thì khách thấy tiếng Việt.")}</p>
      {others.map((l) => (
        <div key={l} className="grid gap-2" lang={langs[l].html}>
          <p className="text-sm font-medium">{langs[l].name}</p>
          {fields.map((f) => <input key={f.key} className="field" aria-label={`${f.label}, ${langs[l].name}`} placeholder={f.label} maxLength={f.max} value={tr?.[l]?.[f.key] ?? ""} onChange={(e) => onChange(setTr(tr, l, f.key, e.target.value))} />)}
        </div>
      ))}
    </fieldset>
  );
}
