"use client";
import { useState, type ReactNode } from "react";
import { db, must } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { vietQR } from "@/lib/vietqr";
import { useI18n } from "../i18n";
import { Money, Qr } from "../staff/pay-sheets";
import { Field, useRun, Wait } from "../ui";

type S = Record<"venue_name" | "address" | "phone" | "open_hours" | "wifi_name" | "wifi_password" | "bank_bin" | "bank_name" | "bank_account" | "bank_holder", string> & Record<"day_cutoff_hour" | "song_limit" | "vnd_per_point" | "point_value", number>;

export function SettingsAdmin() {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const { data, offline, reload } = useLive(() => must<S>(db().from("settings").select("*").single()), ["tables"]);
  const [edit, setEdit] = useState<S | null>(null);
  const f = edit ?? data;
  if (!f) return <div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được cài đặt. Kiểm tra mạng rồi thử lại.")} className="grid gap-4" block="h-64" n={2} /></div>;
  const set = (key: keyof S, v: string | number) => setEdit({ ...f, [key]: v });
  const text = (key: keyof S, label: string, hint?: string) => <Field label={label} hint={hint}><input className="field" maxLength={120} value={f[key]} onChange={(e) => set(key, e.target.value)} /></Field>;
  const num = (key: keyof S, label: string, hint: string, max: number) => <Field label={label} hint={hint}><input className="field num" type="number" min={0} max={max} value={f[key]} onChange={(e) => set(key, Number(e.target.value))} /></Field>;
  const bankOk = /^\d{6}$/.test(f.bank_bin) && /^[0-9A-Za-z]{1,19}$/.test(f.bank_account);
  const box = (title: string, children: ReactNode) => <section className="card grid gap-5 p-5 sm:grid-cols-2"><h2 className="text-lg font-semibold sm:col-span-2">{title}</h2>{children}</section>;
  return (
    <form className="grid max-w-3xl gap-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await must(db().from("settings").update(f).eq("id", true)); await reload(); setEdit(null); }, t("Đã lưu cài đặt")); }}>
      {box(t("Quán"), <>{text("venue_name", t("Tên quán"))}{text("phone", t("Số điện thoại"))}{text("address", t("Địa chỉ"))}{text("open_hours", t("Giờ mở cửa"), t("Ví dụ: 18:00 - 01:00"))}{text("wifi_name", t("Tên wifi"))}{text("wifi_password", t("Mật khẩu wifi"), t("Hiện trên thẻ QR và trang của khách tại bàn."))}</>)}
      {box(t("Tài khoản nhận tiền (VietQR)"), <>{text("bank_name", t("Tên ngân hàng"))}{text("bank_bin", t("Mã BIN ngân hàng"), t("6 chữ số theo NAPAS, hỏi ngân hàng nếu không chắc."))}{text("bank_account", t("Số tài khoản"), t("Không có khoảng trắng."))}{text("bank_holder", t("Tên chủ tài khoản"))}
        {bankOk && <div className="flex items-center gap-4 sm:col-span-2"><Qr text={vietQR({ bin: f.bank_bin, account: f.bank_account, amount: 10000, memo: "HUDE THU" })} className="w-36 shrink-0 rounded-lg border border-border" /><p className="text-pretty">{t("Mã thử 10.000đ. Quét bằng app ngân hàng và kiểm tra đúng tên chủ tài khoản trước khi dùng thật.")}</p></div>}</>)}
      {box(t("Vận hành"), <>{num("day_cutoff_hour", t("Giờ kết thúc ngày kinh doanh"), t("5 nghĩa là bill trước 5 giờ sáng tính cho đêm hôm trước."), 12)}{num("song_limit", t("Số bài hát mỗi bàn được chờ"), t("0 để tắt yêu cầu bài hát."), 20)}<Money label={t("Bao nhiêu tiền được 1 điểm")} value={f.vnd_per_point} onChange={(v) => set("vnd_per_point", v)} /><Money label={t("1 điểm giảm bao nhiêu")} value={f.point_value} onChange={(v) => set("point_value", v)} /></>)}
      <div className="sticky bottom-0 -mx-4 bg-background px-4 py-3 md:static md:mx-0 md:px-0"><button className="btn btn-primary min-h-12 w-full sm:w-60" disabled={busy || !edit}>{t("Lưu cài đặt")}</button></div>
    </form>
  );
}
