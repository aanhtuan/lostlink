# LostLink

LostLink là ứng dụng đăng tin và tìm đồ thất lạc trên Web, Android và iOS. Người mất và người nhặt có thể gửi yêu cầu nhận đồ, đối chiếu bằng chứng, nhắn tin và hẹn giao trả.

## Tính năng

### Người dùng

- Đăng ký, xác thực email và đặt lại mật khẩu.
- Đăng, sửa, lưu trữ tin mất hoặc nhặt được. Mỗi tin có tối đa ba ảnh. Có thể che mã QR, số giấy tờ hoặc email trước khi đăng.
- Tìm tin theo từ khóa, bộ lọc, ảnh hoặc mô tả. Ở Đà Nẵng, có thể tìm theo những nơi đã ghé.
- Gửi yêu cầu nhận đồ từ tin nhặt hoặc báo cho người đăng tin mất. Sau khi yêu cầu được duyệt, hai bên có thể nhắn tin, hẹn gặp và chia sẻ số điện thoại hoặc email nếu người nhận đồng ý.
- Người giao xác nhận sau khi đưa đồ. Nếu chưa nhận được đồ, người nhận có thể báo lại từ mục **Thông báo**.

### Quản trị viên (Web)

- Xem tin đăng và hồ sơ chờ xử lý. Khi ẩn hoặc hiện lại tin, quản trị viên phải ghi lý do.
- Xử lý báo cáo, tranh chấp và khiếu nại. Các quyết định được lưu trong nhật ký.
- Bằng chứng sở hữu, tin nhắn và địa điểm hẹn chính xác chỉ dành cho hai bên giao nhận.

## Công nghệ sử dụng

