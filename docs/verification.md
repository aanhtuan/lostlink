# Verification — LostLink MVP

Ngày: 2026-11-30. Checkout: `/home/atuna/Documents/ChatGPT/Platform`, branch `codex/lostlink-mvp`. Không commit/push/deploy Cloud trong lần triển khai này. Các kiểm thử dùng Supabase local độc lập trên cổng 56321/56322/56324 và dữ liệu tổng hợp; không dùng dữ liệu dự án khác.

| Kiểm tra | Trạng thái | Bằng chứng / giới hạn |
|---|---|---|
| Expo doctor | PASS | 20/20 checks, SDK 58 compatible packages |
| TypeScript | PASS | `npm run typecheck` |
| Web, Android, iOS JS export | PASS | `expo export --platform all`, Hermes native bundles và Web bundle được tạo; không thay thế kiểm thử thiết bị |
| Python unit/API/media/evaluation | PASS | 12 tests: yêu cầu đăng nhập, báo AI lỗi, xóa EXIF, file invalid/oversize, object split leakage, metrics |
| Supabase integration | PASS | 13 tests: đăng ký/xác thực email/recovery, RLS, admin denied, chứng cứ riêng, chat denied, cạnh tranh phê duyệt, hai phía xác nhận, hủy/tranh chấp, worker stale revision, private media/3 ảnh, embedding/search thật, mô tả dài được truncate, retry lịch hẹn |
| Browser E2E Chrome | PASS | 4 tests: hai người trọn luồng + người ngoài bị chặn; khôi phục phiên/filter/mobile viewport; tải ảnh lỗi/thử lại/sửa/lưu trữ; AI 503 vẫn tìm từ khóa |
| Visual browser | PASS | Trang có nội dung, điều hướng hoạt động; lỗi khoảng trắng và conditional string ngoài Text phát hiện và đã sửa. `artifacts/return-complete.png`, `artifacts/mobile-web.png`, video Web tự động `artifacts/lostlink-web-demo.webm` |
| Model CPU | PASS smoke | Trọng số SigLIP2 thật, revision pin, 768 dimensions; số đo trong `cpu-benchmark.json`; không phải đánh giá chất lượng |
| Native Android APK | PASS build, NOT RUN device | Build release local thành công, apksigner verify PASS; `artifacts/lostlink-local-emulator.apk`, endpoint emulator 10.0.2.2. Chưa có Android thật kết nối qua adb |
| iPhone Expo Go / camera thật | NOT RUN | Chưa có thiết bị/session Expo Go kết nối; không coi Web mobile viewport là thiết bị thật |
| HTTPS Web / VPS / Supabase Cloud | BLOCKED external | Chưa có hạ tầng LostLink/domain/credentials; có cấu hình Docker/reverse proxy và runbook |
| Recall@5 >=80%, MRR@5 dữ liệu thực | BLOCKED external | Chưa có >=100 objects và >=200 distractors đủ quyền sử dụng; có evaluator khóa dataset, không bịa số liệu |
| <=500.000 VND/tháng, VPS 4GB | NOT VERIFIED | Có phép đo CPU local và phân bổ dự toán; chưa có báo giá hay đo trên VPS |
| GitHub Actions | CONFIGURED, NOT RUN remotely | File workflow đã tạo; kiểm tra tương ứng chạy local; chưa push GitHub |

## Phạm vi kiểm tra và rủi ro còn lại

- Integration chạy qua Supabase Auth/PostgREST/Storage thật và PostgreSQL RLS, gồm cấp quyền tối thiểu cho worker; có kiểm tra admin không đọc bằng chứng riêng.
- Phê duyệt dựa trên report lock và unique partial index; chat/meeting/return/dispute đều server-controlled. Lịch hẹn mới/hủy/tranh chấp xóa xác nhận cũ; admin không thể xác nhận thay hai bên.
- Upload thử lại dùng media ID ổn định, ảnh được chuẩn hóa phía server. Trường hợp tiến trình chết đúng giữa upload object và đăng ký DB có thể để lại object private không truy cập được; cần tác vụ dọn orphan định kỳ khi vận hành lâu dài.
- Queue có lease/retry năm lần, stale revision bị từ chối. Mô hình CPU chạy một phiên dùng chung API/worker; tải đồng thời và phục hồi hạ tầng trên VPS chưa nghiệm thu.
- Evaluator đo baseline keyword/image/combined. Chất lượng reranking category/area/time cần bổ sung đánh giá bằng metadata thực.
- npm audit hiện báo ba mục moderate trong chuỗi công cụ Expo fingerprint/minimatch; đề xuất tự động là hạ Expo SDK lớn nên chưa áp dụng. Không tự downgrade stack. Tiếp tục theo dõi bản vá Expo tương thích.
- TestClient có cảnh báo chuyển đổi httpx của Starlette; tests hiện pass. Không coi cảnh báo này là lỗi runtime đã xảy ra.
- APK demo ký bằng khóa debug sinh tự động, chỉ dùng local/emulator, chưa phải APK endpoint production. HTTP chỉ bật bằng cờ local; quyền microphone/overlay đã loại bỏ.
- Cần kiểm tra thiết bị thật: chọn ảnh/camera và quyền, callback email, giữ phiên, mất mạng, iOS Expo Go SDK tương thích, Android release network/HTTPS. Chưa có video ghi bằng thiết bị thực hoặc báo cáo chất lượng AI cuối kỳ.

