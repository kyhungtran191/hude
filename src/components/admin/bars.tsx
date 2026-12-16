"use client";
import { useState } from "react";
import { useI18n } from "../i18n";

const DENSE = 12;

/** Cột một chuỗi số liệu. Cột cao nhất tô vàng; rê chuột, chạm hoặc phím Tab để xem từng cột. */
export function Bars({ data, title }: { data: { key: string; label: string; full: string; value: number; note?: string }[]; title: string }) {
  const { t, vnd, lang } = useI18n();
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const dense = data.length > DENSE, step = Math.ceil(data.length / DENSE);
  const thousands = (n: number) => new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US").format(Math.round(n / 1000));
  return (
    <figure className="card p-5">
      <figcaption className="mb-5 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg font-semibold">{title}</h2><span className="text-sm text-muted">{t("nghìn đồng")}</span></figcaption>
      <div className={`flex h-56 ${dense ? "gap-0.5" : "gap-2 sm:gap-4"}`} onMouseLeave={() => setAt(null)}>
        {data.map((d, i) => {
          const top = d.value === max, side = i < data.length * 0.2 ? "left-0" : i > data.length * 0.8 ? "right-0" : "left-1/2 -translate-x-1/2";
          return (
            <button key={d.key} type="button" aria-label={`${d.full}: ${vnd(d.value)}${d.note ? `, ${d.note}` : ""}`} className="relative flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end gap-2 rounded-lg focus-visible:outline-offset-0" onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)}>
              {at === i && <span className={`pointer-events-none absolute top-0 z-10 rounded-lg bg-primary px-3 py-1.5 text-left text-sm text-primary-foreground ${side}`}><span className="block whitespace-nowrap opacity-80">{d.full}</span><span className="num block font-semibold">{vnd(d.value)}</span>{d.note && <span className="num block">{d.note}</span>}</span>}
              {!dense && <span className={`num text-sm font-medium ${at === null ? "" : "invisible"}`}>{thousands(d.value)}</span>}
              <span className={`block w-full max-w-10 rounded-t-md ${top ? "bg-accent" : at === i ? "bg-foreground/40" : "bg-foreground/20"}`} style={{ height: `${(d.value / max) * (dense ? 76 : 70)}%` }} />
              <span className="num h-5 text-sm text-muted">{i % step === 0 ? d.label : ""}</span>
            </button>
          );
        })}
      </div>
    </figure>
  );
}
