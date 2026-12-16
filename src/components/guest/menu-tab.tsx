"use client";
import { Martini, MicVocal, Minus, Plus, Utensils } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { businessDate, time } from "@/lib/domain/business-day";
import type { CartLine, Category, MenuItem } from "@/lib/domain/pricing";
import type { Show } from "@/lib/menu";
import { useNow } from "@/lib/use-live";
import { useI18n } from "../i18n";
import { Empty } from "../ui";

/** Đêm diễn hôm nay. Không có đêm diễn thì không chiếm chỗ. */
export function Live({ shows, cutoff, onAsk }: { shows: Show[]; cutoff: number; onAsk?: () => void }) {
  const { t, tr, list } = useI18n();
  const now = useNow();
  const today = businessDate(new Date(now), cutoff);
  const tonight = shows.filter((s) => businessDate(new Date(s.starts_at), cutoff) === today);
  const show = tonight.findLast((s) => Date.parse(s.starts_at) <= now) ?? tonight[0];
  if (!show) return null;
  const body = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sunken"><MicVocal className="size-5 shrink-0" aria-hidden /></span>
      <span className="min-w-0 flex-1"><span className="block text-sm text-muted">{Date.parse(show.starts_at) <= now ? t("Đang diễn") : t("Tối nay {time}", { time: time(show.starts_at) })}</span><span className="block font-semibold text-pretty">{list([tr(show, "title"), tr(show, "performer")])}</span></span>
      {onAsk && <span className="shrink-0 text-sm font-semibold underline decoration-border-strong underline-offset-4">{t("Yêu cầu bài")}</span>}
    </>
  );
  const look = "mx-4 flex items-center gap-3 rounded-2xl bg-surface p-3 text-left ring-1 ring-border ring-inset";
  return onAsk ? <button className={`${look} hover:ring-border-strong`} onClick={onAsk}>{body}</button> : <div className={look}>{body}</div>;
}

type Props = { menu: Category[]; soldOut: Set<string>; cart: CartLine[]; onPick: (i: MenuItem) => void; onStep: (i: MenuItem, n: number) => void; top: ReactNode };

export function MenuTab({ menu, soldOut, cart, onPick, onStep, top }: Props) {
  const { t, tr } = useI18n();
  const [at, setAt] = useState(menu[0]?.id);
  const chips = useRef<HTMLDivElement>(null);
  // Cuộn tới nhóm nào thì chip nhóm đó sáng lên.
  useEffect(() => {
    const seen = new IntersectionObserver((list) => { const hit = list.find((e) => e.isIntersecting); if (hit) setAt(hit.target.id.slice(2)); }, { rootMargin: "-136px 0px -70% 0px" });
    document.querySelectorAll("[data-section]").forEach((s) => seen.observe(s));
    return () => seen.disconnect();
  }, [menu]);
  useEffect(() => {
    const box = chips.current, chip = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (box && chip) box.scrollTo({ left: chip.offsetLeft - (box.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);
  if (!menu.length) return <main className="contents">{top}<Empty icon={Martini}>{t("Quán đang cập nhật thực đơn. Bạn gọi nhân viên để chọn món nhé.")}</Empty></main>;
  return (
    <main className="contents">
      {top}
      <nav className="sticky top-16 z-10 bg-background py-2" aria-label={t("Nhóm món")}>
        <div ref={chips} className="scrollbar-clean relative overflow-x-auto">
          <div className="flex w-max gap-2 px-4">
            {menu.map((c) => <a key={c.id} href={`#c-${c.id}`} aria-current={at === c.id ? "true" : undefined} className={`inline-flex h-10 shrink-0 items-center rounded-full px-4 font-medium focus-visible:outline-offset-[-3px] ${at === c.id ? "bg-primary text-primary-foreground" : "bg-foreground/7 text-foreground hover:bg-foreground/12"}`}>{tr(c, "name")}</a>)}
          </div>
        </div>
      </nav>
      <div className="px-4 pb-4">
        {menu.map((c) => (
          <section key={c.id} id={`c-${c.id}`} data-section className="scroll-mt-32 pt-3">
            <h2 className="text-lg font-semibold">{tr(c, "name")}</h2>
            <ul className="divide-y divide-border">
              {c.items.map((i) => <Row key={i.id} item={i} out={soldOut.has(i.id)} n={cart.filter((l) => l.item.id === i.id).reduce((s, l) => s + l.qty, 0)} onPick={() => onPick(i)} onStep={(n) => onStep(i, n)} />)}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}

function Row({ item, out, n, onPick, onStep }: { item: MenuItem; out: boolean; n: number; onPick: () => void; onStep: (n: number) => void }) {
  const { t, tr, vnd } = useI18n();
  const name = tr(item, "name");
  return (
    <li className="relative flex gap-3 py-3">
      {item.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.image_url} alt="" loading="lazy" className={`size-[92px] shrink-0 rounded-xl object-cover ring-1 ring-foreground/10 ring-inset ${out ? "opacity-40 grayscale" : ""}`} />
      ) : <div className="grid size-[92px] shrink-0 place-items-center rounded-xl bg-sunken text-muted"><Utensils className="size-6 shrink-0" aria-hidden /></div>}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Cả hàng bấm được: vùng bấm của tên món phủ kín hàng. */}
        <button disabled={out} onClick={onPick} className={`text-left text-base leading-snug font-semibold text-pretty after:absolute after:inset-0 after:rounded-xl ${out ? "text-muted" : ""}`}>{name}</button>
        {item.description && <p className="mt-0.5 text-sm text-pretty text-muted">{tr(item, "description")}</p>}
        <div className="mt-auto flex min-h-10 items-end justify-between gap-2 pt-1">
          <span className="num self-center font-medium">{vnd(item.price)}</span>
          {out ? <span className="self-center text-sm font-medium text-muted">{t("Hết món")}</span> : n > 0 ? (
            <span className="relative z-1 inline-flex h-10 items-center rounded-xl bg-accent text-accent-foreground" role="group" aria-label={t("Số lượng {name}", { name })}>
              <button className="grid size-10 place-items-center rounded-xl" aria-label={t("Bớt một")} onClick={() => onStep(-1)}><Minus className="size-4 shrink-0" aria-hidden /></button>
              <output className="num min-w-5 text-center font-semibold">{n}</output>
              <button className="grid size-10 place-items-center rounded-xl" aria-label={t("Thêm một")} onClick={() => onStep(1)}><Plus className="size-4 shrink-0" aria-hidden /></button>
            </span>
          ) : <button className="relative z-1 grid size-10 shrink-0 place-items-center rounded-xl border border-border-strong hover:bg-sunken" aria-label={t("Thêm {name}", { name })} onClick={onPick}><Plus className="size-4 shrink-0" aria-hidden /></button>}
        </div>
      </div>
    </li>
  );
}
