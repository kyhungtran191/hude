"use client";
import { useState } from "react";
import { ymdLabel } from "@/lib/domain/business-day";
import type { Venue } from "@/lib/menu";
import type { GuestState, Visit } from "@/lib/types";
import { useI18n } from "../i18n";
import { Field, Segments, useRun } from "../ui";
import type { Act } from "./guest-app";

export function CardTab({ state, act, venue, local }: { state: GuestState; act: Act; venue: Venue; local: (s: string) => string }) {
  const { t, vnd, list } = useI18n();
  const { run, busy } = useRun();
  const [create, setCreate] = useState(true);
  const [f, setF] = useState({ phone: "", pin: "", name: "" });
  const [history, setHistory] = useState<Visit[] | null>(null);
  const [relogin, setRelogin] = useState(false);
  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async () => {
      const r = (await act("loyalty", { ...f, create })) as { history: Visit[] };
      setHistory(r.history); setRelogin(false); setF({ ...f, pin: "" });
    }, create ? t("Đã tạo thẻ và gắn vào bill") : t("Đã gắn thẻ vào bill"));
  };
  const form = (
    <form className="card grid gap-4 p-4" onSubmit={login}>
      {!relogin && <Segments label={t("Thẻ khách quen")} value={create ? "new" : "old"} onChange={(v) => setCreate(v === "new")} options={[{ value: "new", label: t("Tạo thẻ mới") }, { value: "old", label: t("Tôi đã có thẻ") }]} />}
      {create && <Field label={t("Tên của bạn")}><input className="field" autoComplete="name" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>}
      <Field label={t("Số điện thoại")}><input className="field num" type="tel" autoComplete="tel" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <Field label={t("PIN 6 số")} hint={create ? t("Dùng PIN này để xem lại lịch sử ở lần sau. Đừng dùng PIN ngân hàng.") : t("Quên PIN thì nhờ thu ngân đặt lại.")}>
        <input className="field num tracking-widest" type="password" inputMode="numeric" autoComplete={create ? "new-password" : "current-password"} required maxLength={6} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, "") })} />
      </Field>
      {create && <p className="text-sm text-pretty text-muted">{t("Quán lưu tên, số điện thoại và lịch sử gọi món để tích điểm cho bạn. Muốn xóa thẻ, báo thu ngân.")}</p>}
      <button className="btn btn-primary min-h-12 w-full" disabled={busy || f.pin.length !== 6 || !f.phone}>{create ? t("Tạo thẻ") : t("Mở thẻ")}</button>
    </form>
  );
  return (
    <main className="grid gap-6 px-4 pt-1 pb-4">
      {state.customer ? (
        <>
          <section className="card p-5">
            <p className="text-sm text-muted">{t("{name} (số cuối {end})", { name: state.customer.name || t("Khách"), end: state.customer.phone_end })}</p>
            <p className="num mt-1 text-3xl font-semibold">{t("{n} điểm", { n: state.customer.points })}</p>
            <p className="mt-2 text-sm text-pretty text-muted">{t("Đổi được {money}. Muốn dùng điểm, báo thu ngân khi tính tiền.", { money: vnd(state.customer.points * venue.point_value) })}</p>
          </section>
          {history ? (
            <section>
              <h2 className="mb-2 text-lg font-semibold">{t("Những lần trước")}</h2>
              {history.length === 0 ? <p className="text-pretty text-muted">{t("Bill đầu tiên của bạn sẽ hiện ở đây sau khi thanh toán.")}</p> : (
                <ul className="card divide-y divide-border px-4">
                  {history.map((h, i) => <li key={i} className="py-3"><p className="flex justify-between font-semibold"><span className="num">{ymdLabel(h.date)}</span><span className="num">{vnd(h.total)}</span></p><p className="text-sm text-pretty text-muted">{list(h.items.map((x) => `${x.qty} ${local(x.name)}`))}</p></li>)}
                </ul>
              )}
            </section>
          ) : relogin ? form : <button className="btn btn-outline min-h-12 w-full" onClick={() => { setRelogin(true); setCreate(false); }}>{t("Xem lịch sử gọi món")}</button>}
        </>
      ) : (
        <section>
          <h2 className="text-lg font-semibold">{t("Thẻ khách quen")}</h2>
          <p className="mt-1 mb-3 text-sm text-pretty text-muted">{t("Mỗi {a} được 1 điểm, 1 điểm giảm {b} cho lần sau.", { a: vnd(venue.vnd_per_point), b: vnd(venue.point_value) })}</p>
          {state.phase === "open" ? form : <p className="text-pretty text-muted">{t("Tạo hoặc mở thẻ sau khi bàn được mở.")}</p>}
        </section>
      )}
      {venue.wifi_name && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">{t("Wifi của quán")}</h2>
          <dl className="card divide-y divide-border px-4">
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">{t("Tên wifi")}</dt><dd className="font-medium select-all">{venue.wifi_name}</dd></div>
            {venue.wifi_password && <div className="flex justify-between gap-4 py-3"><dt className="text-muted">{t("Mật khẩu")}</dt><dd className="font-medium select-all">{venue.wifi_password}</dd></div>}
          </dl>
        </section>
      )}
    </main>
  );
}
