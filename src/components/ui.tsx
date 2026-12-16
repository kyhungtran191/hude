"use client";
import { Check, CloudOff, Minus, Plus, X, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "./i18n";

type Toast = { id: number; text: string; bad?: boolean; undo?: () => void };
type Ask = { title: string; body?: string; yes: string };
type Ctx = { toast: (text: string, opts?: { bad?: boolean; undo?: () => void }) => void; ask: (q: Ask) => Promise<boolean> };
const UiCtx = createContext<Ctx>({ toast: () => {}, ask: async () => false });
export const useToast = () => useContext(UiCtx).toast;
/** Hỏi lại trước việc không lấy lại được. Trả về true khi người dùng đồng ý. */
export const useConfirm = () => useContext(UiCtx).ask;

export function Toaster({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [list, setList] = useState<Toast[]>([]);
  const [q, setQ] = useState<(Ask & { done: (v: boolean) => void }) | null>(null);
  const next = useRef(0);
  const toast = useCallback<Ctx["toast"]>((text, opts = {}) => {
    const id = next.current++;
    setList((l) => [...l.slice(-2), { id, text, ...opts }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), opts.undo || opts.bad ? 7000 : 3500);
  }, []);
  const ask = useCallback<Ctx["ask"]>((question) => new Promise((done) => setQ({ ...question, done })), []);
  const [ctx] = useState<Ctx>(() => ({ toast, ask }));
  const answer = (v: boolean) => { q?.done(v); setQ(null); };
  // <dialog> nằm ở lớp trên cùng của trình duyệt, nên thông báo dùng popover để không bị che.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (list.length) el.showPopover();
  }, [list]);
  return (
    <UiCtx value={ctx}>
      {children}
      <Sheet open={!!q} onClose={() => answer(false)} title={q?.title ?? ""} footer={
        <div className="flex gap-2"><button className="btn btn-outline min-h-12 flex-1" onClick={() => answer(false)}>{t("Không")}</button><button className="btn btn-danger min-h-12 flex-1" onClick={() => answer(true)}>{q?.yes}</button></div>
      }>{q?.body && <p className="text-pretty text-muted">{q.body}</p>}</Sheet>
      <div ref={ref} popover="manual" role="status" aria-live="polite" className="no-print fixed inset-x-0 top-3 bottom-auto m-0 mx-auto w-fit max-w-[calc(100vw-1.5rem)] space-y-2 bg-transparent p-0">
        {list.map((x) => (
          <div key={x.id} className={`flex items-center gap-3 rounded-xl px-4 py-3 font-medium shadow-lg ${x.bad ? "bg-danger text-background" : "bg-primary text-primary-foreground"}`}>
            <span className="text-pretty">{x.text}</span>
            {x.undo && <button className="min-h-8 shrink-0 font-semibold underline underline-offset-4" onClick={() => { x.undo!(); setList((l) => l.filter((y) => y.id !== x.id)); }}>{t("Hoàn tác")}</button>}
          </div>
        ))}
      </div>
    </UiCtx>
  );
}

