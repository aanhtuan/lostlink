# Kịch bản trình diễn LostLink (5–7 phút)

Dùng tài khoản local giả A (người mất), B (người nhặt) và C (ngoài cuộc). Không nhập thông tin/ảnh cá nhân thật để làm demo.

1. **Giới thiệu**: LostLink giúp hai bên tìm, xác minh và giao trả đồ. AI chỉ gợi ý, quyền sở hữu do con người xác minh qua bằng chứng riêng.
2. **Đăng tin**: A đăng LOST ví nâu tại TP.HCM, B đăng FOUND tương ứng với ảnh khác. Chọn ảnh rồi bấm **Dùng gợi ý từ ảnh** để điền phần còn trống, kiểm tra và sửa bản nháp trước khi lưu. Tìm từ khóa vẫn hoạt động nếu AI tạm ngừng.
3. **Gợi ý**: Làm mới gợi ý hoặc tìm bằng ảnh/mô tả. Chỉ tối đa năm kết quả đối ứng. Không trình bày điểm tương đồng như tỷ lệ xác nhận đúng chủ.
4. **Xác minh**: A gửi đặc điểm bí mật, chọn tin mất của mình và ảnh bằng chứng tùy chọn. B mở yêu cầu để xem. C mở cùng yêu cầu sẽ không thấy bằng chứng và không thể chat/duyệt.
5. **Phối hợp**: B chấp thuận; A/B chat, chọn nơi công cộng, ngày và giờ. Dán liên kết chia sẻ Google Maps rồi dùng tài khoản bên kia mở ghim và đồng ý lịch. C không thấy ghim. Có thể trình diễn hủy rồi hẹn lại.
   **Chiều ngược lại**: Với một tin LOST khác của A, B chưa cần đăng FOUND: mở tin mất, gửi thông tin riêng bằng **Tôi nhặt được đồ này**. A duyệt rồi hai bên chat/hẹn gặp như trên. B vẫn là người xác nhận giao; A nhận thông báo và có thể báo chưa nhận đồ.
6. **Giao trả**: Sau lịch hẹn được đồng ý, người giao bấm “Xác nhận đã giao đồ”; hệ thống hoàn tất ngay và đóng tin mất/nhặt, không cần người nhận thao tác. Người nhận mở thông báo → Xem cập nhật → báo chưa nhận được đồ nếu có vấn đề.
7. **Quản trị**: Dùng báo cáo chưa nhận đồ vừa tạo (hoặc yêu cầu khác chưa hoàn tất); yêu cầu chưa hoàn tất có tranh chấp thì không thể xác nhận giao. Hai bên giải trình; quản trị Web ghi căn cứ/lý do, xem lại quyết định rồi mới áp dụng chế tài. Thử khiếu nại từ Tài khoản khi bị đình chỉ và admin thu hồi. Admin không được xác nhận giao thay người dùng.
8. **Kết thúc bằng bằng chứng**: cho thấy docs/verification.md, tests, CPU benchmark và giới hạn dataset/thiết bị/Cloud. Mục tiêu Recall@5 >=80% chưa phải kết quả đã đạt.

Có thể ghi màn hình Web local để minh họa, nhưng video nghiệm thu cuối kỳ cần chạy endpoint máy chủ và thiết bị đúng theo yêu cầu. Không công bố mật khẩu/tokens hoặc trace chứa session.

Video đã ghi tự động bằng Chrome local: `artifacts/lostlink-web-demo.webm`. Đây là bằng chứng giao diện Web/tài khoản thử, không phải video nghiệm thu trên thiết bị thật hoặc endpoint Cloud.