| Phần                            | Công nghệ                                                                   |
| ------------------------------- | --------------------------------------------------------------------------- |
| Ứng dụng                        | Expo SDK 58, Expo Router, React Native, TypeScript                          |
| Backend                         | Python 3.12, FastAPI, Uvicorn                                               |
| Cơ sở dữ liệu, đăng nhập và ảnh | Supabase, PostgreSQL, Storage, Realtime; chạy bằng Docker khi thử trên máy  |
| Tìm theo ảnh và mô tả           | [SigLIP2](https://huggingface.co/google/siglip2-base-patch16-224), pgvector |
| Tách lời kể                     | Qwen 2.5 1.5B, cấu hình tùy chọn                                            |
| Bản đồ và tính tuyến            | OpenStreetMap, Leaflet, Photon, Valhalla, PostGIS                           |
| Kiểm thử                        | Playwright, pytest                                                          |

## Dùng thử bằng Expo Go

Cài [Expo Go tương thích SDK 58](https://expo.dev/go). Trên Android, quét mã trong Expo Go. Trên iOS, quét bằng Camera rồi chọn mở trong Expo Go.

|                                         Android                                          |                                       iOS                                        |
| :--------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------: |
| <img src="docs/assets/expo-go-android.png" width="200" alt="Mã QR LostLink cho Android"> | <img src="docs/assets/expo-go-ios.png" width="200" alt="Mã QR LostLink cho iOS"> |

QR mở [bản demo trên Expo](https://expo.dev/accounts/atuna132/projects/lostlink-demo/updates/91722ed4-5d80-4fe5-bed3-017168e9e1d6) với dữ liệu mẫu. Để thử đăng nhập, chat và tìm kiếm với cơ sở dữ liệu của bạn, chạy theo các bước dưới đây.

## Cài đặt và chạy trên máy

Cần Git, Node.js 22 trở lên, npm, Docker đang chạy, Python 3.12 và [uv](https://docs.astral.sh/uv/getting-started/installation/).

### 1. Chạy Supabase bằng Docker

```bash
git clone https://github.com/aanhtuan/lostlink.git
cd lostlink
npm ci
npm run db:start
```

`npm run db:start` dùng Supabase CLI để chạy các container. API Supabase ở cổng `56321`, PostgreSQL ở `56322`. Mở [hộp thư thử](http://127.0.0.1:56324) để xem email xác thực hoặc đặt lại mật khẩu.

Với bộ cài mới, chạy:

```bash
python3 scripts/configure_local.py
uv sync --project services/ai --locked
uv run --project services/ai python scripts/seed_demo.py
```

Tài khoản thử nằm trong `artifacts/local-demo.json`. Nếu đã có cấu hình, giữ lại các tệp `.env`: `configure_local.py` sẽ ghi đè hai tệp này. Xem mẫu [cấu hình ứng dụng](apps/mobile/.env.example) và [cấu hình backend](services/ai/.env.example). Mật khẩu cơ sở dữ liệu và khóa service role chỉ dùng ở backend.

Mở PostgreSQL trong container khi cần xem bảng:

```bash
docker exec -it -u postgres supabase_db_lostlink psql -d postgres
```

Gõ `\dt public.*` để xem bảng và `\q` để thoát.

### 2. Chạy backend

Từ thư mục gốc, mở terminal riêng:

```bash
cd services/ai
WORKER_ENABLED=true uv run uvicorn lostlink_ai.main:app --host 127.0.0.1 --port 8008 --no-access-log
```

Kiểm tra tại [127.0.0.1:8008/health](http://127.0.0.1:8008/health).

Nếu đã chạy Qwen 2.5 1.5B trong Docker ở cổng `11439`, thêm vào `services/ai/.env` rồi khởi động lại backend:

```dotenv
JOURNEY_LLM_URL=http://127.0.0.1:11439/v1/chat/completions
JOURNEY_LLM_MODEL=qwen2.5-1.5b-instruct
JOURNEY_LLM_API_KEY=
```

Nếu dùng máy chủ khác, đổi URL và tên model. Máy chủ cần hỗ trợ OpenAI Chat Completions và trả JSON; điền khóa nếu máy chủ yêu cầu. Khi Qwen chưa bật, LostLink vẫn tách lời kể bằng từ khóa hoặc cho nhập tay. Xem [cách cấu hình và dữ liệu gửi đến máy chủ model](docs/journey-search.md).

### 3. Chạy ứng dụng

Từ thư mục gốc:

```bash
npm run web -w apps/mobile -- --port 8081
```

Mở [localhost:8081](http://localhost:8081) và đăng nhập bằng tài khoản thử.

Để chạy trên điện thoại, kết nối điện thoại và máy tính vào cùng Wi-Fi. Trong `apps/mobile/.env`, đổi `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_API_URL` sang IP LAN của máy tính và giữ các cổng tương ứng. Chạy lại backend với `--host 0.0.0.0`, rồi chạy `npm run start -w apps/mobile -- --lan` và quét mã trong terminal. Xem thêm [hướng dẫn Expo Go, APK và kiểm thử](docs/runbook.md).

## Thử API bằng Swagger hoặc Postman

- Swagger: mở [127.0.0.1:8008/docs](http://127.0.0.1:8008/docs) khi backend đang chạy.
- Postman: chọn **Import** và nhập `http://127.0.0.1:8008/openapi.json`. Thử `GET /health` trước. Với API cần đăng nhập, chọn **Bearer Token** và nhập access token của tài khoản thử.
- [Tài liệu API và Supabase RPC](specs/001-lostlink-mvp/contracts/api.md).

## Hướng dẫn sử dụng

### Đăng tin và giao trả

1. Chọn **Đăng tin mới**, rồi chọn **Tôi mất đồ** hoặc **Tôi nhặt được**. Với tin nhặt, thêm **Ghim vị trí** nếu biết chỗ nhặt.
2. Dùng hai tài khoản thử: một bên gửi yêu cầu, bên đăng tin kiểm tra thông tin riêng và duyệt. Hai bên đối chiếu bằng chứng rồi hẹn gặp trong chat.
3. Sau khi giao đồ, người giao bấm **Xác nhận đã giao đồ**. Người nhận có thể báo lại trong **Thông báo** nếu chưa nhận được.

### Tìm khi không nhớ đường

Vào **Khám phá → Tìm theo hành trình**. Bấm **Tách lời kể**, kiểm tra lại món đồ, mốc và ngày, rồi tìm. Bỏ qua bước tách lời kể nếu muốn nhập tay.

| Bạn nhớ gì?             | Cách tìm                                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Một mốc, ví dụ Cầu Rồng | Quét từ mốc: **300 m → 500 m → 1 km**.                                                                                                 |
| Hai hoặc ba mốc         | Trên Web, bấm **Vẽ tuyến đường**. Dò quanh tuyến: **150 m → 300 m → 1 km**. Bật **Không nhớ rõ đường đã đi** nếu bản đồ có tuyến khác. |

Tin có ghim vẫn được tìm thấy nếu nằm trong phạm vi, dù người nhặt ghi tên đường khác. Tin chưa có ghim nằm trong nhóm riêng.

**Ảnh chụp khi thử trên web 375 px:** hai trường hợp dưới đây dùng Qwen và tin mẫu; bài dò tuyến phụ dùng các tuyến cố định. Quét quanh mốc và mức 1 km được thử trên bản local, chưa có trong bản mở bằng QR.

|                                               Quét quanh Cầu Rồng                                                |                                                    Dò theo tuyến phụ                                                    |
| :--------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/journey-landmark-1km.png" width="280" alt="Kết quả quét quanh Cầu Rồng trên màn hình nhỏ"> | <img src="docs/assets/journey-alternate-1km.png" width="280" alt="Tin sạc dự phòng trong phạm vi 1 km quanh tuyến phụ"> |
|                            Từ 500 m lên 1 km thì thấy thêm tin tai nghe bên kia cầu.                             |                  Dò thêm tuyến thì thấy tin gần Xô Viết Nghệ Tĩnh; mở lên 1 km thì thấy thêm một tin.                   |

Xem [hướng dẫn tìm theo hành trình](docs/journey-search.md), [kịch bản demo](docs/demo-script.md) và [kết quả kiểm thử](docs/verification.md).
