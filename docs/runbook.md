# Chạy LostLink

Yêu cầu: Node 22+, npm, Docker đang chạy, uv. Python 3.12 và các thư viện CPU được uv quản lý. Repository này là một dự án mới, không dùng dữ liệu hay tài khoản của dự án khác.

## Local

Từ thư mục gốc:

```bash
npm ci
npm run db:start
python scripts/configure_local.py
uv sync --project services/ai --locked
uv run --project services/ai python scripts/seed_demo.py
```

Supabase riêng: API `http://127.0.0.1:56321`, PostgreSQL `56322`, hộp thư thử `http://127.0.0.1:56324`. Bốn tài khoản demo và mật khẩu sinh ngẫu nhiên nằm trong `artifacts/local-demo.json` (bị Git bỏ qua, quyền 0600). Không đưa tệp này lên GitHub. Tài khoản demo được xác thực sẵn **chỉ trong local**. Kiểm thử email riêng sử dụng đăng ký và hộp thư local thật.

Vai trò tài khoản chỉ gồm **Người dùng** và **Quản trị viên**. Mỗi người dùng có thể đăng cả tin mất lẫn tin nhặt. Các khóa `owner`/`claimant` trong tệp demo chỉ định nhân vật của kịch bản thử. Chạy lại `scripts/seed_demo.py` giữ nguyên thông tin đăng nhập và chỉ bỏ hậu tố vai trò ở những tên demo cũ khớp chính xác ID, email và tên mặc định; tên đã tùy chỉnh được giữ nguyên.

Trên Web, mọi tài khoản dùng cùng màn hình đăng nhập `/auth`. Sau khi xác thực, ứng dụng đưa quản trị viên vào `/admin`, còn người dùng thường vào trang chủ. Người chưa đăng nhập mở `/admin` được đưa về màn hình đăng nhập chung. Quyền truy cập và thao tác quản trị vẫn được kiểm tra ở cơ sở dữ liệu.

Theo yêu cầu, script cũng tạo/cập nhật `accound.md` ở gốc dự án, liệt kê email và mật khẩu của bốn tài khoản demo. Tệp chỉ dùng local, có quyền 0600 và nằm trong `.gitignore`; thông tin đăng nhập được lấy từ tệp demo hiện có, không tạo lại mật khẩu.

Terminal dịch vụ:

```bash
cd services/ai
WORKER_ENABLED=true uv run uvicorn lostlink_ai.main:app --host 127.0.0.1 --port 8008 --no-access-log
```

Terminal ứng dụng, từ gốc:

```bash
npm run web -w apps/mobile -- --port 8081
```

Mở `http://localhost:8081`. API và worker trong cùng tiến trình dùng chung một mô hình, một luồng suy luận được khóa để tránh nạp trùng. Lần đầu tải trọng số cần mạng và thời gian; tin đăng/tìm từ khóa không chờ AI. Nếu muốn worker riêng, đặt `WORKER_ENABLED=false` cho API và chạy `uv run python -m lostlink_ai.worker`. Hai tiến trình riêng sẽ tăng RAM.

## Tìm quanh một mốc

Trong **Tìm theo hành trình**, nhập đồ vật và một điểm như “gần Cầu Rồng”. Chọn **Xác định mốc**, kiểm tra địa điểm được gợi ý, rồi bấm **Quét trong 300 m**. Có thể dán vĩ độ, kinh độ thay cho tên mốc hoặc mở rộng kết quả lên **500 m** rồi **1 km**. Khi dò dọc tuyến trên web, phạm vi bắt đầu là **150 m**, có thể mở rộng lên **300 m** rồi **1 km**. Web hiển thị vòng bán kính quanh mốc; app di động vẫn quét được sau khi xác nhận tên mốc hoặc tọa độ.

Tin có ghim được xếp từ gần đến xa, dù người nhặt ghi tên đường khác. **Có thể gần đây** chỉ chứa tin chưa có ghim nhưng khớp tên khu vực. Khi đăng tin nhặt được ở Đà Nẵng, chọn **Ghim vị trí** để đặt đúng chỗ trên bản đồ, nhập tọa độ hoặc xác nhận một địa điểm công cộng. Tọa độ của người nhặt không xuất hiện trong kết quả.

## Điện thoại

```bash
npm run start -w apps/mobile -- --lan
```

Đặt URL Supabase/API trong `apps/mobile/.env` thành IP LAN của máy (không dùng localhost trên điện thoại), API lắng nghe `0.0.0.0`. Mở QR bằng Expo Go phù hợp SDK 58. Whitelist chính xác URL callback Expo Go trong Supabase Auth; local cho phép `exp://**`, Cloud dùng callback chính xác. Callback standalone là `lostlink://auth`. Cùng mạng và mở đúng cổng cần thiết. Bản iOS Expo Go chưa phải bản App Store.

