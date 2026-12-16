"use client";
import { createBrowserClient } from "@supabase/ssr";

export const db = () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);

type Result = { data: unknown; error: { message: string; code?: string } | null };

/** Lỗi nghiệp vụ (P0001, 42501) đã là câu tiếng Việt; lỗi khác đổi thành câu chung. */
export async function must<T>(p: PromiseLike<Result>): Promise<T> {
  let r: Result;
  try { r = await p; } catch { throw new Error("Mất kết nối. Kiểm tra mạng rồi thử lại."); }
  if (!r.error) return r.data as T;
  const { code, message } = r.error;
  if (code === "P0001" || (code === "42501" && !message.includes("permission denied") && !message.includes("row-level"))) throw new Error(message);
  if (code === "42501") throw new Error("Tài khoản này không có quyền làm việc đó.");
  if (code === "23505") throw new Error("Đã có mục trùng tên hoặc trùng thông tin.");
  if (code === "23503") throw new Error("Mục này đang được dùng ở chỗ khác nên không xóa được.");
  if (code === "23514") throw new Error("Có thông tin chưa hợp lệ. Kiểm tra lại các ô vừa nhập.");
  console.error(r.error);
  throw new Error(/fetch/i.test(message) ? "Mất kết nối. Kiểm tra mạng rồi thử lại." : "Chưa làm được. Thử lại.");
}
export const rpc = <T = unknown>(fn: string, args: Record<string, unknown> = {}) => must<T>(db().rpc(fn, args));
