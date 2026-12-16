// Chuỗi VietQR theo chuẩn EMVCo (NAPAS). Tự tạo tại chỗ, không gửi số tài khoản cho bên thứ ba.
const field = (id: string, value: string) => id + String(value.length).padStart(2, "0") + value;

/** CRC-16/CCITT-FALSE */
export function crc16(s: string) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function vietQR({ bin, account, amount, memo }: { bin: string; account: string; amount: number; memo: string }) {
  if (!/^\d{6}$/.test(bin) || !/^[0-9A-Za-z]{1,19}$/.test(account)) throw new Error("Thông tin ngân hàng chưa đúng.");
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Số tiền phải là số nguyên dương.");
  const note = memo.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 25);
  const body =
    field("00", "01") +
    field("01", "12") +
    field("38", field("00", "A000000727") + field("01", field("00", bin) + field("01", account)) + field("02", "QRIBFTTA")) +
    field("53", "704") +
    field("54", String(amount)) +
    field("58", "VN") +
    field("62", field("08", note)) +
    "6304";
  return body + crc16(body);
}
export const billMemo = (billNo: number) => `HUDE ${billNo}`;
