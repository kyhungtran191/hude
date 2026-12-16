"use client";
import { CalendarDays, Ellipsis, Phone, Plus } from "lucide-react";
import { useState } from "react";
import { fromLocalInput, time, toLocalInput } from "@/lib/domain/business-day";
import { normalizePhone } from "@/lib/domain/points";
import { k } from "@/lib/i18n/core";
import { db, must, rpc } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { DatePicker, Select, TimePicker } from "../pickers";
import { Popover } from "../popover";
import { Empty, Field, Group, Sheet, Stepper, useConfirm, useRun, useToast, Wait } from "../ui";
import { StaffPage } from "./shell";

type R = { id: string; name: string; phone: string; party_size: number; starts_at: string; note: string; status: "requested" | "confirmed" | "seated" | "cancelled" | "no_show"; table_id: string | null };
const label = { requested: k("Chờ gọi xác nhận"), confirmed: k("Đã xác nhận"), seated: k("Đã đến"), cancelled: k("Đã hủy"), no_show: k("Không đến") };

export function ReservationsView() {
  const { t, day } = useI18n();
  const { data, offline, reload } = useLive(async () => ({
    list: await must<R[]>(db().from("reservations").select("id,name,phone,party_size,starts_at,note,status,table_id").gte("starts_at", new Date(Date.now() - 12 * 3600_000).toISOString()).order("starts_at").limit(300)),
    tables: await must<{ id: string; name: string; seats: number }[]>(db().from("tables").select("id,name,seats").eq("active", true).order("sort")),
  }), ["reservations"]);
  const { run, busy } = useRun();
  const ask = useConfirm();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const set = async (r: R, status: string, table: string | null, done: string) => {
    let clash = "";
    const save = (force: boolean) => run(async () => {
      clash = (await rpc<{ clash?: string }>("set_reservation", { p_id: r.id, p_status: status, p_table: table, p_force: force })).clash ?? "";
      if (!clash) await reload();
    });
    if (!await save(false)) return;
    if (clash && !(await ask({ title: t("Bàn này đã có người giữ"), body: t("Đã giữ cho {name}. Vẫn xếp thêm khách này vào bàn?", { name: clash }), yes: t("Vẫn xếp") }) && await save(true))) return;
    toast(done);
  };
  const days = [...new Set(data?.list.map((r) => day(r.starts_at)))];
  const calls = data?.list.filter((r) => r.status === "requested").length ?? 0;
  return (
    <StaffPage title={t("Đặt bàn##mục")} offline={offline} extra={<>{calls > 0 && <p className="font-medium text-accent-ink max-md:flex-1">{t("{n} khách chờ gọi xác nhận", { n: calls })}</p>}<button className="btn btn-primary md:ml-auto" onClick={() => setAdding(true)}><Plus className="size-5" aria-hidden />{t("Thêm đặt bàn")}</button></>}>
      {!data ? <Wait offline={offline} retry={reload} text={t("Chưa tải được đặt bàn. Kiểm tra mạng rồi thử lại.")} className="grid max-w-4xl gap-3 p-4 md:p-5" block="h-28" n={4} />
        : !data.list.length ? <Empty icon={CalendarDays}>{t("Chưa có ai đặt bàn. Khách đặt từ trang web sẽ hiện ở đây.")}</Empty> : (
        <div className="max-w-4xl space-y-6 p-4 pt-1 md:px-5">
          {days.map((d) => (
            <section key={d}><h2 className="mb-2 font-semibold first-letter:uppercase">{d}</h2>
              <ul className="card divide-y divide-border">{data.list.filter((r) => day(r.starts_at) === d).map((r) => {
                const live = r.status === "requested" || r.status === "confirmed";
                return (
                  <li key={r.id} className={`flex gap-4 p-4 ${live ? "" : "text-muted"}`}>
                    <b className="num w-12 shrink-0 text-lg leading-snug font-semibold">{time(r.starts_at)}</b>
                    <div className="grid min-w-0 flex-1 gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
                      <div className="min-w-0">
                        <p className="text-lg leading-snug font-semibold text-pretty">{r.name}, {t("{n} người", { n: r.party_size })}</p>
                        <p className={r.status === "requested" ? "font-medium text-accent-ink" : "text-muted"}>{t(label[r.status])}</p>
                        {r.note && <p className="mt-1 text-pretty">{r.note}</p>}
                        {live && <a className="link" href={`tel:${r.phone}`}><Phone className="mr-2 size-4" aria-hidden /><span className="num">{r.phone}</span></a>}
                      </div>
                      {live && <div className="flex items-center gap-2 max-sm:flex-wrap">
                        <Select className="w-44 max-sm:flex-1" label={t("Bàn cho {name}", { name: r.name })} disabled={busy} value={r.table_id ?? ""} onChange={(v) => set(r, "confirmed", v || null, t("Đã xếp bàn và xác nhận"))} options={[{ value: "", label: t("Chưa xếp bàn") }, ...data.tables.map((x) => ({ value: x.id, label: t("Bàn {n}, {seats} ghế", { n: x.name, seats: x.seats }) }))]} />
                        {r.status === "requested" && <button className="btn btn-primary max-sm:order-last max-sm:w-full" disabled={busy} onClick={() => set(r, "confirmed", r.table_id, t("Đã xác nhận"))}>{t("Đã gọi xác nhận")}</button>}
                        <Popover className="iconbtn" aria-label={t("Thao tác với {name}", { name: r.name })} button={<Ellipsis className="size-5" aria-hidden />}>
                          {(close) => (
                            <>
                              {r.status === "confirmed" && <button className="menuitem" onClick={() => { close(); void set(r, "no_show", r.table_id, t("Đã ghi không đến")); }}>{t("Khách không đến")}</button>}
                              <button className="menuitem text-danger" onClick={async () => { close(); if (await ask({ title: t("Hủy đặt bàn của {name}?", { name: r.name }), yes: t("Hủy đặt bàn") })) void set(r, "cancelled", r.table_id, t("Đã hủy đặt bàn")); }}>{t("Hủy đặt bàn")}</button>
                            </>
                          )}
                        </Popover>
                      </div>}
                    </div>
                  </li>);
              })}</ul></section>
          ))}
          <p className="text-muted">{t("Khi khách tới, mở mục Bàn, chọn bàn rồi bấm “Khách đã đến”.")}</p>
        </div>
      )}
      {adding && <AddSheet onClose={() => setAdding(false)} reload={reload} />}
    </StaffPage>
  );
}

