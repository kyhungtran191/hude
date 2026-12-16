"use client";
import { Download, Printer, Receipt } from "lucide-react";
import { useState } from "react";
import { downloadCsv } from "@/lib/csv";
import { dateTime, ymdLabel } from "@/lib/domain/business-day";
import { k } from "@/lib/i18n/core";
import { db, must, rpc } from "@/lib/supabase/browser";
import type { BillDetail } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { ReasonSheet } from "../staff/session-panel";
import { Empty, Sheet, useRun, Wait } from "../ui";
import { Line } from "./frame";
import { RangePicker, type Range } from "./range";

type B = { id: string; bill_no: number; business_date: string; closed_at: string; close_reason: "paid" | "walkout"; total: number; discount: number; points_discount: number; guest_count: number; tables: { name: string } };

export function BillsView({ today }: { today: string }) {
  const [range, setRange] = useState<Range>({ from: today, to: today });
  return <List key={range.from + range.to} range={range} today={today} onRange={setRange} />;
}

async function load({ from, to }: Range) {
  const all: B[] = [];
  for (let at = 0; ; at += 1000) { // API trả tối đa 1000 dòng mỗi lần
    const page = await must<B[]>(db().from("table_sessions").select("id,bill_no,business_date,closed_at,close_reason,total,discount,points_discount,guest_count,tables(name)").in("close_reason", ["paid", "walkout"]).gte("business_date", from).lte("business_date", to).order("closed_at", { ascending: false }).range(at, at + 999));
    all.push(...page);
    if (page.length < 1000) return all;
  }
}

function List({ range, today, onRange }: { range: Range; today: string; onRange: (r: Range) => void }) {
  const { t, vnd } = useI18n();
  const { data, offline, reload } = useLive(() => load(range), ["table_sessions"]);
  const [open, setOpen] = useState<string | null>(null);
  const csv = () => downloadCsv(`hude-bill-${range.from}-${range.to}.csv`, [["Bill", "Ngày kinh doanh", "Đóng lúc", "Bàn", "Khách", "Giảm", "Tổng", "Tình trạng"], ...data!.map((b) => [b.bill_no, ymdLabel(b.business_date), dateTime(b.closed_at), b.tables.name, b.guest_count, b.discount + b.points_discount, b.total, b.close_reason === "paid" ? "Đã thu" : "Chưa thu đủ"])]);
  return (
    <div className="grid gap-4">
      <RangePicker today={today} value={range} onChange={onRange}><button className="btn btn-outline min-h-10 text-sm" disabled={!data?.length} onClick={csv}><Download className="size-4" aria-hidden />{t("Tải CSV")}</button></RangePicker>
      {!data ? <div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được bill. Kiểm tra mạng rồi thử lại.")} className="grid gap-2" block="h-16" /></div>
        : !data.length ? <div className="card"><Empty icon={Receipt}>{t("Không có bill nào trong khoảng này.")}</Empty></div> : (
        <section>
          <p className="mb-2 text-sm text-muted">{t("{n} bill", { n: data.length })}</p>
          <ul className="card divide-y divide-border overflow-hidden">{data.map((b) => <Line key={b.id} onClick={() => setOpen(b.id)}><span><span className="font-medium">{t("Bàn {n}", { n: b.tables.name })}, {t("bill {n}", { n: b.bill_no })}</span><span className="num block text-sm text-muted">{dateTime(b.closed_at)}, {t("{n} khách", { n: b.guest_count })}</span></span><span className="text-right"><span className="num font-semibold">{vnd(b.total)}</span>{b.close_reason === "walkout" && <span className="block text-sm text-danger">{t("Chưa thu đủ")}</span>}</span></Line>)}</ul>
        </section>
      )}
      {open && <Detail id={open} onClose={() => setOpen(null)} reload={reload} />}
    </div>
  );
}

