# Kịch bản trình diễn LostLink (5–7 phút)

Dùng tài khoản local giả A (người mất), B (người nhặt) và C (ngoài cuộc). Không nhập thông tin/ảnh cá nhân thật để làm demo.

1. **Giới thiệu**: LostLink giúp hai bên tìm, xác minh và giao trả đồ. AI chỉ gợi ý, quyền sở hữu do con người xác minh qua bằng chứng riêng.
2. **Đăng tin**: A đăng LOST ví nâu tại TP.HCM, B đăng FOUND tương ứng với ảnh khác. Tin lưu ngay, hiển thị AI đang xử lý. Tìm từ khóa vẫn hoạt động.
3. **Gợi ý**: Làm mới gợi ý hoặc tìm bằng ảnh/mô tả. Chỉ tối đa năm kết quả đối ứng. Không trình bày điểm tương đồng như tỷ lệ xác nhận đúng chủ.
4. **Xác minh**: A gửi đặc điểm bí mật, chọn tin mất của mình và ảnh bằng chứng tùy chọn. B mở yêu cầu để xem. C mở cùng yêu cầu sẽ không thấy bằng chứng và không thể chat/duyệt.
5. **Phối hợp**: B chấp thuận; A/B chat, chọn nơi công cộng, ngày và giờ; bên còn lại đồng ý. Có thể trình diễn hủy rồi hẹn lại.
6. **Giao trả**: Người nhận tạo mã sau khi cầm và kiểm tra đồ; người giao nhập mã để hoàn tất và đóng tin mất/nhặt. Thử báo đã giao chưa có mã: chỉ tạo thông báo chưa xác thực.
7. **Quản trị**: Dùng một yêu cầu khác để mở tranh chấp; xác nhận bị khóa. Hai bên giải trình; quản trị Web ghi căn cứ/lý do, xem lại quyết định rồi mới áp dụng chế tài. Thử khiếu nại từ Tài khoản khi bị đình chỉ và admin thu hồi. Admin không nhập mã thay người dùng.
8. **Kết thúc bằng bằng chứng**: cho thấy docs/verification.md, tests, CPU benchmark và giới hạn dataset/thiết bị/Cloud. Mục tiêu Recall@5 >=80% chưa phải kết quả đã đạt.

Có thể ghi màn hình Web local để minh họa, nhưng video nghiệm thu cuối kỳ cần chạy endpoint máy chủ và thiết bị đúng theo yêu cầu. Không công bố mật khẩu/tokens hoặc trace chứa session.

Video đã ghi tự động bằng Chrome local: `artifacts/lostlink-web-demo.webm`. Đây là bằng chứng giao diện Web/tài khoản thử, không phải video nghiệm thu trên thiết bị thật hoặc endpoint Cloud.
