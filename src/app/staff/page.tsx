import { FloorView } from "@/components/staff/floor-view";
import { requireStaff } from "@/lib/auth";
import { getMenu } from "@/lib/menu";
import { staffDb } from "@/lib/supabase/server";

export default async function StaffPage() {
  const me = await requireStaff("cashier", "waiter");
  const { data: s } = await (await staffDb()).from("settings").select("bank_bin,bank_name,bank_account,bank_holder,point_value").single();
  return <FloorView role={me.role} menu={await getMenu()} bank={{ bin: s!.bank_bin, name: s!.bank_name, account: s!.bank_account, holder: s!.bank_holder }} pointValue={s!.point_value} />;
}
