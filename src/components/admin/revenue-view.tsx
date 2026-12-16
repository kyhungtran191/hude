"use client";
import { Download, Receipt } from "lucide-react";
import { useState, type ReactNode } from "react";
import { downloadCsv } from "@/lib/csv";
import { addDays, ymdLabel } from "@/lib/domain/business-day";
import { langs } from "@/lib/i18n/core";
import { db, must, rpc } from "@/lib/supabase/browser";
import type { Report } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Empty, Wait } from "../ui";
import { Bars } from "./bars";
import { RangePicker, rangeLabel, type Range } from "./range";

const TOP = 10;
const daysIn = (r: Range) => Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86400_000) + 1;
const monthEnd = (ym: string) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1, 0); return d.toISOString().slice(0, 10); };

/** Khoảng để so sánh: một đêm so với cùng thứ tuần trước, tháng này so với cùng số ngày tháng trước. */
function before(r: Range, today: string): Range {
  if (r.from === r.to) return { from: addDays(r.from, -7), to: addDays(r.to, -7) };
  if (r.from === `${today.slice(0, 7)}-01` && r.to === today) {
    const ym = addDays(r.from, -1).slice(0, 7), same = `${ym}-${today.slice(8)}`, end = monthEnd(ym);
    return { from: `${ym}-01`, to: same < end ? same : end };
  }
  return { from: addDays(r.from, -daysIn(r)), to: addDays(r.from, -1) };
}

export function RevenueView({ today }: { today: string }) {
  const [range, setRange] = useState<Range>({ from: today, to: today });
  return <ReportView key={`${range.from}${range.to}`} range={range} today={today} onRange={setRange} />;
}

