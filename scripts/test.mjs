// Vitest trên Windows lỗi nếu thư mục làm việc viết "c:" thay vì "C:". Chuẩn hóa đường dẫn trước khi chạy.
import { realpathSync } from "node:fs";
import { spawnSync } from "node:child_process";
const cwd = realpathSync.native(".");
const r = spawnSync(process.execPath, [`${cwd}/node_modules/vitest/vitest.mjs`, "run", ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(r.status ?? 1);
