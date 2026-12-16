"use client";
import { ArrowLeft, CalendarRange, ChartColumn, FileClock, LayoutGrid, Martini, Menu, Receipt, Settings, Star, Users, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import { k } from "@/lib/i18n/core";
import type { Role } from "@/lib/roles";
import { LangMenu, useI18n } from "../i18n";
import { Logo } from "../logo";
import { Account } from "../staff/shell";

const groups: { href: string; name: string; icon: LucideIcon }[][] = [
  [{ href: "/admin", name: k("Doanh thu"), icon: ChartColumn }, { href: "/admin/bill", name: k("Bill"), icon: Receipt }, { href: "/admin/nhat-ky", name: k("Hủy và giảm giá"), icon: FileClock }],
  [{ href: "/admin/menu", name: k("Thực đơn"), icon: Martini }, { href: "/admin/ban", name: k("Bàn và mã QR"), icon: LayoutGrid }, { href: "/admin/lich-dien", name: k("Lịch diễn"), icon: CalendarRange }],
  [{ href: "/admin/khach", name: k("Khách thân thiết"), icon: Star }, { href: "/admin/nhan-vien", name: k("Nhân viên"), icon: Users }, { href: "/admin/cai-dat", name: k("Cài đặt"), icon: Settings }],
];

/** Khung phần quản lý: nền sáng, mục lục bên trái, thành ngăn kéo trên điện thoại. */
export function AdminFrame({ me, children }: { me: { name: string; role: Role }; children: ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const title = path === "/admin/ban/in" ? t("In mã QR") : t(groups.flat().find((l) => l.href === path)?.name ?? "Quản lý");
  const item = "flex h-11 shrink-0 items-center gap-3 rounded-xl px-3 font-medium focus-visible:outline-offset-[-3px]";
  const side = (
    <>
      <div className="flex h-16 shrink-0 items-center gap-3 px-5"><Logo className="h-9 w-auto" /><b className="font-semibold">HUDE</b></div>
      <nav className="grid gap-4 px-3" aria-label={t("Quản lý")}>
        {groups.map((g, i) => (
          <div key={i} className="grid gap-1">{g.map(({ href, name, icon: Icon }) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} onClick={() => drawer.current?.close()} className={`${item} ${path === href || (href === "/admin/ban" && path === "/admin/ban/in") ? "bg-foreground/8 text-foreground" : "text-muted hover:bg-foreground/5 hover:text-foreground"}`}><Icon className="size-5 shrink-0" aria-hidden />{t(name)}</Link>)}</div>
        ))}
      </nav>
      <div className="mt-auto p-3"><Link href="/staff" className={`${item} text-muted hover:bg-foreground/5 hover:text-foreground`}><ArrowLeft className="size-5 shrink-0" aria-hidden />{t("Về sơ đồ bàn")}</Link></div>
    </>
  );
  return (
    <div data-theme="light" className="flex min-h-dvh print:block">
      <div className="no-print hidden w-60 shrink-0 bg-surface md:block"><div className="sticky top-0 flex h-dvh flex-col overflow-y-auto">{side}</div></div>
      <dialog ref={drawer} aria-label={t("Quản lý")} className="drawer md:hidden" onClick={(e) => e.target === drawer.current && drawer.current.close()}>
        <div className="flex h-dvh flex-col overflow-y-auto"><button className="iconbtn absolute top-2.5 right-2" aria-label={t("Đóng")} onClick={() => drawer.current?.close()}><X className="size-5" aria-hidden /></button>{side}</div>
      </dialog>
      <div className="min-w-0 flex-1">
        <header className="no-print flex h-16 items-center gap-2 border-b border-border bg-surface px-2 md:px-6">
          <button className="iconbtn md:hidden" aria-label={t("Mở mục lục")} onClick={() => drawer.current?.showModal()}><Menu className="size-5" aria-hidden /></button>
          <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{title}</h1><LangMenu /><Account me={me} />
        </header>
        <main className="mx-auto max-w-[1120px] p-4 md:p-6 print:max-w-none print:p-0">{children}</main>
      </div>
    </div>
  );
}

/** Hàng đầu trang: câu giải thích bên trái, nút bên phải. */
export const Bar = ({ text, children }: { text?: ReactNode; children?: ReactNode }) => <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"><p className="max-w-[64ch] text-pretty text-muted">{text}</p><div className="flex flex-wrap gap-2">{children}</div></div>;
/** Một dòng bấm được trong danh sách. */
export const Line = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => <li><button className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-foreground/7 focus-visible:outline-offset-[-3px] md:px-5" onClick={onClick}>{children}</button></li>;
