import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { admin } from "./supabase/admin";
import type { GuestState } from "./types";

const COOKIE = "hude_device";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Mỗi điện thoại có một mã ngẫu nhiên trong cookie httpOnly; database chỉ giữ bản băm. */
export async function deviceHash(create: boolean): Promise<string | null> {
  const jar = await cookies();
  let id = jar.get(COOKIE)?.value;
  if (!id || !/^[\w-]{43}$/.test(id)) {
    if (!create) return null;
    id = randomBytes(32).toString("base64url");
    const https = (await headers()).get("x-forwarded-proto") === "https";
    jar.set(COOKIE, id, { httpOnly: true, sameSite: "lax", secure: https, path: "/", maxAge: 60 * 60 * 24 * 180 });
  }
  return sha(id);
}

export async function sourceHash(): Promise<string> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(ip).digest("hex");
}

/** Lỗi có câu giải thích cho khách. */
export class GuestError extends Error {}

export async function guestRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(fn, args);
  if (error) {
    if (error.code === "P0001") throw new GuestError(error.message);
    console.error(fn, error);
    throw new Error("Chưa gửi được. Thử lại sau ít giây.");
  }
  if (data && typeof data === "object" && "error" in data) throw new GuestError(String(data.error));
  return data as T;
}

export const guestState = async (token: string) =>
  guestRpc<GuestState>("guest_state", { p_token: token, p_device: (await deviceHash(false)) ?? "" });