export function Sheet({ open, onClose, title, sub, photo, children, footer }: { open: boolean; onClose: () => void; title: string; sub?: string; photo?: string | null; children?: ReactNode; footer?: ReactNode }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={(e) => e.target === e.currentTarget && onClose()} onClick={(e) => e.target === ref.current && onClose()}>
      {open && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="h-44 w-full object-cover" />
            )}
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 bg-surface px-4 pt-4 pb-3">
              <div className="min-w-0 self-center"><h2 className="text-xl leading-snug font-semibold text-pretty">{title}</h2>{sub && <p className="text-sm text-pretty text-muted">{sub}</p>}</div>
              <button type="button" className="iconbtn -mt-1 -mr-1" aria-label={t("Đóng")} onClick={onClose}><X className="size-5" aria-hidden /></button>
            </div>
            <div className="px-4 pb-4">{children}</div>
          </div>
          {footer && <div className="border-t border-border px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function Stepper({ value, onChange, min = 1, max = 50, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  const { t } = useI18n();
  return (
    <div className="inline-flex shrink-0 items-center rounded-xl border border-border-strong" role="group" aria-label={label}>
      <button type="button" className="iconbtn" disabled={value <= min} aria-label={t("Bớt một")} onClick={() => onChange(value - 1)}><Minus className="size-4" aria-hidden /></button>
      <output className="num min-w-7 text-center font-semibold">{value}</output>
      <button type="button" className="iconbtn" disabled={value >= max} aria-label={t("Thêm một")} onClick={() => onChange(value + 1)}><Plus className="size-4" aria-hidden /></button>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-pretty text-muted">{hint}</span>}
    </label>
  );
}
/** Như Field, dùng khi bên trong là nút hoặc lớp nổi, không phải ô nhập. */
export function Group({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div role="group" aria-label={label}><p className="mb-1.5 text-sm font-medium">{label}</p>{children}{hint && <p className="mt-1 text-sm text-pretty text-muted">{hint}</p>}</div>;
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 w-fit items-center gap-3">
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer size-5 cursor-pointer appearance-none rounded-md border-[1.5px] border-border-strong bg-surface outline-hidden transition-colors checked:border-primary checked:bg-primary not-checked:hover:border-foreground focus-visible:ring-2 focus-visible:ring-foreground/40" />
        <Check className="pointer-events-none absolute inset-0 m-auto size-3.5 stroke-[3] text-primary-foreground opacity-0 peer-checked:opacity-100" aria-hidden />
      </span>
      {label}
    </label>
  );
}

/** Chọn một trong vài mục nằm ngang. */
export function Segments<T extends string | number>({ value, onChange, options, label }: { value: T | null; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div className="scrollbar-clean max-w-full overflow-x-auto" role="group" aria-label={label}>
      <div className="inline-flex min-w-full gap-1 rounded-xl bg-foreground/6 p-1">
        {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} className={`h-9 flex-1 shrink-0 rounded-lg px-3 text-sm font-medium whitespace-nowrap ${o.value === value ? "bg-surface shadow-sm" : "text-muted hover:text-foreground"}`} onClick={() => onChange(o.value)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export function Empty({ icon: Icon, children, action }: { icon?: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return <div className="grid justify-items-center gap-4 px-6 py-16 text-center">{Icon && <Icon className="size-7 text-muted" aria-hidden />}<p className="max-w-[36ch] text-pretty text-muted">{children}</p>{action}</div>;
}
/** Chỗ chờ dữ liệu: khung xám khi đang tải, câu báo và nút tải lại khi lỗi. */
export function Wait({ offline, retry, text, className = "grid gap-3 p-4 sm:grid-cols-2 md:p-5 lg:grid-cols-3", block = "h-44", n = 6 }: { offline: boolean; retry: () => void; text: string; className?: string; block?: string; n?: number }) {
  const { t } = useI18n();
  if (offline) return <Empty icon={CloudOff} action={<button className="btn btn-outline" onClick={retry}>{t("Tải lại")}</button>}>{text}</Empty>;
  return <div className={className} role="status" aria-label={t("Đang tải")}>{Array.from({ length: n }, (_, i) => <div key={i} className={`${block} animate-pulse rounded-2xl bg-sunken`} />)}</div>;
}

/** Chạy một thao tác: khóa nút trong lúc chờ, báo lỗi bằng câu của server. */
export function useRun() {
  const toast = useToast();
  const { t, tx } = useI18n();
  const words = useRef({ t, tx });
  useEffect(() => { words.current = { t, tx }; });
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = useCallback(async (fn: () => Promise<unknown>, done?: string) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(e instanceof Error && e.message ? words.current.tx(e.message) : words.current.t("Chưa làm được. Thử lại."), { bad: true });
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, [toast]);
  return { run, busy };
}
