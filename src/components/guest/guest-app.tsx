"use client";
import { Bell, ChevronRight, Martini, Music, ReceiptText, Star, Trash2, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Show, Venue } from "@/lib/menu";
import { addLine, cartCount, cartTotal, toOrderItems, unitPrice, type CartLine, type Category, type MenuItem } from "@/lib/domain/pricing";
import { isPending } from "@/lib/domain/order-status";
import { k } from "@/lib/i18n/core";
import type { GuestState } from "@/lib/types";
import { uid } from "@/lib/uid";
import { LangMenu, useI18n } from "../i18n";
import { ItemSheet } from "../item-sheet";
import { Logo } from "../logo";
import { Sheet, Stepper, useRun } from "../ui";
import { CardTab } from "./card-tab";
import { Live, MenuTab } from "./menu-tab";
import { MusicTab } from "./music-tab";
import { OrdersTab } from "./orders-tab";

export type Act = (action: string, body?: Record<string, unknown>) => Promise<unknown>;
type Tab = "menu" | "orders" | "music" | "card";
const tabs: [Tab, string, LucideIcon][] = [["menu", k("Thực đơn"), Martini], ["orders", k("Đã gọi"), ReceiptText], ["music", k("Âm nhạc"), Music], ["card", k("Thẻ điểm"), Star]];