## Tái lập

Xem runbook.md và `.github/workflows/checks.yml`. Test accounts/mật khẩu và trace nằm trong `artifacts/` bị Git bỏ qua. Tệp `services/ai/.env` chỉ phía server; bundle app chỉ có URL và anon/publishable key. Không đưa service key vào app, APK hoặc Web.

## Giao diện cập nhật bằng Impeccable + UI UX Pro Max

Ngày 2026-11-30: đã tinh chỉnh giao diện tìm kiếm, thẻ tin có ảnh, điều hướng theo kích thước màn hình, biểu mẫu và các trạng thái tương tác. Bằng chứng riêng: [UI refinement](../specs/006-ui-refinement/evidence.md); hệ thống thiết kế: [DESIGN.md](../apps/mobile/DESIGN.md).

TypeScript PASS; lint không có lỗi, còn 9 cảnh báo dependency của hook đã có trong các route. Bốn browser E2E PASS; 30 trường hợp route/kích thước từ 320–1440px không tràn ngang, không có lỗi runtime trong phiên kiểm tra mới. Web/Android/iOS JS export PASS. APK demo emulator đã build lại với giao diện mới và kiểm tra chữ ký PASS; SHA-256 cập nhật trong artifacts/. Các kết quả này không thay thế nghiệm thu thiết bị thật, camera, screen reader hay Cloud.

## Kiểm tra trước lần công bố GitHub đầu tiên

Ngày 2026-11-30, nhánh `feature/lostlink-mvp`: kiểm tra lại toàn bộ bản hiện tại trước khi commit/push theo yêu cầu người dùng.

- TypeScript, Ruff và Web export: PASS. Mobile lint: 0 lỗi, 9 cảnh báo dependency hook đã có.
- Backend unit/API/media/evaluation: **12 passed**, còn cảnh báo chuyển đổi httpx của Starlette.
- Supabase local Auth/email và workflow: **14 passed**, gồm RPC tên hai người tham gia với kiểm tra quyền riêng tư.
- Browser E2E: **7 passed**, gồm ba vai trò tài khoản, hai người chat/hẹn gặp/giao trả, retry lịch hẹn, phiên đăng nhập, upload và AI outage.
- Tên tài khoản và lịch hẹn trong chat: bằng chứng chi tiết tại [private return](../specs/003-private-return/evidence.md).
- Đã kiểm tra file chuẩn bị công bố: không chứa service key hay mật khẩu demo local; `accound.md`, `.env`, `artifacts/`, model, thư viện và build sinh tự động được Git bỏ qua.

Cơ chế mã bàn giao, chế tài mới và hợp tác đơn vị tại Đà Nẵng đang ở mức thảo luận, chưa triển khai. Luồng hiện tại vẫn yêu cầu hai bên xác nhận giao trả. Những kiểm tra local này không thay thế GitHub Actions hoặc nghiệm thu Cloud/thiết bị thật.

## Mã bàn giao và chế tài có xét duyệt — 2026-12-03

Phần này thay thế mô tả luồng xác nhận trong các kết quả lịch sử phía trên. Đã triển khai mã bàn giao một lần, báo đã giao chưa xác thực, giải trình hai bên, quyết định quản trị có căn cứ và khiếu nại ngay cả khi tài khoản bị đình chỉ. Không có tích hợp cơ quan/đối tác Đà Nẵng hoặc chế tài pháp luật.

