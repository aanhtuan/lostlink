# Triển khai và ngân sách

Chưa có tài khoản Supabase Cloud, domain, VPS hoặc thông tin đăng nhập hạ tầng của LostLink được cung cấp; mã cấu hình dưới đây chưa phải bằng chứng đã triển khai.

1. Tạo Supabase project riêng, bật email confirmation, callback Web `/auth` và native `lostlink://auth`, chọn SMTP phù hợp. Áp dụng toàn bộ migrations theo thứ tự (`supabase db push` sau khi link đúng project).
2. Tạo user đăng nhập PostgreSQL cho worker. Qua SQL editor quản trị: tạo role LOGIN với mật khẩu riêng; `grant lostlink_worker to <worker_login>`. Không cấp service_role hoặc quyền đọc claim_evidence. Dùng direct/session connection SSL; role chỉ có quyền execute RPC worker và không có quyền bảng riêng tư. Local dùng postgres rồi `SET ROLE lostlink_worker` để kiểm thử; production dùng login tối thiểu quyền.
3. Điền `services/ai/.env` từ mẫu: URL Cloud, anon key, service key chỉ máy chủ, worker connection, worker token ngẫu nhiên, allowed origin HTTPS. Không dùng `127.0.0.1` để trỏ từ container sang máy chủ host; Cloud URL trực tiếp hoặc hostname của dịch vụ trong Docker network.
4. `docker compose up --build -d`: một API + worker chung bộ nhớ, một bản model/cache, một uvicorn worker. Cấp volume `/models` có quyền UID 10001. Không chạy hai tiến trình chứa model trên VPS 4GB khi chưa đo.
5. Reverse proxy HTTPS cho API, giới hạn request body 9MB, timeout suy luận 120 giây. Caddy ví dụ trong `deploy/Caddyfile.example`. Worker endpoint chỉ chấp nhận credential riêng và chỉ đọc report-photos.
6. Điền URL công khai vào env ứng dụng rồi `npm run export:web`. Host `apps/mobile/dist` với SPA fallback mọi route về index.html và HTTPS. Không đưa service key vào app. Ví dụ Caddy có SPA fallback.
7. Chạy lại toàn bộ luồng hai người + người ngoài trên HTTPS, kiểm tra Realtime, khôi phục email và ảnh. Build APK với cùng endpoint, kiểm thử Android/iPhone thật. Ghi kết quả vào verification.md.

## Dự toán cần xác nhận

| Khoản | Giả định | Giới hạn phân bổ dự kiến |
|---|---|---|
| Supabase | Gói miễn phí trong quota MVP; kiểm tra quota/pausing/egress tại ngày triển khai | 0 đồng nếu còn phù hợp |
| Web HTTPS | Static hosting miễn phí trong quota | 0 đồng nếu còn phù hợp |
| VPS CPU | Khoảng 4GB RAM, đo bằng shared-process API/worker | <=400.000 đồng/tháng, cần báo giá thực tế |
| Domain/dự phòng | Có thể dùng tên miền phụ miễn phí | <=100.000 đồng/tháng |

Đây là phân bổ ngân sách, **không phải báo giá nhà cung cấp hay chi phí đã xác minh**. Tổng phải <=500.000 đồng/tháng trước khi thuê. Đo CPU model thực tế có trong cpu-benchmark.json; không suy ra khả năng chịu tải VPS hay Recall@5 từ phép thử đó. Đo cold start, hàng đợi, bộ nhớ cả container và thời gian xử lý khi nhiều người dùng trên VPS trước nghiệm thu.

Backup PostgreSQL/storage của LostLink theo lịch vận hành; kiểm thử restore trên môi trường riêng. Không thực hiện reset/migration lên Cloud khi chưa xác định đúng project và được phép triển khai.
