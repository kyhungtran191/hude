"use client";
import { Ban, Check, ClockAlert, Ellipsis, Martini, Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import { k } from "@/lib/i18n/core";
import { db, must, rpc } from "@/lib/supabase/browser";
import type { Ticket } from "@/lib/types";
import { minutes, useChime, useLive, useNow } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Popover } from "../popover";
import { Empty, Sheet, useRun, useToast, Wait } from "../ui";
import { ReasonSheet } from "./session-panel";
import { StaffPage } from "./shell";

type Item = Ticket["items"][number];
const LATE = 10;

export function StationView({ station }: { station: "bar" | "kitchen" }) {
  const { t } = useI18n();
  const { data, offline, reload } = useLive(() => rpc<Ticket[]>("station_queue", { p_station: station }), ["order_items", "orders", "table_sessions"]);
  const now = useNow();
  const { run, busy } = useRun();
  const toast = useToast();
  const [muted, setMuted] = useState(false);
  const armed = useChime(data && data.map((x) => x.id), muted);
  const [reject, setReject] = useState<{ item: Item; table: string } | null>(null);
  const [stock, setStock] = useState(false);
  const title = station === "bar" ? t("Quầy bar") : t("Bếp");

  const set = (items: Item[], status: "making" | "ready", table: string) => run(async () => {
    const ids = items.map((i) => i.id);
    await rpc("set_items_status", { p_items: ids, p_status: status });
    await reload();
    if (status === "ready") toast(t("Bàn {n}: đã xong {items}", { n: table, items: items.map((i) => `${i.qty} ${i.name}`).join(", ") }), {
      undo: () => void run(async () => { await rpc("set_items_status", { p_items: ids, p_status: "making" }); await reload(); }),
    });
  });

  const sum = new Map<string, number>();
  data?.flatMap((x) => x.items).filter((i) => i.status !== "ready").forEach((i) => sum.set(i.name, (sum.get(i.name) ?? 0) + i.qty));
  const queued = data?.filter((x) => x.items.some((i) => i.status === "queued")).length ?? 0;
  const sound = !armed ? t("Chạm màn hình để bật chuông") : muted ? t("Chuông đang tắt, bấm để bật") : t("Chuông đang bật, bấm để tắt");
  const Bell = armed && !muted ? Volume2 : VolumeX;

  return (
    <StaffPage title={title} offline={offline} className="flex flex-col gap-4 p-4 pt-2 md:px-5 lg:flex-row lg:overflow-hidden" extra={
      <>
        {data && <p className="text-muted max-md:flex-1">{t("{a} phiếu chờ, {b} đang làm", { a: queued, b: data.length - queued })}</p>}
        <div className="flex gap-2 md:ml-auto">
          {!armed && <span className="self-center text-sm text-muted max-lg:hidden">{sound}</span>}
          <button className="iconbtn border border-border-strong bg-surface" aria-label={sound} title={sound} onClick={() => armed && setMuted(!muted)}><Bell className="size-5" aria-hidden /></button>
          <button className="btn btn-outline max-md:px-3" onClick={() => setStock(true)}><Ban className="size-4" aria-hidden />{t("Báo hết món")}</button>
        </div>
      </>
    }>
      {!data ? <div className="flex-1"><Wait offline={offline} retry={reload} text={t("Chưa tải được phiếu. Kiểm tra mạng rồi thử lại.")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" block="h-56" /></div>
        : data.length === 0 ? <div className="flex-1"><Empty icon={Martini}>{t("Chưa có món nào cần làm. Phiếu mới sẽ tự hiện và có chuông.")}</Empty></div> : (
        <>
          <div className="min-w-0 max-lg:shrink-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <ul className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.map((x) => {
                const wait = minutes(x.queued_at, now), late = wait >= LATE;
                const todo = x.items.filter((i) => i.status === "queued"), making = x.items.filter((i) => i.status === "making");
                return (
                  <li key={x.id} data-testid="ticket" className={`card flex flex-col ${late ? "border-danger" : ""}`}>
                    <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                      <h2 className="text-xl font-semibold">{t("Bàn {n}", { n: x.table })}</h2>
                      <span className={`num inline-flex items-center gap-1 font-medium ${late ? "rounded-lg bg-danger-soft px-2 py-0.5 text-danger" : "text-muted"}`}>{late && <ClockAlert className="size-4" aria-hidden />}{t("{n} phút", { n: wait })}</span>
                    </header>
                    <ul className="flex-1 px-4 py-2">
                      {x.note && <li className="py-2 font-medium text-pretty text-accent-ink">{x.note}</li>}
                      {x.items.map((i) => (
                        <li key={i.id} className="flex gap-3 py-2">
                          <b className={`num w-6 text-right text-lg leading-snug font-semibold ${i.status === "ready" ? "text-muted" : ""}`}>{i.qty}</b>
                          <div className="min-w-0 flex-1">
                            <p className={`text-lg leading-snug font-semibold text-pretty ${i.status === "ready" ? "text-muted line-through" : ""}`}>{i.name}</p>
                            {i.options.length > 0 && <p className="mt-0.5 text-pretty text-accent-ink">{i.options.map((o) => o.name).join(", ")}</p>}
                            {i.note && <p className="mt-1 w-fit rounded-lg bg-accent-soft px-2 py-0.5 font-medium text-pretty text-accent-ink">{i.note}</p>}
                          </div>
                          {i.status === "ready" ? <span className="text-sm text-success">{t("Xong")}</span> : (
                            <Popover className="iconbtn size-10 text-muted" aria-label={t("Thao tác với {name}", { name: i.name })} button={<Ellipsis className="size-5" aria-hidden />}>
                              {(close) => (
                                <>
                                  {i.status === "making" && <button className="menuitem" disabled={busy} onClick={() => { close(); void set([i], "ready", x.table); }}><Check className="size-5 shrink-0" aria-hidden />{t("Xong món này")}</button>}
                                  {i.status === "queued" && x.items.length > 1 && <button className="menuitem" disabled={busy} onClick={() => { close(); void set([i], "making", x.table); }}><Check className="size-5 shrink-0" aria-hidden />{t("Nhận riêng món này")}</button>}
                                  <button className="menuitem text-danger" onClick={() => { close(); setReject({ item: i, table: x.table }); }}><Ban className="size-5 shrink-0" aria-hidden />{t("Không làm được")}</button>
                                </>
                              )}
                            </Popover>
                          )}
                        </li>
                      ))}
                    </ul>
                    <footer className="p-3 pt-1">
                      {todo.length > 0 ? <button className="btn btn-primary min-h-12 w-full text-base" disabled={busy} onClick={() => set(todo, "making", x.table)}>{t("Nhận làm")}</button>
                        : <button className="btn btn-outline min-h-12 w-full text-base" disabled={busy} onClick={() => set(making, "ready", x.table)}><Check className="size-5" aria-hidden />{t("Đang làm, bấm khi xong")}</button>}
                    </footer>
                  </li>
                );
              })}
            </ul>
          </div>
          <aside className="card shrink-0 self-start max-lg:w-full lg:max-h-full lg:w-60 lg:overflow-y-auto">
            <h2 className="border-b border-border px-4 py-3 font-semibold">{station === "bar" ? t("Tổng cần pha") : t("Tổng cần nấu")}</h2>
            <ul className="px-4 py-1 md:max-lg:columns-2 md:max-lg:gap-8">{[...sum].sort((a, b) => b[1] - a[1]).map(([name, n]) => <li key={name} className="flex justify-between gap-3 py-2"><span className="text-pretty">{name}</span><b className="num font-semibold">{n}</b></li>)}</ul>
          </aside>
        </>
      )}
      <ReasonSheet open={!!reject} onClose={() => setReject(null)} title={t("Không làm được {name}", { name: reject?.item.name ?? "" })} label={t("Lý do, khách bàn {n} sẽ thấy", { n: reject?.table ?? "" })} presets={[k("Hết nguyên liệu"), k("Quầy đã đóng")]} confirm={t("Từ chối món")} busy={busy}
        onSubmit={async (r) => { if (await run(async () => { await rpc("set_items_status", { p_items: [reject!.item.id], p_status: "cancelled", p_reason: r }); await reload(); }, t("Đã từ chối món. Báo phục vụ nói với khách."))) setReject(null); }} />
      {stock && <StockSheet station={station} onClose={() => setStock(false)} />}
    </StaffPage>
  );
}