function ReportView({ range, today, onRange }: { range: Range; today: string; onRange: (r: Range) => void }) {
  const { t, vnd, day, lang } = useI18n();
  const [all, setAll] = useState(false);
  const old = before(range, today);
  const { data, offline, reload } = useLive(async () => {
    const [r, p, cancelled] = await Promise.all([
      rpc<Report>("report", { p_from: range.from, p_to: range.to }), rpc<Report>("report", { p_from: old.from, p_to: old.to }),
      must<{ qty: number }[]>(db().from("order_items").select("qty,table_sessions!inner(business_date,close_reason)").eq("status", "cancelled").in("table_sessions.close_reason", ["paid", "walkout"]).gte("table_sessions.business_date", range.from).lte("table_sessions.business_date", range.to).limit(1000)),
    ]);
    return { r, p, cancelled: cancelled.reduce((s, i) => s + i.qty, 0) };
  }, ["table_sessions"]);
  const picker = (csv?: () => void) => <RangePicker today={today} value={range} onChange={onRange}><button className="btn btn-outline min-h-10 text-sm" disabled={!csv} onClick={csv}><Download className="size-4" aria-hidden />{t("Tải CSV")}</button></RangePicker>;
  if (!data) return <div className="grid gap-4">{picker()}<div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được doanh thu. Kiểm tra mạng rồi thử lại.")} className="grid gap-4" block="h-40" n={3} /></div></div>;

  const { r, p, cancelled } = data;
  const period = rangeLabel(range), one = range.from === range.to, live = range.to === today;
  const avg = (x: Report) => (x.bills ? Math.round(x.revenue / x.bills) : 0);
  const csv = () => downloadCsv(`hude-doanh-thu-${range.from}-${range.to}.csv`, [
    ["Doanh thu HUDE", period], [], ["Doanh thu", r.revenue], ["Tiền món trước giảm", r.subtotal], ["Giảm giá", r.discount], ["Đổi điểm", r.points_discount], ["Tiền mặt", r.methods.cash ?? 0], ["Chuyển khoản", r.methods.transfer ?? 0], ["Số bill", r.bills], ["Số khách", r.guests], ["Bill chưa thu đủ", r.walkouts.count], ["Số tiền chưa thu", r.walkouts.unpaid],
    [], ["Ngày", "Doanh thu", "Số bill"], ...r.days.map((d) => [ymdLabel(d.date), d.revenue, d.bills]), [], ["Món", "Quầy", "Số lượng", "Tiền món"], ...r.items.map((i) => [i.name, i.station === "bar" ? "Bar" : "Bếp", i.qty, i.amount]),
  ]);

  const weekday = new Intl.DateTimeFormat(langs[lang].html, { timeZone: "UTC", weekday: "long" }).format(new Date(`${range.from}T00:00:00Z`));
  const versus = one ? t("so với {weekday} tuần trước", { weekday }) : old.from.endsWith("-01") && range.from.endsWith("-01") ? t("so với cùng kỳ tháng trước") : t("so với {n} đêm trước đó", { n: daysIn(range) });
  const head = `${one ? t("Đêm {date}", { date: period }) : period}${live ? ` (${t("đang diễn ra")})` : ""}, ${versus}`;
  // Đêm chưa hết thì không tính tăng giảm với cả một đêm, chỉ đưa số cả đêm tuần trước để tham khảo.
  const full = (b: string | number) => (p.bills ? t("cả đêm tuần trước: {value}", { value: b }) : t("chưa có số để so"));
  const percent = (a: number, b: number) => { if (one && live) return full(vnd(b));  const d = Math.round((a / b - 1) * 100); return !b ? t("chưa có số để so") : d === 0 ? t("bằng kỳ trước") : d > 0 ? t("tăng {n}%", { n: d }) : t("giảm {n}%", { n: -d }); };
  const count = (a: number, b: number) => (one && live ? full(b) : !p.bills ? t("chưa có số để so") : a === b ? t("bằng kỳ trước") : a > b ? t("tăng {n}", { n: a - b }) : t("giảm {n}", { n: b - a }));
  const kpi = [[t("Doanh thu"), vnd(r.revenue), percent(r.revenue, p.revenue)], [t("Số bill"), r.bills, count(r.bills, p.bills)], [t("Số khách"), r.guests, count(r.guests, p.guests)], [t("Trung bình mỗi bill"), vnd(avg(r)), percent(avg(r), avg(p))]];

  const hours: { hour: number; amount: number }[] = [];
  if (r.hours.length) for (let h = r.hours[0].hour, last = r.hours[r.hours.length - 1].hour; ; h = (h + 1) % 24) { hours.push({ hour: h, amount: r.hours.find((x) => x.hour === h)?.amount ?? 0 }); if (h === last) break; }
  const topMax = r.items[0]?.amount || 1, shown = all ? r.items : r.items.slice(0, TOP);
  const cash = r.methods.cash ?? 0, transfer = r.methods.transfer ?? 0;
  const line = (a: ReactNode, b: ReactNode, cls = "") => <li className={`flex justify-between gap-3 ${cls}`}><span className="text-pretty">{a}</span><span className="num font-medium">{b}</span></li>;
  return (
    <div className="grid gap-4">
      {picker(csv)}
      <section>
        <p className="mb-2 text-sm text-muted">{head}</p>
        <dl className="card grid grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          {kpi.map(([l, v, d], i) => (
            <div key={l} className={`min-w-0 p-4 md:p-5 ${i ? "lg:border-l lg:border-border" : "max-lg:col-span-2"} ${i === 3 ? "max-lg:col-span-2" : ""}`}>
              <dt className="text-sm text-muted">{l}</dt><dd data-testid={i ? undefined : "revenue"} className={`num mt-1 font-semibold ${i ? "text-xl" : "text-3xl"}`}>{v}</dd><dd className="mt-1 text-sm text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>
      {r.bills === 0 ? <div className="card"><Empty icon={Receipt}>{t("{period} chưa có bill nào được thu.", { period: one ? t("Đêm {date}", { date: period }) : period })}</Empty></div> : (
        <>
          {r.days.length > 1 && <Bars title={t("Doanh thu theo đêm")} data={r.days.map((d) => ({ key: d.date, label: ymdLabel(d.date).slice(0, 5), full: ymdLabel(d.date), value: d.revenue, note: t("{n} bill", { n: d.bills }) }))} />}
          <Bars title={t("Tiền món theo giờ gọi")} data={hours.map((h) => ({ key: String(h.hour), label: `${h.hour}h`, full: `${h.hour}:00 - ${h.hour}:59`, value: h.amount }))} />
          <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
            <section className="card pb-2">
              <h2 className="px-5 pt-4 pb-2 text-lg font-semibold">{t("Món bán chạy")}</h2>
              <ul className="divide-y divide-border px-5">{shown.map((i) => (
                <li key={i.name + i.station} className="py-3"><div className="flex items-baseline justify-between gap-3"><span className="min-w-0 flex-1 font-medium text-pretty">{i.name}</span><span className="num text-muted">{i.qty}</span><span className="num w-24 text-right font-medium">{vnd(i.amount)}</span></div><div className="mt-2 h-1.5 rounded-full bg-foreground/6"><div className="h-full rounded-full bg-foreground/50" style={{ width: `${(i.amount / topMax) * 100}%` }} /></div></li>))}</ul>
              {r.items.length > TOP && <div className="px-5"><button className="link" onClick={() => setAll(!all)}>{all ? t("Thu gọn") : t("Xem tất cả {n} món", { n: r.items.length })}</button></div>}
            </section>
            <div className="grid gap-4">
              <section className="card p-5">
                <h2 className="mb-3 text-lg font-semibold">{t("Cách trả tiền")}</h2>
                {cash + transfer > 0 && <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">{transfer > 0 && <div className="bg-foreground/70" style={{ width: `${(transfer / (cash + transfer)) * 100}%` }} />}{cash > 0 && <div className="flex-1 bg-foreground/25" />}</div>}
                <ul className="mt-3 grid gap-2">{([["bg-foreground/70", t("Chuyển khoản"), transfer], ["bg-foreground/25", t("Tiền mặt"), cash]] as const).map(([c, n, v]) => <li key={n} className="flex items-center gap-2"><i className={`size-2.5 rounded-full ${c}`} /><span className="flex-1">{n}</span><span className="num font-medium">{vnd(v)}</span></li>)}</ul>
              </section>
              <section className="card p-5">
                <h2 className="text-lg font-semibold">{t("Hủy và giảm giá")}</h2>
                <ul className="mt-2 grid gap-2">{line(t("Giảm giá, đổi điểm"), vnd(r.discount + r.points_discount))}{line(t("Món đã hủy"), t("{n} món", { n: cancelled }))}{r.walkouts.count > 0 && line(t("{n} bill chưa thu đủ, không tính vào doanh thu", { n: r.walkouts.count }), vnd(r.walkouts.unpaid), "text-danger")}</ul>
              </section>
              {r.shows.length > 0 && <section className="card p-5"><h2 className="text-lg font-semibold">{t("Đêm diễn")}</h2><ul className="divide-y divide-border">{r.shows.map((s) => <li key={s.starts_at + s.title} className="flex justify-between gap-4 py-3"><span className="min-w-0"><span className="block font-medium text-pretty">{s.title}</span><span className="block text-sm text-muted">{[day(s.starts_at), s.performer].filter(Boolean).join(", ")}</span></span><span className="text-right"><span className="num font-medium">{vnd(s.revenue)}</span><span className="num block text-sm text-muted">{t("{n} bill", { n: s.bills })}</span></span></li>)}</ul></section>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
