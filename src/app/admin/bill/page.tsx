import { BillsView } from "@/components/admin/bills-view";
import { requireStaff } from "@/lib/auth";
import { businessDate } from "@/lib/domain/business-day";
import { getVenue } from "@/lib/menu";
export default async function Page() { await requireStaff(); return <BillsView today={businessDate(new Date(), (await getVenue()).day_cutoff_hour)} />; }
