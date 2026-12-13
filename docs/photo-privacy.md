# Che vùng nhạy cảm trên ảnh

Trong **Đăng tin**, chọn hoặc chụp ảnh. Ứng dụng mở bước kiểm tra riêng cho ảnh vừa thêm. Vùng gợi ý có hai loại: mã QR và chữ có dạng số giấy tờ, mã sinh viên hoặc địa chỉ email. Có thể thêm, bỏ, di chuyển và đổi kích thước từng vùng bằng nút. Chọn **Xem trước ảnh đã che**, kiểm tra rồi bấm **Dùng ảnh đã che**. Nếu ảnh không có thông tin riêng, xác nhận điều đó hoặc bỏ ảnh khỏi tin.

Ảnh đã che được tạo mới với các vùng màu đục, không giữ lớp ảnh gốc hay siêu dữ liệu. Máy chủ xử lý ảnh trong yêu cầu kiểm tra và tạo bản xem trước, không đưa ảnh gốc của lần che vào kho ảnh. Khi đăng, ứng dụng chỉ gửi tệp đã che. Ảnh đã đăng từ trước không được thay đổi tự động. Luồng ảnh bằng chứng của yêu cầu nhận đồ không đổi.

OCR và QR có thể bỏ sót, nhất là ảnh mờ, lóa hoặc nghiêng. Người đăng cần tự kiểm tra cả họ tên, ảnh chân dung, ngày sinh và các chi tiết riêng khác. Nếu chưa thể che, hãy bỏ ảnh. Tính năng không xác minh giấy tờ hoặc quyền sở hữu.

Image Docker API cài sẵn Tesseract tiếng Việt và tiếng Anh. Nếu chạy API trực tiếp, cài `tesseract` và dữ liệu `vie` + `eng`. Khi không có OCR, kiểm tra QR và thêm vùng che bằng tay vẫn dùng được.
