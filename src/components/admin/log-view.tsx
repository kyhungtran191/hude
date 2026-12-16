"use client";
import { FileClock } from "lucide-react";
import { dateTime } from "@/lib/domain/business-day";
import { db, must } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Empty, Wait } from "../ui";
import { Bar } from "./frame";

type L = { id: number; at: string; action: string; detail: Record<string, string | number>; staff: { name: string } | null; table_sessions: { bill_no: number } | null };
const money = ["cancel_item", "discount", "walkout", "void_payment"];

export function LogView() {
  const { t, vnd } = useI18n();
  const { data, offline, reload } = useLive(() => must<L[]>(db().from("audit_log").select("id,at,action,detail,staff(name),table_sessions(bill_no)").order("id", { ascending: false }).limit(300)), ["table_sessions", "order_items"]);
  const text = ({ action, detail: d }: L) => {
    const reason = t(String(d.reason ?? ""));
    switch (action) {
      case "cancel_item": return t("Hủy {qty} {item}, {money}: {reason}", { qty: d.qty, item: d.item, money: vnd(Number(d.amount)), reason });
      case "discount": return Number(d.percent) || Number(d.amount) ? t("Giảm {what}: {reason}", { what: [Number(d.percent) && `${d.percent}%`, Number(d.amount) && vnd(Number(d.amount))].filter(Boolean).join(" + "), reason }) : t("Bỏ giảm giá");
      case "walkout": return t("Đóng bill thiếu {money}: {reason}", { money: vnd(Number(d.unpaid)), reason });
      case "void_payment": return t("Hủy khoản thu {money}: {reason}", { money: vnd(Number(d.amount)), reason });
      case "reject_order": return t("Từ chối đơn: {reason}", { reason });
      case "move_table": return t("Chuyển bàn {a} sang {b}", { a: d.from, b: d.to });
      case "merge_table": return t("Gộp bàn {a} vào {b}", { a: d.from, b: d.to });
      case "reset_pin": return t("Đặt lại PIN khách số cuối {n}", { n: d.phone_end });
      default: return action;
    }
  };
  return (
    <>
      <Bar text={t("300 thao tác gần nhất có thể làm thay đổi tiền hoặc bill. Không ai sửa được danh sách này.")} />
      {!data ? <div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được danh sách. Kiểm tra mạng rồi thử lại.")} className="grid gap-2" block="h-16" /></div>
        : !data.length ? <div className="card"><Empty icon={FileClock}>{t("Chưa có thao tác nào.")}</Empty></div>
        : <ul className="card divide-y divide-border">{data.map((l) => <li key={l.id} className="px-4 py-3 md:px-5"><p className={`text-pretty ${money.includes(l.action) ? "font-medium" : ""}`}>{text(l)}</p><p className="text-sm text-muted">{[l.staff?.name, dateTime(l.at), l.table_sessions && t("bill {n}", { n: l.table_sessions.bill_no })].filter(Boolean).join(", ")}</p></li>)}</ul>}
    </>
  );
}