function StockSheet({ station, onClose }: { station: string; onClose: () => void }) {
  const { t } = useI18n();
  const { data, offline, reload } = useLive(() => must<{ id: string; name: string; available: boolean }[]>(db().from("menu_items").select("id,name,available").eq("station", station).eq("active", true).order("name")), ["menu_items"]);
  const { run, busy } = useRun();
  return (
    <Sheet open onClose={onClose} title={t("Báo hết món")} sub={t("Món báo hết sẽ khóa ngay trên điện thoại của khách.")}>
      {!data ? <Wait offline={offline} retry={reload} text={t("Chưa tải được món. Kiểm tra mạng rồi thử lại.")} className="grid gap-2" block="h-12" /> : (
        <ul className="divide-y divide-border">{data.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 py-2"><span className={`text-pretty ${i.available ? "font-medium" : "text-muted line-through"}`}>{i.name}</span>
            <button className={`btn shrink-0 ${i.available ? "btn-outline" : "btn-primary"}`} disabled={busy} onClick={() => run(async () => { await rpc("set_available", { p_item: i.id, p_available: !i.available }); await reload(); }, i.available ? t("Đã báo hết {name}", { name: i.name }) : t("{name} bán lại", { name: i.name }))}>{i.available ? t("Báo hết") : t("Bán lại")}</button></li>))}</ul>
      )}
    </Sheet>
  );
}
