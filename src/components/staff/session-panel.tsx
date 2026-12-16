"use client";
import { ArrowLeft, ArrowLeftRight, Ellipsis, Printer, Star, TriangleAlert, Utensils } from "lucide-react";
import { useState } from "react";
import { time } from "@/lib/domain/business-day";
import { statusLabel } from "@/lib/domain/order-status";
import type { Category } from "@/lib/domain/pricing";
import { k } from "@/lib/i18n/core";
import type { Role } from "@/lib/roles";
import { rpc } from "@/lib/supabase/browser";
import type { Floor, FloorItem, FloorSession, FloorTable } from "@/lib/types";
import { useI18n } from "../i18n";
import { Popover } from "../popover";
import { Empty, Field, Sheet, Stepper, useConfirm, useRun } from "../ui";
import type { Bank } from "./floor-view";
import { MenuPicker } from "./menu-picker";
import { CustomerSheet, DiscountSheet, PaySheet } from "./pay-sheets";

const detail = (i: FloorItem) => [...i.options.map((o) => o.name), i.note].filter(Boolean).join(", ");

function Head({ table, sub, onClose, menu }: { table: FloorTable; sub: string; onClose: () => void; menu?: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <header className="flex items-start gap-2 pt-4 pr-3 pb-3 pl-5 max-lg:pl-2">
      <button className="iconbtn lg:hidden" aria-label={t("Về sơ đồ bàn")} onClick={onClose}><ArrowLeft className="size-5" aria-hidden /></button>
      <div className="min-w-0 flex-1"><h2 className="text-xl font-semibold">{t("Bàn {n}", { n: table.name })}</h2><p className="text-sm text-pretty text-muted">{sub}</p></div>
      {menu}
    </header>
  );
}

