"use client";
import { Music } from "lucide-react";
import { useState } from "react";
import { k } from "@/lib/i18n/core";
import type { Show } from "@/lib/menu";
import type { GuestState, SongStatus } from "@/lib/types";
import { useI18n } from "../i18n";
import { Field, useRun } from "../ui";
import type { Act } from "./guest-app";
import { ShowList } from "./show-list";

const songLabel: Record<SongStatus, string> = { waiting: k("Đang chờ ban nhạc"), accepted: k("Sắp hát"), played: k("Đã hát"), declined: k("Tối nay chưa hát được") };
const empty = { title: "", artist: "", message: "" };

export function MusicTab({ state, act, shows, limit }: { state: GuestState; act: Act; shows: Show[]; limit: number }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const [f, setF] = useState(empty);
  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [key]: e.target.value });
  return (
    <main className="grid gap-6 px-4 pt-1 pb-4">
      {limit > 0 && (
        <section>
          <h2 className="text-lg font-semibold">{t("Yêu cầu bài hát")}</h2>
          {state.phase !== "open" ? <p className="mt-1 text-pretty text-muted">{t("Gửi bài sau khi bàn được mở. Gọi món đầu tiên để nhân viên mở bàn.")}</p> : (
            <>
              <p className="mt-1 mb-3 text-sm text-pretty text-muted">{t("Ban nhạc chọn bài hợp đêm diễn nên có thể không hát hết. Mỗi bàn tối đa {n} bài đang chờ.", { n: limit })}</p>
              {!!state.songs?.length && (
                <ul className="card mb-3 divide-y divide-border px-4">
                  {state.songs.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 py-3">
                      <Music className="size-5 shrink-0 text-muted" aria-hidden />
                      <span className="min-w-0 flex-1"><span className="font-semibold text-pretty">{s.title}</span>{s.artist && <span className="block text-sm text-muted">{s.artist}</span>}</span>
                      <span className={`text-right text-sm font-medium ${s.status === "accepted" ? "text-accent-ink" : "text-muted"}`}>{t(songLabel[s.status])}</span>
                    </li>
                  ))}
                </ul>
              )}
              <form className="card grid gap-4 p-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => act("song", f), t("Đã gửi bài tới ban nhạc"))) setF(empty); }}>
                <Field label={t("Tên bài")}><input className="field" required maxLength={120} value={f.title} onChange={set("title")} /></Field>
                <Field label={t("Ca sĩ (không bắt buộc)")}><input className="field" maxLength={120} value={f.artist} onChange={set("artist")} /></Field>
                <Field label={t("Lời nhắn (không bắt buộc)")}><input className="field" maxLength={200} value={f.message} onChange={set("message")} placeholder={t("Ví dụ: mừng sinh nhật Lan")} /></Field>
                <button className="btn btn-primary min-h-12 w-full" disabled={busy || !f.title.trim()}>{t("Gửi bài hát")}</button>
              </form>
            </>
          )}
        </section>
      )}
      <section><h2 className="mb-2 text-lg font-semibold">{t("Lịch diễn")}</h2><ShowList shows={shows} /></section>
    </main>
  );
}
