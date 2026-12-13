# AI: pretrained, benchmark và đánh giá

Mô hình chính `google/siglip2-base-patch16-224`, revision đã chạy và được pin:
`75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2`, Apache-2.0, 375.187.970 tham số.
Preprocessing `pad64-salience-v2`: text được pad/truncate đúng context 64 token; ảnh gộp vector toàn cảnh (0,6) và crop trọng tâm 60% (0,4) để giảm nhiễu nền trên vật nhỏ, chuẩn hóa và lấy trung bình. Hỗ trợ phân tích ảnh zero-shot (`/analyze-photo`) trên cùng singleton SigLIP2. Không fine-tune, không chatbot/LLM sinh văn bản, không dùng MiniLM trong pipeline hiện tại.

## Đã đo local

Xem [cpu-benchmark.json](cpu-benchmark.json). CPU 2 luồng, một ảnh tổng hợp và mô tả tiếng Việt:
- Vector ảnh/văn bản/kết hợp đều 768 chiều.
- Ba lần inference: khoảng 0,625 / 0,246 / 0,256 giây.
- RSS sau nạp/suy luận: khoảng 1.126 MiB; khoảng 1,1 GiB ở phép thử này.
- Lần đo đã có cache model nạp khoảng 8,3 giây; lần tải/nạp đầu tiên trước đó khoảng 59,8 giây. Không coi đây là cold start cố định của VPS.

Đây **không phải** kết quả Recall/MRR, không chứng minh độ chính xác với ảnh đời thực. API và worker chia sẻ singleton model trong một tiến trình production để tránh nhân đôi RAM. Các kết quả này không thay thế phép đo toàn hệ thống trên VPS.

## Tập dữ liệu cần thu thập

Tối thiểu 100 đồ vật độc lập, mỗi đồ có ảnh ở nhiều điều kiện và mô tả tiếng Việt; ít nhất 200 tin gây nhiễu gồm vật khác nhưng cùng loại. Dữ liệu do nhóm có quyền sử dụng, không dùng bằng chứng sở hữu hoặc thông tin cá nhân bí mật. Chia calibration/test theo object_id; giữ mọi biến thể của một vật trong cùng split.

JSONL (mỗi dòng một record):

```json
{"id":"q-wallet-01","object_id":"wallet-01","split":"test","role":"query","kind":"LOST","text":"Ví nâu thất lạc","images":["photos/wallet-01-query.jpg"]}
{"id":"c-wallet-01","object_id":"wallet-01","split":"test","role":"candidate","kind":"FOUND","text":"Nhặt được ví nâu","images":["photos/wallet-01-gallery.jpg"]}
{"id":"d-wallet-02","object_id":"wallet-02","split":"test","role":"distractor","kind":"FOUND","text":"Ví cùng màu nhưng khác vật","images":["photos/wallet-02.jpg"]}
```

Ví dụ chỉ mô tả format, không đủ để benchmark. Mỗi query phải có một positive đối ứng; không dùng chung file hoặc nội dung ảnh query/gallery (đổi tên file không vượt qua kiểm tra); tệp ảnh nằm bên trong thư mục dataset. Không chia các ảnh của cùng một vật sang hai split. Lock cả JSONL và nội dung ảnh bằng SHA-256 trước đánh giá cuối kỳ.

```bash
cd services/ai
uv run python -m lostlink_ai.evaluate /path/to/dataset/data.jsonl --lock /path/to/dataset/locked.json --create-lock
uv run python -m lostlink_ai.evaluate /path/to/dataset/data.jsonl --lock /path/to/dataset/locked.json --split calibration --output calibration-results.json
uv run python -m lostlink_ai.evaluate /path/to/dataset/data.jsonl --lock /path/to/dataset/locked.json --split test --output test-results.json
uv run python -m lostlink_ai.benchmark --output ../../docs/cpu-benchmark.json
```

