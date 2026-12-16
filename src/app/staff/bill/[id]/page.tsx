import { notFound } from "next/navigation";
import { PrintButton } from "@/components/staff/print-button";
import { Qr } from "@/components/staff/pay-sheets";
import { requireStaff } from "@/lib/auth";
import { dateTime } from "@/lib/domain/business-day";
import { vnd } from "@/lib/domain/pricing";
import { staffDb } from "@/lib/supabase/server";
import type { BillDetail } from "@/lib/types";
import { billMemo, vietQR } from "@/lib/vietqr";

/** Bill khổ giấy nhiệt 80mm. */
export default async function BillPage({ params }: PageProps<"/staff/bill/[id]">) {
  await requireStaff("cashier");
  const { id } = await params;
  const db = await staffDb();
  const [{ data: b }, { data: v }] = await Promise.all([db.rpc("bill_detail", { p_session: id }) as unknown as Promise<{ data: BillDetail | null }>, db.from("settings").select("*").single()]);
  if (!b || !v) notFound();
  const left = b.bill.total - b.bill.paid;
  const row = (a: string, c: string, strong = false) => <div className={`flex justify-between gap-2 ${strong ? "text-base font-bold" : ""}`}><span>{a}</span><span className="num">{c}</span></div>;
  return (
    <main className="min-h-0 flex-1 p-4 md:overflow-y-auto print:overflow-visible print:p-0">
      <style>{"@page { size: 80mm auto; margin: 3mm }"}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[80mm] justify-center"><PrintButton>In bill</PrintButton></div>
      <article className="mx-auto w-[74mm] bg-white p-2 text-[12px] leading-snug text-black print:p-0">
        <header className="mb-2 text-center"><h1 className="text-2xl font-semibold">{v.venue_name}</h1>{v.address && <p>{v.address}</p>}{v.phone && <p>{v.phone}</p>}</header>
        <p className="text-center text-sm font-bold">{b.status !== "closed" ? "PHIẾU TẠM TÍNH" : b.close_reason === "paid" ? "PHIẾU THANH TOÁN" : "BILL CHƯA THU ĐỦ"}</p>
        <div className="my-2 border-y border-dashed border-black py-1">{row(`Bàn ${b.table}`, `Bill ${b.bill_no}`)}{b.opened_at && row("Giờ vào", dateTime(b.opened_at))}{b.closed_at && row("Giờ ra", dateTime(b.closed_at))}{b.closed_by && row("Thu ngân", b.closed_by)}{b.customer && row("Khách", b.customer)}</div>
        {b.items.filter((i) => i.status !== "cancelled" && i.status !== "awaiting").map((i) => (
          <div key={i.id} className="mb-1">{row(`${i.qty} x ${i.name}`, vnd(i.line_total))}{i.options.length > 0 && <p className="pl-4">{i.options.map((o) => o.name).join(", ")}</p>}</div>
        ))}
        <div className="mt-2 border-t border-dashed border-black pt-1">
          {b.bill.subtotal !== b.bill.total && row("Tiền món", vnd(b.bill.subtotal))}{b.bill.discount > 0 && row("Giảm giá", `-${vnd(b.bill.discount)}`)}{b.bill.points_discount > 0 && row("Đổi điểm", `-${vnd(b.bill.points_discount)}`)}
          {row("Tổng", vnd(b.bill.total), true)}{b.payments.filter((p) => !p.voided).map((p) => <div key={p.id}>{row(p.method === "cash" ? "Tiền mặt" : "Chuyển khoản", vnd(p.amount))}</div>)}{left > 0 && b.bill.paid > 0 && row("Còn lại", vnd(left), true)}
        </div>
        {b.status === "open" && left > 0 && v.bank_bin && v.bank_account && <div className="mt-3 flex flex-col items-center text-center"><Qr text={vietQR({ bin: v.bank_bin, account: v.bank_account, amount: left, memo: billMemo(b.bill_no) })} className="w-40" /><p>{v.bank_holder}, {v.bank_name}</p><p>Nội dung {billMemo(b.bill_no)}</p></div>}
        <p className="mt-3 text-center">Phiếu này không phải hóa đơn thuế.</p><p className="text-center">Cảm ơn và hẹn gặp lại.</p>
      </article>
    </main>
  );
}