export function EmptyTable({ table, floor, reload, onClose }: { table: FloorTable; floor: Floor; reload: () => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const [guests, setGuests] = useState(2);
  const open = (reservation?: string, n = guests) => run(async () => { await rpc("staff_open_table", { p_table: table.id, p_guests: n, p_reservation: reservation ?? null }); await reload(); }, t("Đã mở bàn {n}", { n: table.name }));
  const waiting = floor.reservations.filter((r) => r.table_id === table.id || !r.table_id);
  return (
    <div className="h-full overflow-y-auto">
      <Head table={table} sub={t("Đang trống, {n} ghế", { n: table.seats })} onClose={onClose} />
      <div className="grid gap-4 border-y border-border px-5 py-4">
        <div className="flex items-center justify-between gap-3"><span className="font-medium">{t("Số khách")}</span><Stepper label={t("Số khách")} value={guests} max={100} onChange={setGuests} /></div>
        <button className="btn btn-primary min-h-13 w-full text-base" disabled={busy} onClick={() => open()}>{t("Mở bàn")}</button>
      </div>
      {waiting.length > 0 && (
        <section className="px-5 py-4">
          <h3 className="font-semibold">{t("Khách đặt trước tối nay")}</h3>
          <ul className="divide-y divide-border">
            {waiting.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0"><span className="block font-medium text-pretty"><span className="num">{time(r.starts_at)}</span> {r.name}</span><span className="block text-sm text-muted">{r.table_id ? t("{n} người, đã xếp bàn này", { n: r.party_size }) : t("{n} người, chưa xếp bàn", { n: r.party_size })}</span></span><button className="btn btn-outline min-h-10 shrink-0 px-3.5 text-sm" disabled={busy} onClick={() => open(r.id, r.party_size)}>{t("Khách đã đến")}</button></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

type View = "discount" | "customer" | "move" | "menu" | "walkout";
type Props = { table: FloorTable; session: FloorSession; floor: Floor; role: Role; menu: Category[]; bank: Bank; pointValue: number; reload: () => Promise<void>; onClose: () => void; onMoved: (table: string) => void; paying: boolean; setPaying: (v: boolean) => void };

export function SessionPanel({ table, session: s, floor, role, menu, bank, pointValue, reload, onClose, onMoved, paying, setPaying }: Props) {
  const { t, vnd } = useI18n();
  const { run, busy } = useRun();
  const [guests, setGuests] = useState(2);
  const [view, setView] = useState<View | null>(null);
  const [cancel, setCancel] = useState<FloorItem | null>(null);
  const act = (fn: string, args: Record<string, unknown>, done?: string) => run(async () => { await rpc(fn, args); await reload(); }, done);
  const cashier = role === "owner" || role === "cashier";
  const waiting = s.orders.filter((o) => o.status === "awaiting");
  const items = s.orders.filter((o) => o.status === "accepted").flatMap((o) => o.items);
  const remaining = s.bill.total - s.bill.paid;
  const unserved = items.filter((i) => ["queued", "making", "ready"].includes(i.status));
  const pending = s.status === "pending";
  const close = () => setView(null);

  const more = !pending && (
    <Popover className="iconbtn" panel="w-64" aria-label={t("Thao tác khác")} button={<Ellipsis className="size-5" aria-hidden />}>
      {(shut) => (
        <>
          <p className="flex items-baseline justify-between px-3 py-2 text-muted">{t("Mã bàn")}<strong className="num text-lg font-semibold tracking-widest text-foreground">{s.join_code}</strong></p>
          <button className="menuitem" onClick={() => { shut(); setView("move"); }}><ArrowLeftRight className="size-5 shrink-0" aria-hidden />{t("Chuyển, gộp bàn")}</button>
          {cashier && <button className="menuitem" onClick={() => { shut(); setView("customer"); }}><Star className="size-5 shrink-0" aria-hidden />{t("Khách thân thiết")}</button>}
          {cashier && <a className="menuitem" href={`/staff/bill/${s.id}`} target="_blank"><Printer className="size-5 shrink-0" aria-hidden />{t("In tạm tính")}</a>}
          {cashier && remaining > 0 && <button className="menuitem text-danger" onClick={() => { shut(); setView("walkout"); }}><TriangleAlert className="size-5 shrink-0" aria-hidden />{t("Khách đi chưa trả đủ")}</button>}
        </>
      )}
    </Popover>
  );
  return (
    <div className="flex h-full flex-col max-md:min-h-[calc(100dvh-9rem)]">
      <Head table={table} onClose={onClose} menu={more} sub={pending ? t("Khách vừa quét QR, chờ mở bàn") : t("{n} khách, vào lúc {time}", { n: s.guest_count, time: time(s.opened_at!) })} />
      <div className="min-h-0 flex-1 overflow-y-auto border-y border-border max-md:border-b-0">
        {s.calls.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-3 border-b border-border bg-accent-soft py-2 pr-3 pl-5">
            <span className="font-medium text-pretty text-accent-ink">{c.kind === "bill" ? t("Gọi tính tiền") : t("Gọi nhân viên")}, <span className="num">{time(c.created_at)}</span></span>
            <button className="btn btn-outline min-h-10 shrink-0 px-3.5 text-sm" disabled={busy} onClick={() => act("resolve_call", { p_call: c.id })}>{t("Đã tới bàn")}</button>
          </div>
        ))}
        {waiting.length > 0 && (
          <section className={`px-5 py-4 ${pending ? "" : "border-b border-border"}`}>
            <h3 className="font-semibold">{pending ? t("Đơn đầu tiên") : t("Đơn từ máy chưa có mã bàn")}</h3>
            <p className="text-sm text-pretty text-muted">{pending ? t("Kiểm tra có khách ngồi tại bàn rồi mới mở.") : t("Hỏi khách tại bàn trước khi nhận.")}</p>
            {waiting.map((o) => (
              <div key={o.id} className="mt-3">
                <ul className="grid gap-2">{o.items.filter((i) => i.status === "awaiting").map((i) => <li key={i.id} className="flex gap-3"><b className="num w-4 font-semibold">{i.qty}</b><span className="min-w-0 flex-1"><span className="block font-medium text-pretty">{i.name}</span>{detail(i) && <span className="block text-sm text-pretty text-muted">{detail(i)}</span>}</span><span className="num">{vnd(i.line_total)}</span></li>)}</ul>
                <div className="mt-3 flex gap-2">
                  <button className="btn btn-outline flex-1" disabled={busy} onClick={() => act("reject_order", { p_order: o.id, p_reason: k("Không có khách tại bàn") }, t("Đã từ chối đơn"))}>{t("Từ chối")}</button>
                  {!pending && <button className="btn btn-primary flex-1" disabled={busy} onClick={() => act("approve_orders", { p_session: s.id, p_orders: [o.id], p_guests: null }, t("Đã nhận đơn"))}>{t("Nhận đơn")}</button>}
                </div>
              </div>
            ))}
          </section>
        )}
        {!pending && (items.length > 0 ? (
          <ul className="divide-y divide-border px-5">
            {items.map((i) => {
              const off = i.status === "cancelled";
              return (
                <li key={i.id} className="flex gap-3 py-3">
                  <b className="num w-4 font-semibold">{i.qty}</b>
                  <div className="min-w-0 flex-1">
                    <p className={`font-medium text-pretty ${off ? "text-muted line-through" : ""}`}>{i.name}</p>
                    {detail(i) && <p className="text-sm text-pretty text-muted">{detail(i)}</p>}
                    {i.status === "ready" ? <button className="link text-left text-sm text-success" disabled={busy} onClick={() => act("set_items_status", { p_items: [i.id], p_status: "served" })}>{t("Chờ mang ra, bấm khi đã mang")}</button>
                      : i.status !== "served" && <p className={`text-sm ${off ? "text-danger" : "text-muted"}`}>{t(statusLabel[i.status])}{off && `: ${t(i.cancel_reason)}`}</p>}
                  </div>
                  <span className={`num ${off ? "text-muted line-through" : ""}`}>{vnd(i.line_total)}</span>
                  {!off && (cashier || i.status === "queued") && <button className="iconbtn -my-2.5 -mr-3 w-8 text-muted" aria-label={t("Hủy {name}", { name: i.name })} onClick={() => setCancel(i)}><Ellipsis className="size-5" aria-hidden /></button>}
                </li>
              );
            })}
          </ul>
        ) : waiting.length === 0 && <Empty icon={Utensils}>{t("Chưa có món nào.")}</Empty>)}
      </div>

      {pending ? (
        <div className="grid gap-3 px-5 py-4 max-md:sticky max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:z-10 max-md:border-t max-md:border-border max-md:bg-surface">
          <div className="flex items-center justify-between gap-3"><span className="font-medium">{t("Số khách")}</span><Stepper label={t("Số khách")} value={guests} max={100} onChange={setGuests} /></div>
          <button className="btn btn-accent min-h-13 w-full text-base" disabled={busy} onClick={() => act("approve_orders", { p_session: s.id, p_orders: waiting.map((o) => o.id), p_guests: guests }, t("Đã mở bàn {n}, món đã vào quầy", { n: table.name }))}>{t("Mở bàn")}</button>
        </div>
      ) : (
        <div className="grid gap-1.5 px-5 py-4 max-md:sticky max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:z-10 max-md:border-t max-md:border-border max-md:bg-surface">
          <dl className="grid gap-1.5">
            {(s.bill.discount > 0 || s.bill.points_discount > 0 || s.bill.paid > 0) && <Row a={t("Tiền món")} b={vnd(s.bill.subtotal)} />}
            {s.bill.discount > 0 && <Row a={`${s.discount_percent && !s.discount_amount ? t("Giảm {n}%", { n: s.discount_percent }) : t("Giảm giá")}, ${s.discount_reason}`} b={`-${vnd(s.bill.discount)}`} />}
            {s.bill.points_discount > 0 && <Row a={t("Đổi {n} điểm", { n: s.points_to_redeem })} b={`-${vnd(s.bill.points_discount)}`} />}
            {s.payments.map((p) => <Row key={p.id} a={p.method === "cash" ? t("Đã thu tiền mặt, {time}", { time: time(p.created_at) }) : t("Đã nhận chuyển khoản, {time}", { time: time(p.created_at) })} b={`-${vnd(p.amount)}`} />)}
            {s.customer && <Row a={s.customer.name || t("Khách thân thiết")} b={t("{n} điểm", { n: s.customer.points })} />}
            <div className="flex items-baseline justify-between pt-1"><dt className="font-semibold">{t("Cần thu")}</dt><dd className="num text-2xl font-semibold">{vnd(remaining)}</dd></div>
          </dl>
          <div className="mt-3 flex gap-2"><button className="btn btn-outline flex-1" onClick={() => setView("menu")}>{t("Gọi món hộ")}</button>{cashier && <button className="btn btn-outline flex-1" onClick={() => setView("discount")}>{t("Giảm giá")}</button>}</div>
          {remaining <= 0 ? <button className="btn btn-primary min-h-13 text-base" disabled={busy} onClick={() => act("close_zero_bill", { p_session: s.id }, t("Đã đóng bàn {n}", { n: table.name }))}>{t("Đóng bàn, bill 0đ")}</button>
            : cashier ? <button className={`btn min-h-13 text-base ${s.calls.some((c) => c.kind === "bill") ? "btn-accent" : "btn-primary"}`} disabled={busy || !floor.shift_open} onClick={() => setPaying(true)}>{floor.shift_open ? t("Thu tiền") : t("Mở ca để thu tiền")}</button>
            : <p className="pt-1 text-center text-sm text-muted">{t("Thu ngân sẽ thu tiền bàn này.")}</p>}
        </div>
      )}

      {paying && cashier && remaining > 0 && <PaySheet session={s} table={table.name} bank={bank} unserved={unserved.length} onClose={() => setPaying(false)} reload={reload} />}
      {view === "discount" && <DiscountSheet session={s} onClose={close} reload={reload} />}
      {view === "customer" && <CustomerSheet session={s} pointValue={pointValue} onClose={close} reload={reload} />}
      {view === "menu" && <MenuPicker menu={menu} table={table.name} sessionId={s.id} onClose={close} reload={reload} />}
      {view === "move" && <MoveSheet session={s} table={table} floor={floor} onClose={close} onDone={async (to) => { await reload(); close(); onMoved(to); }} />}
      <ReasonSheet open={view === "walkout"} onClose={close} title={t("Đóng bill chưa thu đủ")} label={t("Còn {money} chưa thu. Ghi lý do để chủ quán xem lại.", { money: vnd(remaining) })} presets={[k("Khách bỏ về"), k("Chủ quán mời")]} confirm={t("Đóng bill")} busy={busy}
        onSubmit={async (r) => { if (await act("walkout_session", { p_session: s.id, p_reason: r }, t("Đã đóng bill"))) close(); }} />
      <ReasonSheet open={!!cancel} onClose={() => setCancel(null)} title={t("Hủy {qty} {name}", { qty: cancel?.qty ?? "", name: cancel?.name ?? "" })} label={t("Lý do hủy")} presets={[k("Khách đổi ý"), k("Gọi nhầm"), k("Hết nguyên liệu"), k("Món làm lỗi")]} confirm={t("Hủy món")} busy={busy}
        onSubmit={async (r) => { if (await act("set_items_status", { p_items: [cancel!.id], p_status: "cancelled", p_reason: r }, t("Đã hủy món"))) setCancel(null); }} />
    </div>
  );
}

const Row = ({ a, b }: { a: string; b: string }) => <div className="flex justify-between gap-3 text-muted"><dt className="text-pretty">{a}</dt><dd className="num shrink-0">{b}</dd></div>;

/** Lý do chọn sẵn lưu bằng tiếng Việt, màn nào hiện thì dịch lại. */
export function ReasonSheet({ open, onClose, title, label, presets, confirm, busy, onSubmit }: { open: boolean; onClose: () => void; title: string; label: string; presets: string[]; confirm: string; busy: boolean; onSubmit: (reason: string) => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  return (
    <Sheet open={open} onClose={() => { setReason(""); onClose(); }} title={title} footer={<button className="btn btn-danger min-h-12 w-full" disabled={busy || !reason.trim()} onClick={() => { onSubmit(reason); setReason(""); }}>{confirm}</button>}>
      <div className="mb-4 flex flex-wrap gap-2">{presets.map((p) => <button key={p} className="chip" aria-pressed={reason === p} onClick={() => setReason(p)}>{t(p)}</button>)}</div>
      <Field label={label}><input className="field" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Sheet>
  );
}

function MoveSheet({ session, table, floor, onClose, onDone }: { session: FloorSession; table: FloorTable; floor: Floor; onClose: () => void; onDone: (table: string) => void }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const ask = useConfirm();
  const others = floor.tables.filter((x) => x.id !== table.id);
  const of = (x: FloorTable) => floor.sessions.find((s) => s.table_id === x.id);
  const free = others.filter((x) => !of(x)), taken = others.filter((x) => of(x)?.status === "open");
  const merge = async (x: FloorTable) => {
    if (!await ask({ title: t("Gộp bàn {a} vào bàn {b}?", { a: table.name, b: x.name }), body: t("Toàn bộ món chuyển sang bill bàn {b}. Không tách lại được.", { b: x.name }), yes: t("Gộp bàn") })) return;
    void run(async () => { await rpc("merge_session", { p_from: session.id, p_into: of(x)!.id }); onDone(x.id); }, t("Đã gộp vào bàn {n}", { n: x.name }));
  };
  return (
    <Sheet open onClose={onClose} title={t("Chuyển hoặc gộp bàn {n}", { n: table.name })}>
      <h3 className="mb-2 font-semibold">{t("Chuyển sang bàn trống")}</h3>
      {free.length > 0 ? <div className="grid grid-cols-4 gap-2">{free.map((x) => <button key={x.id} className="btn btn-outline min-h-14 text-lg" disabled={busy} onClick={() => run(async () => { await rpc("move_session", { p_session: session.id, p_table: x.id }); onDone(x.id); }, t("Đã chuyển sang bàn {n}", { n: x.name }))}>{x.name}</button>)}</div> : <p className="text-muted">{t("Không còn bàn trống.")}</p>}
      {taken.length > 0 && <><h3 className="mt-6 mb-2 font-semibold">{t("Gộp bill vào bàn đang có khách")}</h3><div className="grid grid-cols-4 gap-2">{taken.map((x) => <button key={x.id} className="btn btn-outline min-h-14 text-lg" disabled={busy} onClick={() => merge(x)}>{x.name}</button>)}</div></>}
    </Sheet>
  );
}