function AddSheet({ onClose, reload }: { onClose: () => void; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const [today] = useState(() => toLocalInput(new Date()).slice(0, 10));
  const [f, setF] = useState({ name: "", phone: "", date: today, hour: "20:00", size: 2, note: "" });
  const phone = normalizePhone(f.phone);
  return (
    <Sheet open onClose={onClose} title={t("Thêm đặt bàn")} footer={<button className="btn btn-primary min-h-12 w-full" disabled={busy || !f.name.trim() || !phone} onClick={async () => { if (await run(async () => { await rpc("staff_reserve", { p_name: f.name, p_phone: phone, p_size: f.size, p_at: fromLocalInput(`${f.date}T${f.hour}`).toISOString(), p_note: f.note }); await reload(); }, t("Đã thêm đặt bàn"))) onClose(); }}>{t("Thêm đặt bàn")}</button>}>
      <div className="grid gap-5">
        <Field label={t("Tên khách")}><input className="field" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t("Số điện thoại")}><input className="field num" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Group label={t("Ngày đến")}><DatePicker label={t("Ngày đến")} value={f.date} min={today} onChange={(date) => setF({ ...f, date })} /></Group>
          <Group label={t("Giờ đến")}><TimePicker label={t("Giờ đến")} value={f.hour} onChange={(hour) => setF({ ...f, hour })} /></Group>
        </div>
        <Group label={t("Số người")}><Stepper label={t("Số người")} value={f.size} onChange={(size) => setF({ ...f, size })} /></Group>
        <Field label={t("Ghi chú")}><input className="field" maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Sheet>
  );
}
