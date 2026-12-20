# Tài liệu Phân quyền Hệ thống (RBAC)

Hệ thống Quản lý sinh viên áp dụng mô hình kiểm soát truy cập theo vai trò **RBAC (Role-Based Access Control)**:

`Người dùng (users) ──► Vai trò (roles) ──► Quyền (permissions)`

---

## 1. Cơ chế hoạt động

1. **Xác thực JWT HS256:** Khi đăng nhập tại `POST /api/auth/login`, mật khẩu được kiểm tra bằng `scrypt` (`node:crypto`) với salt ngẫu nhiên và `timingSafeEqual`. Thành công, server trả về token JWT HS256.
2. **Nạp quyền trực tiếp từ CSDL mỗi request:** Ở mỗi request gửi tới API (kèm header `Authorization: Bearer <token>`), middleware `src/middlewares/auth.js` giải mã token, truy vấn SQLite (`data/app.db`) để lấy trạng thái tài khoản (`is_active`) và toàn bộ danh sách quyền mới nhất của vai trò hiện tại.
   - Do đọc trực tiếp từ SQLite ở mỗi request, mọi thay đổi phân quyền trong tab **Vai trò & phân quyền** có hiệu lực **ngay lập tức**, người dùng không cần đăng nhập lại.
   - Nếu tài khoản bị khóa (`is_active = 0`), API lập tức trả `403` (`ACCOUNT_LOCKED`).
3. **Ẩn nút trên UI + chặn cứng trên API:**
   - Giao diện (`public/js/permissions.js`) ẩn các tab và nút thao tác không thuộc quyền của người dùng hiện tại.
   - Nếu người dùng gọi thẳng API khi thiếu quyền, middleware `src/middlewares/authorize.js` trả về HTTP **`403 FORBIDDEN`** với JSON:
     ```json
     {
       "success": false,
       "code": "FORBIDDEN",
       "message": "Bạn không có quyền thực hiện thao tác này (thiếu quyền \"student.delete\")"
     }
     ```
4. **Khóa vai trò hệ thống:** Vai trò `admin` (**Quản trị viên**, `is_system = 1`) luôn có toàn bộ quyền và bị khóa chỉnh sửa hoặc xóa trên cả UI lẫn API (`403 SYSTEM_ROLE_LOCKED`).

---

## 2. Danh mục 14 Quyền (`module.action`)

| Module | Xem (`read`) | Thêm (`create`) | Sửa (`update`) | Xóa (`delete`) | Nhập file (`import`) | Xuất file (`export`) |
|---|---|---|---|---|---|---|
| **Sinh viên (`student`)** | `student.read` | `student.create` | `student.update` | `student.delete` | `student.import` | `student.export` |
| **Người dùng (`user`)** | `user.read` | `user.create` | `user.update` | `user.delete` | — | — |
| **Vai trò (`role`)** | `role.read` | `role.create` | `role.update` | `role.delete` | — | — |

---

## 3. Bốn Vai trò & Tài khoản mặc định

| Tài khoản | Mật khẩu | Vai trò (`code`) | Quyền mặc định |
|---|---|---|---|
| `admin` | `Admin@123` | Quản trị viên (`admin`) | Toàn bộ 14 quyền (bị khóa sửa/xóa) |
| `giaovu` | `Giaovu@123` | Giáo vụ (`giaovu`) | Toàn bộ 6 quyền `student.*` + `user.read` |
| `giangvien` | `Giangvien@123` | Giảng viên (`giangvien`) | `student.read`, `student.update`, `student.export` |
| `viewer` | `Viewer@123` | Người xem (`viewer`) | `student.read` |

---

## 4. Bảng ánh xạ API → Quyền yêu cầu

| Method & Endpoint | Quyền yêu cầu | Ghi chú |
|---|---|---|
| `POST /api/auth/login` | Công khai | Đăng nhập lấy JWT token |
| `GET /api/auth/me` | Đã đăng nhập | Lấy thông tin user + danh sách quyền |
| `GET /api/students`, `GET /api/students/:id` | `student.read` | Phân trang, tìm kiếm không dấu, xem chi tiết |
| `POST /api/students` | `student.create` | Thêm mới (hỗ trợ upload ảnh Multer) |
| `POST /api/students/bulk-copy` | `student.create` | Sao chép 1 hoặc nhiều trong transaction |
| `PUT /api/students/:id` | `student.update` | Sửa sinh viên (giữ ảnh cũ nếu không chọn mới) |
| `DELETE /api/students/:id` | `student.delete` | Xóa 1 sinh viên |
| `POST /api/students/bulk-delete` | `student.delete` | Xóa nhiều sinh viên trong transaction |
| `GET /api/students/template?format=` | `student.import` | Tải file mẫu `.xlsx`, `.json`, `.xml` |
| `POST /api/students/import` | `student.import` | Nhập hàng loạt từ `.xlsx`, `.json`, `.xml` |
| `GET /api/students/export?format=&q=` | `student.export` | Xuất `.xlsx`, `.json`, `.xml` theo từ khóa |
| `GET /api/users`, `GET /api/users/:id` | `user.read` | Xem danh sách / chi tiết người dùng |
| `POST /api/users` | `user.create` | Tạo tài khoản và gán vai trò |
| `PUT /api/users/:id` | `user.update` | Sửa vai trò, khóa/mở khóa, đặt lại mật khẩu |
| `DELETE /api/users/:id` | `user.delete` | Xóa tài khoản (chặn tự xóa / xóa admin cuối) |
| `GET /api/permissions` | `role.read` | Danh mục module/action/quyền cho ma trận |
| `GET /api/roles`, `GET /api/roles/:id` | `role.read` | Xem danh sách vai trò và quyền đã gán |
| `POST /api/roles` | `role.create` | Tạo vai trò mới |
| `PUT /api/roles/:id` | `role.update` | Lưu ma trận phân quyền (khóa với `admin`) |
| `DELETE /api/roles/:id` | `role.delete` | Xóa vai trò không còn user (khóa với `admin`) |
