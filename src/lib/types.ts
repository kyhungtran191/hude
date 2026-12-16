import type { ItemStatus } from "./domain/order-status";

export type PickedOption = { group: string; name: string; price: number };
export type BillLine = { id: string; name: string; qty: number; options: PickedOption[]; note: string; line_total: number; status: ItemStatus; cancel_reason: string; created_at: string };
export type Bill = { subtotal: number; discount: number; points_discount: number; total: number; paid: number };
export type SongStatus = "waiting" | "accepted" | "played" | "declined";
export type Song = { id: string; title: string; artist: string; status: SongStatus };

export type GuestState = {
  phase: "invalid" | "new" | "waiting" | "open";
  table?: string; sold_out?: string[]; can_join?: boolean;
  code?: string; items?: BillLine[]; bill?: Bill; calls?: ("help" | "bill")[]; songs?: Song[];
  customer?: { name: string; points: number; phone_end: string } | null;
  last?: { id: string; reason: "paid" | "rejected"; bill_no: number; total: number; subtotal: number; discount: number; items: BillLine[] } | null;
};
export type Visit = { date: string; total: number; points: number; items: { name: string; qty: number }[] };

export type FloorItem = BillLine & { order_id: string; station: "bar" | "kitchen"; unit_price: number; menu_item_id: string | null };
export type FloorOrder = { id: string; status: "awaiting" | "accepted"; note: string; created_at: string; by_staff: boolean; items: FloorItem[] };
export type FloorSession = {
  id: string; bill_no: number; table_id: string; status: "pending" | "open"; join_code: string | null; guest_count: number;
  created_at: string; opened_at: string | null; discount_percent: number; discount_amount: number; discount_reason: string; points_to_redeem: number;
  bill: Bill; customer: { id: string; name: string; phone: string; points: number } | null;
  calls: { id: string; kind: "help" | "bill"; created_at: string }[];
  payments: { id: string; method: "cash" | "transfer"; amount: number; created_at: string }[];
  orders: FloorOrder[];
};
export type FloorTable = { id: string; name: string; area: string; seats: number };
export type Floor = {
  shift_open: boolean; tables: FloorTable[]; sessions: FloorSession[]; requested_count: number;
  ready: { id: string; name: string; qty: number; options: PickedOption[]; note: string; ready_at: string; table: string }[];
  reservations: { id: string; name: string; table_id: string | null; starts_at: string; party_size: number; status: "requested" | "confirmed" }[];
};
export type Ticket = { id: string; table: string; note: string; queued_at: string; items: { id: string; name: string; qty: number; options: PickedOption[]; note: string; status: "queued" | "making" | "ready" }[] };
export type BillDetail = {
  id: string; bill_no: number; status: "pending" | "open" | "closed"; close_reason: string | null; close_note: string; opened_at: string | null; closed_at: string | null;
  guest_count: number; discount_reason: string; table: string; closed_by: string | null; customer: string | null; items: BillLine[]; bill: Bill;
  payments: { id: string; method: "cash" | "transfer"; amount: number; created_at: string; voided: boolean }[];
};
export type Report = {
  revenue: number; subtotal: number; discount: number; points_discount: number; bills: number; guests: number;
  days: { date: string; revenue: number; bills: number }[]; hours: { hour: number; amount: number }[];
  items: { name: string; station: "bar" | "kitchen"; qty: number; amount: number }[]; methods: { cash?: number; transfer?: number };
  shows: { title: string; performer: string; starts_at: string; revenue: number; bills: number }[]; walkouts: { count: number; unpaid: number };
};
