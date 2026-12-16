import { k } from "../i18n/core";

export type ItemStatus = "awaiting" | "queued" | "making" | "ready" | "served" | "cancelled";

export const statusLabel: Record<ItemStatus, string> = {
  awaiting: k("Chờ nhân viên duyệt"), queued: k("Chờ làm"), making: k("Đang làm"), ready: k("Xong, sắp mang ra"), served: k("Đã mang ra"), cancelled: k("Đã hủy"),
};

/** Phần công việc đã xong của các món, 0 đến 1. Dùng cho đồng hồ cát trên trang khách. */
export function progress(items: { status: ItemStatus; qty: number }[]) {
  const weight: Record<ItemStatus, number> = { awaiting: 0, queued: 0.1, making: 0.5, ready: 0.85, served: 1, cancelled: 0 };
  const live = items.filter((i) => i.status !== "cancelled");
  const total = live.reduce((s, i) => s + i.qty, 0);
  return total ? live.reduce((s, i) => s + weight[i.status] * i.qty, 0) / total : 0;
}
export const isPending = (s: ItemStatus) => s === "awaiting" || s === "queued" || s === "making" || s === "ready";
