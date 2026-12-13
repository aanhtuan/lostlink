# Tìm theo hành trình

Từ Khám phá, chọn **Tìm theo hành trình**. Ví dụ: “Hôm qua sáng mình ghé quán cà phê ở Duy Tân, rồi tới trường VKU. Đến trưa mới biết mất tai nghe.” Sửa tên đồ, các điểm đã ghé và ngày/giờ nếu cần, rồi bấm **Tìm đồ nhặt được**.

- Tìm tối đa ba điểm cùng lúc. Điểm trống tìm trong toàn Đà Nẵng; ngày trống không lọc thời gian. Nếu nhớ buổi nhưng không nhớ ngày, ứng dụng gợi ý khung giờ; chỉ dùng khung giờ để lọc khi bạn nhập ngày.
- Kết quả theo từng khu vực, chỉ gồm tin **nhặt được** còn mở, nhìn thấy với tài khoản tìm và có tên thành phố Đà Nẵng ở cuối ô khu vực, ví dụ `Duy Tân, Đà Nẵng`. Tin cũ chỉ ghi tên đường hoặc phường cần bổ sung thành phố nếu thuộc Đà Nẵng trước khi kết quả hành trình có thể tìm thấy. Tên đồ là từ khóa trong tiêu đề/mô tả, không phải nhận dạng hình ảnh. Điểm ghé so khớp văn bản trong khu vực của tin. Khi không có kết quả, có thể tự sửa tên khu vực hoặc mở rộng giờ tìm, kể cả sau giờ phát hiện mất đồ.
- Lời kể không được ghi thành tin hoặc lưu vào cơ sở dữ liệu. Không cần GPS. Không nhập địa chỉ riêng hay chi tiết dùng để chứng minh quyền sở hữu.

Backend mặc định tách câu bằng quy tắc tiếng Việt. Muốn dùng LLM, đặt `JOURNEY_LLM_URL` (endpoint OpenAI-compatible `/v1/chat/completions` hỗ trợ JSON), `JOURNEY_LLM_MODEL` và, nếu cần, `JOURNEY_LLM_API_KEY` **chỉ trong môi trường máy chủ**. Chọn nhà cung cấp có chính sách phù hợp hoặc dùng model nội bộ. Khi được bật, backend gửi lời kể sau khi lọc các mẫu liên hệ phổ biến; bộ lọc không nhận ra mọi thông tin riêng. AI chỉ đề xuất cụm từ đã xuất hiện trong lời kể. Khi nhà cung cấp lỗi hoặc không được cấu hình, quy tắc và điền tay vẫn hoạt động.

Cần áp dụng hai migration `202612130020_journey_search.sql` và `202612130021_journey_authenticated_only.sql` trên môi trường mục tiêu. Bộ lọc chỉ dành cho tài khoản đã đăng nhập.
