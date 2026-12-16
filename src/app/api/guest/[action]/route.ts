import { z } from "zod";
import { normalizePhone } from "@/lib/domain/points";
import { deviceHash, GuestError, guestRpc, guestState } from "@/lib/guest";

const token = z.string().regex(/^[0-9a-f]{18}$/);
const schemas = {
  order: z.object({
    token, key: z.uuid(), note: z.string().max(300).default(""),
    items: z.array(z.object({ menu_item_id: z.uuid(), option_ids: z.array(z.uuid()).max(30), note: z.string().max(200), qty: z.number().int().min(1).max(50) })).min(1).max(40),
  }),
  join: z.object({ token, code: z.string().regex(/^\d{4}$/, "Mã bàn gồm 4 chữ số.") }),
  cancel: z.object({ token, item: z.uuid() }),
  call: z.object({ token, kind: z.enum(["help", "bill"]) }),
  song: z.object({ token, title: z.string().trim().min(1, "Nhập tên bài hát.").max(120), artist: z.string().max(120), message: z.string().max(200) }),
  loyalty: z.object({ token, phone: z.string().max(20), pin: z.string().regex(/^\d{6}$/, "PIN gồm đúng 6 chữ số."), name: z.string().max(80), create: z.boolean() }),
};
const fail = (error: string, status = 400) => Response.json({ error }, { status });

export async function GET(req: Request, { params }: RouteContext<"/api/guest/[action]">) {
  if ((await params).action !== "state") return fail("Không tìm thấy.", 404);
  const t = token.safeParse(new URL(req.url).searchParams.get("t"));
  if (!t.success) return Response.json({ phase: "invalid" });
  try { return Response.json(await guestState(t.data), { headers: { "cache-control": "no-store" } }); }
  catch { return fail("Không tải được.", 503); }
}

export async function POST(req: Request, { params }: RouteContext<"/api/guest/[action]">) {
  const { action } = await params;
  if (!Object.hasOwn(schemas, action)) return fail("Không tìm thấy.", 404);
  const body = await req.json().catch(() => null);
  const parse = <K extends keyof typeof schemas>(k: K) => schemas[k].parse(body) as z.infer<(typeof schemas)[K]>;
  try {
    const p_device = (await deviceHash(true))!;
    let extra: unknown;
    switch (action as keyof typeof schemas) {
      case "order": {
        const b = parse("order");
        extra = await guestRpc("guest_submit_order", { p_token: b.token, p_device, p_key: b.key, p_items: b.items, p_note: b.note });
        break;
      }
      case "join": await guestRpc("guest_join", { p_token: parse("join").token, p_device, p_code: parse("join").code }); break;
      case "cancel": await guestRpc("guest_cancel_item", { p_device, p_item: parse("cancel").item }); break;
      case "call": await guestRpc("guest_call", { p_device, p_kind: parse("call").kind }); break;
      case "song": {
        const b = parse("song");
        await guestRpc("guest_request_song", { p_device, p_title: b.title, p_artist: b.artist, p_message: b.message });
        break;
      }
      case "loyalty": {
        const b = parse("loyalty"), p_phone = normalizePhone(b.phone);
        if (!p_phone) return fail("Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.");
        const r = await guestRpc<{ customer_id: string }>("guest_loyalty", { p_device, p_phone, p_pin: b.pin, p_name: b.name, p_create: b.create });
        extra = { history: await guestRpc("guest_history", { p_customer: r.customer_id }) };
        break;
      }
    }
    return Response.json({ ok: true, result: extra, state: await guestRpc("guest_state", { p_token: body.token, p_device }) });
  } catch (e) {
    if (e instanceof z.ZodError) return fail(e.issues[0].message.startsWith("Invalid") ? "Thông tin chưa hợp lệ." : e.issues[0].message);
    if (e instanceof GuestError) return fail(e.message);
    return fail("Chưa gửi được. Thử lại sau ít giây.", 500);
  }
}
