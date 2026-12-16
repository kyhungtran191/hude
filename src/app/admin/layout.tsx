import { AdminFrame } from "@/components/admin/frame";
import { requireStaff } from "@/lib/auth";
import { k } from "@/lib/i18n/core";
import { pageMeta } from "@/lib/i18n/server";

export const generateMetadata = pageMeta(k("Quản lý"), { robots: { index: false } });
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <AdminFrame me={await requireStaff()}>{children}</AdminFrame>;
}
