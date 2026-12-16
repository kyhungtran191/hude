import { Logo } from "@/components/logo";
import { Qr } from "@/components/staff/pay-sheets";
import { PrintButton } from "@/components/staff/print-button";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { staffDb } from "@/lib/supabase/server";

/** Thẻ dán bàn 60 x 88 mm, 9 thẻ một trang A4. Chữ trên thẻ luôn có ba thứ tiếng vì chưa biết ai sẽ quét. */
export default async function PrintTables() {
  await requireStaff();
  const { t } = await getI18n();
  const db = await staffDb();
  const [{ data: tables }, { data: v }] = await Promise.all([db.from("tables").select("id,name,token").eq("active", true).order("sort"), db.from("settings").select("wifi_name,wifi_password").single()]);
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
  return (
    <>
      <style>{"@page { size: A4; margin: 10mm } .qr-card { print-color-adjust: exact; -webkit-print-color-adjust: exact; break-inside: avoid }"}</style>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-4"><p className="max-w-[64ch] text-pretty text-muted">{t("Chọn khổ A4, tỉ lệ 100%. Quét thử 1 đến 2 thẻ tại quán buổi tối trước khi in đủ. Nên cán màng mờ.")}</p><PrintButton>{t("In hoặc lưu PDF")}</PrintButton></div>
      {(!site || /localhost|127\.0\.0\.1/.test(site)) && <p className="no-print mb-4 rounded-xl bg-accent-soft px-4 py-3 font-medium text-pretty text-accent-ink">{t("Mã đang trỏ tới máy thử nghiệm ({site}). Đừng in để dán.", { site: site || "?" })}</p>}
      <div className="flex flex-wrap gap-[4mm]">
        {tables?.map((x) => (
          <article key={x.id} className="qr-card flex h-[88mm] w-[60mm] flex-col items-center justify-between rounded-[4mm] bg-[#111110] p-[4mm] text-center text-[#f6f2ea]">
            <div className="flex w-full items-center justify-between"><Logo className="h-[11mm] w-auto" /><p className="text-[7mm] leading-none font-semibold">Bàn {x.name}</p></div>
            <Qr text={`${site}/t/${x.token}`} className="w-[46mm] rounded-[2mm]" />
            <div className="text-[3mm] leading-snug"><p className="text-[4.4mm] font-semibold">Quét để gọi món</p><p>Scan to order <span lang="zh-HK">掃碼落單</span></p>{v?.wifi_name && <p className="mt-[1mm]">Wifi {v.wifi_name}{v.wifi_password && `, ${v.wifi_password}`}</p>}</div>
          </article>
        ))}
      </div>
    </>
  );
}
