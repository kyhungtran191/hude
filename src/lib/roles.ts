import { k } from "./i18n/core";

export type Role = "owner" | "cashier" | "waiter" | "bar" | "kitchen" | "stage";
export const roleName: Record<Role, string> = { owner: k("Chủ quán"), cashier: k("Thu ngân"), waiter: k("Phục vụ"), bar: k("Quầy bar"), kitchen: k("Bếp"), stage: k("Ban nhạc") };
export const home: Record<Role, string> = { owner: "/admin", cashier: "/staff", waiter: "/staff", bar: "/station/bar", kitchen: "/station/kitchen", stage: "/stage" };
