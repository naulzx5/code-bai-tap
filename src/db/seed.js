'use strict';

const {
  SYSTEM_ADMIN_ROLE_CODE,
  PERMISSIONS,
  ALL_PERMISSION_CODES,
} = require('../constants/permissions');
const { hashPassword } = require('../utils/password');
const { buildStudentSearchText } = require('../utils/vietnamese');
const { withTransaction } = require('./connection');

const DEFAULT_ROLES = [
  {
    code: SYSTEM_ADMIN_ROLE_CODE,
    name: 'Quản trị viên',
    description: 'Toàn quyền hệ thống (vai trò hệ thống, bị khóa sửa và xóa)',
    is_system: 1,
    permissions: ALL_PERMISSION_CODES,
  },
  {
    code: 'giaovu',
    name: 'Giáo vụ',
    description: 'Toàn quyền quản lý sinh viên và xem danh sách người dùng',
    is_system: 0,
    permissions: [
      'student.read',
      'student.create',
      'student.update',
      'student.delete',
      'student.import',
      'student.export',
      'user.read',
    ],
  },
  {
    code: 'giangvien',
    name: 'Giảng viên',
    description: 'Xem, sửa và xuất file danh sách sinh viên',
    is_system: 0,
    permissions: ['student.read', 'student.update', 'student.export'],
  },
  {
    code: 'viewer',
    name: 'Người xem',
    description: 'Chỉ xem danh sách và chi tiết sinh viên',
    is_system: 0,
    permissions: ['student.read'],
  },
];

const DEFAULT_USERS = [
  {
    username: 'admin',
    password: 'Admin@123',
    full_name: 'Quản trị viên Hệ thống',
    email: 'admin@university.edu.vn',
    role_code: 'admin',
  },
  {
    username: 'giaovu',
    password: 'Giaovu@123',
    full_name: 'Nguyễn Thị Lan (Giáo vụ)',
    email: 'giaovu@university.edu.vn',
    role_code: 'giaovu',
  },
  {
    username: 'giangvien',
    password: 'Giangvien@123',
    full_name: 'TS. Trần Minh Hoàng (Giảng viên)',
    email: 'giangvien@university.edu.vn',
    role_code: 'giangvien',
  },
  {
    username: 'viewer',
    password: 'Viewer@123',
    full_name: 'Lê Thanh Bình (Người xem)',
    email: 'viewer@university.edu.vn',
    role_code: 'viewer',
  },
];

