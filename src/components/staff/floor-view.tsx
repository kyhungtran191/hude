"use client";
import { LayoutGrid, Receipt } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { time } from "@/lib/domain/business-day";
import type { Category } from "@/lib/domain/pricing";
import type { Role } from "@/lib/roles";
import { rpc } from "@/lib/supabase/browser";
import type { Floor, FloorSession, FloorTable } from "@/lib/types";
import { minutes, useChime, useLive, useNow } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Empty, useRun, useToast, Wait } from "../ui";
import { EmptyTable, SessionPanel } from "./session-panel";
import { StaffPage } from "./shell";

export type Bank = { bin: string; name: string; account: string; holder: string };
const awaiting = (s: FloorSession) => s.orders.filter((o) => o.status === "awaiting");
type Booking = Floor["reservations"][number];
type Todo = { key: string; table: string; what: string; ago: number; late?: boolean; action: ReactNode };

export function FloorView({ role, menu, bank, pointValue }: { role: Role; menu: Category[]; bank: Bank; pointValue: number }) {
  const { t } = useI18n();
  const { data: floor, offline, reload } = useLive(() => rpc<Floor>("floor_state"), ["table_sessions", "orders", "order_items", "service_calls", "reservations", "tables"]);
  const now = useNow();
  const { run, busy } = useRun();
  const toast = useToast();
  const [selected, setSelected] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  // Trên điện thoại và máy tính bảng dọc, bàn đang xem thay chỗ sơ đồ: mở thì lên đầu trang, đóng thì về đúng chỗ cũ.
  const listY = useRef(0);
  useLayoutEffect(() => { window.scrollTo(0, selected ? 0 : listY.current); }, [selected]);
  useChime(floor && [...floor.sessions.flatMap((s) => [...awaiting(s).map((o) => o.id), ...s.calls.map((c) => c.id)]), ...floor.ready.map((r) => r.id)]);
  if (!floor) return <StaffPage title={t("Bàn")} offline={offline}><Wait offline={offline} retry={reload} text={t("Chưa tải được sơ đồ bàn. Kiểm tra mạng rồi thử lại.")} block="h-[92px]" n={9} /></StaffPage>;

  const byTable = new Map(floor.sessions.map((s) => [s.table_id, s]));
  const tableOf = (id: string | null) => floor.tables.find((x) => x.id === id);
  const areas = [...new Set(floor.tables.map((x) => x.area))];
  const table = tableOf(selected);
  const cashier = role !== "waiter";
  const select = (id: string | null, pay = false) => { if (!selected) listY.current = window.scrollY; setSelected(id); setPaying(pay); };
  const late = floor.reservations.filter((r) => r.status === "confirmed" && Date.parse(r.starts_at) < now && !byTable.has(r.table_id ?? ""));
  const serve = (ids: string[], name: string) => run(async () => {
    await rpc("set_items_status", { p_items: ids, p_status: "served" });
    await reload();
    toast(t("Đã mang món ra bàn {n}", { n: name }), { undo: () => void run(async () => { await rpc("set_items_status", { p_items: ids, p_status: "ready" }); await reload(); }) });
  });

  // Mọi việc đang chờ nhân viên, việc chờ lâu nhất đứng đầu.
  const todo: Todo[] = [
    ...floor.sessions.flatMap((s): Todo[] => {
      const name = tableOf(s.table_id)?.name ?? "?", wait = awaiting(s), bill = s.calls.find((c) => c.kind === "bill"), help = s.calls.find((c) => c.kind === "help");
      const n = wait.reduce((a, o) => a + o.items.reduce((b, i) => b + i.qty, 0), 0);
      return [
        ...(bill ? [{ key: bill.id, table: name, what: t("Gọi tính tiền"), ago: minutes(bill.created_at, now), action: <button className={`btn min-h-10 shrink-0 px-3.5 text-sm ${cashier ? "btn-accent" : "btn-outline"}`} onClick={() => select(s.table_id, cashier && floor.shift_open)}>{cashier ? t("Thu tiền") : t("Xem bill")}</button> }] : []),
        ...(wait.length ? [{ key: wait[0].id, table: name, what: s.status === "pending" ? t("Khách mới quét QR, gọi {n} món", { n }) : t("{n} món từ máy chưa có mã bàn", { n }), ago: minutes(wait[0].created_at, now), action: <button className="btn btn-outline min-h-10 shrink-0 px-3.5 text-sm" onClick={() => select(s.table_id)}>{s.status === "pending" ? t("Mở bàn") : t("Xem đơn")}</button> }] : []),
        ...(help ? [{ key: help.id, table: name, what: t("Gọi nhân viên"), ago: minutes(help.created_at, now), action: <button className="btn btn-outline min-h-10 shrink-0 px-3.5 text-sm" disabled={busy} onClick={() => run(async () => { await rpc("resolve_call", { p_call: help.id }); await reload(); })}>{t("Đã tới bàn")}</button> }] : []),
      ];
    }),
    ...[...new Set(floor.ready.map((r) => r.table))].map((name): Todo => {
      const list = floor.ready.filter((r) => r.table === name);
      return { key: `ready-${name}`, table: name, what: t("Mang ra: {items}", { items: list.map((r) => `${r.qty} ${r.name}`).join(", ") }), ago: Math.max(...list.map((r) => minutes(r.ready_at, now))), action: <button className="btn btn-outline min-h-10 shrink-0 px-3.5 text-sm" disabled={busy} onClick={() => serve(list.map((r) => r.id), name)}>{t("Đã mang ra")}</button> };
    }),
    ...late.map((r): Todo => ({ key: r.id, table: tableOf(r.table_id)?.name ?? "", what: t("{name} đặt {time}, chưa tới", { name: r.name, time: time(r.starts_at) }), ago: minutes(r.starts_at, now), late: true, action: <Link className="btn btn-outline min-h-10 shrink-0 px-3.5 text-sm" href="/staff/dat-ban">{t("Gọi khách")}</Link> })),
  ].sort((a, b) => b.ago - a.ago);

  const extra = <p className={`text-muted ${table ? "max-md:hidden" : ""}`}>{t("{a} bàn có khách, {b} bàn trống", { a: floor.sessions.length, b: floor.tables.length - floor.sessions.length })}</p>;
  return (
    <StaffPage title={t("Bàn")} extra={extra} offline={offline} className="flex border-t border-border md:overflow-hidden">
      <div className={`min-w-0 flex-1 space-y-4 p-4 md:overflow-y-auto md:px-5 md:pt-3 ${table ? "max-lg:hidden" : ""}`}>
        {!floor.shift_open && cashier && <p className="card flex items-center justify-between gap-3 py-1.5 pr-2 pl-4"><span className="text-pretty">{t("Chưa mở ca nên chưa thu tiền được.")}</span><Link href="/staff/ca" className="btn btn-primary min-h-10 shrink-0 text-sm">{t("Mở ca")}</Link></p>}
        {todo.length > 0 && (
          <section aria-label={t("Cần xử lý")}>
            <h2 className="mb-2 font-semibold">{t("Cần xử lý")}</h2>
            <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {todo.map((x) => (
                <li key={x.key} className="card flex items-center gap-3 py-1.5 pr-2 pl-3">
                  <b className="w-[74px] shrink-0 text-lg leading-tight font-semibold">{x.table ? t("Bàn {n}", { n: x.table }) : t("Đặt bàn##mục")}</b>
                  <span className="min-w-0 flex-1"><span className="block text-pretty">{x.what}</span><span className={`num text-sm ${x.late ? "text-danger" : "text-muted"}`}>{x.late ? t("trễ {n} phút", { n: x.ago }) : t("{n} phút", { n: x.ago })}</span></span>
                  {x.action}
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="grid gap-3">
          {areas.map((a) => (
            <section key={a}>
              <h2 className="mb-2 font-semibold">{a || t("Bàn")}</h2>
              <ul className="grid grid-cols-3 gap-2 md:grid-cols-5">
                {floor.tables.filter((x) => x.area === a).map((x) => <li key={x.id} className="grid"><Tile table={x} s={byTable.get(x.id)} now={now} on={selected === x.id} booking={floor.reservations.find((r) => r.table_id === x.id)} onClick={() => select(x.id)} /></li>)}
              </ul>
            </section>
          ))}
        </div>
        {floor.tables.length === 0 && <Empty icon={LayoutGrid}>{t("Chưa có bàn nào. Thêm bàn trong mục Quản lý rồi in mã QR.")}</Empty>}
      </div>
      <aside className={`bg-surface min-w-0 lg:w-[348px] lg:shrink-0 lg:border-l lg:border-border ${table ? "max-lg:flex-1" : "max-lg:hidden"}`} aria-label={t("Chi tiết bàn")}>
        {!table ? <Empty icon={Receipt}>{t("Chọn một bàn để xem bill hoặc mở bàn cho khách.")}</Empty>
          : byTable.has(table.id)
            ? <SessionPanel key={byTable.get(table.id)!.id} table={table} session={byTable.get(table.id)!} floor={floor} role={role} menu={menu} bank={bank} pointValue={pointValue} reload={reload} onClose={() => select(null)} onMoved={(id) => select(id)} paying={paying} setPaying={setPaying} />
            : <EmptyTable key={table.id} table={table} floor={floor} reload={reload} onClose={() => select(null)} />}
      </aside>
    </StaffPage>
  );
}

function Tile({ table, s, now, on, booking, onClick }: { table: FloorTable; s?: FloorSession; now: number; on: boolean; booking?: Booking; onClick: () => void }) {
  const { t, vnd } = useI18n();
  const need = s && (awaiting(s).length > 0 || s.calls.length > 0);
  const late = !s && booking?.status === "confirmed" && Date.parse(booking.starts_at) < now;
  const m = s ? minutes(s.opened_at ?? s.created_at, now) : 0;
  const tone = need ? "bg-accent-soft hover:brightness-110" : s || booking ? "border border-border bg-surface hover:bg-sunken" : "bg-sunken/60 text-muted hover:bg-sunken";
  const status = !s ? (booking ? (late ? t("Trễ hẹn {time}", { time: time(booking.starts_at) }) : t("{time} {name}", { time: time(booking.starts_at), name: booking.name })) : t("Trống"))
    : s.status === "pending" ? t("Chờ mở bàn") : s.calls.some((c) => c.kind === "bill") ? t("Gọi tính tiền") : s.calls.length ? t("Gọi nhân viên") : need ? t("Chờ duyệt đơn") : t("{n} khách", { n: s.guest_count });
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={`${t("Bàn {n}", { n: table.name })}, ${status}`} className={`flex min-h-[92px] min-w-0 flex-col rounded-2xl p-3 text-left ${tone} ${on ? "outline-3 outline-foreground" : ""}`}>
      <span className="flex w-full items-baseline justify-between gap-1"><b className="text-2xl leading-none font-semibold">{table.name}</b><span className="num text-sm text-muted">{!s ? t("{n} ghế", { n: table.seats }) : m >= 60 ? t("{h}g{m}", { h: Math.floor(m / 60), m: String(m % 60).padStart(2, "0") }) : t("{n}p", { n: m })}</span></span>
      <span className="mt-auto block pt-2">
        {s?.status === "open" && <span className="num block font-medium">{vnd(s.bill.total)}</span>}
        <span className={`line-clamp-2 text-sm leading-snug ${need ? "font-medium text-accent-ink" : late ? "font-medium text-danger" : "text-muted"}`}>{status}</span>
      </span>
    </button>
  );
}
