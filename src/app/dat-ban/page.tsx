import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { ReserveForm } from "@/components/guest/reserve-form";
import { ShowList } from "@/components/guest/show-list";
import { LangMenu } from "@/components/i18n";
import { addDays, businessDate } from "@/lib/domain/business-day";
import { k } from "@/lib/i18n/core";
import { getI18n, pageMeta } from "@/lib/i18n/server";
import { getShows, getVenue } from "@/lib/menu";

export const generateMetadata = pageMeta(k("Đặt bàn"));

export default async function ReservePage() {
  await connection();
  const [{ t }, venue] = await Promise.all([getI18n(), getVenue()]);
  const today = businessDate(new Date(), 0);
  return (
    <>
      <header className="mx-auto flex h-16 max-w-4xl items-center gap-1 px-2 sm:px-4"><Link href="/" aria-label={t("Về trang chủ HUDE")} className="iconbtn"><ArrowLeft className="size-5" aria-hidden /></Link><h1 className="flex-1 text-xl font-semibold">{t("Đặt bàn")}</h1><LangMenu /></header>
      <main className="mx-auto grid max-w-4xl items-start gap-8 px-4 pt-1 pb-12 sm:px-6 md:grid-cols-2">
        <section>
          <p className="mb-3 text-pretty text-muted">{t("Quán sẽ gọi lại để xác nhận. Không cần đặt cọc.")}</p>
          <ReserveForm min={today} max={addDays(today, 59)} phone={venue.phone} />
        </section>
        <section><h2 className="mb-3 text-lg leading-[1.35rem] font-semibold">{t("Đêm nào có nhạc?")}</h2><ShowList shows={await getShows(venue.day_cutoff_hour)} /></section>
      </main>
    </>
  );
}
