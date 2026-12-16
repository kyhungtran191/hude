import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Kiểm thử chỉ chạy với Supabase trên máy này.");
const server = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const shot = (p: Page, name: string, fullPage = false) => p.screenshot({ path: `test-results/shots/${name}.png`, fullPage });
const money = (s: string) => Number(s.replace(/\D/g, ""));

const todo = (p: Page, text: string) => p.getByRole("region", { name: "Cần xử lý" }).getByRole("listitem").filter({ hasText: text });

const errors: string[] = [];
async function open(browser: Browser, size: "phone" | "tablet" | "desk") {
  const ctx = await browser.newContext({ viewport: { phone: { width: 390, height: 844 }, tablet: { width: 1180, height: 820 }, desk: { width: 1280, height: 860 } }[size], hasTouch: size !== "desk", isMobile: size === "phone", deviceScaleFactor: size === "phone" ? 2 : 1, reducedMotion: "reduce" });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${p.url()}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${p.url()}: ${m.text()}`); });
  return p;
}
async function login(browser: Browser, role: string, size: "tablet" | "desk" = "tablet") {
  const p = await open(browser, size);
  await p.goto("/login");
  await p.getByLabel("Email").fill(`${role}@hude.local`);
  await p.getByLabel("Mật khẩu", { exact: true }).fill("hude1234");
  await p.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(p.getByRole("button", { name: /^Tài khoản:/ }).first()).toBeVisible();
  return p;
}
async function pick(p: Page, name: string, options: string[] = []) {
  await p.getByRole("button", { name, exact: true }).click();
  const sheet = p.getByRole("dialog", { name });
  for (const o of options) await sheet.getByRole("button", { name: o }).click();
  await sheet.getByRole("button", { name: /^Thêm vào giỏ/ }).click();
}

test("trọn một buổi tối", async ({ browser }) => {
  await server.from("settings").update({ bank_bin: "970436", bank_name: "Ngân hàng mẫu", bank_account: "0000000000", bank_holder: "TAI KHOAN MAU" }).eq("id", true);
  await server.from("shifts").update({ closed_at: new Date().toISOString(), counted_cash: 0, expected_cash: 0 }).is("closed_at", null);
  const { data: t5 } = await server.from("tables").select("token").eq("name", "5").single();

  const owner = await login(browser, "owner", "desk");
  const revenue = async () => { await owner.goto("/admin"); return money((await owner.getByTestId("revenue").textContent())!); };
  const before = await revenue();
  const cashier = await login(browser, "cashier"), waiter = await login(browser, "waiter"), bar = await login(browser, "bar"), kitchen = await login(browser, "kitchen");

  await test.step("thu ngân mở ca", async () => {
    await cashier.getByRole("link", { name: "Mở ca" }).click();
    await cashier.getByLabel("Tiền mặt có sẵn trong két").fill("500000");
    await cashier.getByRole("button", { name: "Mở ca" }).click();
    await expect(cashier.getByText("Két phải có")).toBeVisible();
    await cashier.getByRole("link", { name: "Bàn", exact: true }).first().click();
  });

  const guest = await open(browser, "phone"), friend = await open(browser, "phone");
  await test.step("khách quét QR và gửi đơn đầu", async () => {
    await guest.goto(`/t/${t5!.token}`);
    await expect(guest.getByRole("heading", { name: "Bàn 5" })).toBeVisible();
    await shot(guest, "01-menu");
    await guest.getByRole("button", { name: "Gin Tonic", exact: true }).click();
    await shot(guest, "02-mon");
    await guest.getByRole("dialog").getByRole("button", { name: "Đóng" }).click();
    await pick(guest, "Gin Tonic", ["Thêm shot rượu"]); // 170.000
    await pick(guest, "Nước ép cam", ["Ít đá"]); // 60.000
    await pick(guest, "Khoai tây chiên"); // 60.000
    await guest.reload(); // giỏ phải còn
    await guest.getByRole("button", { name: /Xem giỏ/ }).click();
    await shot(guest, "03-gio");
    await guest.getByRole("button", { name: /Gửi món.*290.000đ/ }).click();
    await expect(guest.getByText("Đang chờ nhân viên mở bàn")).toBeVisible();
    await shot(guest, "04-cho-duyet");
  });

  await test.step("phục vụ mở bàn, món tự tách quầy", async () => {
    await expect(todo(waiter, "Bàn 5")).toContainText("gọi 3 món");
    await expect(bar.getByTestId("ticket").filter({ hasText: "Bàn 5" })).toHaveCount(0);
    await todo(waiter, "Bàn 5").getByRole("button", { name: "Mở bàn" }).click();
    await shot(waiter, "05-phuc-vu-duyet");
    await waiter.getByRole("complementary").getByRole("button", { name: "Mở bàn" }).click();
    await expect(bar.getByTestId("ticket").filter({ hasText: "Bàn 5" })).toContainText("Thêm shot rượu");
    await expect(kitchen.getByTestId("ticket").filter({ hasText: "Bàn 5" })).toContainText("Khoai tây chiên");
    await expect(kitchen.getByText("Gin Tonic")).toHaveCount(0);
  });

  await test.step("bạn cùng bàn vào bằng mã", async () => {
    await expect(guest.getByTestId("join-code")).toBeVisible();
    const code = (await guest.getByTestId("join-code").textContent())!;
    await friend.goto(`/t/${t5!.token}`);
    await friend.getByRole("button", { name: "Đã gọi" }).click();
    await friend.getByLabel("Bạn cùng bàn đã gọi món?").fill(code === "0000" ? "1111" : "0000");
    await friend.getByRole("button", { name: "Vào bàn" }).click();
    await expect(friend.getByText(/Mã bàn chưa đúng/)).toBeVisible();
    await friend.getByLabel("Bạn cùng bàn đã gọi món?").fill(code);
    await friend.getByRole("button", { name: "Vào bàn" }).click();
    await expect(friend.getByText("Gin Tonic")).toBeVisible();
  });

  await test.step("quầy làm món, khách thấy trạng thái", async () => {
    const ticket = bar.getByTestId("ticket").filter({ hasText: "Bàn 5" });
    await shot(bar, "06-quay-bar");
    await ticket.getByRole("button", { name: "Nhận làm" }).click();
    await expect(guest.getByText("Quầy đang làm món")).toBeVisible();
    await shot(guest, "07-dang-lam");
    await ticket.getByRole("button", { name: "Đang làm, bấm khi xong" }).click();
    await expect(ticket).toHaveCount(0);
    const k = kitchen.getByTestId("ticket").filter({ hasText: "Bàn 5" });
    await k.getByRole("button", { name: "Nhận làm" }).click();
    await k.getByRole("button", { name: "Đang làm, bấm khi xong" }).click();
    await expect(todo(waiter, "Bàn 5")).toContainText("Khoai tây chiên");
    await shot(waiter, "07b-cho-mang-ra");
    await todo(waiter, "Bàn 5").getByRole("button", { name: "Đã mang ra" }).click();
    await expect(guest.getByText("Đủ món rồi")).toBeVisible();
  });

  await test.step("gọi thêm vào thẳng quầy, báo hết món", async () => {
    await friend.getByRole("button", { name: "Thực đơn" }).click();
    await pick(friend, "Bia lager");
    await friend.getByRole("button", { name: /Xem giỏ/ }).click();
    await friend.getByRole("button", { name: /Gửi món.*45.000đ/ }).click();
    const ticket = bar.getByTestId("ticket").filter({ hasText: "Bàn 5" });
    await expect(ticket).toContainText("Bia lager");
    await ticket.getByRole("button", { name: "Nhận làm" }).click();
    await ticket.getByRole("button", { name: "Đang làm, bấm khi xong" }).click();
    await bar.getByRole("button", { name: "Báo hết món" }).click();
    const row = bar.getByRole("dialog").getByRole("listitem").filter({ hasText: "Negroni" });
    await row.getByRole("button", { name: "Báo hết" }).click();
    await friend.getByRole("button", { name: "Thực đơn" }).click();
    await expect(friend.getByRole("button", { name: "Negroni", exact: true })).toBeDisabled();
    await row.getByRole("button", { name: "Bán lại" }).click();
    await bar.getByRole("dialog").getByRole("button", { name: "Đóng" }).click();
  });

  await test.step("bài hát và thẻ điểm", async () => {
    await guest.getByRole("button", { name: "Âm nhạc" }).click();
    await guest.getByLabel("Tên bài").fill("Bài thử nghiệm");
    await guest.getByLabel(/Lời nhắn/).fill("Mừng sinh nhật Lan");
    await guest.getByRole("button", { name: "Gửi bài hát" }).click();
    const stage = await login(browser, "stage");
    const song = stage.getByRole("listitem").filter({ hasText: "Bài thử nghiệm" }).last();
    await song.getByRole("button", { name: "Nhận bài" }).click();
    await expect(guest.getByText("Sắp hát").first()).toBeVisible();
    await shot(guest, "08-am-nhac", true);
    await shot(stage, "09-san-khau");
    await guest.getByRole("button", { name: "Thẻ điểm" }).click();
    await guest.getByLabel("Tên của bạn").fill("Lan");
    await guest.getByLabel("Số điện thoại").fill(`09${String(Date.now()).slice(-8)}`);
    await guest.getByLabel("PIN 6 số").fill("246810");
    await guest.getByRole("button", { name: "Tạo thẻ", exact: true }).click();
    await expect(guest.getByText("0 điểm")).toBeVisible();
  });

  await test.step("chuyển bàn, giảm giá, chia thanh toán", async () => {
    await guest.getByRole("button", { name: "Đã gọi" }).click();
    await guest.getByRole("button", { name: "Gọi tính tiền" }).click();
    await todo(cashier, "Gọi tính tiền").getByRole("button", { name: "Thu tiền" }).click();
    await cashier.getByRole("dialog").getByRole("button", { name: "Đóng" }).click();
    const panel = cashier.getByRole("complementary");
    await panel.getByRole("button", { name: "Thao tác khác" }).click();
    await panel.getByRole("button", { name: "Chuyển, gộp bàn" }).click();
    await cashier.getByRole("dialog").getByRole("button", { name: "8", exact: true }).click();
    await expect(panel.getByRole("heading", { name: "Bàn 8" })).toBeVisible();
    await expect(guest.getByRole("heading", { name: "Bàn 8" })).toBeVisible();
    await panel.getByRole("button", { name: "Chờ mang ra, bấm khi đã mang" }).click();
    await panel.getByRole("button", { name: "Giảm giá" }).click();
    await cashier.getByRole("dialog").getByRole("button", { name: "10%" }).click();
    await cashier.getByLabel("Lý do (bắt buộc)").fill("Khách quen");
    await cashier.getByRole("button", { name: "Áp dụng" }).click();
    await expect(panel.getByText("301.500đ")).toBeVisible(); // 335.000 - 10%
    await shot(cashier, "10-thu-ngan");
    await panel.getByRole("button", { name: "Thu tiền" }).click();
    await cashier.getByLabel(/Thu lần này/).fill("100000");
    await cashier.getByLabel(/Khách đưa/).fill("200000");
    await expect(cashier.getByRole("dialog").getByText("Thối lại")).toContainText("100.000đ");
    await cashier.getByRole("button", { name: "Đã thu 100.000đ" }).click();
    await cashier.getByRole("button", { name: "Chuyển khoản" }).click();
    await expect(cashier.getByRole("img", { name: "Mã QR" })).toBeVisible();
    await shot(cashier, "11-vietqr");
    await cashier.getByRole("button", { name: "Đã thu 201.500đ" }).click();
    await expect(panel.getByText("Đang trống")).toBeVisible();
    await expect(guest.getByText("Cảm ơn bạn đã ghé HUDE")).toBeVisible();
    await shot(guest, "12-cam-on");
  });

  await test.step("chốt ca, doanh thu khớp từng đồng", async () => {
    await cashier.getByRole("link", { name: "Ca", exact: true }).click();
    await expect(cashier.locator("dl")).toContainText("600.000đ");
    await cashier.getByLabel("Tiền mặt đếm được trong két").fill("590000");
    await expect(cashier.getByText("Thiếu 10.000đ").first()).toBeVisible();
    await shot(cashier, "13-chot-ca");
    await cashier.getByRole("button", { name: "Chốt ca" }).click();
    await cashier.getByRole("dialog").getByRole("button", { name: "Chốt ca" }).click();
    await expect(cashier.getByRole("button", { name: "Mở ca" })).toBeVisible();
    expect((await revenue()) - before).toBe(301500);
    await shot(owner, "14-doanh-thu", true);
    await owner.getByRole("link", { name: "Bill", exact: true }).click();
    await owner.getByRole("button", { name: /Bàn 8, bill/ }).first().click();
    await expect(owner.getByRole("dialog")).toContainText("Khách quen");
    await shot(owner, "15-bill");
  });
  expect(errors.filter((e) => !/status of 400/.test(e))).toEqual([]); // 400 là lần cố tình nhập sai mã bàn
});

test("đặt bàn từ trang web tới khi khách ngồi", async ({ browser }) => {
  await server.from("reservations").delete().eq("phone", "0900000009");
  const g = await open(browser, "phone");
  await g.goto("/");
  await shot(g, "20-trang-chu", true);
  await g.getByRole("link", { name: "Đặt bàn" }).first().click();
  await g.getByLabel("Tên người đặt").fill("Minh Thử");
  await g.getByLabel("Số điện thoại").fill("0900 000 009");
  const day = new Date(Date.now() + 7 * 3600_000 + 86400_000).toISOString().slice(0, 10).split("-").reverse().join("/");
  await g.getByRole("button", { name: /^Ngày:/ }).click();
  if (day.startsWith("01/")) await g.getByRole("button", { name: "Tháng sau" }).click();
  await g.getByRole("button", { name: day, exact: true }).click();
  await g.getByRole("button", { name: /^Giờ đến:/ }).click();
  await g.getByRole("option", { name: "20:30" }).click();
  await shot(g, "21-dat-ban", true);
  await g.getByRole("button", { name: "Gửi yêu cầu đặt bàn" }).click();
  await expect(g.getByText("Đã gửi yêu cầu đặt bàn")).toBeVisible();
  const w = await login(browser, "waiter");
  await w.getByRole("link", { name: "Đặt bàn" }).first().click();
  await w.getByRole("button", { name: /^Bàn cho Minh Thử/ }).click();
  await w.getByRole("option", { name: "Bàn 2, 4 ghế" }).click();
  await expect(w.getByRole("listitem").filter({ hasText: "Minh Thử" })).toContainText("Đã xác nhận");
  await shot(w, "22-ds-dat-ban");
});

test("sai vai trò bị chặn, mã QR sai, quản lý thực đơn", async ({ browser }) => {
  const b = await login(browser, "bar");
  for (const path of ["/admin", "/staff", "/station/kitchen", "/admin/nhan-vien"]) { await b.goto(path); await expect(b).toHaveURL(/\/station\/bar$/); }
  expect((await b.request.post("/api/admin/staff", { data: { email: "x@x.vn", password: "12345678", name: "x", role: "owner" } })).status()).toBe(403);
  const g = await open(browser, "phone");
  await g.goto("/t/000000000000000000");
  await expect(g.getByText("Mã QR này không còn dùng được")).toBeVisible();
  expect(await g.content()).not.toContain("matkhaumau");
  await g.goto("/admin"); await expect(g).toHaveURL(/\/login$/);

  const o = await login(browser, "owner", "desk");
  for (const [path, name] of [["menu", "30-menu"], ["ban", "31-ban"], ["ban/in", "32-in-qr"], ["lich-dien", "33-lich"], ["khach", "34-khach"], ["nhan-vien", "35-nhan-vien"], ["nhat-ky", "36-nhat-ky"], ["cai-dat", "37-cai-dat"]]) {
    await o.goto(`/admin/${path}`); await expect(o.getByRole("heading", { level: 1 })).toBeVisible(); await o.waitForTimeout(700); await shot(o, name);
  }
  await o.goto("/admin/menu");
  await o.getByRole("button", { name: "Thêm món", exact: true }).click();
  await o.getByLabel("Tên món", { exact: true }).fill("Món kiểm thử");
  await o.getByLabel("Giá", { exact: true }).fill("99000");
  await o.getByRole("button", { name: "Lưu" }).click();
  await expect(o.getByRole("button", { name: /Món kiểm thử/ })).toContainText("99.000đ");
  await o.getByRole("button", { name: /Món kiểm thử/ }).click();
  await o.getByRole("button", { name: "Xóa", exact: true }).click();
  await o.getByRole("button", { name: "Xóa món" }).click();
  await expect(o.getByRole("button", { name: /Món kiểm thử/ })).toHaveCount(0);
});

test("đổi ngôn ngữ cho khách và nhân viên", async ({ browser }) => {
  const { data: t3 } = await server.from("tables").select("id,token").eq("name", "3").single();
  expect((await server.from("table_sessions").delete().eq("table_id", t3!.id)).error).toBeNull();
  const g = await open(browser, "phone");
  await g.goto(`/t/${t3!.token}`);
  const choose = async (p: Page, name: string) => { await p.getByRole("button", { name: /^(Ngôn ngữ|Language|語言)$/ }).filter({ visible: true }).click(); await p.getByRole("button", { name, exact: true }).click(); };
  await choose(g, "繁體中文（香港）");
  await expect(g.getByRole("heading", { name: "3號枱" })).toBeVisible();
  await expect(g.locator("html")).toHaveAttribute("lang", "zh-HK");
  await expect(g.getByRole("button", { name: "拉格啤酒", exact: true })).toBeVisible();
  await shot(g, "40-khach-hk");
  await g.reload();
  await expect(g.getByRole("heading", { name: "3號枱" })).toBeVisible();
  await choose(g, "English");
  await expect(g.getByRole("heading", { name: "Table 3" })).toBeVisible();
  await shot(g, "41-khach-en");

  const c = await login(browser, "cashier");
  await choose(c, "English");
  await expect(c.getByRole("heading", { name: "Tables", level: 1 })).toBeVisible();
  await shot(c, "42-ban-en");

  // Lỗi do server trả về cũng phải đổi ngôn ngữ. Tên món trên phiếu của nhân viên giữ tiếng Việt.
  await c.getByRole("button", { name: /^Table 3,/ }).click();
  await c.getByRole("complementary").getByRole("button", { name: "Open table" }).click();
  await g.getByRole("button", { name: "Ordered" }).click();
  await g.getByLabel("Has a friend already ordered?").fill("1234");
  await g.getByRole("button", { name: "Join table" }).click();
  await expect(g.getByText("That table code is not right. Check the code on your friend's phone.")).toBeVisible();

  await choose(c, "繁體中文（香港）");
  await expect(c.getByRole("heading", { name: "枱", level: 1 })).toBeVisible();
  await shot(c, "43-ban-hk");

  const zh = await (await browser.newContext({ locale: "zh-HK" })).newPage();
  await zh.goto("/");
  await expect(zh.getByRole("heading", { name: "餐牌" })).toBeVisible();
});