export function GuestApp({ token, menu, shows, venue, initial }: { token: string; menu: Category[]; shows: Show[]; venue: Venue; initial: GuestState }) {
  const { t, vnd, tr, list } = useI18n();
  const [state, setState] = useState(initial);
  const [tab, setTab] = useState<Tab>(initial.items?.length ? "orders" : "menu");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [item, setItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [offline, setOffline] = useState(false);
  const orderKey = useRef("");
  const seq = useRef(0);
  const { run, busy } = useRun();

  // Món trong đơn lưu tên tiếng Việt để quầy đọc; trang khách đổi lại sang ngôn ngữ đang chọn.
  const names = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of menu.flatMap((c) => c.items)) { m.set(i.name, tr(i, "name")); for (const o of i.groups.flatMap((g) => g.options)) m.set(o.name, tr(o, "name")); }
    return m;
  }, [menu, tr]);
  const local = useCallback((s: string) => names.get(s) ?? s, [names]);

  // giữ giỏ khi khách lỡ tải lại trang
  const store = `hude-cart-${token}`;
  const loaded = useRef(false);
  useEffect(() => {
    if (!loaded.current) {
      loaded.current = true;
      try {
        const saved: { id: string; optionIds: string[]; note: string; qty: number }[] = JSON.parse(sessionStorage.getItem(store) ?? "[]");
        const all = menu.flatMap((c) => c.items);
        const lines = saved.reduce<CartLine[]>((acc, s) => {
          const found = all.find((i) => i.id === s.id);
          return found ? addLine(acc, { item: found, optionIds: s.optionIds, note: s.note, qty: s.qty }) : acc;
        }, []);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- chỉ đọc được sessionStorage sau khi trang đã hiện
        if (lines.length) setCart(lines);
      } catch {}
      return;
    }
    try { sessionStorage.setItem(store, JSON.stringify(cart.map((l) => ({ id: l.item.id, optionIds: l.optionIds, note: l.note, qty: l.qty })))); } catch {}
  }, [cart, menu, store]);

  const refresh = useCallback(async () => {
    const n = ++seq.current;
    try {
      const r = await fetch(`/api/guest/state?t=${token}`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const s = await r.json();
      if (n === seq.current) setState(s);
      setOffline(false);
    } catch { setOffline(true); }
  }, [token]);
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void refresh(); };
    const every = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(every); document.removeEventListener("visibilitychange", tick); };
  }, [refresh]);

  const act: Act = useCallback(async (action, body = {}) => {
    let r: Response;
    try { r = await fetch(`/api/guest/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, ...body }) }); }
    catch { throw new Error(k("Mất kết nối. Kiểm tra mạng rồi thử lại.")); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? k("Chưa gửi được. Thử lại."));
    seq.current++; // bỏ kết quả hỏi định kỳ đang bay, vì đã cũ hơn
    setState(j.state);
    return j.result;
  }, [token]);

  if (state.phase === "invalid") {
    return (
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="absolute top-2 right-2"><LangMenu /></div>
        <Logo className="w-24" />
        <h1 className="text-2xl font-semibold text-balance">{t("Mã QR này không còn dùng được")}</h1>
        <p className="text-pretty text-muted">{t("Quán có thể đã đổi mã của bàn. Nhờ nhân viên giúp bạn nhé.")}</p>
      </main>
    );
  }

  const soldOut = new Set(state.sold_out);
  const blocked = cart.filter((l) => soldOut.has(l.item.id));
  const go = (to: Tab) => { setTab(to); window.scrollTo(0, 0); };
  // Giỏ đổi thì là đơn khác; giỏ giữ nguyên mà gửi lại thì vẫn là đơn cũ.
  const changeCart = (fn: (c: CartLine[]) => CartLine[]) => { orderKey.current = ""; setCart(fn); };
  const setQty = (key: string, qty: number) => changeCart((c) => (qty < 1 ? c.filter((l) => l.key !== key) : c.map((l) => (l.key === key ? { ...l, qty: Math.min(50, qty) } : l))));
  // Một món có thể có nhiều dòng khác tùy chọn: nút trừ, cộng ngoài thực đơn sửa dòng thêm sau cùng.
  const step = (i: MenuItem, n: number) => { const line = cart.findLast((l) => l.item.id === i.id); if (line) setQty(line.key, line.qty + n); };
  const send = () => run(async () => {
    orderKey.current ||= uid();
    await act("order", { key: orderKey.current, items: toOrderItems(cart) });
    changeCart(() => []); setCartOpen(false); go("orders");
  }, state.phase === "open" ? t("Đã gửi món tới quầy") : t("Đã gửi đơn, nhân viên sẽ ra mở bàn"));
  const active = state.items?.filter((i) => isPending(i.status)).reduce((s, i) => s + i.qty, 0) ?? 0;
  const helping = state.calls?.includes("help");

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-3">
      <div className="sticky top-0 z-20 bg-background">
        <header className="flex h-16 items-center gap-2.5 pr-2 pl-4">
          <Logo className="h-9 w-auto shrink-0" />
          <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{t("Bàn {n}", { n: state.table ?? "" })}</h1>
          {state.phase === "open" && (
            <button className="btn btn-outline min-h-10 shrink-0 px-3 text-sm" disabled={busy || helping} onClick={() => run(() => act("call", { kind: "help" }), t("Nhân viên sẽ ra bàn bạn ngay"))}><Bell className="size-4" aria-hidden />{helping ? t("Đang ra bàn") : t("Gọi nhân viên")}</button>
          )}
          <LangMenu />
        </header>
        {offline && <p role="alert" className="mx-4 mb-2 rounded-xl bg-danger-soft px-3 py-2 font-medium text-danger">{t("Mất kết nối, thông tin có thể đã cũ. Đang thử lại.")}</p>}
      </div>

      {tab === "menu" && <MenuTab menu={menu} soldOut={soldOut} cart={cart} onPick={setItem} onStep={step} top={<Live shows={shows} cutoff={venue.day_cutoff_hour} onAsk={venue.song_limit > 0 ? () => go("music") : undefined} />} />}
      {tab === "orders" && <OrdersTab state={state} act={act} token={token} local={local} goMenu={() => go("menu")} />}
      {tab === "music" && <MusicTab state={state} act={act} shows={shows} limit={venue.song_limit} />}
      {tab === "card" && <CardTab state={state} act={act} venue={venue} local={local} />}

      <div className="sticky bottom-0 z-20 mt-auto">
        {tab === "menu" && cart.length > 0 && (
          <div className="bg-background px-4 py-2">
            <button className="flex h-14 w-full items-center justify-between gap-3 rounded-2xl bg-accent px-4 font-semibold text-accent-foreground hover:bg-accent-hover" onClick={() => setCartOpen(true)}>
              <span className="num">{t("{n} món", { n: cartCount(cart) })} · {vnd(cartTotal(cart))}</span><span className="flex items-center gap-1">{t("Xem giỏ")}<ChevronRight className="size-5 shrink-0" aria-hidden /></span>
            </button>
          </div>
        )}
        <div className="border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
          <nav className="mx-auto flex h-16 max-w-xl" aria-label={t("Mục")}>
            {tabs.map(([id, name, Icon]) => {
              const n = id === "orders" ? active : id === "menu" && tab !== "menu" ? cartCount(cart) : 0;
              return (
                <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)} className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[13px] font-medium focus-visible:outline-offset-[-3px] ${tab === id ? "text-foreground" : "text-muted hover:text-foreground"}`}>
                  <span className="relative"><Icon className="size-6 shrink-0" aria-hidden />{n > 0 && <b className={`num absolute -top-1 left-4 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[11px] font-semibold ${id === "menu" ? "bg-accent text-accent-foreground" : "bg-foreground text-background"}`}>{n}</b>}</span>{t(name)}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <ItemSheet item={item} onClose={() => setItem(null)} onAdd={(l) => changeCart((c) => addLine(c, l))} />
      <Sheet open={cartOpen && cart.length > 0} onClose={() => setCartOpen(false)} title={t("Món đã chọn")} footer={
        <>
          <p className={`mb-3 text-sm text-pretty ${blocked.length ? "text-danger" : "text-muted"}`}>
            {blocked.length ? t("{names} vừa hết. Bỏ ra để gửi đơn.", { names: list(blocked.map((l) => tr(l.item, "name"))) })
              : state.phase === "open" ? t("Món vào thẳng quầy, bạn trả tiền khi về.") : t("Nhân viên sẽ ra mở bàn cho đơn đầu tiên. Bạn trả tiền khi về.")}
          </p>
          <button className="btn btn-accent min-h-13 w-full text-base" disabled={busy || blocked.length > 0} onClick={send}>{busy ? t("Đang gửi") : <span>{t("Gửi món")} <span className="num">· {vnd(cartTotal(cart))}</span></span>}</button>
        </>
      }>
        <ul className="-mt-2 divide-y divide-border">
          {cart.map((l) => {
            const name = tr(l.item, "name"), out = soldOut.has(l.item.id);
            const detail = list([...l.item.groups.flatMap((g) => g.options).filter((o) => l.optionIds.includes(o.id)).map((o) => tr(o, "name")), l.note]);
            return (
              <li key={l.key} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold text-pretty ${out ? "text-danger line-through" : ""}`}>{name}</p>
                  {detail && <p className="text-sm text-pretty text-muted">{detail}</p>}
                  <p className="num text-sm">{vnd(unitPrice(l.item, l.optionIds) * l.qty)}</p>
                </div>
                {out ? <button className="iconbtn text-danger" aria-label={t("Bỏ {name}", { name })} onClick={() => setQty(l.key, 0)}><Trash2 className="size-5" aria-hidden /></button>
                  : <Stepper value={l.qty} min={0} onChange={(q) => setQty(l.key, q)} label={t("Số lượng {name}", { name })} />}
              </li>
            );
          })}
        </ul>
      </Sheet>
    </div>
  );
}
