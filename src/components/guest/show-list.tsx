"use client";
import { CalendarDays } from "lucide-react";
import { time } from "@/lib/domain/business-day";
import type { Show } from "@/lib/menu";
import { useI18n } from "../i18n";
import { Empty } from "../ui";

export function ShowList({ shows }: { shows: Show[] }) {
  const { t, day, tr, list } = useI18n();
  if (!shows.length) return <div className="card"><Empty icon={CalendarDays}>{t("Lịch diễn sắp tới đang được cập nhật.")}</Empty></div>;
  return (
    <ul className="card divide-y divide-border px-4">
      {shows.map((s) => (
        <li key={s.id} className="py-3.5">
          <p className="text-sm text-muted"><span className="num">{time(s.starts_at)}</span>, <span className="inline-block first-letter:uppercase">{day(s.starts_at)}</span></p>
          <h3 className="text-base font-semibold text-pretty">{list([tr(s, "title"), tr(s, "performer")])}</h3>
          {s.description && <p className="text-sm text-pretty text-muted">{tr(s, "description")}</p>}
        </li>
      ))}
    </ul>
  );
}