const SAMPLE_STUDENTS = [
  ['SV001', 'Nguyễn Minh Tuấn', 'CNTT-K18A', 'Công nghệ thông tin', 'Nam', '2005-03-15', 'tuan.nm01@student.edu.vn', '0901000001', 'Lớp trưởng CNTT-K18A'],
  ['SV002', 'Trần Thị Lan Anh', 'CNTT-K18A', 'Công nghệ thông tin', 'Nữ', '2005-07-22', 'anh.ttl02@student.edu.vn', '0901000002', 'Bí thư chi đoàn'],
  ['SV003', 'Lê Quốc Bảo', 'CNTT-K18A', 'Công nghệ thông tin', 'Nam', '2005-11-08', 'bao.lq03@student.edu.vn', '0901000003', 'Tham gia CLB Lập trình'],
  ['SV004', 'Phạm Ngọc Hân', 'CNTT-K18A', 'Công nghệ thông tin', 'Nữ', '2005-01-30', 'han.pn04@student.edu.vn', '0901000004', 'Học bổng khuyến khích học tập'],
  ['SV005', 'Hoàng Gia Huy', 'CNTT-K18A', 'Công nghệ thông tin', 'Nam', '2005-05-12', 'huy.hg05@student.edu.vn', '0901000005', 'Đội tuyển Olympic Tin học'],
  ['SV006', 'Đặng Thu Thảo', 'CNTT-K18A', 'Công nghệ thông tin', 'Nữ', '2005-09-18', 'thao.dt06@student.edu.vn', '0901000006', 'Phụ trách truyền thông khoa'],
  ['SV007', 'Võ Thành Long', 'CNTT-K18B', 'Công nghệ thông tin', 'Nam', '2005-02-14', 'long.vt07@student.edu.vn', '0901000007', 'Lớp trưởng CNTT-K18B'],
  ['SV008', 'Bùi Hải Yến', 'CNTT-K18B', 'Công nghệ thông tin', 'Nữ', '2005-08-25', 'yen.bh08@student.edu.vn', '0901000008', 'Nghiên cứu khoa học sinh viên'],
  ['SV009', 'Đỗ Quang Khải', 'CNTT-K18B', 'Công nghệ thông tin', 'Nam', '2005-12-03', 'khai.dq09@student.edu.vn', '0901000009', 'Thực tập sinh Backend'],
  ['SV010', 'Ngô Phương Linh', 'CNTT-K18B', 'Công nghệ thông tin', 'Nữ', '2005-04-19', 'linh.np10@student.edu.vn', '0901000010', 'Thành viên CLB Tiếng Anh'],
  ['SV011', 'Dương Đức Mạnh', 'CNTT-K18B', 'Công nghệ thông tin', 'Nam', '2005-06-27', 'manh.dd11@student.edu.vn', '0901000011', 'Đam mê thiết kế hệ thống'],
  ['SV012', 'Vũ Thị Mai Hương', 'CNTT-K18B', 'Công nghệ thông tin', 'Nữ', '2005-10-09', 'huong.vtm12@student.edu.vn', '0901000012', 'Tình nguyện viên Mùa hè xanh'],
  ['SV013', 'Phan Anh Khoa', 'KTPM-K18A', 'Kỹ thuật phần mềm', 'Nam', '2005-01-11', 'khoa.pa13@student.edu.vn', '0901000013', 'Nhóm trưởng đồ án Web'],
  ['SV014', 'Nguyễn Thùy Trang', 'KTPM-K18A', 'Kỹ thuật phần mềm', 'Nữ', '2005-03-29', 'trang.nt14@student.edu.vn', '0901000014', 'Chuyên kiểm thử phần mềm'],
  ['SV015', 'Trịnh Công Sơn', 'KTPM-K18A', 'Kỹ thuật phần mềm', 'Nam', '2005-07-04', 'son.tc15@student.edu.vn', '0901000015', 'Học bổng doanh nghiệp'],
  ['SV016', 'Hồ Bảo Ngọc', 'KTPM-K18A', 'Kỹ thuật phần mềm', 'Nữ', '2005-09-21', 'ngoc.hb16@student.edu.vn', '0901000016', 'Cán bộ lớp KTPM-K18A'],
  ['SV017', 'Lý Hoàng Nam', 'KTPM-K18A', 'Kỹ thuật phần mềm', 'Nam', '2005-11-16', 'nam.lh17@student.edu.vn', '0901000017', 'Phát triển ứng dụng di động'],
  ['SV018', 'Mai Thị Thanh Tâm', 'KTPM-K18A', 'Kỹ thuật phần mềm', 'Nữ', '2005-05-06', 'tam.mtt18@student.edu.vn', '0901000018', 'UI/UX Designer CLB'],
  ['SV019', 'Tạ Văn Thắng', 'HTTT-K18A', 'Hệ thống thông tin', 'Nam', '2005-02-28', 'thang.tv19@student.edu.vn', '0901000019', 'Chuyên phân tích dữ liệu'],
  ['SV020', 'Cao Thị Minh Thư', 'HTTT-K18A', 'Hệ thống thông tin', 'Nữ', '2005-06-14', 'thu.ctm20@student.edu.vn', '0901000020', 'Lớp phó học tập HTTT-K18A'],
  ['SV021', 'Đoàn Hữu Phước', 'HTTT-K18A', 'Hệ thống thông tin', 'Nam', '2005-08-07', 'phuoc.dh21@student.edu.vn', '0901000021', 'Thực tập Business Analyst'],
  ['SV022', 'Kiều Mỹ Duyên', 'HTTT-K18A', 'Hệ thống thông tin', 'Nữ', '2005-12-24', 'duyen.km22@student.edu.vn', '0901000022', 'Giải ba NCKH cấp trường'],
  ['SV023', 'Chu Tiến Đạt', 'HTTT-K18A', 'Hệ thống thông tin', 'Nam', '2005-04-03', 'dat.ct23@student.edu.vn', '0901000023', 'Quản trị cơ sở dữ liệu'],
  ['SV024', 'Lương Khánh Vy', 'HTTT-K18A', 'Hệ thống thông tin', 'Nữ', '2005-10-17', 'vy.lk24@student.edu.vn', '0901000024', 'Thành viên ban văn nghệ'],
  ['SV025', 'Tống Nhật Minh', 'ATTT-K19A', 'An toàn thông tin', 'Nam', '2006-01-20', 'minh.tn25@student.edu.vn', '0901000025', 'Thành viên đội CTF'],
  ['SV026', 'Hà Phương Anh', 'ATTT-K19A', 'An toàn thông tin', 'Nữ', '2006-03-11', 'anh.hp26@student.edu.vn', '0901000026', 'Nghiên cứu bảo mật web'],
  ['SV027', 'Quách Tuấn Kiệt', 'ATTT-K19A', 'An toàn thông tin', 'Nam', '2006-05-25', 'kiet.qt27@student.edu.vn', '0901000027', 'Chứng chỉ mạng cơ bản'],
  ['SV028', 'Lâm Thị Hồng Nhung', 'ATTT-K19A', 'An toàn thông tin', 'Nữ', '2006-07-19', 'nhung.lth28@student.edu.vn', '0901000028', 'Cán sự lớp ATTT-K19A'],
  ['SV029', 'Châu Vĩnh Phát', 'ATTT-K19A', 'An toàn thông tin', 'Nam', '2006-09-02', 'phat.cv29@student.edu.vn', '0901000029', 'Kiểm thử xâm nhập ứng dụng'],
  ['SV030', 'Thái Bảo Trâm', 'ATTT-K19A', 'An toàn thông tin', 'Nữ', '2006-11-29', 'tram.tb30@student.edu.vn', '0901000030', 'Học bổng đầu vào 2024'],
  ['SV031', 'Huỳnh Tấn Tài', 'KHMT-K19A', 'Khoa học máy tính', 'Nam', '2006-02-08', 'tai.ht31@student.edu.vn', '0901000031', 'Nghiên cứu học máy'],
  ['SV032', 'Vương Ngọc Diệp', 'KHMT-K19A', 'Khoa học máy tính', 'Nữ', '2006-04-15', 'diep.vn32@student.edu.vn', '0901000032', 'Xử lý ngôn ngữ tự nhiên'],
  ['SV033', 'Mạc Đăng Khoa', 'KHMT-K19A', 'Khoa học máy tính', 'Nam', '2006-06-22', 'khoa.md33@student.edu.vn', '0901000033', 'Thị giác máy tính'],
  ['SV034', 'Trương Thảo Nhi', 'KHMT-K19A', 'Khoa học máy tính', 'Nữ', '2006-08-30', 'nhi.tt34@student.edu.vn', '0901000034', 'Lớp trưởng KHMT-K19A'],
  ['SV035', 'Âu Dương Phong', 'KHMT-K19A', 'Khoa học máy tính', 'Khác', '2006-10-12', 'phong.ad35@student.edu.vn', '0901000035', 'Phát triển thuật toán'],
  ['SV036', 'Nguyễn Thị Thanh Vân', 'KHMT-K19A', 'Khoa học máy tính', 'Nữ', '2006-12-05', 'van.ntt36@student.edu.vn', '0901000036', 'Phụ trách thư viện CLB'],
];

