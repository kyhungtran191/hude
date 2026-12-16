import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { staffDb } from "./supabase/server";
import { home, type Role } from "./roles";

export type Staff = { id: string; name: string; role: Role };

export const currentStaff = cache(async (): Promise<Staff | null> => {
  const db = await staffDb();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data } = await db.from("staff").select("id,name,role").eq("id", user.id).eq("active", true).maybeSingle();
  return data as Staff | null;
});

export async function requireStaff(...roles: Role[]): Promise<Staff> {
  const me = await currentStaff();
  if (!me) redirect("/login");
  if (me.role !== "owner" && !roles.includes(me.role)) redirect(home[me.role]);
  return me;
}
