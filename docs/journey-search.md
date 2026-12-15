# Tìm theo hành trình

Từ Khám phá, chọn **Tìm theo hành trình**. Ví dụ: “Hôm qua sáng mình ghé quán cà phê ở Duy Tân, rồi tới trường VKU. Đến trưa mới biết mất tai nghe.” Sửa tên đồ, các điểm đã ghé và ngày/giờ nếu cần, rồi bấm **Tìm đồ nhặt được**.

- Tìm tối đa ba điểm cùng lúc. Điểm trống tìm trong toàn Đà Nẵng; ngày trống không lọc thời gian. Nếu nhớ buổi nhưng không nhớ ngày, ứng dụng gợi ý khung giờ; chỉ dùng khung giờ để lọc khi bạn nhập ngày.
- Kết quả theo từng khu vực, chỉ gồm tin **nhặt được** còn mở, nhìn thấy với tài khoản tìm và có tên thành phố Đà Nẵng ở cuối ô khu vực, ví dụ `Duy Tân, Đà Nẵng`. Tin cũ chỉ ghi tên đường hoặc phường cần bổ sung thành phố nếu thuộc Đà Nẵng trước khi kết quả hành trình có thể tìm thấy. Tên đồ là từ khóa trong tiêu đề/mô tả, không phải nhận dạng hình ảnh. Điểm ghé so khớp văn bản trong khu vực của tin. Khi không có kết quả, có thể tự sửa tên khu vực hoặc mở rộng giờ tìm, kể cả sau giờ phát hiện mất đồ.
- Lời kể không được ghi thành tin hoặc lưu vào cơ sở dữ liệu. Không cần GPS. Không nhập địa chỉ riêng hay chi tiết dùng để chứng minh quyền sở hữu.

Backend mặc định tách câu bằng quy tắc tiếng Việt. Muốn dùng LLM, đặt `JOURNEY_LLM_URL` (endpoint OpenAI-compatible `/v1/chat/completions` hỗ trợ JSON), `JOURNEY_LLM_MODEL` và, nếu cần, `JOURNEY_LLM_API_KEY` **chỉ trong môi trường máy chủ**. Chọn nhà cung cấp có chính sách phù hợp hoặc dùng model nội bộ. Khi được bật, backend gửi lời kể sau khi lọc các mẫu liên hệ phổ biến; bộ lọc không nhận ra mọi thông tin riêng. AI chỉ đề xuất cụm từ đã xuất hiện trong lời kể. Khi nhà cung cấp lỗi hoặc không được cấu hình, quy tắc và điền tay vẫn hoạt động.

Ví dụ khi máy chủ Qwen chạy trong Docker và API LostLink chạy trên cùng máy, đặt trong `services/ai/.env` rồi khởi động lại API:

```dotenv
JOURNEY_LLM_URL=http://127.0.0.1:11439/v1/chat/completions
JOURNEY_LLM_MODEL=qwen2.5-1.5b-instruct
JOURNEY_LLM_API_KEY=
```

Kiểm tra tên model trên máy chủ trước khi dùng. Qwen điền bản nháp từ lời kể; sau khi bạn kiểm tra các mốc, dịch vụ bản đồ xác định tọa độ và Supabase lọc tin theo khoảng cách. Ở bước tìm, quét quanh mốc và dò theo tuyến đều dùng cùng kết quả xác nhận dù bạn dùng Qwen, tách từ khóa hay điền tay.

Cần áp dụng hai migration `202612130020_journey_search.sql` và `202612130021_journey_authenticated_only.sql` trên môi trường mục tiêu. Bộ lọc chỉ dành cho tài khoản đã đăng nhập.

## Quét quanh một mốc

Khi chỉ nhớ một địa điểm, giữ một mốc như **Cầu Rồng**, chọn **Xác định mốc** và kiểm tra vị trí gợi ý. Bấm **Quét trong 300 m**; nếu cần, mở rộng lên **500 m**, **1 km**, rồi **2 km**. Tin có ghim được so bằng khoảng cách, nên có thể nằm ở đường khác tên. Tin chưa có ghim nhưng khớp tên khu vực được hiển thị riêng trong **Có thể gần đây**. Cần thêm migration `202612140026_journey_landmark_search.sql` sau các migration tìm theo hành trình và theo tuyến.

## Dò tin dọc tuyến đã đi

Trên LostLink web, sau khi tách lời kể hoặc điền tay:

