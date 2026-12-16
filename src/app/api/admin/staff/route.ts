import { z } from "zod";
import { currentStaff } from "@/lib/auth";
import { admin } from "@/lib/supabase/admin";

const role = z.enum(["owner", "cashier", "waiter", "bar", "kitchen", "stage"]);
const password = z.string().min(8, "Mật khẩu ít nhất 8 ký tự.").max(72, "Mật khẩu tối đa 72 ký tự.");
const name = z.string().trim().min(1, "Nhập tên nhân viên.").max(60);
const create = z.object({ email: z.email("Email chưa đúng."), password, name, role });
const update = z.object({ id: z.uuid(), name, role, active: z.boolean(), password: password.optional() });
const fail = (error: string, status = 400) => Response.json({ error }, { status });

async function guard(req: Request) {
  const me = await currentStaff();
  return me?.role === "owner" ? { me, body: await req.json().catch(() => null) } : null;
}

export async function POST(req: Request) {
  const g = await guard(req);
  if (!g) return fail("Chỉ chủ quán thêm được nhân viên.", 403);
  const b = create.safeParse(g.body);
  if (!b.success) return fail(b.error.issues[0].message);
  const { data, error } = await admin.auth.admin.createUser({ email: b.data.email, password: b.data.password, email_confirm: true });
  if (error) return fail(error.code === "email_exists" ? "Email này đã có tài khoản." : "Chưa tạo được tài khoản. Thử mật khẩu khác.");
  const { error: e2 } = await admin.from("staff").insert({ id: data.user.id, name: b.data.name, role: b.data.role });
  if (e2) { await admin.auth.admin.deleteUser(data.user.id); console.error(e2); return fail("Chưa tạo được tài khoản. Thử lại.", 500); }
  return Response.json({ ok: true });
}

export async function PATCH(req: Request) {
  const g = await guard(req);
  if (!g) return fail("Chỉ chủ quán sửa được nhân viên.", 403);
  const b = update.safeParse(g.body);
  if (!b.success) return fail(b.error.issues[0].message);
  const { id, password: pw, ...row } = b.data;
  if (id === g.me.id && (!row.active || row.role !== "owner")) return fail("Không tự khóa hoặc đổi vai trò của chính mình được.");
  const { data, error } = await admin.from("staff").update(row).eq("id", id).select("id");
  if (error || !data.length) return fail("Không tìm thấy nhân viên này.", 404);
  if (pw) { const r = await admin.auth.admin.updateUserById(id, { password: pw }); if (r.error) return fail("Đã lưu thông tin nhưng chưa đổi được mật khẩu. Thử mật khẩu khác."); }
  return Response.json({ ok: true });
}
