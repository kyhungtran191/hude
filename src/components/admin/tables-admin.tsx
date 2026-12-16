"use client";
import { LayoutGrid, Plus, Printer, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { db, must, rpc } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Qr } from "../staff/pay-sheets";
import { Checkbox, Empty, Field, Sheet, useConfirm, useRun, Wait } from "../ui";
import { Bar, Line } from "./frame";
import { SaveBar } from "./menu-admin";

type T = { id: string; name: string; area: string; seats: number; token: string; active: boolean; sort: number };

export function TablesAdmin({ siteUrl }: { siteUrl: string }) {
  const { t } = useI18n();
  const { data, offline, reload } = useLive(() => must<T[]>(db().from("tables").select().order("sort").order("name")), ["tables"]);
  const [edit, setEdit] = useState<Partial<T> | null>(null);
  const local = !siteUrl || /localhost|127\.0\.0\.1/.test(siteUrl);
  const areas = [...new Set(data?.map((x) => x.area))];
  return (
    <>
      <Bar text={t("Mỗi bàn một mã QR riêng. Đổi tên bàn không cần in lại mã.")}><Link className="btn btn-outline" href="/admin/ban/in"><Printer className="size-5" aria-hidden />{t("In mã QR")}</Link><button className="btn btn-primary" onClick={() => setEdit({})}><Plus className="size-5" aria-hidden />{t("Thêm bàn")}</button></Bar>
      {local && <p className="mb-4 flex items-start gap-2 rounded-xl bg-accent-soft px-4 py-3 font-medium text-pretty text-accent-ink"><TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{t("Mã QR đang trỏ tới máy thử nghiệm. Chốt tên miền thật rồi mới in, nếu không phải in lại toàn bộ.")}</p>}
      {!data ? <div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được bàn. Kiểm tra mạng rồi thử lại.")} className="grid gap-2" block="h-14" /></div>
        : !data.length ? <div className="card"><Empty icon={LayoutGrid}>{t("Chưa có bàn nào. Thêm bàn rồi in mã QR để dán.")}</Empty></div>
        : <div className="grid gap-5">{areas.map((a) => (
            <section key={a}><h2 className="mb-2 text-lg font-semibold">{a || t("Bàn")}</h2>
              <ul className="card divide-y divide-border overflow-hidden">{data.filter((x) => x.area === a).map((x) => <Line key={x.id} onClick={() => setEdit(x)}><span className={x.active ? "font-medium" : "text-muted"}>{t("Bàn {n}", { n: x.name })}{!x.active && ` (${t("đã ngừng dùng")})`}</span><span className="num text-muted">{t("{n} ghế", { n: x.seats })}</span></Line>)}</ul></section>))}</div>}
      {edit && <Form key={edit.id ?? "new"} init={edit} siteUrl={siteUrl} sort={Math.max(0, ...(data ?? []).map((x) => x.sort)) + 1} onClose={() => setEdit(null)} reload={reload} />}
    </>
  );
}
function Form({ init, siteUrl, sort, onClose, reload }: { init: Partial<T>; siteUrl: string; sort: number; onClose: () => void; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const ask = useConfirm();
  const [f, setF] = useState({ name: init.name ?? "", area: init.area ?? "", seats: init.seats ?? 4, active: init.active ?? true, sort: init.sort ?? sort });
  const url = `${siteUrl}/t/${init.token}`;
  const save = async () => { if (await run(async () => { const row = { ...f, name: f.name.trim(), area: f.area.trim() }; await must(init.id ? db().from("tables").update(row).eq("id", init.id) : db().from("tables").insert(row)); await reload(); }, t("Đã lưu bàn"))) onClose(); };
  const rotate = async () => { if (await ask({ title: t("Đổi mã QR bàn {n}?", { n: init.name! }), body: t("Mã đang dán trên bàn sẽ ngừng hoạt động và phải in lại."), yes: t("Đổi mã QR") }) && await run(async () => { await rpc("rotate_table_token", { p_table: init.id }); await reload(); }, t("Đã đổi mã. In và dán mã mới cho bàn này."))) onClose(); };
  return (
    <Sheet open onClose={onClose} title={init.id ? t("Bàn {n}", { n: init.name! }) : t("Thêm bàn")} footer={<SaveBar busy={busy} ok={!!f.name.trim() && f.seats >= 1} onSave={save} />}>
      <div className="grid gap-5">
        <div className="grid grid-cols-[1fr_7rem] gap-3"><Field label={t("Số hoặc tên bàn")}><input className="field" maxLength={20} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label={t("Số ghế")}><input className="field num" type="number" min={1} value={f.seats} onChange={(e) => setF({ ...f, seats: Number(e.target.value) })} /></Field></div>
        <div className="grid grid-cols-[1fr_7rem] gap-3"><Field label={t("Khu vực")} hint={t("Các bàn cùng khu được xếp chung trên sơ đồ.")}><input className="field" maxLength={40} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /></Field><Field label={t("Thứ tự")}><input className="field num" type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) })} /></Field></div>
        {init.id && <Checkbox label={t("Đang dùng")} checked={f.active} onChange={(active) => setF({ ...f, active })} />}
        {init.token && <div className="flex items-center gap-4 border-t border-border pt-5"><Qr text={url} className="w-32 shrink-0 rounded-lg border border-border" /><div className="min-w-0"><a className="block text-sm break-all underline underline-offset-4" href={url} target="_blank">{url}</a><button className="link text-danger" disabled={busy} onClick={rotate}>{t("Đổi mã QR")}</button></div></div>}
      </div>
    </Sheet>
  );
}
