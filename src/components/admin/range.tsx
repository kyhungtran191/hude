"use client";
import { Calendar as CalendarIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { addDays, ymdLabel } from "@/lib/domain/business-day";
import { useI18n } from "../i18n";
import { Calendar } from "../pickers";
import { Popover } from "../popover";
import { Segments } from "../ui";

export type Range = { from: string; to: string };
const MAX_DAYS = 399;
const dm = (ymd: string) => ymdLabel(ymd).slice(0, 5);
export const rangeLabel = (r: Range) => (r.from === r.to ? ymdLabel(r.from) : `${ymdLabel(r.from)} - ${ymdLabel(r.to)}`);

/** Chọn khoảng ngày theo ngày kinh doanh. */
export function RangePicker({ today, value, onChange, children }: { today: string; value: Range; onChange: (r: Range) => void; children?: ReactNode }) {
  const { t } = useI18n();
  const presets: { value: string; label: string; r: Range }[] = [
    { value: "tonight", label: t("Đêm nay"), r: { from: today, to: today } },
    { value: "last", label: t("Đêm qua"), r: { from: addDays(today, -1), to: addDays(today, -1) } },
    { value: "week", label: t("7 đêm qua"), r: { from: addDays(today, -7), to: addDays(today, -1) } },
    { value: "month", label: t("Tháng này"), r: { from: `${today.slice(0, 7)}-01`, to: today } },
  ];
  const on = presets.find((p) => p.r.from === value.from && p.r.to === value.to)?.value ?? null;
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <Segments label={t("Khoảng thời gian")} value={on} options={presets} onChange={(v) => onChange(presets.find((p) => p.value === v)!.r)} />
      <div className="flex gap-2">
        <Popover className={`btn min-h-10 text-sm ${on ? "btn-outline" : "btn-primary"}`} panel="w-fit" button={<><CalendarIcon className="size-4" aria-hidden /><span className={on ? "" : "num"}>{on ? t("Chọn ngày") : value.from === value.to ? dm(value.from) : `${dm(value.from)} - ${dm(value.to)}`}</span></>}>
          {(close) => <Between today={today} value={value} onDone={(r) => { onChange(r); close(); }} />}
        </Popover>
        {children}
      </div>
    </div>
  );
}

function Between({ today, value, onDone }: { today: string; value: Range; onDone: (r: Range) => void }) {
  const { t } = useI18n();
  const [start, setStart] = useState<string | null>(null);
  return (
    <div>
      <p className="px-2 pt-1 pb-2 text-sm text-muted" aria-live="polite">{start ? t("Từ {date}. Bấm ngày cuối.", { date: ymdLabel(start) }) : t("Bấm ngày đầu.")}</p>
      <Calendar from={start ?? value.from} to={start ?? value.to} min={start ? addDays(start, -MAX_DAYS) : undefined} max={start && addDays(start, MAX_DAYS) < today ? addDays(start, MAX_DAYS) : today}
        onPick={(d) => (start ? onDone(d < start ? { from: d, to: start } : { from: start, to: d }) : setStart(d))} />
    </div>
  );
}
