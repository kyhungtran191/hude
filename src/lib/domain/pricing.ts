import type { Lang, Tr } from "../i18n/core";

export type Option = { id: string; group_id: string; name: string; tr?: Tr; price_delta: number; sort: number };
export type OptionGroup = { id: string; name: string; tr?: Tr; min_select: number; max_select: number; sort: number; options: Option[] };
export type MenuItem = {
  id: string; category_id: string; name: string; description: string; tr?: Tr; price: number;
  station: "bar" | "kitchen"; image_url: string | null; available: boolean; groups: OptionGroup[];
};
export type Category = { id: string; name: string; tr?: Tr; items: MenuItem[] };
export type CartLine = { key: string; item: MenuItem; optionIds: string[]; note: string; qty: number };

export const vnd = (n: number, lang: Lang = "vi") => (lang === "vi" ? `${new Intl.NumberFormat("vi-VN").format(n)}đ` : `${new Intl.NumberFormat("en-US").format(n)}₫`);

/** Chỉ để hiển thị tạm tính. Server luôn tính lại từ database. */
export function unitPrice(item: MenuItem, optionIds: string[]) {
  return item.groups.flatMap((g) => g.options).filter((o) => optionIds.includes(o.id)).reduce((s, o) => s + o.price_delta, item.price);
}
export const cartTotal = (cart: CartLine[]) => cart.reduce((s, l) => s + unitPrice(l.item, l.optionIds) * l.qty, 0);
export const cartCount = (cart: CartLine[]) => cart.reduce((s, l) => s + l.qty, 0);

/** Nhóm bắt buộc chọn một: chọn sẵn lựa chọn đầu để khách đỡ bấm. */
export const defaultOptions = (item: MenuItem) =>
  item.groups.filter((g) => g.min_select === 1 && g.max_select === 1 && g.options[0]).map((g) => g.options[0].id);

export function toggleOption(group: OptionGroup, selected: string[], id: string): string[] {
  const inGroup = selected.filter((s) => group.options.some((o) => o.id === s));
  if (selected.includes(id)) return inGroup.length > group.min_select ? selected.filter((s) => s !== id) : selected;
  if (group.max_select === 1) return [...selected.filter((s) => !inGroup.includes(s)), id];
  return inGroup.length < group.max_select ? [...selected, id] : selected;
}

/** Cùng món, cùng tùy chọn, cùng ghi chú thì gộp dòng. */
export function addLine(cart: CartLine[], line: Omit<CartLine, "key">): CartLine[] {
  const key = [line.item.id, ...[...line.optionIds].sort(), line.note.trim()].join("|");
  const found = cart.find((l) => l.key === key);
  if (found) return cart.map((l) => (l.key === key ? { ...l, qty: Math.min(50, l.qty + line.qty) } : l));
  return [...cart, { ...line, note: line.note.trim(), key }];
}
export const toOrderItems = (cart: CartLine[]) =>
  cart.map((l) => ({ menu_item_id: l.item.id, option_ids: l.optionIds, note: l.note, qty: l.qty }));
