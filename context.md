# LostLink — Kịch bản trình bày tìm đồ theo hành trình

## Lời trình bày khoảng 40 giây

> Khi bị mất đồ, người dùng thường chỉ nhớ vài mốc đã đi qua. Ví dụ, mình nhớ đã ghé Cầu Rồng rồi tới Cầu Trần Thị Lý, nhưng không nhớ chính xác đã đi đường nào. Mình kể lại bằng một câu, LostLink gợi ý món đồ và hai mốc để mình kiểm tra rồi vẽ tuyến. Quét 300 mét chưa ra tin nào. Mở lên 1 km thì thấy một tin ở đường Hồ Nghinh. Mở lên 2 km thì thấy thêm một tin ở đường Võ Nguyên Giáp. Hai tên đường đều không có trong lời kể: hệ thống tìm được vì ghim của tin nằm gần tuyến.

## Demo trực tiếp

1. Mở [bản demo LostLink](http://localhost:8083/journey). Nếu tab đã đăng nhập, có thể dùng tiếp. Nếu cần đăng nhập lại, dùng tài khoản thử `demo.hanhtrinh@example.test` và lấy mật khẩu ở đoạn chat đã tạo bản demo.
2. Vào **Khám phá → Tìm theo hành trình**. Nếu đang ở trang kết quả, chọn **Sửa thông tin tìm kiếm → Sửa lời kể** để chạy lại từ đầu.
3. Dán nguyên lời kể dưới đây. Giữ ngày **14/12/2026** vì hai tin mẫu được ghi nhận ngày đó.

> Ngày 14/12/2026 mình ghé Cầu Rồng rồi tới Cầu Trần Thị Lý. Mình không nhớ rõ đã đi đường nào. Về đến nhà mới phát hiện mất bình giữ nhiệt.

4. Bấm **Tách lời kể**. Kiểm tra món **bình giữ nhiệt**, hai mốc **Cầu Rồng → Cầu Trần Thị Lý** và ngày **14/12/2026**.
5. Bấm **Vẽ tuyến đường → Dùng tuyến này và tìm**. Giữ tuyến mặc định để khớp kịch bản, rồi bấm các nút **Mở rộng lên 300 m → 1 km → 2 km**.

| Phạm vi dọc tuyến | Kết quả đã kiểm tra                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 150 m             | 0 tin.                                                                                                                      |
| 300 m             | 0 tin.                                                                                                                      |
| 1 km              | 1 tin: **[DEMO] Bình giữ nhiệt màu xanh gần đường Hồ Nghinh**, cách tuyến khoảng 460 m.                                     |
| 2 km              | 2 tin: giữ tin màu xanh và tìm thêm **[DEMO] Bình giữ nhiệt màu trắng gần đường Võ Nguyên Giáp**, cách tuyến khoảng 1,5 km. |

Ở **2 km**, chỉ vào mục **Dọc tuyến · 2 km** và bấm **Chi tiết** để mở tin màu trắng. Dưới tiêu đề có dòng **Người đăng: Demo 2 km**; email và số điện thoại không hiện trên tin. Mục **Cùng khu vực** có 0 tin trong ca này, nên có thể chỉ rõ kết quả đến từ phép đo khoảng cách.

## Câu hỏi có thể gặp

- **2 km tính từ đâu?** Tính từ ghim của từng tin đến đoạn gần nhất trên toàn tuyến. Tuyến trong demo dài khoảng 3,8 km. Khi chỉ có một mốc, app dùng bán kính quanh mốc đó.
- **LLM làm phần nào?** Qwen 2.5 chạy trong Docker để tách món đồ và địa điểm từ lời kể. Ngày cụ thể được đọc riêng từ câu. Mình đã kiểm tra bản demo trả về `source: llm`. Bản đồ tính tuyến đi, còn PostGIS đo khoảng cách từ ghim đến tuyến.
- **Không nhớ đường hoặc tin không có ghim thì sao?** Nếu bản đồ trả tuyến khác, có thể bật **Không nhớ rõ đường đã đi** để dò thêm. Tin không có ghim chỉ có thể được gợi ý riêng theo tên khu vực nếu khớp; không xác nhận được tin đó nằm trong bao nhiêu mét.
- **Vì sao không quét 2 km ngay?** Giữ mức hẹp ban đầu để giảm tin xa. Khi chưa thấy, người dùng có thể mở rộng từng bước.

## Bằng chứng và phương án dự phòng

- [Ảnh kết quả ở 300 m](artifacts/journey-presentation/300m.png)
- [Ảnh kết quả ở 1 km](artifacts/journey-presentation/1km.png)
- [Ảnh kết quả ở 2 km](artifacts/journey-presentation/2km.png)

Hai tin có nhãn **[DEMO]** là dữ liệu mẫu trong bản demo `8083`. Bản local chính `8081` cũng hỗ trợ 2 km nhưng không chứa hai tin mẫu. Nếu ngày mai bản demo hoặc bản đồ không tải được, dùng ảnh để trình bày kết quả đã kiểm tra.
