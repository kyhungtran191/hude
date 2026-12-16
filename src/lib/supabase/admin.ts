import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Toàn quyền. Chỉ dùng trong code server, sau khi đã kiểm tra người gọi. */
export const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
