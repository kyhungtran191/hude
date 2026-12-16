import type { Lang } from "../i18n/core";

export const TZ = "Asia/Ho_Chi_Minh";
const OFFSET = 7 * 3600_000; // Việt Nam không đổi giờ mùa

/** Ngày kinh doanh dạng YYYY-MM-DD: trước giờ chốt thì vẫn tính cho đêm hôm trước. */
export const businessDate = (at: Date, cutoffHour = 5) =>
  new Date(at.getTime() + OFFSET - cutoffHour * 3600_000).toISOString().slice(0, 10);

export const addDays = (ymd: string, n: number) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** Giá trị của ô nhập ngày giờ (giờ Việt Nam) sang thời điểm thật, và ngược lại. */
export const fromLocalInput = (v: string) => new Date(`${v}:00+07:00`);
export const toLocalInput = (at: Date) => new Date(at.getTime() + OFFSET).toISOString().slice(0, 16);

export const time = (at: string | Date) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
const dayFormat: Record<Lang, [string, "numeric" | "long"]> = { vi: ["vi-VN", "numeric"], en: ["en-GB", "long"], hk: ["zh-HK", "numeric"] };
export const dayMonth = (at: string | Date, lang: Lang = "vi") =>
  new Intl.DateTimeFormat(dayFormat[lang][0], { timeZone: TZ, weekday: "long", day: "numeric", month: dayFormat[lang][1] }).format(new Date(at));
export const dateTime = (at: string | Date) => `${time(at)} ${new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(at))}`;
export const ymdLabel = (ymd: string) => ymd.split("-").reverse().join("/");