Mật khẩu tối thiểu giao diện là 8 ký tự; khi cấu hình Cloud đặt Supabase Auth minimum password length >=8 và bật email confirmation. Local mail server không gửi thư ra bên ngoài.

## APK

```bash
cd apps/mobile
npx eas-cli build --platform android --profile preview
```

Cần tài khoản Expo/project EAS của nhóm. Cách build local khi đã có Android SDK/JDK 21:

```bash
LOSTLINK_LOCAL_ANDROID=1 npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease --no-daemon --max-workers=2
```

Thư mục native được sinh từ cấu hình Expo và không version hóa. `assembleRelease` mặc định dùng khóa debug được sinh cho bản trình diễn; không dùng để phát hành cửa hàng. APK ở `android/app/build/outputs/apk/release/`. Chọn URL API/Supabase phù hợp thiết bị khi build. `10.0.2.2` là máy chủ từ Android emulator; thiết bị thật cần LAN hoặc HTTPS. Không đặt service key vào biến `EXPO_PUBLIC_*`.

## Kiểm tra

```bash
npm run typecheck
npm run export:web
uv run --project services/ai pytest services/ai/tests -q
RUN_LOSTLINK_INTEGRATION=1 uv run --project services/ai pytest supabase/tests -q
npx playwright install chromium
npx playwright test
```

Integration chỉ chấp nhận URL local LostLink trên cổng 56321 hoặc Supabase thử riêng trên cổng 57321. Với stack riêng, dùng `LOSTLINK_TEST_ENV` cho cấu hình API/Supabase và `LOSTLINK_TEST_MAIL_URL=http://127.0.0.1:57324` cho kiểm tra email. Chạy browser trước integration để các hồ sơ do test cơ sở dữ liệu tạo không lẫn vào hàng đợi demo. Các artifact test nằm trong `artifacts/` và bị Git bỏ qua. Chỉ reset stack thử đã kiểm tra đúng project ID và cổng.

## Quản trị Cloud

Tạo tài khoản bình thường và xác thực email trước. Người vận hành dùng SQL editor với quyền quản trị để thêm UUID đã xác minh:

```sql
insert into public.admins(user_id) values ('UUID-CUA-QUAN-TRI');
```

Người dùng không thể tự cấp quyền. Trên Web, vào **Tài khoản → Quản trị** để mở `/admin`.

- **Tổng quan:** biểu đồ **Lưu lượng hồ sơ** so sánh số tranh chấp và tin bị báo cáo được tiếp nhận với số được xử lý theo ngày, theo giờ Việt Nam. **Tin đăng mới** đếm theo ngày tạo và chia thành **Báo mất** và **Nhặt được**, kể cả tin đã ẩn. Kỳ 7, 14 hoặc 30 ngày áp dụng chung cho cả hai biểu đồ; chọn nút xem số liệu dưới từng biểu đồ để đọc số chính xác. **Cơ cấu việc đang chờ** là ảnh chụp hàng đợi hiện tại, gồm cả khiếu nại chế tài.
- **Tin đăng:** tìm theo tên, lọc theo loại hoặc hiển thị, rồi chọn tên tin để xem chi tiết hoặc bấm **Ẩn tin / Hiện lại tin**. Khi đổi hiển thị, nhập lý do và xác nhận để lưu nhật ký.
- **Việc cần xử lý:** tại **Tổng quan**, chọn nhóm để lọc hoặc mở trực tiếp một trong bốn hồ sơ chờ lâu nhất. **Hàng đợi hồ sơ** có hai loại: tin bị báo cáo và tranh chấp bàn giao. Chọn **Xem hồ sơ** để đọc chi tiết, đối chiếu và ra quyết định. Sau khi lưu, hồ sơ vẫn mở để đọc lại kết quả, đồng thời chuyển từ **Đang chờ xử lý** sang **Đã xử lý**. Khiếu nại về chế tài đã ban hành nằm ở mục **Chế tài và khiếu nại**.
- **Vòng MVP:** người dùng gửi báo cáo về tin đăng hoặc báo chưa nhận đồ trong yêu cầu; quản trị viên mở đúng hồ sơ, xem nội dung, ghi lý do và xác nhận quyết định. Với tin bị báo cáo, có thể giữ nguyên hoặc ẩn tin khi đóng hồ sơ. Với tranh chấp, đối chiếu lịch hẹn và giải trình trước khi đóng hoặc mở lại yêu cầu. Kiểm tra kết quả tại **Đã xử lý** và đối chiếu người thực hiện, lý do trong **Nhật ký**. Quản trị viên có liên quan phải để người khác xét.
- **Tin đăng:** tìm theo tiêu đề, lọc theo trạng thái ẩn và ẩn/hiện lại có lý do. Không chỉnh sửa nội dung người đăng.
- **Hạn giải trình:** khi mở tranh chấp, cả hai bên nhận thông báo trong ứng dụng và một hạn chung 48 giờ. Cả hai có thể gửi hoặc cập nhật giải trình trong thời hạn, khi hồ sơ còn mở. Admin chỉ lưu quyết định khi cả hai đã gửi hoặc đã hết hạn. Không suy ra vi phạm từ việc không phản hồi. Hồ sơ đang mở khi cập nhật được gửi thông báo và nhận đủ 48 giờ mới.
- **Kết quả bàn giao:** chọn **Mở lại yêu cầu** để hai bên hẹn lại, **Đóng: đã xác minh bàn giao** để giữ xác nhận giao đồ có căn cứ, hoặc **Đóng: chưa xác minh được** để kết thúc việc xét mà không ghi nhận người nhận đã nhận đồ. Nếu tin đã đóng vì người giao xác nhận trước đó, tin vẫn đóng để tránh tạo lượt giao trùng. Hai bên thấy kết quả trong yêu cầu; hồ sơ chuyển sang **Đã xử lý** độc lập với kết quả bàn giao.
- **Chế tài và khiếu nại:** ban hành chế tài từ hồ sơ tranh chấp sau khi ghi căn cứ, lý do, chọn tài khoản và xác nhận cơ hội giải trình của hai bên. Có cảnh cáo, hạn chế tạo yêu cầu 7 ngày hoặc đình chỉ 7 ngày; quản trị viên có thể xét khiếu nại hoặc thu hồi. Khôi phục khóa cũ tại **Tài khoản** chỉ xử lý `profiles.suspended`.
- **Nhật ký:** kiểm tra người thực hiện, đối tượng, thời điểm và lý do. Người bị đình chỉ vẫn vào được **Tài khoản** của họ để xem hồ sơ và khiếu nại.

