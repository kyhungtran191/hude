import { Shell } from "@/components/staff/shell";
import { StageView } from "@/components/staff/stage-view";
import { requireStaff } from "@/lib/auth";
import { businessDate } from "@/lib/domain/business-day";
import { k } from "@/lib/i18n/core";
import { pageMeta } from "@/lib/i18n/server";
import { getVenue } from "@/lib/menu";

export const generateMetadata = pageMeta(k("Sân khấu"), { robots: { index: false } });
export default async function StagePage() {
  const me = await requireStaff("cashier", "waiter", "stage");
  const cut = (await getVenue()).day_cutoff_hour;
  return <Shell me={me}><StageView since={new Date(`${businessDate(new Date(), cut)}T${String(cut).padStart(2, "0")}:00:00+07:00`).toISOString()} /></Shell>;
}
