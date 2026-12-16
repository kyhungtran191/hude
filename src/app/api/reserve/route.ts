import { z } from "zod";
import { fromLocalInput } from "@/lib/domain/business-day";
import { normalizePhone } from "@/lib/domain/points";
import { GuestError, guestRpc, sourceHash } from "@/lib/guest";

const schema = z.object({
  name: z.string().trim().min(1, "Nhập tên người đặt.").max(80), phone: z.string().max(20),
  size: z.number().int().min(1, "Nhập số người.").max(50, "Đoàn trên 50 người, gọi trực tiếp cho quán nhé."),
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Chọn ngày và giờ đến."), note: z.string().max(500, "Ghi chú tối đa 500 ký tự."),
});

export async function POST(req: Request) {
  const b = schema.safeParse(await req.json().catch(() => null));
  if (!b.success) return Response.json({ error: b.error.issues[0].message }, { status: 400 });
  const phone = normalizePhone(b.data.phone);
  if (!phone) return Response.json({ error: "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0." }, { status: 400 });
  const at = fromLocalInput(b.data.at);
  if (isNaN(at.getTime())) return Response.json({ error: "Chọn ngày và giờ đến." }, { status: 400 });
  try {
    await guestRpc("guest_reserve", { p_name: b.data.name, p_phone: phone, p_size: b.data.size, p_at: at.toISOString(), p_note: b.data.note, p_source: await sourceHash() });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof GuestError ? e.message : "Chưa gửi được. Thử lại sau ít giây." }, { status: e instanceof GuestError ? 400 : 500 });
  }
}
