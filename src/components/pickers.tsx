"use client";
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { addDays, ymdLabel } from "@/lib/domain/business-day";
import { langs } from "@/lib/i18n/core";
import { useI18n } from "./i18n";
import { Popover } from "./popover";

const fieldButton = "field flex items-center justify-between gap-2 text-left";
type Choice<T> = { value: T; label: string };

/** Ô chọn một mục trong danh sách, dùng được bằng bàn phím. */
export function Select<T extends string>({ label, value, onChange, options, disabled, className = "" }: { label: string; value: T; onChange: (v: T) => void; options: Choice<T>[]; disabled?: boolean; className?: string }) {
  const current = options.find((o) => o.value === value)?.label ?? "";
  return (
    <Popover className={`${fieldButton} ${className}`} disabled={disabled} aria-haspopup="listbox" aria-label={`${label}: ${current}`} panel="min-w-40 max-h-72"
      button={<><span className="truncate">{current}</span><ChevronDown className="size-4 shrink-0 text-muted" aria-hidden /></>}>
      {(close) => <Options label={label} value={value} options={options} pick={(v) => { close(); onChange(v); }} />}
    </Popover>
  );
}
function Options<T extends string>({ label, value, options, pick }: { label: string; value: T; options: Choice<T>[]; pick: (v: T) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-selected="true"], [role="option"]')?.focus());
    return () => cancelAnimationFrame(id);
  }, []);
  const move = (e: KeyboardEvent) => {
    const list = [...box.current!.querySelectorAll<HTMLElement>('[role="option"]')], i = list.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list[Math.min(list.length - 1, Math.max(0, to))]?.focus();
  };
  return (
    <div ref={box} role="listbox" aria-label={label} className="grid gap-1" onKeyDown={move}>
      {options.map((o) => <button key={o.value} type="button" role="option" aria-selected={o.value === value} className="menuitem justify-between" onClick={() => pick(o.value)}><span>{o.label}</span>{o.value === value && <Check className="size-4 shrink-0" aria-hidden />}</button>)}
    </div>
  );
}

/** Lịch một tháng. Chọn một ngày, hoặc tô sẵn một khoảng từ `from` tới `to`. */
export function Calendar({ from, to = from, min, max, onPick }: { from: string; to?: string; min?: string; max?: string; onPick: (ymd: string) => void }) {
  const { lang, t } = useI18n();
  const [month, setMonth] = useState(to.slice(0, 7));
  const first = `${month}-01`;
  const start = addDays(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7));
  const turn = (n: number) => { const d = new Date(`${first}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  const fmt = (o: Intl.DateTimeFormatOptions, ymd: string) => new Intl.DateTimeFormat(langs[lang].html, { timeZone: "UTC", ...o }).format(new Date(`${ymd}T00:00:00Z`));
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = days[35].slice(0, 7) === month ? 42 : 35;
  return (
    <div className="w-[17.5rem]">
      <div className="mb-1 flex items-center justify-between">
        <button type="button" className="iconbtn size-10" aria-label={t("Tháng trước")} disabled={!!min && first <= min} onClick={() => turn(-1)}><ChevronLeft className="size-5" aria-hidden /></button>
        <p className="font-semibold first-letter:uppercase" aria-live="polite">{fmt({ month: "long", year: "numeric" }, first)}</p>
        <button type="button" className="iconbtn size-10" aria-label={t("Tháng sau")} disabled={!!max && addDays(first, 31) > max && max.slice(0, 7) <= month} onClick={() => turn(1)}><ChevronRight className="size-5" aria-hidden /></button>
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {days.slice(0, 7).map((d) => <span key={d} className="grid h-8 place-items-center text-xs text-muted">{fmt({ weekday: "narrow" }, d)}</span>)}
        {days.slice(0, weeks).map((d) => {
          const on = d === from || d === to, between = d > from && d < to;
          return (
            <button key={d} type="button" aria-pressed={on} aria-label={ymdLabel(d)} disabled={(!!min && d < min) || (!!max && d > max)} onClick={() => onPick(d)}
              className={`num grid h-10 place-items-center rounded-lg text-sm disabled:opacity-30 ${on ? "bg-primary font-semibold text-primary-foreground" : between ? "bg-foreground/10" : "enabled:hover:bg-foreground/5"} ${d.slice(0, 7) === month || on ? "" : "text-muted"}`}>{Number(d.slice(8))}</button>
          );
        })}
      </div>
    </div>
  );
}

export function DatePicker({ label, value, onChange, min, max }: { label: string; value: string; onChange: (ymd: string) => void; min?: string; max?: string }) {
  return (
    <Popover className={fieldButton} aria-label={`${label}: ${ymdLabel(value)}`} panel="w-fit" button={<><span className="num">{ymdLabel(value)}</span><CalendarDays className="size-4 shrink-0 text-muted" aria-hidden /></>}>
      {(close) => <Calendar from={value} min={min} max={max} onPick={(d) => { onChange(d); close(); }} />}
    </Popover>
  );
}

/** Giờ từ trưa tới khuya, mỗi 15 phút. Giờ lạ đã lưu trước đó vẫn hiện được. */
const hours = Array.from({ length: 24 * 4 }, (_, i) => { const m = (i * 15 + 12 * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; });
export function TimePicker({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const list = hours.includes(value) ? hours : [value, ...hours];
  return <Select label={label} value={value} onChange={onChange} options={list.map((h) => ({ value: h, label: h }))} className="num" />;
}
