"use client";
import { CalendarRange, Plus } from "lucide-react";
import { useState } from "react";
import { fromLocalInput, time, toLocalInput } from "@/lib/domain/business-day";
import type { Tr } from "@/lib/i18n/core";
import { db, must } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { DatePicker, TimePicker } from "../pickers";
import { Checkbox, Empty, Field, Group, Sheet, useConfirm, useRun, Wait } from "../ui";
import { Bar, Line } from "./frame";
import { SaveBar } from "./menu-admin";
import { cleanTr, Translations } from "./translations";

type Show = { id: string; title: string; performer: string; description: string; starts_at: string; published: boolean; tr: Tr };

export function ShowsAdmin() {
  const { t, day } = useI18n();
  const { data, offline, reload } = useLive(() => must<Show[]>(db().from("shows").select().order("starts_at", { ascending: false }).limit(200)), ["tables"]);
  const [edit, setEdit] = useState<Partial<Show> | null>(null);
  return (
    <>
      <Bar text={t("Khách thấy lịch này trên trang web và trang gọi món.")}><button className="btn btn-primary" onClick={() => setEdit({})}><Plus className="size-5" aria-hidden />{t("Thêm đêm diễn")}</button></Bar>
      {!data ? <div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được lịch diễn. Kiểm tra mạng rồi thử lại.")} className="grid gap-2" block="h-16" n={4} /></div>
        : !data.length ? <div className="card"><Empty icon={CalendarRange}>{t("Chưa có đêm diễn. Thêm lịch để khách biết tối nào có nhạc.")}</Empty></div>
        : <ul className="card divide-y divide-border overflow-hidden">{data.map((s) => <Line key={s.id} onClick={() => setEdit(s)}><span className={`min-w-0 ${s.published ? "" : "text-muted"}`}><span className="block font-medium text-pretty">{s.title}{!s.published && ` (${t("đang ẩn")})`}</span>{s.performer && <span className="block text-sm text-muted">{s.performer}</span>}</span><span className="shrink-0 text-right"><span className="num block">{time(s.starts_at)}</span><span className="block text-sm text-muted">{day(s.starts_at)}</span></span></Line>)}</ul>}
      {edit && <Form key={edit.id ?? "new"} init={edit} onClose={() => setEdit(null)} reload={reload} />}
    </>
  );
}
function Form({ init, onClose, reload }: { init: Partial<Show>; onClose: () => void; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const ask = useConfirm();
  const [f, setF] = useState({ title: init.title ?? "", performer: init.performer ?? "", description: init.description ?? "", published: init.published ?? true, tr: init.tr ?? {} as Tr });
  const [at, setAt] = useState(() => { const v = init.starts_at ? toLocalInput(new Date(init.starts_at)) : `${toLocalInput(new Date()).slice(0, 10)}T20:30`; return { date: v.slice(0, 10), hour: v.slice(11) }; });
  const save = async () => { const row = { ...f, title: f.title.trim(), tr: cleanTr(f.tr), starts_at: fromLocalInput(`${at.date}T${at.hour}`).toISOString() }; if (await run(async () => { await must(init.id ? db().from("shows").update(row).eq("id", init.id) : db().from("shows").insert(row)); await reload(); }, t("Đã lưu đêm diễn"))) onClose(); };
  const del = async () => { if (await ask({ title: t("Xóa {name}?", { name: init.title! }), yes: t("Xóa đêm diễn") }) && await run(async () => { await must(db().from("shows").delete().eq("id", init.id!)); await reload(); }, t("Đã xóa đêm diễn"))) onClose(); };
  return (
    <Sheet open onClose={onClose} title={init.id ? t("Sửa đêm diễn") : t("Thêm đêm diễn")} footer={<SaveBar busy={busy} ok={!!f.title.trim()} onSave={save} onDelete={init.id ? del : undefined} />}>
      <div className="grid gap-5">
        <Field label={t("Tên đêm diễn")}><input className="field" maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label={t("Ca sĩ, ban nhạc")}><input className="field" maxLength={100} value={f.performer} onChange={(e) => setF({ ...f, performer: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3"><Group label={t("Ngày")}><DatePicker label={t("Ngày")} value={at.date} onChange={(date) => setAt({ ...at, date })} /></Group><Group label={t("Giờ bắt đầu")}><TimePicker label={t("Giờ bắt đầu")} value={at.hour} onChange={(hour) => setAt({ ...at, hour })} /></Group></div>
        <Field label={t("Giới thiệu")}><textarea className="field" rows={3} maxLength={400} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Translations tr={f.tr} onChange={(tr) => setF({ ...f, tr })} fields={[{ key: "title", label: t("Tên đêm diễn"), max: 100 }, { key: "performer", label: t("Ca sĩ, ban nhạc"), max: 100 }, { key: "description", label: t("Giới thiệu"), max: 400 }]} />
        <Checkbox label={t("Hiện cho khách")} checked={f.published} onChange={(published) => setF({ ...f, published })} />
      </div>
    </Sheet>
  );
}
