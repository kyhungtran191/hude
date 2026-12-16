"use client";
import { useRef, useState } from "react";
import { addLine, cartTotal, defaultOptions, toOrderItems, type CartLine, type Category, type MenuItem } from "@/lib/domain/pricing";
import { rpc } from "@/lib/supabase/browser";
import { uid } from "@/lib/uid";
import { useI18n } from "../i18n";
import { ItemSheet } from "../item-sheet";
import { Sheet, Stepper, useRun } from "../ui";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

/** Nhân viên gọi món hộ khách. Món không có tùy chọn bấm một lần là vào đơn. */
export function MenuPicker({ menu, table, sessionId, onClose, reload }: { menu: Category[]; table: string; sessionId: string; onClose: () => void; reload: () => Promise<void> }) {
  const { t, vnd } = useI18n();
  const { run, busy } = useRun();
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [item, setItem] = useState<MenuItem | null>(null);
  const key = useRef("");
  const change = (fn: (c: CartLine[]) => CartLine[]) => { key.current = ""; setCart(fn); };
  const found = menu.map((c) => ({ ...c, items: c.items.filter((i) => plain(i.name).includes(plain(q))) })).filter((c) => c.items.length);
  const send = async () => {
    key.current ||= uid();
    if (await run(async () => { await rpc("staff_add_order", { p_session: sessionId, p_key: key.current, p_items: toOrderItems(cart), p_note: "" }); await reload(); }, t("Món đã vào quầy"))) onClose();
  };
  return (
    <>
      <Sheet open onClose={onClose} title={t("Gọi món cho bàn {n}", { n: table })} footer={cart.length > 0 && (
        <>
          <ul className="mb-3 max-h-48 overflow-y-auto">
            {cart.map((l) => <li key={l.key} className="flex items-center justify-between gap-3 py-1"><span className="min-w-0 text-pretty">{l.item.name}{l.note && <span className="block text-sm text-muted">{l.note}</span>}</span><Stepper label={l.item.name} min={0} value={l.qty} onChange={(n) => change((c) => (n ? c.map((x) => (x.key === l.key ? { ...x, qty: n } : x)) : c.filter((x) => x.key !== l.key)))} /></li>)}
          </ul>
          <button className="btn btn-primary min-h-12 w-full" disabled={busy} onClick={send}>{t("Gửi vào quầy")} <span className="num">· {vnd(cartTotal(cart))}</span></button>
        </>
      )}>
        <input className="field mb-4" type="search" aria-label={t("Tìm món")} placeholder={t("Tìm món")} value={q} onChange={(e) => setQ(e.target.value)} />
        {found.map((c) => (
          <section key={c.id} className="mb-5">
            <h3 className="mb-2 font-semibold">{c.name}</h3>
            <div className="grid grid-cols-2 gap-2">{c.items.map((i) => (
              <button key={i.id} className="flex min-h-16 flex-col justify-between gap-1 rounded-xl bg-sunken/60 px-3 py-2.5 text-left enabled:hover:bg-sunken disabled:opacity-50" disabled={!i.available} onClick={() => (i.groups.length ? setItem(i) : change((x) => addLine(x, { item: i, optionIds: defaultOptions(i), note: "", qty: 1 })))}>
                <span className="font-medium text-pretty">{i.name}</span><span className="num text-sm text-muted">{i.available ? vnd(i.price) : t("Hết món")}</span></button>))}</div>
          </section>
        ))}
        {found.length === 0 && <p className="text-muted">{t("Không có món nào tên “{q}”.", { q })}</p>}
      </Sheet>
      <ItemSheet item={item} staff onClose={() => setItem(null)} onAdd={(l) => change((c) => addLine(c, l))} />
    </>
  );
}
