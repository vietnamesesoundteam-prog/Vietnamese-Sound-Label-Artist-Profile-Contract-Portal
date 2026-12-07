# Triển khai cấp mã hợp đồng trên Cloudflare (D1 + Worker)

## 1. Tạo cơ sở dữ liệu và Worker (trong thư mục `worker/`)
```bash
npm i -g wrangler && wrangler login
wrangler d1 create vsl-contracts          # chép database_id vào wrangler.toml
wrangler d1 execute vsl-contracts --remote --file=schema.sql
wrangler secret put ADMIN_TOKEN           # chuỗi bí mật để xuất dữ liệu
# sửa ALLOWED_ORIGINS trong wrangler.toml thành địa chỉ trang của bạn
wrangler deploy                           # nhận về https://vsl-contracts.<tên>.workers.dev
```

## 2. Đưa trang lên GitHub Pages
Mở `deploy/index.html`, sửa dòng `const API_BASE='https://YOUR-WORKER.workers.dev'` thành địa chỉ Worker, rồi đẩy lên repo (đổi tên thành `index.html` ở gốc, bật Pages). `ALLOWED_ORIGINS` phải khớp địa chỉ này (ví dụ `https://tenban.github.io`), sửa xong chạy lại `wrangler deploy`.

## 3. Cách mã hoạt động
- Bấm "Tạo mã hợp đồng" → trang gọi `/api/register` → D1 ghi một dòng, `seq` tự tăng từ 1 → mã `071226-1`, `071226-2`… Số thứ tự do D1 cấp một cách tuần tự và không bao giờ cấp lại, nên không thể trùng. Gửi lại cùng một yêu cầu (bấm đúp, mạng chập chờn) vẫn trả về đúng một mã.
- Số hợp đồng trong PDF: `071226-1/HĐHT-VSL`. Đổi tiền tố bằng biến `CODE_PREFIX` (cả `wrangler.toml` lẫn trang).
- Đăng nhập lần sau: mã + email đã đăng ký → thông tin và link nền tảng được điền sẵn.
- Khi khách ký và tải PDF, đơn được lưu vào bảng `orders`; số tiền luôn được máy chủ tính lại.

## 4. Xem dữ liệu
```bash
wrangler d1 execute vsl-contracts --remote --command "SELECT seq, json_extract(profile,'$.artist') artist, email, created_at FROM contracts ORDER BY seq DESC"
wrangler d1 execute vsl-contracts --remote --command "SELECT * FROM orders ORDER BY id DESC"
curl -H "Authorization: Bearer <ADMIN_TOKEN>" https://vsl-contracts.<tên>.workers.dev/api/admin/export
```
Cũng xem được trong Cloudflare Dashboard → Storage & Databases → D1.

## 5. Dùng mã cho các dịch vụ khác của Vietnamese Sound Team
Bảng `contracts` là hồ sơ khách hàng (mã = mã khách hàng), bảng `orders` mỗi dòng là một dịch vụ (`service`). Dịch vụ mới chỉ cần gọi `/api/login` rồi `/api/orders` với `service` riêng (ví dụ `distribution`, `mixing`); thêm bảng riêng nếu dịch vụ có dữ liệu đặc thù. Mỗi dịch vụ ký một phụ lục mới, không cấp mã mới.

## 6. Bảo mật nên làm thêm
- Mã tăng dần nên dễ đoán, vì vậy đăng nhập yêu cầu thêm email. Nên bật **Cloudflare Rate Limiting** cho `/api/login` để chặn dò mã hàng loạt.
- Nên thêm **Cloudflare Turnstile** vào bước tạo mã để chặn bot spam.
- Dữ liệu cá nhân (họ tên, địa chỉ, điện thoại) nằm trong D1: chỉ chia sẻ `ADMIN_TOKEN` cho người cần thiết.
