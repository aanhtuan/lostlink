# LostLink

**LostLink — AI-Powered Cross-Platform Lost and Found**

Ứng dụng tìm và giao trả đồ thất lạc cho Android, iOS qua Expo Go và Web. MVP dùng Expo/TypeScript, Supabase với RLS và giao dịch PostgreSQL, FastAPI/worker CPU và SigLIP2 pretrained. Giao diện tiếng Việt, dữ liệu demo mặc định TP.HCM.

## Đã triển khai

- Tài khoản email, xác thực/khôi phục mật khẩu và khôi phục phiên.
- Đăng/sửa/lưu trữ tin mất/nhặt, tối đa ba ảnh, tìm từ khóa/bộ lọc.
- AI nền với queue có lease/retry/version, tìm kiếm ảnh/văn bản và tối đa năm gợi ý đối ứng.
- Bằng chứng riêng, duyệt yêu cầu nguyên tử, chat, hẹn gặp/hủy, người giao xác nhận hoàn tất và người nhận báo chưa nhận được đồ.
- Thông báo trong app, quản trị Web, ẩn tin, hồ sơ giải trình, chế tài có xét duyệt, khiếu nại và nhật ký quản trị.
- Chuẩn hóa ảnh/xóa EXIF, private Storage, RLS, kiểm thử phân quyền và cạnh tranh đồng thời.

AI gợi ý tin liên quan, không chứng minh quyền sở hữu. Không chatbot, thanh toán, tiền thưởng, giao hàng, bản đồ trực tiếp, push, offline sync hoặc phát hành cửa hàng.

## Bàn giao và trách nhiệm tài khoản

Kết nối hỗ trợ cả hai chiều: từ tin **Nhặt được**, người mất gửi yêu cầu nhận đồ; từ tin **Mất đồ**, người nhặt chọn **Tôi nhặt được đồ này** và gửi thông tin riêng. Người đăng tin duyệt kết nối trước khi mở chat. Người giữ đồ cần đối chiếu bằng chứng sở hữu trước khi giao, kể cả khi chính họ là người gửi kết nối.

Sau khi đưa đồ, người giao bấm “Xác nhận đã giao đồ” thì hệ thống hoàn tất ngay và thông báo cho người nhận. Không cần mã hay người nhận bấm xác nhận. Nếu chưa nhận được đồ, người nhận mở yêu cầu từ thông báo để báo cáo. Hai bên vẫn báo cáo được sau khi giao trả. Quản trị viên xem hồ sơ, ghi căn cứ/lý do và xác nhận đã cho hai bên cơ hội giải trình trước khi cảnh cáo, hạn chế yêu cầu nhận đồ hoặc đình chỉ 7 ngày. Người bị xử lý vẫn xem hồ sơ và khiếu nại khi bị đình chỉ. Không tự động phạt vì số báo cáo hay im lặng; không phạt tiền hoặc giả định quyền cưỡng chế ngoài đời. [Đặc tả và task/nhánh](specs/007-handover-accountability/tasks.md).

## Chạy nhanh

```bash
npm ci
npm run db:start
python scripts/configure_local.py
uv sync --project services/ai --locked
uv run --project services/ai python scripts/seed_demo.py
```

Chạy API trong `services/ai`:

```bash
WORKER_ENABLED=true uv run uvicorn lostlink_ai.main:app --host 127.0.0.1 --port 8008 --no-access-log
```

Chạy Web từ thư mục gốc:

```bash
npm run web -w apps/mobile -- --port 8081
```

Mở **http://localhost:8081**. Xem tài khoản demo local trong `artifacts/local-demo.json` (private, Git bỏ qua). Hướng dẫn điện thoại, APK, cấu hình và kiểm thử: [docs/runbook.md](docs/runbook.md).

## Tài liệu và bằng chứng

- [Đặc tả MVP](specs/001-lostlink-mvp/spec.md), [kế hoạch](specs/001-lostlink-mvp/plan.md), [tasks](specs/001-lostlink-mvp/tasks.md).
- [Thiết kế dữ liệu](specs/001-lostlink-mvp/data-model.md), [contracts](specs/001-lostlink-mvp/contracts/api.md).
- [APK demo cho Android emulator](artifacts/lostlink-local-emulator.apk) và [video demo Web tự động](artifacts/lostlink-web-demo.webm) được tạo local, bị Git bỏ qua.
- [Kết quả kiểm tra và phần chưa nghiệm thu](docs/verification.md).
- [Giao diện Impeccable + UI UX Pro Max](specs/006-ui-refinement/evidence.md), [hệ thống thiết kế](apps/mobile/DESIGN.md).
- [AI pretrained và đánh giá](docs/ai-evaluation.md), [phép đo CPU](docs/cpu-benchmark.json).
- [Triển khai/chi phí](docs/deployment.md).

Repository đã có mã ứng dụng chạy local; HTTPS Cloud, kiểm thử thiết bị thật, dataset AI và ngân sách VPS còn cần bằng chứng riêng. Không xem Web export hay kiểm thử local là nghiệm thu production. Không commit `.env`, service key hoặc credentials demo.

## Cấu trúc

```text
apps/mobile/               Expo Router, React Native + Web
services/ai/               FastAPI, media, SigLIP2, worker, evaluator
supabase/migrations/       Schema, RLS, private buckets, RPC giao dịch
supabase/tests/            Auth/email, RLS, đồng thời, media, AI integration
scripts/                   Cấu hình và dữ liệu local riêng
specs/001-lostlink-mvp/    Đặc tả tích hợp và traceability
specs/002..005-*/          Đặc tả/kế hoạch/tasks/bằng chứng riêng từng nhóm
.github/workflows/        CI ứng dụng/backend/integration
```

## Spec Kit

Constitution 1.0.1: [.specify/memory/constitution.md](.specify/memory/constitution.md).
Dùng các skill đã cài trong `.agents/skills`: `specify → clarify → plan → checklist → tasks → analyze → implement → converge`.
Không sửa source template để thay đổi quy tắc của dự án; ghi yêu cầu và bằng chứng vào thư mục feature. [GitHub Spec Kit](https://github.com/github/spec-kit).

Giấy phép mô hình pretrained: [model card SigLIP2](https://huggingface.co/google/siglip2-base-patch16-224). Trọng số không được đưa vào repository.
