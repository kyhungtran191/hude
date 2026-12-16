"use client";
import { MicVocal } from "lucide-react";
import { time } from "@/lib/domain/business-day";
import { db, must, rpc } from "@/lib/supabase/browser";
import type { Song, SongStatus } from "@/lib/types";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Empty, useRun, Wait } from "../ui";
import { StaffPage } from "./shell";

type Req = Song & { table_name: string; message: string; created_at: string };

export function StageView({ since }: { since: string }) {
  const { t } = useI18n();
  const { data, offline, reload } = useLive(() => must<Req[]>(db().from("song_requests").select().gte("created_at", since).order("created_at")), ["song_requests"]);
  const { run, busy } = useRun();
  const set = (id: string, s: SongStatus) => run(async () => { await rpc("set_song_status", { p_id: id, p_status: s }); await reload(); });
  const group = (s: SongStatus) => data?.filter((r) => r.status === s) ?? [];
  const row = (r: Req, buttons: [string, SongStatus, string][]) => (
    <li key={r.id} className="card flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4">
      <div className="min-w-0 flex-1 basis-60"><h3 className="text-lg font-semibold text-pretty">{r.title}</h3><p className="text-muted">{[r.artist, t("bàn {n}", { n: r.table_name }), time(r.created_at)].filter(Boolean).join(", ")}</p>{r.message && <p className="mt-2 rounded-xl bg-sunken/60 px-3 py-2 text-pretty">{r.message}</p>}</div>
      <div className="flex gap-2 max-sm:w-full">{buttons.map(([name, s, c]) => <button key={s} className={`btn max-sm:flex-1 ${c}`} disabled={busy} onClick={() => set(r.id, s)}>{name}</button>)}</div>
    </li>
  );
  const done = [...group("played"), ...group("declined")], next = group("accepted"), asked = group("waiting");
  return (
    <StaffPage title={t("Sân khấu")} offline={offline} extra={data && <p className="text-muted">{t("{a} bài sắp hát, {b} bài khách xin", { a: next.length, b: asked.length })}</p>}>
      {!data ? <Wait offline={offline} retry={reload} text={t("Chưa tải được danh sách bài. Kiểm tra mạng rồi thử lại.")} className="grid max-w-3xl gap-3 p-4 md:p-5" block="h-24" n={4} /> : (
        <div className="max-w-3xl space-y-7 p-4 pt-1 md:px-5">
          <section><h2 className="mb-2 font-semibold">{t("Sắp hát")}</h2>{next.length ? <ul className="grid gap-2">{next.map((r) => row(r, [[t("Trả lại"), "waiting", "btn-outline"], [t("Đã hát"), "played", "btn-primary"]]))}</ul> : <p className="text-muted">{t("Nhận bài ở danh sách bên dưới để xếp vào đây.")}</p>}</section>
          <section><h2 className="mb-2 font-semibold">{t("Khách yêu cầu")}</h2>{asked.length ? <ul className="grid gap-2">{asked.map((r) => row(r, [[t("Không hát"), "declined", "btn-outline"], [t("Nhận bài"), "accepted", "btn-primary"]]))}</ul> : <Empty icon={MicVocal}>{t("Chưa có bài mới. Khách gửi bài từ mã QR trên bàn.")}</Empty>}</section>
          {done.length > 0 && <section><h2 className="mb-2 font-semibold">{t("Đã xử lý tối nay")}</h2><ul className="divide-y divide-border">{done.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 py-1"><span className="min-w-0 text-pretty">{r.title} <span className="text-muted">{t("bàn {n}", { n: r.table_name })}, {r.status === "played" ? t("đã hát") : t("không hát")}</span></span><button className="link shrink-0 text-sm" disabled={busy} onClick={() => set(r.id, "waiting")}>{t("Đưa về chờ")}</button></li>)}</ul></section>}
        </div>
      )}
    </StaffPage>
  );
}