| Kiểm tra | Kết quả local |
|---|---|
| Supabase integration | **31 passed**; quyền riêng tư, mã/hết hạn/cooldown, hủy lịch, retry/concurrency, chế tài/hết hiệu lực/khiếu nại, hồi quy |
| Backend unit/API/media/evaluation | **12 passed**; còn cảnh báo chuyển đổi httpx của Starlette |
| Browser E2E | **9 passed**; gồm hai phía và admin, đình chỉ → khiếu nại → thu hồi, nhập sai → nhập đúng, báo cáo sau hoàn tất |
| TypeScript / Ruff / Web export | **PASS** |
| Mobile lint | **0 lỗi**, 9 cảnh báo dependency hook có sẵn |
| Responsive | **PASS** trong các ca mới tại 375×812 và 844×390; không tràn ngang |

Migrations 011/012 áp dụng bằng migration up trên Supabase local, không reset dữ liệu. Nhánh theo task: `feature/007-handover-code` → `feature/007-reviewed-sanctions` → `chore/007-handover-verification`; có commit local riêng. `main` giữ nguyên `82c4616`; chưa push, merge, chạy GitHub Actions hoặc deploy trong lần này.

Ảnh tại `artifacts/accountability-375.png`, `artifacts/accountability-844.png`, `artifacts/handover-completed-report.png` (bị Git bỏ qua). Không nghiệm thu native/thiết bị thật, text scaling, screen reader hay Cloud trong lần này. Thời hạn mã/cooldown 10 phút và hạn chế/đình chỉ 7 ngày là mặc định sản phẩm có thể điều chỉnh. Bằng chứng và phạm vi: [007 handover accountability](../specs/007-handover-accountability/evidence.md).

## T004: Người giao xác nhận hoàn tất ngay — 2026-12-03

Theo yêu cầu sửa của người dùng, phần này thay thế luồng mã 6 số trong các kết quả T001–T003 phía trên. Đã bỏ tạo/nhập mã, thời hạn và cooldown khỏi luồng đang dùng. Sau lịch hẹn được đồng ý, người giao bấm “Xác nhận đã giao đồ” thì hệ thống hoàn tất ngay, đóng cả tin mất/nhặt và gửi thông báo. Người nhận không cần xác nhận; nếu chưa nhận được, mở thông báo → Xem cập nhật → báo cáo để admin xét. Chế tài, giải trình và khiếu nại vẫn giữ nguyên.

Migration 013 đã áp dụng local bằng migration up, không reset; các API mã/báo chưa xác thực cũ bị ngừng, lịch sử đã hoàn tất được giữ nguyên. Hoàn tất chỉ ghi một sự kiện có người thực hiện/thời điểm; gửi lặp không tạo thêm thông báo. Báo cáo sau hoàn tất không tự mở lại đồ hoặc tự áp dụng chế tài.

- Supabase local: **32 passed**, gồm phân quyền, điều kiện lịch/trạng thái, đóng hai tin, retry/concurrency, thông báo/báo chưa nhận, dữ liệu cũ và hồi quy chế tài.
- Backend: **12 passed**, còn cảnh báo httpx/Starlette có sẵn.
- Toàn bộ trình duyệt: **9 passed (53.8s)**, gồm hai luồng mới và các hồi quy tài khoản/chat/lịch hẹn/upload/phiên/AI outage. Người giao bị đình chỉ vẫn khiếu nại được và admin thu hồi được; thông báo dẫn về đúng yêu cầu, lỗi mạng cho phép thử lại, không còn bước mã.
- TypeScript, Ruff, Web export, Prettier và diff check: **PASS**. Lint: **0 lỗi / 9 cảnh báo cũ**.
- 375×812 và 844×390 không tràn ngang; ảnh đã xem trong `artifacts/holder-delivery-375.png` và `artifacts/holder-delivery-844.png` (bị Git bỏ qua). Chưa kiểm thử native/thiết bị thật hoặc Cloud trong task này.

Nhánh riêng T004: `fix/007-holder-delivery-completion`, dựa trên T003 `90314fd`. `main` vẫn `82c4616`; chưa push/merge/deploy. Xem [bằng chứng hiện tại](../specs/007-handover-accountability/evidence.md).

## T005: Một vòng hệ thống trên cùng yêu cầu — 2026-12-03

