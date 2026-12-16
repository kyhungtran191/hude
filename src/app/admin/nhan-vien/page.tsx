import { StaffAdmin } from "@/components/admin/staff-admin";
import { requireStaff } from "@/lib/auth";
export default async function Page() { return <StaffAdmin me={(await requireStaff()).id} />; }
