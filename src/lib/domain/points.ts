export const pointsEarned = (total: number, vndPerPoint: number) => Math.floor(total / vndPerPoint);
/** Số điểm nhiều nhất dùng được cho phần bill còn lại. */
export const maxRedeem = (points: number, remaining: number, pointValue: number) =>
  pointValue > 0 ? Math.min(points, Math.floor(remaining / pointValue)) : 0;

/** 0912 345 678, +84912345678 -> 0912345678. Trả null nếu không phải số di động Việt Nam 10 chữ số. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[\s.\-()]/g, "").replace(/^\+?84(?=\d{9}$)/, "0");
  return /^0\d{9}$/.test(d) ? d : null;
}