1. Nhập 2–3 điểm theo **thứ tự đã đi**. Nếu tên đường quá chung, ghi một địa danh công cộng hoặc dán tọa độ theo dạng `vĩ độ, kinh độ`. Chọn **Ô tô**, **Xe máy** hoặc **Đi bộ**, rồi bấm **Vẽ tuyến đường**.
2. Kiểm tra đường màu xanh và các ghim đánh số trên bản đồ OpenStreetMap. Nếu tuyến chưa đúng, chọn tuyến khác hoặc thêm một điểm đi qua. Bấm **Dùng tuyến này và tìm**.
3. LostLink tìm tin nhặt được còn mở trong phạm vi **150 m** tính từ đoạn đường gần ghim nhất. Có thể mở rộng lên **300 m**, **1 km**, rồi **2 km**. Khoảng cách này tính từ ghim đến đoạn gần nhất dọc theo toàn tuyến. Tin chưa có tọa độ được liệt kê riêng ở **Cùng khu vực** nếu tên đường/quận đã nhập khớp với ô khu vực. Nếu nhập ngày, chỉ tìm trong ngày theo giờ Đà Nẵng; khoảng giờ ưu tiên kết quả, không loại bài nhặt được muộn hơn trong ngày.
4. Nếu chỉ nhớ hai mốc và bản đồ có nhiều phương án, bật **Không nhớ rõ đường đã đi**. Nét liền là tuyến đang chọn; tối đa hai nét đứt là các tuyến khác do bản đồ đề xuất. LostLink dò cùng bán kính quanh từng đường. Tin gần tuyến đang chọn được ưu tiên và chỉ hiện một lần. Tin chỉ gần nét đứt hiện riêng trong **Gần tuyến có thể đã đi**. Nếu không tuyến nào đi qua một đoạn bạn nhớ, thêm đoạn đó làm mốc để vẽ lại. Bản đồ có thể chỉ đề xuất một tuyến, đặc biệt khi có điểm ghé bắt buộc.

**Mở trong Google Maps** là lựa chọn chỉ đường riêng, không cần khóa Google. Google có thể đề xuất tuyến khác; LostLink chỉ dò các tuyến hiển thị và đang được chọn để tìm trong app.

Khi đăng tin **Tôi nhặt được** ở Đà Nẵng, có thể mở **Ghim vị trí** rồi bấm bản đồ hoặc dán tọa độ của một địa điểm công cộng. Ghim không có trong nội dung hay phản hồi tìm kiếm công khai; chủ tin có thể đổi hoặc xóa. LostLink không gửi lời kể hay món đồ đến dịch vụ bản đồ. Tên điểm công cộng được gửi tới Photon và tọa độ tương ứng được chuyển đến Valhalla để tính đường. Google chỉ nhận các tọa độ điểm đi/đến khi bạn chọn mở Google Maps. Tìm theo khu vực vẫn dùng được nếu thiếu điểm, dịch vụ bản đồ tạm lỗi hoặc dùng app native. Nhập ghim bằng tọa độ có trên native; bản đồ tương tác và tìm theo tuyến hiện có trên web.

### Cài đặt

- Áp dụng hai migration `202612140022_journey_route_search.sql` và `202612140023_journey_alternate_routes.sql` vào Supabase mục tiêu (cần PostGIS trong schema `extensions`). Không cần reset dữ liệu; không suy đoán tọa độ cho bài cũ.
- Sau khi cập nhật tìm theo tuyến và quanh mốc, áp dụng `202612140027_journey_one_kilometre.sql` để bật mức 1 km, rồi áp dụng `202612140028_journey_two_kilometres.sql` để bật mức 2 km cho cả hai.
- Không cần khóa bản đồ trên máy local. API dùng [Photon](https://github.com/komoot/photon) để tìm tọa độ và [Valhalla](https://valhalla.github.io/valhalla/) để tính tuyến. Đổi hai địa chỉ qua `JOURNEY_GEOCODER_URL` và `JOURNEY_ROUTER_URL` ở máy chủ; để trống một địa chỉ sẽ tắt vẽ tuyến. Giữ một API worker khi dùng điểm thử công cộng để giới hạn tần suất của mỗi nhà cung cấp.
- Bản đồ nền dùng [Stadia Maps ở localhost](https://docs.stadiamaps.com/authentication/) và tile chuẩn OpenStreetMap ngoài localhost. Có thể dùng máy chủ tile khác qua `EXPO_PUBLIC_JOURNEY_TILE_URL` và `EXPO_PUBLIC_JOURNEY_TILE_ATTRIBUTION`. Hiện rõ nguồn dữ liệu trên bản đồ.
- Điểm công cộng phù hợp thử nghiệm, không có cam kết dịch vụ. Khi đưa vào sử dụng rộng, chuyển Photon, Valhalla và tile sang máy chủ phù hợp và tuân thủ [điều khoản FOSSGIS](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/) và [chính sách tile OSM](https://operations.osmfoundation.org/policies/tiles/).
