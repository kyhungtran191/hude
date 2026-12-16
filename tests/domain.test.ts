import { describe, expect, it } from "vitest";
import { addLine, cartTotal, defaultOptions, toggleOption, unitPrice, type MenuItem } from "@/lib/domain/pricing";
import { progress } from "@/lib/domain/order-status";
import { businessDate, fromLocalInput, toLocalInput } from "@/lib/domain/business-day";
import { maxRedeem, normalizePhone, pointsEarned } from "@/lib/domain/points";
import { crc16, vietQR } from "@/lib/vietqr";

const opt = (id: string, group_id: string, price_delta = 0) => ({ id, group_id, name: id, price_delta, sort: 0 });
const item: MenuItem = {
  id: "gin", category_id: "c", name: "Gin", description: "", price: 130000, station: "bar", image_url: null, available: true,
  groups: [
    { id: "ice", name: "Đá", min_select: 1, max_select: 1, sort: 1, options: [opt("full", "ice"), opt("less", "ice")] },
    { id: "add", name: "Thêm", min_select: 0, max_select: 2, sort: 2, options: [opt("shot", "add", 40000), opt("lime", "add", 5000), opt("soda", "add", 10000)] },
  ],
};

describe("giá", () => {
  it("cộng topping và số lượng", () => {
    expect(unitPrice(item, ["full", "shot", "lime"])).toBe(175000);
    expect(cartTotal(addLine([], { item, optionIds: ["shot"], note: "", qty: 3 }))).toBe(510000);
  });
  it("gộp dòng giống nhau, tách dòng khác ghi chú", () => {
    let cart = addLine([], { item, optionIds: ["full", "shot"], note: "", qty: 1 });
    cart = addLine(cart, { item, optionIds: ["shot", "full"], note: " ", qty: 2 });
    expect(cart).toHaveLength(1);
    expect(cart[0].qty).toBe(3);
    expect(addLine(cart, { item, optionIds: ["full", "shot"], note: "ít ngọt", qty: 1 })).toHaveLength(2);
  });
  it("tuân theo giới hạn chọn của nhóm", () => {
    const [ice, add] = item.groups;
    expect(defaultOptions(item)).toEqual(["full"]);
    expect(toggleOption(ice, ["full"], "less")).toEqual(["less"]);
    expect(toggleOption(ice, ["full"], "full")).toEqual(["full"]);
    expect(toggleOption(add, ["full", "shot", "lime"], "soda")).toEqual(["full", "shot", "lime"]);
    expect(toggleOption(add, ["full", "shot"], "shot")).toEqual(["full"]);
  });
});

describe("tiến độ món", () => {
  it("bỏ qua món đã hủy", () => {
    expect(progress([])).toBe(0);
    expect(progress([{ status: "served", qty: 1 }, { status: "cancelled", qty: 9 }])).toBe(1);
    expect(progress([{ status: "served", qty: 1 }, { status: "making", qty: 1 }])).toBe(0.75);
  });
});

describe("ngày kinh doanh", () => {
  it("trước 5 giờ sáng vẫn là đêm hôm trước", () => {
    expect(businessDate(new Date("2026-12-20T04:59:59+07:00"))).toBe("2026-12-19");
    expect(businessDate(new Date("2026-12-20T05:00:00+07:00"))).toBe("2026-12-20");
    expect(businessDate(new Date("2027-01-01T01:00:00+07:00"))).toBe("2026-12-31");
  });
  it("ô nhập giờ luôn theo giờ Việt Nam", () => {
    expect(fromLocalInput("2026-12-20T20:30").toISOString()).toBe("2026-12-20T13:30:00.000Z");
    expect(toLocalInput(new Date("2026-12-20T13:30:00Z"))).toBe("2026-12-20T20:30");
  });
});

describe("điểm và số điện thoại", () => {
  it("làm tròn xuống, không vượt bill", () => {
    expect(pointsEarned(129999, 10000)).toBe(12);
    expect(maxRedeem(1000, 60000, 500)).toBe(120);
    expect(maxRedeem(50, 60000, 500)).toBe(50);
    expect(maxRedeem(50, 60000, 0)).toBe(0);
  });
  it("chuẩn hóa số", () => {
    expect(normalizePhone("0912 345 678")).toBe("0912345678");
    expect(normalizePhone("+84 912.345.678")).toBe("0912345678");
    expect(normalizePhone("12345")).toBeNull();
  });
});

describe("VietQR", () => {
  it("CRC đúng giá trị kiểm tra chuẩn", () => expect(crc16("123456789")).toBe("29B1"));
  it("đúng cấu trúc từng trường", () => {
    const s = vietQR({ bin: "970436", account: "0123456789", amount: 310000, memo: "HUDE 42" });
    // đọc ngược lại thành bảng trường
    const parse = (t: string) => {
      const out: Record<string, string> = {};
      for (let i = 0; i < t.length; ) {
        const n = Number(t.slice(i + 2, i + 4));
        out[t.slice(i, i + 2)] = t.slice(i + 4, i + 4 + n);
        i += 4 + n;
      }
      return out;
    };
    const f = parse(s);
    expect(f).toMatchObject({ "00": "01", "01": "12", "53": "704", "54": "310000", "58": "VN", "62": "0807HUDE 42" });
    const acc = parse(f["38"]);
    expect(acc["00"]).toBe("A000000727");
    expect(acc["02"]).toBe("QRIBFTTA");
    expect(parse(acc["01"])).toEqual({ "00": "970436", "01": "0123456789" });
    expect(f["63"]).toBe(crc16(s.slice(0, -4)));
  });
  it("từ chối số tiền và tài khoản sai", () => {
    expect(() => vietQR({ bin: "970436", account: "1", amount: 0, memo: "" })).toThrow();
    expect(() => vietQR({ bin: "97", account: "1", amount: 1, memo: "" })).toThrow();
  });
});
