import { RevenueView } from "@/components/admin/revenue-view";
import { requireStaff } from "@/lib/auth";
import { businessDate } from "@/lib/domain/business-day";
import { getVenue } from "@/lib/menu";
export default async function Page() { await requireStaff(); return <RevenueView today={businessDate(new Date(), (await getVenue()).day_cutoff_hour)} />; }