**Quản lý tài khoản** mặc định mở danh sách Người dùng. Tìm theo tên hiển thị hoặc mã tài khoản đầy đủ, rồi chọn **Xem hồ sơ** để xem chế tài gần đây. **Xem chế tài và khiếu nại** lọc các quyết định theo tài khoản đó. Chọn **Quản trị viên** hoặc **Tất cả vai trò** để tìm trong các nhóm khác. Mục này không cấp hoặc thu hồi quyền.

Quản trị viên xem được mốc lịch hẹn, sự kiện bàn giao và giải trình của hồ sơ. Bằng chứng sở hữu gốc, tin nhắn, địa chỉ chính xác và link Google Maps chỉ dành cho hai bên. Admin không duyệt yêu cầu nhận đồ hoặc xác nhận đã giao thay hai bên.

Cờ `LOSTLINK_LOCAL_ANDROID=1` chỉ bật HTTP cho APK demo local/emulator. Build endpoint HTTPS không đặt cờ này; mặc định cleartext bị chặn. Ứng dụng ảnh không yêu cầu quyền microphone/overlay.

## Cập nhật xác nhận đã giao (2026-12-03, T004)

Giữ dữ liệu local, chạy `npx supabase migration up --local` để áp dụng migrations 011–013; không reset. Migration 013 thay luồng mã bằng `complete_handover`: chỉ người giao, yêu cầu được duyệt và có lịch đã đồng ý, không tranh chấp đang mở, mới được xác nhận. Xác nhận hoàn tất ngay, đóng cả tin mất/nhặt và gửi thông báo hướng dẫn báo chưa nhận được đồ. Người nhận không cần mã hoặc bấm đồng ý. Các API tạo/nhập mã và báo đã giao chưa xác thực cũ ngừng hoạt động; client cũ cần tải lại trang. Dữ liệu giao trả đã hoàn tất và sự kiện lịch sử được giữ nguyên. Báo cáo sau hoàn tất không tự mở lại đồ hoặc áp dụng chế tài.

## Kết nối từ tin mất (2026-12-13)

Migration `202612130015_lost_report_connections.sql` bổ sung kết nối hai chiều; áp dụng bằng `npx supabase migration up --local`, giữ nguyên dữ liệu và tài khoản. Người nhặt mở tin mất của người khác, nhập **Thông tin đồ nhặt được (riêng tư)** rồi bấm **Tôi nhặt được đồ này**. Người đăng tin mất chấp thuận để mở chat, đối chiếu thông tin sở hữu và hẹn gặp. Không bắt buộc người nhặt đăng một tin mới.