So sánh keyword (Jaccard từ), image-only và combined (trung bình vector chuẩn hóa của mô tả và các ảnh), giới hạn top5 trong tập đối ứng. Recall@5 và MRR@5 báo cáo cùng mẫu số và số query thiếu ảnh bị bỏ qua ở image-only. Production bổ sung category/area/time; evaluator trên đây đo baseline truy xuất thuần, không tự suy ra chất lượng reranking metadata. Nếu hiệu chỉnh trọng số production, đánh giá thêm reranking với metadata và version riêng trước nghiệm thu.

**Recall@5 >=80% là mục tiêu chưa được xác minh.** Chưa có bộ dữ liệu thực đủ quy mô, chưa có test-results.json hoặc kết luận đạt mục tiêu. Chi phí VPS và khả năng nằm trong 4GB cũng cần đo ở môi trường triển khai thực.

## Quy trình thu thập và đo thời gian đăng tin

- Lập sổ thu thập: mã vật, nhóm đồ, người chụp hoặc nguồn, quyền sử dụng, tệp và split. Mỗi vật chụp ít nhất hai ảnh riêng ở góc/nền/ánh sáng khác nhau; mô tả tin mất và tin nhặt độc lập bằng tiếng Việt. Dùng giấy tờ giả không có định danh và kiểm tra ảnh trước khi nhập tập.
- Chọn 200 tin nhiễu là các đồ vật khác, ưu tiên vật gần giống theo loại hoặc màu. Chốt danh sách và split trước khi điều chỉnh thuật toán, dùng calibration để thử thay đổi và chỉ mở tập test khi đã chọn cấu hình. Báo số query thực chấm, các trường hợp bỏ qua, Recall@5, MRR@5, độ trễ và RAM theo từng cách tìm; phân loại ca sai theo loại vật, nền, góc chụp và gần giống.
- Thử thao tác đăng tin theo cặp: cùng một người thực hiện cả chế độ nhập tay và chế độ có gợi ý, dùng hai vật tương đương, đảo thứ tự hai chế độ giữa những người tham gia. Cả hai chế độ đều chọn ảnh và tự điền nơi/thời gian; không dùng lại bản nháp, dùng cùng thiết bị và điều kiện mạng.
- Tính từ lúc mở biểu mẫu trống đến lúc lưu thành công, gồm cả chờ AI và sửa gợi ý. Ghi thời gian từng cặp, chế độ chạy trước, gợi ý có được dùng không, lỗi và các trường phải sửa. Báo số lượt, trung vị mỗi chế độ, chênh lệch trung vị theo cặp và tỷ lệ tin có loại, tiêu đề, mô tả đúng sau khi rà. Giữ cả lượt AI không có kết quả trong nhóm có gợi ý.
- Các bài kiểm thử giao diện dùng phản hồi mẫu để tái hiện chính xác hành vi điền bản nháp và xử lý lỗi. Chúng không đo độ chính xác của mô hình hay mức tiết kiệm thời gian. Chưa chạy nghiên cứu thời gian đăng trên người dùng.

## Kiểm tra bản nháp từ ảnh — 2026-12-13

Biểu mẫu chỉ điền gợi ý khi người dùng bấm **Dùng gợi ý từ ảnh**, giữ lại trường đã nhập và để người dùng chỉnh sửa/lưu. Nếu ảnh chỉ gợi ra màu mà chưa nhận ra loại đồ vật, chỉ gợi ý mô tả. Ảnh giấy tờ nhạy cảm không điền tự động; nếu phân tích lỗi, người dùng vẫn đăng thủ công được.

- Ba bài kiểm thử trình duyệt liên quan đến ảnh qua: điền theo yêu cầu, giữ nội dung đã sửa, bỏ ảnh hoặc bỏ qua kết quả cũ, giấy tờ nhạy cảm, AI không phản hồi và thử lại khi tải ảnh lỗi.
- Một ảnh tổng hợp gọi mô hình SigLIP2 thật từ Web local và điền vào bản nháp khi bấm nút. API trả HTTP 200; một lượt gọi API riêng mất khoảng 1,06 giây trên máy local có model đã nạp. Đây là phép thử một ảnh, không phải số đo độ trễ đại diện hay Recall/MRR.
