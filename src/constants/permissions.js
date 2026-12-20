'use strict';

const SYSTEM_ADMIN_ROLE_CODE = 'admin';

const PERMISSION_MODULES = [
  { key: 'student', label: 'Sinh viên' },
  { key: 'user', label: 'Người dùng' },
  { key: 'role', label: 'Vai trò & phân quyền' },
];

const PERMISSION_ACTIONS = [
  { key: 'read', label: 'Xem' },
  { key: 'create', label: 'Thêm' },
  { key: 'update', label: 'Sửa' },
  { key: 'delete', label: 'Xóa' },
  { key: 'import', label: 'Nhập file' },
  { key: 'export', label: 'Xuất file' },
];

const PERMISSIONS = [
  {
    code: 'student.read',
    module: 'student',
    action: 'read',
    name: 'Xem sinh viên',
    description: 'Xem danh sách, tìm kiếm và xem chi tiết sinh viên',
  },
  {
    code: 'student.create',
    module: 'student',
    action: 'create',
    name: 'Thêm sinh viên',
    description: 'Thêm mới và sao chép sinh viên',
  },
  {
    code: 'student.update',
    module: 'student',
    action: 'update',
    name: 'Sửa sinh viên',
    description: 'Cập nhật thông tin và ảnh đại diện sinh viên',
  },
  {
    code: 'student.delete',
    module: 'student',
    action: 'delete',
    name: 'Xóa sinh viên',
    description: 'Xóa một hoặc nhiều sinh viên',
  },
  {
    code: 'student.import',
    module: 'student',
    action: 'import',
    name: 'Nhập file sinh viên',
    description: 'Tải file mẫu và nhập danh sách sinh viên từ Excel/JSON/XML',
  },
  {
    code: 'student.export',
    module: 'student',
    action: 'export',
    name: 'Xuất file sinh viên',
    description: 'Xuất danh sách sinh viên ra Excel/JSON/XML',
  },
  {
    code: 'user.read',
    module: 'user',
    action: 'read',
    name: 'Xem người dùng',
    description: 'Xem danh sách tài khoản người dùng trong hệ thống',
  },
  {
    code: 'user.create',
    module: 'user',
    action: 'create',
    name: 'Thêm người dùng',
    description: 'Tạo mới tài khoản người dùng và gán vai trò',
  },
  {
    code: 'user.update',
    module: 'user',
    action: 'update',
    name: 'Sửa người dùng',
    description: 'Cập nhật vai trò, khóa/mở khóa và đặt lại mật khẩu',
  },
  {
    code: 'user.delete',
    module: 'user',
    action: 'delete',
    name: 'Xóa người dùng',
    description: 'Xóa tài khoản người dùng',
  },
  {
    code: 'role.read',
    module: 'role',
    action: 'read',
    name: 'Xem vai trò',
    description: 'Xem danh sách vai trò và ma trận phân quyền',
  },
  {
    code: 'role.create',
    module: 'role',
    action: 'create',
    name: 'Thêm vai trò',
    description: 'Tạo vai trò mới và gán quyền',
  },
  {
    code: 'role.update',
    module: 'role',
    action: 'update',
    name: 'Sửa vai trò',
    description: 'Cập nhật thông tin vai trò và ma trận phân quyền',
  },
  {
    code: 'role.delete',
    module: 'role',
    action: 'delete',
    name: 'Xóa vai trò',
    description: 'Xóa vai trò không phải vai trò hệ thống',
  },
];

const ALL_PERMISSION_CODES = PERMISSIONS.map((p) => p.code);

module.exports = {
  SYSTEM_ADMIN_ROLE_CODE,
  PERMISSION_MODULES,
  PERMISSION_ACTIONS,
  PERMISSIONS,
  ALL_PERMISSION_CODES,
};
