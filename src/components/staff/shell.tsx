"use client";
import { CalendarDays, ChartColumn, CookingPot, LayoutGrid, LogOut, Martini, Menu, MicVocal, Wallet, WifiOff, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { k } from "@/lib/i18n/core";
import { roleName, type Role } from "@/lib/roles";
import { db, must } from "@/lib/supabase/browser";
import { useLive } from "@/lib/use-live";
import { LangMenu, useI18n } from "../i18n";
import { Logo } from "../logo";
import { Popover } from "../popover";

type Me = { name: string; role: Role };
const MeCtx = createContext<Me | null>(null);
type Count = "floor" | "bar" | "kitchen";
const links: { href: string; name: string; icon: LucideIcon; roles: Role[]; count?: Count }[] = [
  { href: "/staff", name: k("Bàn"), icon: LayoutGrid, roles: ["owner", "cashier", "waiter"], count: "floor" },
  { href: "/staff/dat-ban", name: k("Đặt bàn##mục"), icon: CalendarDays, roles: ["owner", "cashier", "waiter"] },
  { href: "/station/bar", name: k("Quầy bar"), icon: Martini, roles: ["owner", "cashier", "bar"], count: "bar" },
  { href: "/station/kitchen", name: k("Bếp"), icon: CookingPot, roles: ["owner", "cashier", "kitchen"], count: "kitchen" },
  { href: "/stage", name: k("Sân khấu"), icon: MicVocal, roles: ["owner", "cashier", "waiter", "stage"] },
  { href: "/staff/ca", name: k("Ca"), icon: Wallet, roles: ["owner", "cashier"] },
  { href: "/admin", name: k("Quản lý"), icon: ChartColumn, roles: ["owner"] },
];

/** Số việc đang chờ ở từng khu, để người đứng màn này biết màn kia có việc. */
function useCounts() {
  return useLive(async () => {
    const live = "table_sessions!inner(status)";
    const [calls, orders, items] = await Promise.all([
      must<{ session_id: string }[]>(db().from("service_calls").select(`session_id,${live}`).is("done_at", null).neq("table_sessions.status", "closed")),
      must<{ session_id: string }[]>(db().from("orders").select(`session_id,${live}`).eq("status", "awaiting").neq("table_sessions.status", "closed")),
      must<{ session_id: string; order_id: string; station: "bar" | "kitchen"; status: string }[]>(db().from("order_items").select(`session_id,order_id,station,status,${live}`).in("status", ["queued", "ready"]).neq("table_sessions.status", "closed")),
    ]);
    const queued = (s: string) => new Set(items.filter((i) => i.status === "queued" && i.station === s).map((i) => i.order_id)).size;
    return { floor: new Set([...calls, ...orders, ...items.filter((i) => i.status === "ready")].map((x) => x.session_id)).size, bar: queued("bar"), kitchen: queued("kitchen") };
  }, ["service_calls", "orders", "order_items", "table_sessions"]).data;
}

export function Account({ me, className = "" }: { me: Me; className?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Popover className={`grid size-10 shrink-0 place-items-center rounded-full bg-sunken font-semibold hover:bg-foreground/15 ${className}`} aria-label={t("Tài khoản: {name}", { name: me.name })} button={me.name.trim().charAt(0).toUpperCase()}>
      {() => (
        <>
          <p className="px-3 py-2"><span className="block font-semibold">{me.name}</span>{me.name !== roleName[me.role] && <span className="text-sm text-muted">{t(roleName[me.role])}</span>}</p>
          <button type="button" className="menuitem" onClick={async () => { await db().auth.signOut({ scope: "local" }); router.replace("/login"); router.refresh(); }}><LogOut className="size-5" aria-hidden />{t("Đăng xuất")}</button>
        </>
      )}
    </Popover>
  );
}

/** Khung cho màn phục vụ, quầy, sân khấu: cột biểu tượng bên trái, thanh dưới trên điện thoại. */
export function Shell({ me, children }: { me: Me; children: ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const counts = useCounts();
  const mine = links.filter((l) => l.roles.includes(me.role));
  const first = mine.length > 5 ? mine.filter((l) => ["/staff", "/staff/dat-ban", "/station/bar", "/staff/ca"].includes(l.href)) : mine.slice(0, 4);
  const rest = mine.filter((l) => !first.includes(l));
  const item = ({ href, name, icon: Icon, count }: (typeof links)[number], cls: string) => {
    const on = path === href, n = count && counts ? counts[count] : 0;
    return (
      <Link key={href} href={href} aria-current={on ? "page" : undefined} aria-label={n > 0 ? t("{name}, {n} việc chờ", { name: t(name), n }) : undefined} className={`${cls} flex flex-col items-center justify-center gap-1 rounded-xl text-center text-[13px] leading-tight font-medium focus-visible:outline-offset-[-3px] ${on ? "bg-foreground/10 text-foreground" : "text-muted hover:bg-foreground/5 hover:text-foreground"}`}>
        <span className="relative"><Icon className="size-[22px] shrink-0" aria-hidden />{n > 0 && <b className="num absolute -top-1.5 left-3.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] font-semibold text-accent-foreground">{n}</b>}</span>{t(name)}
      </Link>
    );
  };
  return (
    <MeCtx value={me}><div className="flex min-h-dvh flex-col md:h-dvh md:flex-row print:block print:h-auto">
      <div className="no-print hidden w-[88px] shrink-0 border-r border-border bg-surface md:block">
        <nav className="flex h-full flex-col gap-1 overflow-y-auto p-2" aria-label={t("Khu vực")}>
          <div className="mb-2 grid h-12 shrink-0 place-items-center"><Logo className="h-9 w-auto" /></div>
          {mine.map((l) => item(l, "h-[60px] shrink-0"))}
          <div className="mt-auto grid justify-items-center gap-1 pt-2"><LangMenu /><Account me={me} /></div>
        </nav>
      </div>
      <div className="flex min-w-0 flex-1 flex-col print:block">{children}</div>
      <nav className="no-print sticky bottom-0 z-20 mt-auto flex gap-1 border-t border-border bg-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden" aria-label={t("Khu vực")}>
        {first.map((l) => item(l, "h-16 min-w-0 flex-1"))}
        {rest.length > 0 && (
          <Popover className="flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[13px] font-medium text-muted hover:bg-foreground/5" button={<><Menu className="size-[22px]" aria-hidden />{t("Thêm")}</>}>
            {(close) => rest.map((l) => <Link key={l.href} href={l.href} className="menuitem" onClick={close}><l.icon className="size-5" aria-hidden />{t(l.name)}</Link>)}
          </Popover>
        )}
      </nav>
    </div></MeCtx>
  );
}

/** Đầu trang của một màn nhân viên: tên màn, thông tin phụ, rồi nội dung cuộn bên dưới. */
export function StaffPage({ title, extra, offline, children, className = "" }: { title: string; extra?: ReactNode; offline?: boolean; children: ReactNode; className?: string }) {
  const me = useContext(MeCtx);
  return (
    <>
      <Offline show={!!offline} />
      <header className="no-print flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 md:px-5"><h1 className="text-xl font-semibold">{title}</h1>{extra && <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 max-md:order-last md:contents">{extra}</div>}<div className="ml-auto flex items-center md:hidden"><LangMenu />{me && <Account me={me} />}</div></header>
      <main className={`min-h-0 flex-1 md:overflow-y-auto print:overflow-visible ${className}`}>{children}</main>
    </>
  );
}

export function Offline({ show }: { show: boolean }) {
  const { t } = useI18n();
  return show && <p role="alert" className="flex items-center justify-center gap-2 bg-danger px-4 py-2 text-center font-semibold text-background"><WifiOff className="size-5 shrink-0" aria-hidden />{t("Mất kết nối. Đơn mới có thể chưa hiện, kiểm tra mạng ngay.")}</p>;
}
