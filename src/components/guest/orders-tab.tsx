"use client";
import { Check, CircleX, Clock, Loader, Martini, type LucideIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { progress, statusLabel } from "@/lib/domain/order-status";
import { k } from "@/lib/i18n/core";
import type { BillLine, GuestState } from "@/lib/types";
import { useI18n } from "../i18n";
import { Hourglass, Logo } from "../logo";
import { Empty, useConfirm, useRun } from "../ui";
import type { Act } from "./guest-app";

type Local = (s: string) => string;

function headline(state: GuestState) {
  if (state.phase === "waiting") return [k("Đang chờ nhân viên mở bàn"), k("Đơn của bạn đã tới nhân viên. Họ sẽ ra bàn trong chốc lát.")];
  const live = state.items?.filter((i) => i.status !== "cancelled") ?? [];
  if (!live.length) return [k("Bàn đã mở"), k("Chọn món đầu tiên, quầy sẽ nhận ngay.")];
  if (live.some((i) => i.status === "ready")) return [k("Món đang tới bàn bạn"), k("Quầy đã làm xong, nhân viên sắp mang ra.")];
  if (live.some((i) => i.status === "making")) return [k("Quầy đang làm món"), k("Ngồi nghe nhạc một chút nhé.")];
  if (live.some((i) => i.status === "queued")) return [k("Quầy đã nhận đơn"), k("Món sẽ được làm theo thứ tự.")];
  return [k("Đủ món rồi"), k("Gọi thêm lúc nào cũng được.")];
}

export function OrdersTab({ state, act, token, local, goMenu }: { state: GuestState; act: Act; token: string; local: Local; goMenu: () => void }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const ask = useConfirm();
  const [code, setCode] = useState("");
  const key = `hude-seen-${token}`;
  const seen = useSyncExternalStore(() => () => {}, () => sessionStorage.getItem(key), () => null);
  const join = <Join code={code} setCode={setCode} busy={busy} onJoin={() => run(() => act("join", { code }), t("Đã vào bàn"))} />;

  if (state.phase === "new") {
    if (state.last && state.last.id !== seen) {
      const { last } = state;
      return (
        <main className="grid gap-4 px-4 pb-4">
          {last.reason === "paid" ? (
            <>
              <div className="flex flex-col items-center gap-2 pt-4 text-center"><Logo className="mb-1 w-20" /><h2 className="text-2xl font-semibold text-balance">{t("Cảm ơn bạn đã ghé HUDE")}</h2><p className="text-muted">{t("Bill số {n} đã thanh toán xong.", { n: last.bill_no })}</p></div>
              <div className="card"><Lines items={last.items} local={local} /><Totals subtotal={last.subtotal} discount={last.discount} total={last.total} label={t("Đã trả")} /></div>
            </>
          ) : <Empty icon={CircleX}>{t("Đơn vừa rồi đã hủy hoặc chưa được nhân viên duyệt. Bạn gửi lại hoặc nhờ nhân viên gần nhất giúp nhé.")}</Empty>}
          <button className="btn btn-outline min-h-12 w-full" onClick={() => { sessionStorage.setItem(key, last.id); goMenu(); }}>{t("Gọi món mới")}</button>
        </main>
      );
    }
    return (
      <main className="grid gap-3 px-4 pb-4">
        <Empty icon={Martini} action={<button className="btn btn-primary min-h-12 px-6" onClick={goMenu}>{t("Xem thực đơn")}</button>}>{t("Chưa có món nào. Chọn món trong thực đơn rồi gửi, bạn trả tiền khi về.")}</Empty>
        {state.can_join && join}
      </main>
    );
  }

  const items = state.items ?? [];
  const [title, sub] = headline(state);
  const billing = state.calls?.includes("bill");
  const cancel = async (i: BillLine) => {
    if (await ask({ title: t("Hủy {qty} {name}?", { qty: i.qty, name: local(i.name) }), yes: t("Hủy món") })) void run(() => act("cancel", { item: i.id }), t("Đã hủy món"));
  };
  return (
    <main className="grid gap-3 px-4 pb-4">
      <div className="flex items-center gap-4 py-2" role="status">
        <Hourglass p={progress(items)} className="h-16 w-auto shrink-0" />
        <div className="min-w-0"><h2 className="text-lg font-semibold text-pretty">{t(title)}</h2><p className="text-sm text-pretty text-muted">{t(sub)}</p></div>
      </div>
      {state.phase === "waiting" && state.can_join && join}
      {items.length > 0 && (
        <div className="card">
          <Lines items={items} local={local} onCancel={busy ? undefined : cancel} />
          {state.bill && <Totals subtotal={state.bill.subtotal} discount={state.bill.discount + state.bill.points_discount} total={state.bill.total} paid={state.bill.paid} />}
        </div>
      )}
      <div>
        <div className="flex gap-2">
          <button className="btn btn-outline min-h-12 flex-1" onClick={goMenu}>{t("Gọi thêm món")}</button>
          {state.phase === "open" && !!state.bill?.total && <button className="btn btn-primary min-h-12 flex-1" disabled={busy || billing} onClick={() => run(() => act("call", { kind: "bill" }), t("Thu ngân sẽ mang bill ra bàn"))}>{billing ? t("Thu ngân đang tới") : t("Gọi tính tiền")}</button>}
        </div>
        <p className="mt-2 text-center text-sm text-pretty text-muted">{t("Trả khi về, tiền mặt hoặc chuyển khoản.")}</p>
      </div>
      {state.code && (
        <div className="card flex items-center justify-between gap-4 p-4">
          <div><p className="font-semibold">{t("Mã bàn")}</p><p className="text-sm text-pretty text-muted">{t("Bạn cùng bàn quét QR rồi nhập mã này để gọi chung.")}</p></div>
          <strong className="num text-2xl font-semibold tracking-widest" data-testid="join-code">{state.code}</strong>
        </div>
      )}
    </main>
  );
}

function Join({ code, setCode, busy, onJoin }: { code: string; setCode: (s: string) => void; busy: boolean; onJoin: () => void }) {
  const { t } = useI18n();
  return (
    <form className="card p-4" onSubmit={(e) => { e.preventDefault(); onJoin(); }}>
      <label htmlFor="join" className="font-semibold">{t("Bạn cùng bàn đã gọi món?")}</label>
      <p className="mb-3 text-sm text-pretty text-muted">{t("Nhập mã 4 số trên điện thoại của họ để gọi chung một bill.")}</p>
      <div className="flex gap-2">
        <input id="join" className="field num min-w-0 text-xl tracking-widest" inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        <button className="btn btn-primary shrink-0" disabled={busy || code.length !== 4}>{t("Vào bàn")}</button>
      </div>
    </form>
  );
}

const look: Record<BillLine["status"], [LucideIcon, string]> = { awaiting: [Clock, "text-muted"], queued: [Clock, "text-muted"], making: [Loader, "text-accent-ink"], ready: [Check, "text-success"], served: [Check, "text-muted"], cancelled: [CircleX, "text-danger"] };

function Lines({ items, local, onCancel }: { items: BillLine[]; local: Local; onCancel?: (i: BillLine) => void }) {
  const { t, vnd, list } = useI18n();
  return (
    <ul className="divide-y divide-border px-4">
      {items.map((i) => {
        const [Icon, tone] = look[i.status], off = i.status === "cancelled";
        return (
          <li key={i.id} className="flex gap-3 py-3">
            <b className="num w-5 font-semibold">{i.qty}</b>
            <div className="min-w-0 flex-1">
              <p className={`font-semibold text-pretty ${off ? "text-muted line-through" : ""}`}>{local(i.name)}</p>
              {(i.options.length > 0 || i.note) && <p className="text-sm text-pretty text-muted">{list([...i.options.map((o) => local(o.name)), i.note])}</p>}
              <p className={`mt-0.5 inline-flex items-center gap-1.5 text-sm ${tone}`}><Icon className="size-3.5 shrink-0" aria-hidden />{t(statusLabel[i.status])}{off && i.cancel_reason && `: ${t(i.cancel_reason)}`}</p>
            </div>
            <div className="flex flex-col items-end">
              <span className={`num font-medium ${off ? "text-muted line-through" : ""}`}>{vnd(i.line_total)}</span>
              {onCancel && (i.status === "queued" || i.status === "awaiting") && <button className="link -mb-2 text-sm text-muted" onClick={() => onCancel(i)}>{t("Hủy")}</button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Totals({ subtotal, discount, total, paid = 0, label }: { subtotal: number; discount: number; total: number; paid?: number; label?: string }) {
  const { t, vnd } = useI18n();
  const row = (a: string, b: number, big = false) => <div className={`flex items-baseline justify-between ${big ? "" : "text-muted"}`}><dt className={big ? "font-semibold" : ""}>{a}</dt><dd className={`num ${big ? "text-xl font-semibold" : ""}`}>{vnd(b)}</dd></div>;
  return (
    <dl className="grid gap-1 border-t border-border px-4 py-3">
      {discount > 0 && <>{row(t("Tiền món"), subtotal)}{row(t("Giảm"), -discount)}</>}
      {row(label ?? t("Tạm tính"), total, !paid)}
      {paid > 0 && <>{row(t("Đã trả"), paid)}{row(t("Còn lại"), total - paid, true)}</>}
    </dl>
  );
}