Người đăng tin vẫn là người duyệt kết nối, nhưng quyền **Xác nhận đã giao đồ** thuộc người giữ đồ: tác giả tin FOUND hoặc người phản hồi tin LOST. Thông báo chưa nhận đồ gửi đúng người nhận; báo cáo và chế tài giữ nguyên quy trình xét duyệt. Một tin mất chỉ tham gia một kết nối đã duyệt, dù nó là tin gốc hay được liên kết từ một tin nhặt.

Kiểm thử thay đổi này trên Supabase tạm riêng (`project_id=lostlink-connection-test`, API 57321, DB 57322), không dùng dữ liệu giữ lại ở 56321. `LOSTLINK_TEST_ENV` trỏ đến tệp cấu hình riêng cho bộ kiểm thử PostgreSQL. Ngoài CI, bộ `tests/e2e/connections.spec.ts` chỉ chạy khi `RUN_LOSTLINK_CONNECTION_E2E=1` và `LOSTLINK_TEST_WEB_URL=http://localhost:8082`; nó yêu cầu web dùng Supabase tạm và tệp trạng thái CLI riêng `artifacts/lost-connection-test/status.json` (quyền 0600). GitHub Actions chạy bộ này bằng Supabase local tạm của runner (không dùng dự án Cloud) và giữ ảnh/trace khi rớt. Bộ này kiểm tra cả LOST/FOUND: gửi, duyệt, chat hai chiều, lịch hẹn, quyền giao/nhận, báo chưa nhận và bảo mật người ngoài.

## Ghim Google Maps trong lịch hẹn (2026-12-13)

Áp dụng migration `202612130016_meeting_google_maps.sql` bằng `npx supabase migration up --local`, không reset dữ liệu. Lịch cũ và client chưa gửi trường `p_maps_url` vẫn hoạt động. Liên kết được lưu trong `meetings.maps_url`, dùng cùng quyền riêng tư của lịch hẹn; chỉ hai bên trong kết nối xem được.

Trong chat, mở lịch hẹn, nhập địa chỉ rồi dán liên kết từ **Google Maps → chọn địa điểm/thả ghim → Chia sẻ → Sao chép liên kết**. Ô liên kết là tùy chọn. Nút **Mở Google Maps chọn địa điểm** mở tìm kiếm bên ngoài; người dùng sao chép liên kết rồi quay lại LostLink. Sau khi gửi, hai bên bấm **Xem ghim trên Google Maps** để mở vị trí và chọn chỉ đường trên Google Maps. Khi đổi lịch, liên kết cũ được điền lại để sửa hoặc xóa. Nếu chỉ nhập địa chỉ, nút tìm kiếm mở Google Maps theo nội dung địa chỉ; kết quả chưa phải ghim đã xác minh.

Không cần khóa API, không có bản đồ nhúng, không tự lấy GPS hay theo dõi vị trí. Chỉ chấp nhận HTTPS của `maps.app.goo.gl`, `goo.gl/maps`, `google.com/maps`, `maps.google.com` (kèm tên miền `.com.vn`). Hệ thống kiểm tra định dạng, không xác minh nội dung hoặc sự tồn tại của địa điểm. Bộ `supabase/tests/test_meeting_maps.py` kiểm tra quyền, retry, đổi lịch, tương thích lịch cũ và từ chối liên kết không hợp lệ trên DB tạm. Bộ E2E kết nối kiểm tra cả lịch có ghim và chỉ có địa chỉ; đích mở Google được chặn bằng trang thử để không phụ thuộc mạng Google.

## Đề xuất chia sẻ liên lạc trong chat

Sau khi yêu cầu được duyệt, bấm **Liên lạc** cạnh **Lịch hẹn** và nhập số điện thoại hoặc email của mình. Đề xuất xuất hiện trong luồng tin nhắn. Người nhận có thể **Đồng ý xem** hoặc **Từ chối đề xuất** mà không phải cung cấp thông tin của họ. Người gửi có thể thu hồi đề xuất đang chờ hoặc đang chia sẻ; số điện thoại/email biến mất khỏi chat nhưng ứng dụng không thể xóa bản sao mà người nhận đã lưu bên ngoài.

Triển khai migration `202612130019_chat_contact_proposals.sql` trước khi phát hành ứng dụng. Migration giữ nguyên lịch hẹn và tin nhắn hiện có. Chỉ hai bên xem được đề xuất; Realtime và thông báo không chứa số điện thoại/email. Giá trị được xóa khi thu hồi, từ chối hoặc khi yêu cầu rời trạng thái đã chấp thuận. Kiểm tra quyền bằng `supabase/tests/test_chat_contact.py` và luồng hai tài khoản bằng `tests/e2e/connections.spec.ts` trên Supabase tạm.
