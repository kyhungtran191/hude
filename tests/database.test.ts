// Chạy trên Supabase local, đi qua đúng đường phân quyền thật (không dùng quyền postgres).
import { randomUUID as uuid } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Kiểm thử chỉ chạy với Supabase trên máy này.");
const make = (key: string) => createClient(url, key, { auth: { persistSession: false } });
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const server = make(process.env.SUPABASE_SECRET_KEY!);
const anon = make(pub);
const as: Record<string, SupabaseClient> = {};

async function ok<T = any>(p: PromiseLike<{ data: any; error: any }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}
const fails = async (p: PromiseLike<{ error: any }>, text: RegExp) => expect((await p).error?.message ?? "KHÔNG LỖI").toMatch(text);

let menu: Record<string, any>;
let n = 0;
async function newTable() {
  const [t] = await ok<any[]>(server.from("tables").insert({ name: `T-${Date.now()}-${n++}`, area: "test", active: true }).select());
  return t;
}
const dev = () => `dev-${uuid()}`;
const submit = (t: any, d: string, items: any[], key = uuid()) =>
  server.rpc("guest_submit_order", { p_token: t.token, p_device: d, p_key: key, p_items: items, p_note: "" });
const state = (t: any, d: string) => ok(server.rpc("guest_state", { p_token: t.token, p_device: d }));
const beer = (qty = 1) => ({ menu_item_id: menu["Bia lager"].id, option_ids: [], qty });
const fries = (qty = 1) => ({ menu_item_id: menu["Khoai tây chiên"].id, option_ids: [], qty });
const floorSession = async (tableId: string) => (await ok<any>(as.waiter.rpc("floor_state"))).sessions.find((s: any) => s.table_id === tableId);

async function openTable(items = [beer(2)]) {
  const t = await newTable(), d = dev();
  await ok(submit(t, d, items));
  const s = await floorSession(t.id);
  await ok(as.waiter.rpc("approve_orders", { p_session: s.id, p_orders: s.orders.map((o: any) => o.id), p_guests: 2 }));
  return { t, d, id: s.id as string };
}
const pay = (id: string, amount: number, expected: number, method = "cash", key = uuid()) =>
  as.cashier.rpc("take_payment", { p_session: id, p_method: method, p_amount: amount, p_expected: expected, p_key: key });

beforeAll(async () => {
  for (const role of ["owner", "cashier", "waiter", "bar", "kitchen", "stage"]) {
    as[role] = make(pub);
    await ok(as[role].auth.signInWithPassword({ email: `${role}@hude.local`, password: "hude1234" }));
  }
  menu = Object.fromEntries((await ok<any[]>(server.from("menu_items").select())).map((m) => [m.name, m]));
  const open = await ok<any[]>(server.from("shifts").select("id").is("closed_at", null));
  if (!open.length) await ok(as.cashier.rpc("open_shift", { p_cash: 500000 }));
});

// giấu các bàn tạo ra khi kiểm thử khỏi sơ đồ
afterAll(async () => {
  const ids = (await ok<any[]>(server.from("tables").update({ active: false }).eq("area", "test").select("id"))).map((t) => t.id);
  const live = (await ok<any[]>(server.from("table_sessions").update({ status: "closed", closed_at: new Date().toISOString(), close_reason: "rejected" }).in("table_id", ids).neq("status", "closed").select("id"))).map((s) => s.id);
  await ok(server.from("order_items").update({ status: "cancelled", cancel_reason: "kiểm thử" }).in("session_id", live));
});

