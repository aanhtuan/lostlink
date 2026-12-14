# LostLink

**Ứng dụng tìm và giao trả đồ thất lạc có AI hỗ trợ, dùng trên Web, Android và iOS qua Expo Go.**

LostLink giúp người mất và người nhặt tìm được tin phù hợp, xác minh bằng chứng riêng và hẹn giao trả. Giao diện dùng tiếng Việt. AI gợi ý tin và hỗ trợ điền bản nháp; việc xác minh quyền sở hữu do hai bên thực hiện.

## Quét QR để mở LostLink trong Expo Go

Cài [Expo Go tương thích SDK 58](https://expo.dev/go). Trên **Android**, mở Expo Go và chọn quét QR. Trên **iOS**, dùng Camera để quét, rồi chọn mở trong Expo Go.

|                                              Android                                              |                                            iOS                                            |
| :-----------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------: |
| <img src="docs/assets/expo-go-android.png" width="200" alt="Mã QR mở LostLink Demo trên Android"> | <img src="docs/assets/expo-go-ios.png" width="200" alt="Mã QR mở LostLink Demo trên iOS"> |

Hai mã trên mở bản demo giao diện với dữ liệu mô phỏng. Để thử tài khoản, chat và AI có kết nối Supabase chạy bằng Docker, dùng [hướng dẫn chạy local](#cài-đặt-và-chạy-local). Kết quả quét 1 km bên dưới đến từ bản thử local riêng.

[Xem bản phát hành demo trên Expo](https://expo.dev/accounts/atuna132/projects/lostlink-demo/updates/91722ed4-5d80-4fe5-bed3-017168e9e1d6)

## Tính năng

### Người dùng

- **Tài khoản:** đăng ký bằng email, xác thực email, đăng nhập và đặt lại mật khẩu.
- **Đăng và tìm tin:** đăng, sửa hoặc lưu trữ tin mất/nhặt; đính kèm tối đa ba ảnh. Tìm theo từ khóa, bộ lọc, ảnh hoặc mô tả. AI có thể gợi ý tối đa năm tin đối ứng. Khi AI chưa sẵn sàng, vẫn có thể đăng tin và tìm theo từ khóa.
- **Ảnh an toàn hơn:** xem gợi ý vùng nhạy cảm để che QR hoặc chữ có dạng số giấy tờ, mã sinh viên hay email; kiểm tra ảnh đã che trước khi đăng. Xem [hướng dẫn che ảnh](docs/photo-privacy.md).
- **Tìm theo hành trình tại Đà Nẵng:** đăng nhập để tìm tin nhặt theo các điểm đã ghé. Bản Web có thể vẽ và dò tin dọc tuyến chính hoặc tuyến thay thế; trên điện thoại vẫn tìm được theo khu vực. Xem [hướng dẫn hành trình](docs/journey-search.md).
- **Kết nối và giao trả:** người mất gửi yêu cầu từ tin nhặt; người nhặt cũng có thể phản hồi từ tin mất. Sau khi người đăng tin duyệt, hai bên chat riêng, hẹn gặp, thêm ghim Google Maps nếu cần và đề xuất chia sẻ số điện thoại hoặc email nếu người nhận đồng ý. Sau khi giao đồ theo lịch đã được đồng ý, người giao xác nhận hoàn tất. Người nhận có thể báo chưa nhận được đồ từ thông báo trong app.

### Quản trị viên (Web)

- Theo dõi tin đăng và hồ sơ chờ xử lý; ẩn hoặc hiện lại tin có lý do.
- Xét báo cáo và tranh chấp, tiếp nhận giải trình, ghi căn cứ trước khi áp dụng chế tài, xử lý khiếu nại và tra cứu nhật ký.
- Xem hồ sơ thuộc phạm vi xử lý. Bằng chứng sở hữu gốc, tin nhắn, thông tin liên lạc riêng và địa điểm hẹn chính xác chỉ dành cho hai bên. Quản trị viên không xác nhận giao đồ thay người dùng.

LostLink có hai vai trò tài khoản: **Người dùng** và **Quản trị viên**. Người mất và người nhặt là hai bên của một lượt giao trả; cùng một tài khoản có thể đăng cả hai loại tin.

## Tìm tin nhặt được khi không nhớ đường

Mở **Khám phá → Tìm theo hành trình**. Kể lại các nơi bạn nhớ đã ghé, bấm **Tách lời kể**, rồi kiểm tra món đồ, mốc và ngày trước khi tìm. Bạn cũng có thể điền tay. Tính năng hành trình hiện tìm tin **nhặt được** tại Đà Nẵng.

| Bạn nhớ gì?                  | Cách tìm trên bản thử local                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Một địa điểm, ví dụ Cầu Rồng | **Xác định mốc**, rồi quét **300 m**. Có thể mở rộng lên **500 m** rồi **1 km** từ mốc.                                                                                                           |
| Hai hoặc ba điểm đã đi qua   | Trên Web, chọn **Vẽ tuyến đường**. Bắt đầu ở **150 m** tính từ tuyến, rồi mở rộng lên **300 m** hoặc **1 km**. Nếu bản đồ trả về tuyến khác, bật **Không nhớ rõ đường đã đi** để dò các tuyến đó. |

Với tin nhặt được, **Ghim vị trí** giúp LostLink tính theo khoảng cách. Vì vậy, tin ở một đường khác tên vẫn có thể xuất hiện nếu ghim nằm trong phạm vi. Tin chưa có ghim dùng tên khu vực và hiển thị riêng. Tin gần nhiều tuyến chỉ xuất hiện một lần.

**Bằng chứng thử trên web ở chiều rộng 375 px** — Qwen chạy thật, tài khoản và tin đều là dữ liệu thử. Bài dò tuyến phụ dùng hình dạng tuyến cố định để đối chiếu kết quả.

|                                                                      Quét quanh Cầu Rồng                                                                      |                                                                       Dò tuyến phụ                                                                       |
| :-----------------------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/journey-landmark-1km.png" width="280" alt="Kết quả quét quanh Cầu Rồng, có tin ở đường khác và tin chưa có ghim ở nhóm Có thể gần đây"> | <img src="docs/assets/journey-alternate-1km.png" width="280" alt="Kết quả có tin sạc dự phòng chỉ xuất hiện sau khi mở rộng phạm vi tuyến phụ lên 1 km"> |
|                      Tin tai nghe ở đường khác chỉ xuất hiện khi mở từ 500 m lên 1 km. Tin ngoài 1 km, khác ngày và tin báo mất bị loại.                      |           Nhớ Duy Tân và Nguyễn Hữu Thọ nhưng quên đường rẽ. Dò tuyến phụ tìm được tin ở Xô Viết Nghệ Tĩnh; mở rộng tới 1 km tìm thêm một tin.           |

Qwen có thể nhầm một nơi chỉ _định ghé_ thành nơi đã ghé, nên hãy giữ bước kiểm tra mốc. Phạm vi 1 km và quét quanh mốc ở đây là kết quả từ **bản thử local**; cần bản mã có hỗ trợ và migration tương ứng để chạy các mức này. QR Expo Go phía trên vẫn dành cho bản demo giao diện. Xem [hướng dẫn hành trình](docs/journey-search.md).

## Công nghệ

| Thành phần                | Công nghệ và vai trò                                                                                                        |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Frontend                  | Expo SDK 58, Expo Router, React Native, React Native Web, TypeScript                                                        |
| Backend                   | Python 3.12, FastAPI, Uvicorn; API xử lý ảnh, tìm kiếm và hành trình                                                        |
| Cơ sở dữ liệu và xác thực | Supabase Auth, PostgreSQL, Row Level Security (RLS), Storage riêng, Realtime; môi trường local chạy trong Docker            |
| AI và tìm kiếm            | [SigLIP2 pretrained](https://huggingface.co/google/siglip2-base-patch16-224) chạy trên CPU, pgvector, worker xử lý hàng đợi |
| Tuyến đường trên Web      | Leaflet, dữ liệu bản đồ OpenStreetMap, Photon tìm tọa độ, Valhalla tính tuyến                                               |
| Kiểm thử                  | Playwright cho luồng trên Web, pytest cho API và tích hợp Supabase                                                          |

## Cài đặt và chạy local

Cần **Git, Node.js 22+, npm, Docker Engine hoặc Docker Desktop đang chạy, Python 3.12 và [uv](https://docs.astral.sh/uv/getting-started/installation/)**. Nếu đã tải repo, bắt đầu từ `npm ci` trong thư mục gốc.

### 1. Chạy Supabase bằng Docker

```bash
git clone https://github.com/aanhtuan/lostlink.git
cd lostlink
npm ci
npm run db:start
```

Lệnh `npm run db:start` gọi Supabase CLI để tạo và chạy các container Docker cho dự án `lostlink`, theo cấu hình trong [`supabase/config.toml`](supabase/config.toml). Nếu các container đã chạy, dùng lại stack đó.

| Dịch vụ local                                | Địa chỉ                                            |
| -------------------------------------------- | -------------------------------------------------- |
| API Supabase (Auth, Storage, Realtime)       | `http://127.0.0.1:56321`                           |
| PostgreSQL                                   | `127.0.0.1:56322`                                  |
| Hộp thư thử cho xác thực và đặt lại mật khẩu | [`http://127.0.0.1:56324`](http://127.0.0.1:56324) |

Kiểm tra container cơ sở dữ liệu và mở PostgreSQL ngay trong Docker:

```bash
docker ps --filter 'name=^/supabase_db_lostlink$'
docker exec -it -u postgres supabase_db_lostlink psql -d postgres
```

Trong `psql`, dùng `\dt public.*` để xem danh sách bảng và `\q` để thoát. Nếu dùng DBeaver hoặc công cụ tương tự trên máy, lấy tên người dùng, mật khẩu và tên cơ sở dữ liệu từ **Database URL** trong kết quả `npx supabase status`. Thông tin PostgreSQL tách biệt với tài khoản đăng nhập LostLink.

Với stack local mới, sinh cấu hình và tài khoản demo từ thư mục gốc:

```bash
python3 scripts/configure_local.py
uv sync --project services/ai --locked
uv run --project services/ai python scripts/seed_demo.py
```

Script tạo `apps/mobile/.env`, `services/ai/.env` và ghi bốn tài khoản demo vào `artifacts/local-demo.json`. Hai tệp `.env` và tệp tài khoản demo chỉ dùng trên máy của bạn và được Git bỏ qua. Nếu đã có cấu hình local, xem lại trước khi chạy script vì script ghi đè hai tệp `.env`.

### 2. Cấu hình môi trường

Thiết lập local ở trên tự điền các biến cần thiết. Nếu trỏ vào môi trường khác, dùng các tệp mẫu sau:

| Tệp mẫu                              | Biến chính                                                                                                                                                                                                                             |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Frontend](apps/mobile/.env.example) | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_URL`. Frontend chỉ dùng khóa publishable/anon.                                                                                                           |
| [Backend](services/ai/.env.example)  | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `WORKER_DATABASE_ROLE`, `WORKER_STORAGE_TOKEN`, `API_URL` và `ALLOWED_ORIGINS`. Khóa service role, mật khẩu DB và token worker chỉ đặt trên máy chủ. |

Xem [hướng dẫn chạy chi tiết](docs/runbook.md) để biết cách áp dụng migration cho stack đang có dữ liệu và đặt URL callback xác thực. Thiết lập máy chủ riêng và HTTPS nằm trong [hướng dẫn triển khai](docs/deployment.md).

#### LLM cho Tìm theo hành trình (tùy chọn)

LLM gợi ý tên món đồ và tối đa ba điểm đã ghé từ lời kể. SigLIP2 vẫn xử lý tìm theo ảnh/văn bản và gợi ý tin liên quan mà không cần cấu hình LLM.

Sau bước tạo cấu hình local, thêm các dòng sau vào **`services/ai/.env`**. Ví dụ dưới đây dùng **Qwen 2.5 1.5B**, với máy chủ model chạy trong Docker trên cổng `11439` và FastAPI chạy trên cùng máy:

```dotenv
JOURNEY_LLM_URL=http://127.0.0.1:11439/v1/chat/completions
JOURNEY_LLM_MODEL=qwen2.5-1.5b-instruct
JOURNEY_LLM_API_KEY=
```

Hãy bật máy chủ model trước khi thử; `npm run db:start` chỉ chạy Supabase. Có thể thay URL và tên model của nhà cung cấp khác. Endpoint phải tương thích OpenAI Chat Completions và hỗ trợ phản hồi JSON (`response_format: json_object`). Điền `JOURNEY_LLM_API_KEY` nếu endpoint yêu cầu khóa; giữ khóa ở backend. Nếu FastAPI chạy trong Docker, dùng URL truy cập được từ container.

Khởi động lại FastAPI, vào **Khám phá → Tìm theo hành trình → Tách lời kể** để thử. Phản hồi của `POST /journey/interpret` có `source: "llm"` khi hệ thống dùng được gợi ý từ model. Khi thiếu URL hoặc model, hoặc nhà cung cấp lỗi, hệ thống vẫn tách lời kể bằng quy tắc (`source: "rules"`). Xem [hướng dẫn hành trình và dữ liệu gửi đến nhà cung cấp](docs/journey-search.md). Qwen chỉ điền gợi ý từ lời kể; cơ sở dữ liệu dùng tọa độ để lọc phạm vi tìm kiếm.

### 3. Chạy backend

Mở terminal riêng từ thư mục gốc:

```bash
cd services/ai
WORKER_ENABLED=true uv run uvicorn lostlink_ai.main:app --host 127.0.0.1 --port 8008 --no-access-log
```

Mở [trạng thái API](http://127.0.0.1:8008/health) để kiểm tra dịch vụ đã chạy. Lần đầu dùng AI có thể cần tải trọng số mô hình. Để nhận gợi ý vùng chữ nhạy cảm khi chạy API trực tiếp, cài Tesseract với dữ liệu tiếng Việt và tiếng Anh; xem [cấu hình OCR](docs/photo-privacy.md).

### 4. Chạy frontend Web

Trong terminal khác, từ thư mục gốc:

```bash
npm run web -w apps/mobile -- --port 8081
```

Mở [LostLink Web](http://localhost:8081) và đăng nhập bằng một tài khoản demo. Tài khoản quản trị dùng cùng màn hình đăng nhập; sau khi xác thực trên Web, ứng dụng mở trang quản trị.

## Chạy Expo Go từ máy của bạn

1. Cài [Expo Go](https://expo.dev/go) tương thích với **Expo SDK 58**. Kết nối điện thoại và máy chạy LostLink vào cùng mạng.
2. Trong `apps/mobile/.env`, đặt `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_API_URL` theo IP LAN của máy, ví dụ `http://192.168.1.10:56321` và `http://192.168.1.10:8008`. Trên điện thoại, `localhost` chỉ chính điện thoại.
3. Chạy lại lệnh backend ở trên với `--host 0.0.0.0`. Từ thư mục gốc, chạy `npm run start -w apps/mobile -- --lan` để hiện QR của phiên.
4. **Android:** mở Expo Go và quét QR trong terminal. **iOS:** quét cùng QR bằng Camera rồi mở trong Expo Go.

Mã QR trong terminal mở ứng dụng kết nối với Supabase Docker qua mạng LAN. Để tạo APK Android thử nghiệm hoặc cấu hình callback cho Expo Go, xem [hướng dẫn chạy chi tiết](docs/runbook.md).

## Hướng dẫn sử dụng

1. Mở **Khám phá** để tìm tin hoặc bấm **Đăng tin mới** rồi chọn **Tôi mất đồ** / **Tôi nhặt được**. Điền thông tin, chọn ảnh nếu có và kiểm tra nội dung trước khi đăng.
2. Dùng hai tài khoản demo ở hai phiên trình duyệt riêng. Từ tin nhặt, người mất gửi yêu cầu kèm dấu hiệu nhận biết riêng. Từ tin mất, người nhặt bấm **Tôi nhặt được đồ này** để gửi thông tin cho người đăng.
3. Người đăng duyệt yêu cầu trong **Yêu cầu**. Hai bên đối chiếu bằng chứng, chat và thống nhất lịch hẹn. Sau khi thực sự giao đồ, người giao bấm **Xác nhận đã giao đồ** để hoàn tất, không cần mã hay xác nhận lại từ người nhận. Người nhận kiểm tra **Thông báo** và có thể báo chưa nhận được đồ nếu cần.
4. Để thử vai trò quản trị, đăng nhập tài khoản admin trên Web, mở hồ sơ từ mục **Việc cần xử lý** và đối chiếu kết quả trong **Nhật ký**. Dùng tài khoản ngoài cuộc để kiểm tra rằng họ không xem được nội dung trao đổi riêng.

Xem [kịch bản demo đầy đủ](docs/demo-script.md) để trình diễn bằng dữ liệu thử hoặc [hướng dẫn kiểm thử tự động](docs/runbook.md#kiểm-tra).

## Tài liệu API và Postman

- **Swagger UI:** mở [`/docs`](http://127.0.0.1:8008/docs) khi FastAPI đang chạy.
- **Postman:** chọn **Import**, dán URL OpenAPI `http://127.0.0.1:8008/openapi.json`. Dùng `http://127.0.0.1:8008` làm URL gốc và thử `GET /health` trước. Với endpoint yêu cầu đăng nhập, chọn **Bearer Token** và dùng access token của tài khoản thử Supabase.
- [Hợp đồng API và Supabase RPC](specs/001-lostlink-mvp/contracts/api.md) · [Hợp đồng bàn giao và xử lý tranh chấp](specs/007-handover-accountability/contracts/api.md).

## Cấu trúc và kiểm chứng

| Đường dẫn                                  | Nội dung                                                   |
| ------------------------------------------ | ---------------------------------------------------------- |
| [`apps/mobile/`](apps/mobile/)             | Ứng dụng Expo dùng chung cho Web và điện thoại             |
| [`services/ai/`](services/ai/)             | FastAPI, xử lý ảnh, tìm kiếm và worker                     |
| [`supabase/`](supabase/)                   | Migration, phân quyền, giao dịch và kiểm thử cơ sở dữ liệu |
| [`specs/`](specs/) · [`docs/`](docs/)      | Đặc tả, hướng dẫn vận hành và bằng chứng kiểm chứng        |
| [`.github/workflows/`](.github/workflows/) | Kiểm tra tự động trên GitHub Actions                       |

Tham khảo [đặc tả MVP](specs/001-lostlink-mvp/spec.md), [thiết kế dữ liệu](specs/001-lostlink-mvp/data-model.md), [thiết kế giao diện](apps/mobile/DESIGN.md), [kết quả kiểm thử](docs/verification.md), [đánh giá AI](docs/ai-evaluation.md) và [phép đo CPU](docs/cpu-benchmark.json). Dự án theo [quy ước Spec Kit](.specify/memory/constitution.md).

Repo hướng dẫn chạy và kiểm thử local. Bằng chứng local chưa xác nhận môi trường HTTPS công khai, kiểm thử trên thiết bị thật hay chất lượng AI trên bộ dữ liệu thực. APK và video thử được tạo local theo [hướng dẫn chạy](docs/runbook.md) và [kịch bản demo](docs/demo-script.md).
