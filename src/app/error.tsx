"use client";
import { CloudOff } from "lucide-react";
import { useEffect } from "react";
import { useI18n } from "@/components/i18n";
import { Empty } from "@/components/ui";

/** Tải lại cả trang thay vì thử vẽ lại, vì hay gặp nhất là máy còn giữ bản web cũ. */
export default function ErrorPage({ error }: { error: unknown }) {
  const { t } = useI18n();
  useEffect(() => console.error(error), [error]);
  return <main className="grid min-h-[70dvh] place-items-center"><Empty icon={CloudOff} action={<button className="btn btn-primary" onClick={() => location.reload()}>{t("Tải lại")}</button>}>{t("Trang chưa mở được. Tải lại để thử lần nữa, món đã gọi vẫn còn.")}</Empty></main>;
}
