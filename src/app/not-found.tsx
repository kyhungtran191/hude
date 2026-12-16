import { SearchX } from "lucide-react";
import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return <main className="grid min-h-[70dvh] place-items-center"><div className="grid justify-items-center gap-4 px-6 text-center"><SearchX className="size-7 text-muted" aria-hidden /><p className="max-w-[36ch] text-pretty text-muted">{t("Không có trang này. Nếu đang ngồi tại quán, quét lại mã QR trên bàn.")}</p><Link href="/" className="btn btn-primary">{t("Về trang chủ")}</Link></div></main>;
}