Đã thêm bài `tests/e2e/system-roundtrip.spec.ts`, chạy toàn bộ thao tác nghiệp vụ qua giao diện với hai người dùng thử và admin: đăng hai tin mất/nhặt → gửi bằng chứng riêng, liên kết tin → chấp thuận → chat có tên tài khoản → đồng ý lịch hẹn → người giao xác nhận hoàn tất → người nhận mở thông báo và báo chưa nhận → cả hai giải trình → admin xét, mở lại yêu cầu và đình chỉ có căn cứ → người bị đình chỉ khiếu nại → admin thu hồi → hai bên chat, đồng ý lịch mới và giao trả lại thành công. Toàn bộ vòng dùng cùng một yêu cầu và hai tin ban đầu.

Kiểm tra dữ liệu xác nhận: báo cáo đơn thuần không tự phạt/mở lại đồ; admin mở lại thì hủy lịch cũ, xóa trạng thái bàn giao hiện tại và giữ lịch sử; sau thu hồi tài khoản hoạt động lại; lần giao sau cần lịch mới được đồng ý, đóng cả hai tin và giữ cả hai sự kiện giao đồ. Admin không được xem bằng chứng sở hữu hoặc chat riêng.

- Bài trọn vòng riêng: **1 passed (27.1s)**; chạy lại trong toàn bộ bộ trình duyệt: **10 passed (1.4m)**.
- TypeScript của app và bài test: **PASS**; lint **0 lỗi / 9 cảnh báo cũ**; Prettier và diff check **PASS**.
- Lượt đầu sửa selector trong bài test vì nút mở lại đang được chọn sẵn; không cần sửa sản phẩm. Chỉ thêm test/tài liệu, không đổi schema hay reset dữ liệu.
- Bằng chứng local: `artifacts/system-roundtrip-evidence.json`, `artifacts/system-roundtrip-completed.png` và các log `system-roundtrip-*` (Git bỏ qua). Chi tiết tại [007 evidence](../specs/007-handover-accountability/evidence.md).

Nhánh T005 `chore/007-system-roundtrip`, dựa trên T004 `e5e206a`. `main` vẫn `82c4616`; chưa push/merge/deploy. Chưa kiểm thử native/thiết bị thật hoặc Cloud. Không chạy lại bộ DB/backend riêng trong task chỉ bổ sung kiểm thử này; kết quả 32/12 ở trên là của T004.

## Kiểm tra bản bàn giao local — 2026-12-13

Nhánh `fix/release-checks` gồm ba thay đổi quản trị: xét duyệt, danh sách tài khoản theo vai trò và tổng quan vận hành. Xác nhận tài khoản thường vẫn đăng cả hai loại tin, không vào được khu vực quản trị; trang Tài khoản co vừa ở 320, 375 và 844 px. Người giao xác nhận hoàn tất một lần sau khi lịch đã được đồng ý. Người nhận có thể báo chưa nhận từ thông báo; luồng không yêu cầu mã.

Kiểm thử bằng dữ liệu tổng hợp trên Supabase dùng riêng (API 57321, DB 57322, email 57324; Web 8082), không ghi vào stack dữ liệu giữ lại. CI dùng Supabase tạm của runner, chạy cả hai chiều kết nối và giữ ảnh/trace lỗi trong ba ngày. Lượt chạy GitHub cũ xác nhận lỗi ở bước Playwright, nhưng không đọc được log chi tiết của lượt đó. Khi chạy lại local, đã sửa các phép tìm phần tử không còn khớp với giao diện lịch hẹn, thông báo, tài khoản và hàng đợi quản trị.

TypeScript, Web export, Ruff và 13 test backend đã qua. Lint ứng dụng không còn lỗi, còn 9 cảnh báo dependency của hook.

Playwright: **14/14 PASS** sau khi dựng lại stack thử. Bao gồm hai chiều kết nối, lịch có ghim và lịch chỉ có địa chỉ, người ngoài bị chặn, báo chưa nhận, hai bên giải trình, admin đình chỉ có căn cứ, khiếu nại, thu hồi và giao lại trên cùng yêu cầu. Kết nối Google Maps được kiểm tra bằng URL đích trong trình duyệt; bài test không phụ thuộc dịch vụ của Google.

Supabase integration: **58/58 PASS** trên cùng stack thử. Kiểm tra quyền đọc ghim, bằng chứng và chat bằng tài khoản người tham gia, người ngoài hoặc quản trị, cùng các bài hồi quy xét duyệt, email xác minh/khôi phục và dữ liệu bàn giao. Xem thêm [kiểm tra AI điền bản nháp](ai-evaluation.md#kiểm-tra-bản-nháp-từ-ảnh--2026-12-13). Nghiệm thu thiết bị thật và triển khai HTTPS chưa thực hiện.