describe("gọi món", () => {
  it("đơn đầu chờ duyệt, đơn sau vào thẳng quầy", async () => {
    const t = await newTable(), d = dev();
    expect((await ok(submit(t, d, [beer(), fries()]))).status).toBe("awaiting");
    expect((await state(t, d)).phase).toBe("waiting");
    expect((await ok<any[]>(as.bar.rpc("station_queue", { p_station: "bar" }))).some((o) => o.table === t.name)).toBe(false);
    const s = await floorSession(t.id);
    await ok(as.waiter.rpc("approve_orders", { p_session: s.id, p_orders: [s.orders[0].id], p_guests: 2 }));
    const bar = (await ok<any[]>(as.bar.rpc("station_queue", { p_station: "bar" }))).find((o) => o.table === t.name);
    expect(bar.items.map((i: any) => i.name)).toEqual(["Bia lager"]);
    const kitchen = (await ok<any[]>(as.kitchen.rpc("station_queue", { p_station: "kitchen" }))).find((o) => o.table === t.name);
    expect(kitchen.items.map((i: any) => i.name)).toEqual(["Khoai tây chiên"]);
    expect((await ok(submit(t, d, [beer()]))).status).toBe("accepted");
  });

  it("gửi trùng cùng lúc chỉ ra một đơn", async () => {
    const t = await newTable(), d = dev(), key = uuid();
    const r = await Promise.all(Array.from({ length: 6 }, () => ok(submit(t, d, [beer()], key))));
    expect(new Set(r.map((x) => x.order_id)).size).toBe(1);
    expect((await state(t, d)).items).toHaveLength(1);
  });

  it("hai máy gửi cùng lúc vào bàn trống chỉ tạo một lượt khách", async () => {
    const t = await newTable();
    await Promise.all([dev(), dev(), dev()].map((d) => ok(submit(t, d, [beer()]))));
    expect(await ok<any[]>(server.from("table_sessions").select("id").eq("table_id", t.id))).toHaveLength(1);
  });

  it("server tự tính giá và kiểm tùy chọn", async () => {
    const gin = menu["Gin Tonic"];
    const opts = await ok<any[]>(server.from("options").select("id,name"));
    const id = (name: string) => opts.find((o) => o.name === name).id;
    const t = await newTable(), d = dev();
    await ok(submit(t, d, [{ menu_item_id: gin.id, option_ids: [id("Thêm shot rượu")], qty: 2, unit_price: 1 }]));
    expect((await state(t, d)).items[0].line_total).toBe(340000);
    await fails(submit(t, dev(), [{ menu_item_id: menu["Nước ép cam"].id, option_ids: [], qty: 1 }]), /Chọn lại "/);
    await fails(submit(t, dev(), [{ ...beer(), option_ids: [id("Thêm chanh")] }]), /Tùy chọn/);
    await fails(submit(t, dev(), [{ ...beer(), qty: -5 }]), /check/);
    await fails(submit(t, dev(), []), /Chưa chọn/);
  });

  it("món hết không gọi được", async () => {
    const ipa = menu["Bia thủ công IPA"], t = await newTable();
    await fails(as.kitchen.rpc("set_available", { p_item: ipa.id, p_available: false }), /quầy khác/);
    await ok(as.bar.rpc("set_available", { p_item: ipa.id, p_available: false }));
    await fails(submit(t, dev(), [{ menu_item_id: ipa.id, option_ids: [], qty: 1 }]), /vừa hết/);
    await ok(as.bar.rpc("set_available", { p_item: ipa.id, p_available: true }));
  });

  it("khách chỉ hủy được khi quầy chưa làm", async () => {
    const { t, d } = await openTable([beer(), fries()]);
    const [a, b] = (await state(t, d)).items;
    await ok(server.rpc("guest_cancel_item", { p_device: d, p_item: a.id }));
    await fails(server.rpc("guest_cancel_item", { p_device: dev(), p_item: b.id }), /Không tìm thấy/);
    await ok(as.owner.rpc("set_items_status", { p_items: [b.id], p_status: "making" }));
    await fails(server.rpc("guest_cancel_item", { p_device: d, p_item: b.id }), /đã bắt đầu/);
  });

  it("từ chối đơn duy nhất thì trả lại bàn trống", async () => {
    const t = await newTable(), d = dev();
    await ok(submit(t, d, [beer()]));
    await ok(as.waiter.rpc("reject_order", { p_order: (await floorSession(t.id)).orders[0].id, p_reason: "Không có khách" }));
    expect(await floorSession(t.id)).toBeUndefined();
    expect((await state(t, d)).last.reason).toBe("rejected");
  });
});

describe("chặn đặt phá và lượt cũ", () => {
  it("máy lạ phải có mã hoặc chờ duyệt, sai 5 lần thì khóa", async () => {
    const { t, d } = await openTable();
    const { code } = await state(t, d);
    const friend = dev(), stranger = dev();
    expect((await ok(submit(t, stranger, [beer(9)]))).status).toBe("awaiting");
    expect(await ok(server.rpc("guest_join", { p_token: t.token, p_device: friend, p_code: code }))).toEqual({ ok: true });
    expect((await state(t, friend)).items).toHaveLength(2);
    expect((await state(t, friend)).bill.total).toBe(90000); // đơn chờ duyệt chưa tính tiền
    const wrong = code === "0000" ? "1111" : "0000";
    for (let i = 0; i < 5; i++) await ok(server.rpc("guest_join", { p_token: t.token, p_device: stranger, p_code: wrong }));
    expect((await ok(server.rpc("guest_join", { p_token: t.token, p_device: stranger, p_code: code }))).error).toMatch(/Nhập sai/);
  });

  it("máy của lượt đã trả tiền không gọi được vào lượt mới và không thấy bill mới", async () => {
    const { t, d, id } = await openTable();
    await ok(pay(id, 90000, 90000));
    expect((await state(t, d)).last).toMatchObject({ reason: "paid", total: 90000 });
    const d2 = dev();
    await ok(submit(t, d2, [fries()]));
    const s = await floorSession(t.id);
    await ok(as.waiter.rpc("approve_orders", { p_session: s.id, p_orders: [s.orders[0].id], p_guests: 1 }));
    expect((await state(t, d)).phase).toBe("new");
    expect((await ok(submit(t, d, [beer()]))).status).toBe("awaiting");
  });

  it("đổi mã QR làm mã cũ hết hiệu lực", async () => {
    const t = await newTable();
    await fails(as.waiter.rpc("rotate_table_token", { p_table: t.id }), /không có quyền/);
    await ok(as.owner.rpc("rotate_table_token", { p_table: t.id }));
    await fails(submit(t, dev(), [beer()]), /không còn dùng được/);
  });
});

describe("tính tiền", () => {
  it("hai thu ngân bấm cùng lúc không thu đôi", async () => {
    const { id } = await openTable();
    const r = await Promise.all([pay(id, 90000, 90000), pay(id, 90000, 90000, "transfer")]);
    expect(r.filter((x) => !x.error)).toHaveLength(1);
    const p = await ok<any[]>(server.from("payments").select("amount").eq("session_id", id));
    expect(p).toHaveLength(1);
  });

  it("chia tiền, bấm lặp và bill vừa đổi", async () => {
    const { t, d, id } = await openTable();
    const key = uuid();
    expect(await ok(pay(id, 40000, 90000, "cash", key))).toEqual({ closed: false });
    expect(await ok(pay(id, 40000, 90000, "cash", key))).toEqual({ closed: false });
    await ok(submit(t, d, [fries()]));
    await fails(pay(id, 50000, 50000), /vừa thay đổi/);
    await fails(pay(id, 200000, 110000), /lớn hơn/);
    expect(await ok(pay(id, 110000, 110000, "transfer"))).toEqual({ closed: true });
    const [s] = await ok<any[]>(server.from("table_sessions").select().eq("id", id));
    expect(s).toMatchObject({ close_reason: "paid", subtotal: 150000, total: 150000 });
    const detail = await ok<any>(as.cashier.rpc("bill_detail", { p_session: id }));
    expect(detail.bill).toMatchObject({ total: 150000, paid: 150000 });
    expect(detail.payments).toHaveLength(2);
    await fails(as.waiter.rpc("bill_detail", { p_session: id }), /không có quyền/);
  });

  it("gọi thêm và thu tiền cùng lúc: không mất món, không sai bill", async () => {
    for (let i = 0; i < 5; i++) {
      const { t, d, id } = await openTable();
      const [order, payment] = await Promise.all([submit(t, d, [fries()]), pay(id, 90000, 90000)]);
      const [s] = await ok<any[]>(server.from("table_sessions").select().eq("id", id));
      if (payment.error) {
        expect(s.status).toBe("open");
        expect((await state(t, d)).bill.total).toBe(150000);
      } else {
        expect(s.total).toBe(90000);
        if (!order.error) expect(order.data.status).toBe("awaiting"); // thành lượt mới, chờ duyệt
      }
    }
  });

  it("giảm giá cần lý do và đúng vai trò; không hủy món quá số đã thu", async () => {
    const { t, d, id } = await openTable([beer(2), fries()]);
    const set = (c: SupabaseClient, reason: string) => c.rpc("set_discount", { p_session: id, p_percent: 10, p_amount: 0, p_reason: reason });
    await fails(set(as.waiter, "quen"), /không có quyền/);
    await fails(set(as.cashier, " "), /lý do/);
    await ok(set(as.cashier, "Khách quen"));
    expect((await state(t, d)).bill).toMatchObject({ subtotal: 150000, discount: 15000, total: 135000 });
    await ok(pay(id, 100000, 135000));
    const beerLine = (await state(t, d)).items.find((i: any) => i.name === "Bia lager");
    await fails(as.cashier.rpc("set_items_status", { p_items: [beerLine.id], p_status: "cancelled", p_reason: "Nhầm" }), /trả nhiều hơn/);
    expect((await state(t, d)).bill.total).toBe(135000);
  });

  it("hủy khoản thu mở lại bill, chỉ chủ quán làm được với bill đã đóng", async () => {
    const { id } = await openTable();
    await ok(pay(id, 90000, 90000));
    const [p] = await ok<any[]>(server.from("payments").select("id").eq("session_id", id));
    await fails(as.cashier.rpc("void_payment", { p_payment: p.id, p_reason: "nhầm" }), /Chỉ chủ quán/);
    await ok(as.owner.rpc("void_payment", { p_payment: p.id, p_reason: "nhầm" }));
    const [s] = await ok<any[]>(server.from("table_sessions").select().eq("id", id));
    expect(s).toMatchObject({ status: "open", total: null });
    await ok(as.cashier.rpc("walkout_session", { p_session: id, p_reason: "Khách bỏ về" }));
  });
});

describe("chuyển và gộp bàn", () => {
  it("ngừng dùng bàn khi còn khách thì bill vẫn hiện trên sơ đồ", async () => {
    const { t, id } = await openTable();
    await ok(as.owner.from("tables").update({ active: false }).eq("id", t.id));
    const shown = async () => (await ok<any>(as.waiter.rpc("floor_state"))).tables.some((x: any) => x.id === t.id);
    expect(await shown()).toBe(true);
    await ok(pay(id, 90000, 90000));
    expect(await shown()).toBe(false);
  });

  it("điện thoại khách đi theo bill", async () => {
    const a = await openTable(), b = await openTable([fries()]), empty = await newTable();
    await ok(as.waiter.rpc("move_session", { p_session: a.id, p_table: empty.id }));
    expect(await state(a.t, a.d)).toMatchObject({ phase: "open", table: empty.name });
    await fails(as.waiter.rpc("move_session", { p_session: a.id, p_table: b.t.id }), /đang có khách/);
    await ok(as.waiter.rpc("merge_session", { p_from: a.id, p_into: b.id }));
    const s = await state(a.t, a.d);
    expect(s).toMatchObject({ table: b.t.name, bill: { total: 150000 } });
    expect((await ok(submit(a.t, a.d, [beer()]))).status).toBe("accepted");
  });
});

describe("khách thân thiết", () => {
  it("PIN, tích điểm, đổi điểm và trả điểm khi mở lại bill", async () => {
    const phone = `09${String(Date.now()).slice(-8)}`;
    const loyalty = (d: string, pin: string, create: boolean) =>
      ok(server.rpc("guest_loyalty", { p_device: d, p_phone: phone, p_pin: pin, p_name: "An", p_create: create }));
    const a = await openTable([beer(4)]);
    expect((await loyalty(a.d, "123456", true)).ok).toBe(true);
    await ok(pay(a.id, 180000, 180000));
    const points = async () => (await ok<any[]>(server.from("customers").select("points").eq("phone", phone)))[0].points;
    expect(await points()).toBe(18);

    const b = await openTable();
    expect((await loyalty(b.d, "000000", false)).error).toMatch(/chưa đúng/);
    expect((await loyalty(b.d, "999999", true)).error).toMatch(/đã có thẻ/);
    expect((await loyalty(b.d, "123456", false)).ok).toBe(true);
    await fails(as.cashier.rpc("redeem_points", { p_session: b.id, p_points: 19 }), /chỉ có 18/);
    await ok(as.cashier.rpc("redeem_points", { p_session: b.id, p_points: 18 }));
    await ok(pay(b.id, 81000, 81000));
    expect(await points()).toBe(8);
    const [p] = await ok<any[]>(server.from("payments").select("id").eq("session_id", b.id));
    await ok(as.owner.rpc("void_payment", { p_payment: p.id, p_reason: "nhầm" }));
    expect(await points()).toBe(18);
    await ok(pay(b.id, 81000, 81000));
    expect(await points()).toBe(8);

    const c = await openTable();
    for (let i = 0; i < 5; i++) await loyalty(c.d, "000000", false);
    expect((await loyalty(c.d, "123456", false)).error).toMatch(/15 phút/);
  });
});

describe("phân quyền", () => {
  it("khách vãng lai không đọc, ghi, hay gọi hàm được", async () => {
    for (const t of ["tables", "orders", "order_items", "table_sessions", "customers", "customer_secrets", "payments", "staff", "settings", "reservations"]) {
      const { data, error } = await anon.from(t).select().limit(1);
      expect(error || !data?.length, t).toBeTruthy();
    }
    for (const [fn, args] of [
      ["floor_state", {}], ["report", { p_from: "2026-12-01", p_to: "2026-12-02" }],
      ["guest_state", { p_token: "x", p_device: "y" }], ["close_paid", { p_session: uuid(), p_staff: uuid() }],
    ] as const) expect((await anon.rpc(fn, args)).error, fn).toBeTruthy();
    expect((await anon.auth.signUp({ email: `x${Date.now()}@example.com`, password: "abcdef123" })).error).toBeTruthy();
  });

  it("nhân viên chỉ làm đúng phần việc", async () => {
    for (const role of ["waiter", "bar", "kitchen", "stage"]) {
      expect((await ok<any[]>(as[role].from("payments").select())).length, role).toBe(0);
      await fails(as[role].rpc("report", { p_from: "2026-12-01", p_to: "2026-12-02" }), /không có quyền/);
    }
    for (const role of ["bar", "kitchen", "stage"]) expect((await ok<any[]>(as[role].from("customers").select())).length, role).toBe(0);
    expect((await as.owner.from("customer_secrets").select()).error).toBeTruthy();
    expect((await as.cashier.rpc("close_paid", { p_session: uuid(), p_staff: uuid() })).error).toBeTruthy();
    expect((await as.cashier.from("payments").insert({ amount: 1 })).error).toBeTruthy();
    await as.cashier.from("menu_items").update({ price: 1 }).eq("name", "Bia lager");
    expect((await ok<any[]>(server.from("menu_items").select("price").eq("name", "Bia lager")))[0].price).toBe(45000);
    expect((await as.waiter.from("staff").update({ role: "owner" }).neq("role", "owner")).error).toBeTruthy();
    const { id } = await openTable();
    await fails(as.waiter.rpc("take_payment", { p_session: id, p_method: "cash", p_amount: 1, p_expected: 90000, p_key: uuid() }), /không có quyền/);
  });
});

describe("chốt ca và doanh thu", () => {
  it("khớp từng đồng", async () => {
    const today = (await ok<string>(as.owner.rpc("business_date", { ts: new Date().toISOString() })));
    const rep = () => ok<any>(as.owner.rpc("report", { p_from: today, p_to: today }));
    await ok(as.cashier.rpc("close_shift", { p_counted: 0, p_note: "dọn trước khi thử" }));
    const x = await openTable();
    await fails(pay(x.id, 90000, 90000), /Chưa mở ca/);
    await ok(as.cashier.rpc("open_shift", { p_cash: 300000 }));
    await fails(as.owner.rpc("open_shift", { p_cash: 0 }), /Đang có ca/);
    const before = await rep();
    await ok(pay(x.id, 50000, 90000));
    await ok(pay(x.id, 40000, 40000, "transfer"));
    const after = await rep();
    expect(after.revenue - before.revenue).toBe(90000);
    expect(after.bills - before.bills).toBe(1);
    expect(after.methods.transfer - (before.methods.transfer ?? 0)).toBe(40000);
    expect(after.methods.cash + after.methods.transfer).toBe(after.revenue);
    expect(after.items.reduce((s: number, i: any) => s + i.amount, 0)).toBe(after.subtotal);
    expect(await ok(as.cashier.rpc("close_shift", { p_counted: 345000, p_note: "" }))).toEqual({ expected: 350000, counted: 345000 });
    await ok(as.cashier.rpc("open_shift", { p_cash: 500000 }));
  });
});

describe("đặt bàn và bài hát", () => {
  it("báo trùng giờ, mở bàn từ đặt bàn", async () => {
    const t = await newTable(), at = new Date(Date.now() + 86400_000).toISOString();
    const reserve = (name: string) => ok<string>(as.waiter.rpc("staff_reserve", { p_name: name, p_phone: "0900000001", p_size: 4, p_at: at, p_note: "" }));
    const [a, b] = [await reserve("An"), await reserve("Bình")];
    const set = (id: string, force = false) => ok(as.waiter.rpc("set_reservation", { p_id: id, p_status: "confirmed", p_table: t.id, p_force: force }));
    expect(await set(a)).toEqual({ ok: true });
    expect((await set(b)).clash).toMatch(/An lúc/);
    expect(await set(b, true)).toEqual({ ok: true });
    await ok(as.waiter.rpc("staff_open_table", { p_table: t.id, p_guests: 4, p_reservation: a }));
    await fails(as.waiter.rpc("set_reservation", { p_id: a, p_status: "cancelled", p_table: null }), /đã được xử lý/);
  });
  it("giới hạn số yêu cầu đặt bàn và bài hát", async () => {
    const src = uuid();
    const r = (at: number) => server.rpc("guest_reserve", { p_name: "An", p_phone: "0900000002", p_size: 2, p_at: new Date(Date.now() + at).toISOString(), p_note: "", p_source: src });
    await fails(r(0), /30 phút/);
    await server.from("reservations").delete().eq("phone", "0900000002");
    for (let i = 0; i < 5; i++) await ok(r(86400_000));
    await fails(r(86400_000), /nhiều yêu cầu/);
    await server.from("reservations").delete().eq("phone", "0900000002");

    const { d } = await openTable();
    const song = () => server.rpc("guest_request_song", { p_device: d, p_title: "Một bài", p_artist: "", p_message: "" });
    await fails(server.rpc("guest_request_song", { p_device: dev(), p_title: "x", p_artist: "", p_message: "" }), /chưa được mở/);
    await ok(song()); await ok(song());
    await fails(song(), /tối đa 2/);
    const [s] = await ok<any[]>(as.stage.from("song_requests").select().eq("title", "Một bài").order("created_at", { ascending: false }).limit(1));
    await ok(as.stage.rpc("set_song_status", { p_id: s.id, p_status: "played" }));
    await ok(song());
    await fails(as.bar.rpc("set_song_status", { p_id: s.id, p_status: "played" }), /không có quyền/);
  });
});
