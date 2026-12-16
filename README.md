# HUDE

Gọi món bằng mã QR tại bàn, hàng đợi quầy bar và bếp, tính tiền, đặt bàn, lịch diễn, khách thân thiết và doanh thu.
Next.js + Supabase. Giao diện có tiếng Việt, tiếng Anh và tiếng Quảng Đông Hong Kong.

## Chạy trên máy này

Cần Node.js và Docker đang mở.

```bash
npm install
npm run db:start     # bật database trên máy, in ra địa chỉ và khóa
npm run db:reset     # tạo bảng, dữ liệu mẫu và tài khoản mẫu (XÓA dữ liệu đang có trên máy)
npm run dev          # mở http://localhost:3100
```

Lần đầu: chép `.env.example` thành `.env.local` rồi điền địa chỉ và khóa mà `npm run db:start` in ra.

Tài khoản mẫu, mật khẩu đều là `hude1234`, chỉ tạo được với database trên máy:
`owner@hude.local`, `cashier@hude.local`, `waiter@hude.local`, `bar@hude.local`, `kitchen@hude.local`, `stage@hude.local`.

## Các màn

| Đường dẫn | Ai dùng |
|---|---|
| `/t/<mã bàn>` | Khách tại bàn (quét QR) |
| `/`, `/dat-ban` | Khách ở nhà |
| `/login` | Nhân viên đăng nhập |
| `/staff`, `/staff/dat-ban`, `/staff/ca` | Phục vụ, thu ngân |
| `/station/bar`, `/station/kitchen` | Pha chế, bếp |
| `/stage` | Ban nhạc |
| `/admin` | Chủ quán |

## Đổi màu, font, chữ

- Màu: các biến ở đầu `src/app/globals.css`. `--accent` là màu vàng "đang chờ bạn".
- Font: `src/app/layout.tsx`.
- Câu chữ: viết tiếng Việt thẳng trong `t("…")`, bản dịch nằm ở `src/lib/i18n/dict/`. Thiếu bản dịch thì `npm test` báo.
- Tên món, đêm diễn bằng tiếng Anh/Trung: chủ quán nhập trong `/admin`, để trống thì khách thấy tiếng Việt.

## Kiểm tra

```bash
npm run typecheck
npm run lint
npm test             # quy tắc tính tiền, bản dịch và database
npm run build && npm run start
npm run e2e          # chạy trọn một buổi tối trên trình duyệt
```

`npm test` và `npm run e2e` ghi vào database trên máy. Chạy xong dùng `npm run db:reset` để về dữ liệu mẫu.

## Đưa lên mạng

1. Tạo dự án Supabase ở khu vực gần Việt Nam. Tắt đăng ký tài khoản tự do (Authentication > Sign ups).
2. `npx supabase link` rồi `npx supabase db push` để tạo bảng. Không chạy `seed.sql` lên bản thật.
3. Khai báo bốn biến trong `.env.example` ở nơi chạy web. `SUPABASE_SECRET_KEY` là khóa bí mật, chỉ để trên server.
4. Tạo tài khoản chủ quán: `node --env-file=<file env bản thật> scripts/create-staff.mjs <email> <mật khẩu> <tên> owner`. Nhân viên khác thì thêm trong `/admin/nhan-vien`.
5. Vào `/admin` nhập thông tin quán, tài khoản nhận tiền, bàn và thực đơn.
6. Quét thử VietQR bằng app ngân hàng thật: đúng tên, đúng số tiền, đúng nội dung.
7. Chốt tên miền (`NEXT_PUBLIC_SITE_URL`) **rồi mới in mã QR**. Đổi tên miền là phải in lại.

Bill của hệ thống không phải hóa đơn điện tử.
