import { admin } from "./admin";
import { errors } from "./errors";
import { guest } from "./guest";
import { staff } from "./staff";

/** Câu tiếng Việt: [tiếng Anh, tiếng Quảng Đông Hong Kong]. Kiểm thử `tests/i18n.test.ts` báo khi thiếu câu. */
export type Rows = Record<string, [en: string, hk: string]>;
export const rows: Rows = { ...guest, ...staff, ...admin, ...errors };
