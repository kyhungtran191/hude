"use client";
import { useState } from "react";
import { ymdLabel } from "@/lib/domain/business-day";
import { k } from "@/lib/i18n/core";
import { useI18n } from "../i18n";
import { DatePicker, TimePicker } from "../pickers";
import { Field, Group, Stepper, useRun } from "../ui";

export function ReserveForm({ min, max, phone }: { min: string; max: string; phone: string }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const [f, setF] = useState({ name: "", phone: "", date: min, hour: "20:00", size: 2, note: "" });
  const [done, setDone] = useState(false);
  if (done) {
    return (
      <div role="status" className="card p-5">
        <h2 className="text-lg font-semibold">{t("Đã gửi yêu cầu đặt bàn")}</h2>
        <p className="mt-2">{t("{name}, {n} người, {hour} ngày {date}.", { name: f.name, n: f.size, hour: f.hour, date: ymdLabel(f.date) })}</p>
        <p className="mt-2 text-pretty text-muted">{t("Bàn được giữ sau khi quán gọi xác nhận tới số {phone}.", { phone: f.phone })}{phone && ` ${t("Cần gấp, gọi {phone}.", { phone })}`}</p>
      </div>
    );
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await fetch("/api/reserve", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: f.name, phone: f.phone, size: f.size, at: `${f.date}T${f.hour}`, note: f.note }),
      }).catch(() => { throw new Error(k("Mất kết nối. Kiểm tra mạng rồi thử lại.")); });
      if (!r.ok) throw new Error((await r.json()).error);
      setDone(true);
    });
  };
  return (
    <form className="card grid gap-5 p-4 sm:p-5" onSubmit={submit}>
      <Field label={t("Tên người đặt")}><input className="field" required maxLength={80} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label={t("Số điện thoại")}><input className="field num" required type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Group label={t("Ngày")}><DatePicker label={t("Ngày")} min={min} max={max} value={f.date} onChange={(date) => setF({ ...f, date })} /></Group>
        <Group label={t("Giờ đến")}><TimePicker label={t("Giờ đến")} value={f.hour} onChange={(hour) => setF({ ...f, hour })} /></Group>
      </div>
      <Group label={t("Số người")}><Stepper label={t("Số người")} value={f.size} onChange={(size) => setF({ ...f, size })} /></Group>
      <Field label={t("Ghi chú (không bắt buộc)")}><textarea className="field" rows={3} maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={t("Ví dụ: muốn ngồi gần sân khấu")} /></Field>
      <button className="btn btn-primary min-h-12 w-full" disabled={busy}>{busy ? t("Đang gửi") : t("Gửi yêu cầu đặt bàn")}</button>
    </form>
  );
}
