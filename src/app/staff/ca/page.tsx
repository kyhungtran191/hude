import { ShiftView } from "@/components/staff/shift-view";
import { requireStaff } from "@/lib/auth";
export default async function Page() { await requireStaff("cashier"); return <ShiftView />; }
