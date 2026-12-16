import Link from "next/link";
import { connection } from "next/server";
import { ShowList } from "@/components/guest/show-list";
import { LangMenu } from "@/components/i18n";
import { Logo } from "@/components/logo";
import { businessDate, time } from "@/lib/domain/business-day";
import { getI18n } from "@/lib/i18n/server";
import { getMenu, getShows, getVenue } from "@/lib/menu";

export default async function Home() {
  await connection();
  const [{ t, vnd, day, tr }, venue, menu] = await Promise.all([getI18n(), getVenue(), getMenu()]);
  const shows = await getShows(venue.day_cutoff_hour);
  const next = shows[0], cut = venue.day_cutoff_hour;
  const tonight = next && businessDate(new Date(next.starts_at), cut) === businessDate(new Date(), cut);
  const facts = [venue.address, venue.open_hours && t("Mở cửa {hours}", { hours: venue.open_hours })].filter(Boolean);
  return (
    <>
      <header className="mx-auto flex h-16 max-w-5xl items-center gap-2 px-4 sm:px-6"><Link href="/" className="flex items-center gap-3 font-semibold"><Logo className="h-9 w-auto" />HUDE</Link><div className="ml-auto flex items-center gap-1"><LangMenu /><Link href="/dat-ban" className="btn btn-primary">{t("Đặt bàn")}</Link></div></header>
      <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        <section className="grid items-center gap-8 py-10 md:min-h-[60dvh] md:grid-cols-[1.4fr_1fr] md:py-14">
          <div>
            <h1 className="text-4xl leading-[1.1] font-semibold text-balance sm:text-6xl">{!next ? t("Quán nhạc acoustic") : tonight ? t("Đêm nay ở HUDE") : t("Sắp diễn ở HUDE")}</h1>
            {next && <div className="mt-6 text-xl leading-snug sm:text-2xl"><p className="font-semibold text-pretty">{tr(next, "title")}</p>{next.performer && <p className="text-pretty text-muted">{tr(next, "performer")}</p>}<p className="mt-2"><span className="num">{time(next.starts_at)}</span>, <span className="inline-block first-letter:uppercase">{day(next.starts_at)}</span></p></div>}
            {facts.length > 0 && <p className="mt-6 text-pretty text-muted">{facts.join(". ")}</p>}
            <div className="mt-8 flex flex-wrap gap-3"><Link href="/dat-ban" className="btn btn-primary min-h-12 px-6 text-base">{t("Đặt bàn")}</Link><a href="#thuc-don" className="btn btn-outline min-h-12 px-6 text-base">{t("Xem thực đơn")}</a></div>
          </div>
          <Logo className="mx-auto w-full max-w-80 max-md:hidden" />
        </section>
        <section><h2 className="mb-4 text-2xl font-semibold">{t("Lịch diễn")}</h2><ShowList shows={shows} /></section>
        <section id="thuc-don" className="scroll-mt-6 pt-14">
          <h2 className="mb-4 text-2xl font-semibold">{t("Thực đơn")}</h2>
          <div className="gap-4 md:columns-2">
            {menu.map((c) => (
              <div key={c.id} className="card mb-4 break-inside-avoid px-4 pt-4 pb-1 sm:px-5">
                <h3 className="text-lg font-semibold">{tr(c, "name")}</h3>
                <ul className="divide-y divide-border">
                  {c.items.map((i) => <li key={i.id} className="flex justify-between gap-6 py-3"><span className="min-w-0"><span className="block font-medium text-pretty">{tr(i, "name")}</span>{i.description && <span className="block text-sm text-pretty text-muted">{tr(i, "description")}</span>}</span><span className="num shrink-0">{vnd(i.price)}</span></li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="border-t border-border"><div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-10 px-4 py-4 text-muted sm:px-6">{venue.phone ? <a className="link num" href={`tel:${venue.phone}`}>{venue.phone}</a> : <span>HUDE Acoustic Bar</span>}<Link href="/login" className="link">{t("Nhân viên đăng nhập")}</Link></div></footer>
    </>
  );
}
