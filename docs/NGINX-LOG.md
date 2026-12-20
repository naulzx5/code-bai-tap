# Tài liệu Nhật ký Truy cập Nginx (Access Log & GoAccess)

## 1. Vị trí file log mặc định

Khi chạy Nginx bằng Docker Compose (`docker compose up -d`), thư mục `./nginx/logs/` trên máy host được mount vào `/var/log/nginx` trong container:

| File | Mục đích |
|---|---|
| `nginx/logs/access.log` | Nhật ký toàn bộ request truy cập qua Nginx |
| `nginx/logs/error.log` | Nhật ký lỗi của Nginx (mức `warn` trở lên) |
| `nginx/sample-logs/access.log` | File log mẫu để thực hành lọc & thống kê (`npm run logs:seed`) |
| `nginx/goaccess.conf` | Cấu hình phân tích log `qlsv` cho công cụ GoAccess |

> **Lưu ý cổng trên máy hiện tại:** Trong `docker-compose.yml`, Nginx đang lắng nghe ở cổng `8081` (vì cổng `8080` đã có dịch vụ khác sử dụng). Nếu cổng `8080` trống, bạn có thể đổi lại thành `8080:80`.

---

## 2. Cấu trúc `log_format qlsv` và cơ chế `X-User`

Trong [nginx/qlsv.conf](../nginx/qlsv.conf):

```nginx
log_format qlsv '$remote_addr - $remote_user [$time_local] "$request" '
                '$status $body_bytes_sent "$http_referer" "$http_user_agent" '
                '"$upstream_http_x_user" rt=$request_time urt=$upstream_response_time';
```

Giải thích từng trường:
- `$remote_addr`: Địa chỉ IP của client gửi request.
- `[$time_local]`: Ngày giờ máy chủ theo múi giờ `Asia/Ho_Chi_Minh` (VD: `[18/Dec/2026:09:10:45 +0700]`).
- `"$request"`: Phương thức HTTP, đường dẫn + query string và phiên bản HTTP (VD: `"PUT /api/roles/2 HTTP/1.1"`).
- `$status`: Mã trạng thái HTTP phản hồi (`200`, `201`, `400`, `401`, `403`, `404`, `500`, ...).
- `$body_bytes_sent`: Kích thước body phản hồi (byte).
- `"$http_referer"`: Trang nguồn gọi request.
- `"$http_user_agent"`: Trình duyệt hoặc công cụ gọi API (`Chrome`, `Firefox`, `curl`, `PostmanRuntime`, ...).
- `"$upstream_http_x_user"`: Tên đăng nhập do Express gửi về trong header phản hồi `X-User`.
- `rt=$request_time urt=$upstream_response_time`: Tổng thời gian xử lý tại Nginx và tại upstream Node.js (giây).

### Cách truyền và ẩn `X-User`
1. Express (`src/middlewares/auth.js` & `src/controllers/auth.controller.js`) gắn `res.setHeader('X-User', username)` sau khi xác thực JWT hoặc khi đăng nhập.
2. Nginx đọc giá trị này vào log thông qua biến `$upstream_http_x_user`.
3. Lệnh `proxy_hide_header X-User;` trong `nginx/qlsv.conf` xóa header `X-User` trước khi trả response về trình duyệt để tránh lộ thông tin nội bộ.

---

## 3. Các lệnh lọc log bằng `grep` / `awk`

### Theo địa chỉ IP
```bash
grep '^192\.168\.1\.10 ' nginx/sample-logs/access.log
```

### Theo người dùng (`X-User`)
```bash
awk -F'"' '$8 == "giaovu"' nginx/sample-logs/access.log
```

### Theo ngày hoặc khung giờ
```bash
# Cả ngày 18/Dec/2026
grep '\[18/Dec/2026:' nginx/sample-logs/access.log

# Chỉ trong khung giờ 09:00 - 09:59
grep '\[18/Dec/2026:09:' nginx/sample-logs/access.log
```

### Theo User-Agent
```bash
awk -F'"' 'tolower($6) ~ /postman|curl/' nginx/sample-logs/access.log
```

### Theo mã trạng thái HTTP (`status`)
```bash
# Tìm toàn bộ các request bị từ chối quyền (403)
awk -F'"' '{ split($3, a, /[ \t]+/); if (a[2] == "403") print $0 }' nginx/sample-logs/access.log
```

### Tổng hợp bằng script `scripts/log-report.sh`
```bash
# Lọc toàn bộ request lỗi 403 từ log mẫu
./scripts/log-report.sh -f nginx/sample-logs/access.log -s 403

# Lọc request của người dùng giaovu trong ngày 18/Dec/2026
./scripts/log-report.sh -f nginx/sample-logs/access.log -u giaovu -d 18/Dec/2026

# Lọc theo IP và User-Agent
./scripts/log-report.sh -f nginx/sample-logs/access.log -i 172.16.0.44 -a Postman
```

---

## 4. Thống kê truy cập bằng GoAccess

Sử dụng file cấu hình [nginx/goaccess.conf](../nginx/goaccess.conf) khớp chính xác với `log_format qlsv`:

```bash
# Xem trực tiếp trên terminal (TUI)
goaccess -p nginx/goaccess.conf nginx/logs/access.log

# Xuất báo cáo HTML trực quan từ log mẫu hoặc log thật
goaccess -p nginx/goaccess.conf nginx/sample-logs/access.log -o nginx/logs/report.html

# Hoặc chạy qua script có sẵn với cờ -g
./scripts/log-report.sh -f nginx/sample-logs/access.log -g -o nginx/logs/report.html
```

Trên Windows không cài trực tiếp GoAccess, có thể chạy qua Docker container chính thức của GoAccess:
```powershell
docker run --rm -v "${PWD}/nginx:/nginx" allinurl/goaccess /nginx/sample-logs/access.log -p /nginx/goaccess.conf -o /nginx/logs/report.html
```