function seedDatabase(db) {
  withTransaction(db, () => {
    const insertPerm = db.prepare(`
      INSERT OR IGNORE INTO permissions (code, module, action, name, description)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const perm of PERMISSIONS) {
      insertPerm.run(perm.code, perm.module, perm.action, perm.name, perm.description);
    }

    const roleCountRow = db.prepare('SELECT COUNT(*) AS count FROM roles').get();
    if (roleCountRow.count > 0) {
      return;
    }

    const permMap = new Map();
    const permRows = db.prepare('SELECT id, code FROM permissions').all();
    for (const row of permRows) {
      permMap.set(row.code, row.id);
    }

    const insertRole = db.prepare(`
      INSERT INTO roles (code, name, description, is_system)
      VALUES (?, ?, ?, ?)
    `);
    const insertRolePerm = db.prepare(`
      INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
      VALUES (?, ?)
    `);

    const roleIdByCode = new Map();
    for (const roleDef of DEFAULT_ROLES) {
      const info = insertRole.run(
        roleDef.code,
        roleDef.name,
        roleDef.description,
        roleDef.is_system
      );
      const roleId = Number(info.lastInsertRowid);
      roleIdByCode.set(roleDef.code, roleId);

      for (const permCode of roleDef.permissions) {
        const permId = permMap.get(permCode);
        if (permId) {
          insertRolePerm.run(roleId, permId);
        }
      }
    }

    const insertUser = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, email, role_id, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    for (const userDef of DEFAULT_USERS) {
      insertUser.run(
        userDef.username,
        hashPassword(userDef.password),
        userDef.full_name,
        userDef.email,
        roleIdByCode.get(userDef.role_code)
      );
    }

    const insertStudent = db.prepare(`
      INSERT INTO students (
        student_code, full_name, class_name, major, gender, dob, email, phone, notes, avatar_url, search_text
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `);

    for (const [
      student_code,
      full_name,
      class_name,
      major,
      gender,
      dob,
      email,
      phone,
      notes,
    ] of SAMPLE_STUDENTS) {
      const searchText = buildStudentSearchText({
        student_code,
        full_name,
        class_name,
        major,
        email,
        phone,
        notes,
      });
      insertStudent.run(
        student_code,
        full_name,
        class_name,
        major,
        gender,
        dob,
        email,
        phone,
        notes,
        searchText
      );
    }
  });
}

module.exports = {
  seedDatabase,
};
