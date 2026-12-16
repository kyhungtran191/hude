"use client";
import { Star } from "lucide-react";
import { useState } from "react";
import { dateTime } from "@/lib/domain/business-day";
import { k } from "@/lib/i18n/core";
import { db, must, rpc } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Empty, Field, Sheet, useRun, Wait } from "../ui";
import { Line } from "./frame";

type C = { id: string; phone: string; name: string; points: number; created_at: string };
const kind: Record<string, string> = { earn: k("Tích điểm"), redeem: k("Đổi điểm"), adjust: k("Chỉnh tay"), reversal: k("Mở lại bill") };

export function CustomersAdmin() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  return <div className="grid gap-4"><input className="field max-w-md" type="search" aria-label={t("Tìm khách")} placeholder={t("Tìm theo tên hoặc số điện thoại")} value={q} onChange={(e) => setQ(e.target.value)} /><List key={q} q={q.replace(/[^\p{L}\p{N} ]/gu, "").trim()} /></div>;
}
function List({ q }: { q: string }) {
  const { t } = useI18n();
  const { data, offline, reload } = useLive(() => { let s = db().from("customers").select("*").order("points", { ascending: false }).limit(100); if (q) s = s.or(`name.ilike.%${q}%,phone.ilike.%${q}%`); return must<C[]>(s); }, ["table_sessions"]);
  const [open, setOpen] = useState<C | null>(null);
  if (!data) return <div className={offline ? "card" : ""}><Wait offline={offline} retry={reload} text={t("Chưa tải được khách. Kiểm tra mạng rồi thử lại.")} className="grid gap-2" block="h-16" /></div>;
  return (
    <>
      {data.length ? <ul className="card divide-y divide-border overflow-hidden">{data.map((c) => <Line key={c.id} onClick={() => setOpen(c)}><span className="min-w-0"><span className="font-medium text-pretty">{c.name || t("Chưa có tên")}</span><span className="num block text-sm text-muted">{c.phone}</span></span><span className="num font-semibold">{t("{n} điểm", { n: c.points })}</span></Line>)}</ul>
        : <div className="card"><Empty icon={Star}>{q ? t("Không tìm thấy khách nào.") : t("Chưa có khách nào tạo thẻ.")}</Empty></div>}
      {data.length === 100 && <p className="text-muted">{t("Đang hiện 100 khách nhiều điểm nhất. Tìm theo tên hoặc số để thấy khách khác.")}</p>}
      {open && <Detail c={open} onClose={() => setOpen(null)} reload={reload} />}
    </>
  );
}
function Detail({ c, onClose, reload }: { c: C; onClose: () => void; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { run, busy } = useRun();
  const { data } = useLive(() => must<{ id: string; delta: number; kind: string; note: string; created_at: string }[]>(db().from("point_entries").select().eq("customer_id", c.id).order("created_at", { ascending: false }).limit(50)), ["table_sessions"]);
  const [pin, setPin] = useState(""), [delta, setDelta] = useState(""), [note, setNote] = useState("");
  return (
    <Sheet open onClose={onClose} title={c.name || c.phone} sub={`${c.phone}, ${t("{n} điểm", { n: c.points })}`}>
      <div className="grid gap-6">
        <form onSubmit={(e) => { e.preventDefault(); void run(() => rpc("reset_pin", { p_customer: c.id, p_pin: pin }), t("Đã đặt PIN mới")).then((ok) => ok && setPin("")); }}>
          <div className="flex items-end gap-2"><div className="flex-1"><Field label={t("Đặt lại PIN 6 số")}><input className="field num" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></Field></div><button className="btn btn-outline" disabled={busy || pin.length !== 6}>{t("Đặt PIN")}</button></div>
          <p className="mt-1 text-sm text-pretty text-muted">{t("Chỉ đặt khi khách có mặt và đúng số điện thoại.")}</p>
        </form>
        <form className="grid gap-3 border-t border-border pt-5" onSubmit={async (e) => { e.preventDefault(); if (await run(async () => { await rpc("adjust_points", { p_customer: c.id, p_delta: Number(delta), p_note: note }); await reload(); }, t("Đã chỉnh điểm"))) onClose(); }}>
          <div className="grid grid-cols-[8rem_1fr] gap-3"><Field label={t("Cộng, trừ điểm")}><input className="field num" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="-10" /></Field><Field label={t("Lý do")}><input className="field" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
          <button className="btn btn-outline w-fit" disabled={busy || !Number(delta) || !note.trim()}>{t("Chỉnh điểm")}</button>
        </form>
        {!!data?.length && <section className="border-t border-border pt-4"><h3 className="font-semibold">{t("Lịch sử điểm")}</h3><ul className="divide-y divide-border">{data.map((p) => <li key={p.id} className="flex justify-between gap-3 py-2.5"><span className="min-w-0 text-pretty">{t(kind[p.kind])}{p.note && `: ${p.note}`}<span className="num block text-sm text-muted">{dateTime(p.created_at)}</span></span><span className={`num font-semibold ${p.delta > 0 ? "text-success" : "text-danger"}`}>{p.delta > 0 && "+"}{p.delta}</span></li>)}</ul></section>}
      </div>
    </Sheet>
  );
}
