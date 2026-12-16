"use client";
import { useState } from "react";
import { dateTime } from "@/lib/domain/business-day";
import { db, must, rpc } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Field, useConfirm, useRun, Wait } from "../ui";
import { Money } from "./pay-sheets";
import { StaffPage } from "./shell";

type Shift = { id: string; opened_at: string; closed_at: string | null; opening_cash: number; counted_cash: number | null; expected_cash: number | null; note: string; opener: { name: string }; closer: { name: string } | null };

export function ShiftView() {
  const { t, vnd } = useI18n();
  const { data, offline, reload } = useLive(async () => {
    const list = await must<Shift[]>(db().from("shifts").select("*,opener:staff!shifts_opened_by_fkey(name),closer:staff!shifts_closed_by_fkey(name)").order("opened_at", { ascending: false }).limit(30));
    const open = list.find((s) => !s.closed_at);
    const pays = open ? await must<{ method: string; amount: number }[]>(db().from("payments").select("method,amount").eq("shift_id", open.id).is("voided_at", null)) : [];
    const sum = (m: string) => pays.filter((p) => p.method === m).reduce((s, p) => s + p.amount, 0);
    return { list, open, cash: sum("cash"), transfer: sum("transfer"), count: pays.length };
  }, ["table_sessions"]);
  const { run, busy } = useRun();
  const ask = useConfirm();
  const [opening, setOpening] = useState(0);
  const [counted, setCounted] = useState<number | null>(null);
  const [note, setNote] = useState("");
  if (!data) return <StaffPage title={t("Ca thu ngân")} offline={offline}><Wait offline={offline} retry={reload} text={t("Chưa tải được ca. Kiểm tra mạng rồi thử lại.")} className="grid max-w-5xl gap-4 p-4 md:p-5 lg:grid-cols-2" block="h-72" n={2} /></StaffPage>;
  const { open } = data;
  const expected = open ? open.opening_cash + data.cash : 0;
  const diff = counted === null ? null : counted - expected;
  const gap = (n: number) => (n === 0 ? t("Khớp") : n > 0 ? t("Dư {money}", { money: vnd(n) }) : t("Thiếu {money}", { money: vnd(-n) }));
  const past = data.list.filter((s) => s.closed_at);
  const close = async () => {
    if (!await ask({ title: t("Chốt ca?"), body: t("Sau khi chốt không hủy được các khoản thu trong ca."), yes: t("Chốt ca") })) return;
    void run(async () => { await rpc("close_shift", { p_counted: counted, p_note: note }); setCounted(null); setNote(""); await reload(); }, t("Đã chốt ca"));
  };
  const line = (a: string, b: string | number, cls = "") => <div className={`flex justify-between gap-4 py-2 ${cls}`}><dt>{a}</dt><dd className="num">{b}</dd></div>;
  return (
    <StaffPage title={t("Ca thu ngân")} offline={offline} extra={open && <p className="text-muted">{t("{name} mở ca lúc {time}", { name: open.opener.name, time: dateTime(open.opened_at) })}</p>}>
      <div className="grid max-w-5xl items-start gap-4 p-4 pt-1 md:px-5 lg:grid-cols-2">
        {!open ? (
          <section className="card grid gap-4 p-5"><h2 className="text-lg font-semibold">{t("Mở ca")}</h2><Money label={t("Tiền mặt có sẵn trong két")} value={opening} onChange={setOpening} /><button className="btn btn-primary min-h-12 w-full" disabled={busy} onClick={() => run(async () => { await rpc("open_shift", { p_cash: opening }); setOpening(0); await reload(); }, t("Đã mở ca"))}>{t("Mở ca")}</button></section>
        ) : (
          <section className="card p-5">
            <h2 className="mb-1 text-lg font-semibold">{t("Ca đang mở")}</h2>
            <dl className="divide-y divide-border">{line(t("Tiền đầu ca"), vnd(open.opening_cash))}{line(t("Thu tiền mặt"), vnd(data.cash))}{line(t("Két phải có"), vnd(expected), "text-lg font-semibold")}{line(t("Thu chuyển khoản"), vnd(data.transfer), "text-muted")}{line(t("Số lần thu"), data.count, "text-muted")}</dl>
            <div className="mt-4 grid gap-4 border-t border-border pt-5"><h2 className="text-lg font-semibold">{t("Chốt ca")}</h2>
              <div><Money label={t("Tiền mặt đếm được trong két")} value={counted ?? 0} onChange={setCounted} />{diff !== null && <p className={`mt-2 font-semibold ${diff ? "text-danger" : "text-success"}`}>{gap(diff)}</p>}</div>
              <Field label={diff ? t("Giải thích phần chênh lệch") : t("Ghi chú")}><input className="field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <button className="btn btn-primary min-h-12 w-full" disabled={busy || counted === null} onClick={close}>{t("Chốt ca")}</button></div>
          </section>
        )}
        <section className="card p-5"><h2 className="mb-1 text-lg font-semibold">{t("Các ca trước")}</h2>{past.length ? <ul className="divide-y divide-border">{past.map((s) => <li key={s.id} className="flex flex-wrap justify-between gap-x-6 py-3"><span className="min-w-0"><span className="num font-medium">{dateTime(s.closed_at!)}</span><span className="block text-sm text-pretty text-muted">{t("{name} chốt", { name: s.closer?.name ?? "" })}{s.note && `. ${s.note}`}</span></span><span className="text-right"><span className="num">{vnd(s.counted_cash!)}</span><span className={`block text-sm ${s.counted_cash === s.expected_cash ? "text-success" : "text-danger"}`}>{gap(s.counted_cash! - s.expected_cash!)}</span></span></li>)}</ul> : <p className="py-2 text-muted">{t("Chưa chốt ca nào.")}</p>}</section>
      </div>
    </StaffPage>
  );
}
