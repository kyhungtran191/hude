import { Shell } from "@/components/staff/shell";
import { requireStaff } from "@/lib/auth";
import { k } from "@/lib/i18n/core";
import { pageMeta } from "@/lib/i18n/server";

export const generateMetadata = pageMeta(k("Phục vụ"), { robots: { index: false } });
export default async function StaffLayout({ children }: LayoutProps<"/staff">) {
  return <Shell me={await requireStaff("cashier", "waiter")}>{children}</Shell>;
}
