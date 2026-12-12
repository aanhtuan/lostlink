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