function Detail({ id, onClose, reload }: { id: string; onClose: () => void; reload: () => Promise<void> }) {
  const { t, vnd } = useI18n();
  const { data: b, offline, reload: again } = useLive(() => rpc<BillDetail>("bill_detail", { p_session: id }), ["table_sessions"]);
  const { run, busy } = useRun();
  const [voiding, setVoiding] = useState<string | null>(null);
  const times = b && [b.opened_at && t("Vào {time}", { time: dateTime(b.opened_at) }), b.closed_at && t("đóng {time}", { time: dateTime(b.closed_at) }), b.closed_by, b.customer && t("khách {name}", { name: b.customer })].filter(Boolean).join(", ");
  return (
    <>
      <Sheet open onClose={onClose} title={b ? `${t("Bàn {n}", { n: b.table })}, ${t("bill {n}", { n: b.bill_no })}` : t("Bill")} sub={times ?? undefined} footer={b && <a className="btn btn-outline min-h-12 w-full" target="_blank" href={`/staff/bill/${b.id}`}><Printer className="size-5" aria-hidden />{t("In lại bill")}</a>}>
        {!b ? <Wait offline={offline} retry={again} text={t("Chưa tải được bill. Kiểm tra mạng rồi thử lại.")} className="grid gap-2" block="h-12" n={4} /> : <div className="grid gap-4">
          {b.close_note && <p className="rounded-xl bg-danger-soft px-3.5 py-3 text-pretty text-danger">{t("Lý do chưa thu đủ: {reason}", { reason: t(b.close_note) })}</p>}
          <ul className="divide-y divide-border border-y border-border">{b.items.map((i) => { const off = i.status === "cancelled"; return <li key={i.id} className={`flex gap-3 py-2.5 ${off ? "text-muted" : ""}`}><b className="num w-5 font-semibold">{i.qty}</b><span className="min-w-0 flex-1"><span className={off ? "line-through" : "font-medium"}>{i.name}</span>{off ? <span className="block text-sm text-danger">{t("Đã hủy")}: {t(i.cancel_reason)}</span> : i.options.length > 0 && <span className="block text-sm text-muted">{i.options.map((o) => o.name).join(", ")}</span>}</span><span className={`num ${off ? "line-through" : ""}`}>{vnd(i.line_total)}</span></li>; })}</ul>
          <dl className="grid gap-1.5">{b.bill.discount > 0 && <div className="flex justify-between gap-3 text-muted"><dt>{t("Giảm giá")}, {b.discount_reason}</dt><dd className="num">-{vnd(b.bill.discount)}</dd></div>}{b.bill.points_discount > 0 && <div className="flex justify-between gap-3 text-muted"><dt>{t("Đổi điểm")}</dt><dd className="num">-{vnd(b.bill.points_discount)}</dd></div>}<div className="flex items-baseline justify-between gap-3"><dt className="font-semibold">{t("Tổng")}</dt><dd className="num text-xl font-semibold">{vnd(b.bill.total)}</dd></div></dl>
          {b.payments.length > 0 && <section><h3 className="font-semibold">{t("Các lần thu")}</h3><ul className="divide-y divide-border">{b.payments.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1"><span className={p.voided ? "text-muted line-through" : ""}>{p.method === "cash" ? t("Tiền mặt") : t("Chuyển khoản")}, <span className="num">{dateTime(p.created_at)}</span></span><span className="flex items-center gap-4"><span className={`num ${p.voided ? "py-2.5 text-muted line-through" : ""}`}>{vnd(p.amount)}</span>{!p.voided && <button className="link text-sm text-danger" onClick={() => setVoiding(p.id)}>{t("Hủy khoản thu")}</button>}</span></li>)}</ul></section>}
        </div>}
      </Sheet>
      <ReasonSheet open={!!voiding} onClose={() => setVoiding(null)} title={t("Hủy khoản thu")} label={t("Bill sẽ mở lại tại bàn để thu lại. Ghi lý do.")} presets={[k("Bấm nhầm bàn"), k("Nhầm số tiền"), k("Nhầm hình thức")]} confirm={t("Hủy khoản thu")} busy={busy}
        onSubmit={async (r) => { if (await run(async () => { await rpc("void_payment", { p_payment: voiding, p_reason: r }); await reload(); }, t("Đã hủy khoản thu, bill đang mở lại tại bàn"))) { setVoiding(null); onClose(); } }} />
    </>
  );
}
