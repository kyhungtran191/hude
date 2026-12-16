// Tạo tài khoản nhân viên.
//   node --env-file=.env.local scripts/create-staff.mjs <email> <mật khẩu> <tên> <vai trò>
//   node --env-file=.env.local scripts/create-staff.mjs --demo     (chỉ chạy với Supabase trên máy này)
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const db = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

export async function createStaff(email, password, name, role) {
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`${email}: ${error.message}`);
  const { error: e2 } = await db.from("staff").insert({ id: data.user.id, name, role });
  if (e2) {
    await db.auth.admin.deleteUser(data.user.id);
    throw new Error(`${email}: ${e2.message}`);
  }
  console.log(`Đã tạo ${role}: ${email}`);
}

const args = process.argv.slice(2);
if (args[0] === "--demo") {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error("--demo chỉ dùng cho Supabase chạy trên máy này.");
  for (const [role, name] of [["owner", "Chủ quán"], ["cashier", "Thu ngân"], ["waiter", "Phục vụ"], ["bar", "Quầy bar"], ["kitchen", "Bếp"], ["stage", "Ban nhạc"]])
    await createStaff(`${role}@hude.local`, "hude1234", name, role);
} else if (args.length === 4) await createStaff(...args);
else console.log("Cách dùng: create-staff.mjs <email> <mật khẩu> <tên> <owner|cashier|waiter|bar|kitchen|stage>");
